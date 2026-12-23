function openDatabase(dbFile) {
    try {
        const sqlite3 = require('sqlite3').verbose();
        return new sqlite3.Database(dbFile);
    } catch (err) {
        try {
            const { DatabaseSync } = require('node:sqlite');
            const raw = new DatabaseSync(dbFile);
            console.log('[DB] Using built-in node:sqlite (sqlite3 native binding unavailable).');
            const runWith = (fn, sql, params, cb) => {
                if (typeof params === 'function') { cb = params; params = []; }
                try {
                    const res = fn(raw.prepare(sql), params || []);
                    if (cb) cb.call(res?.ctx || {}, null, res?.val);
                } catch (e) {
                    if (cb) cb(e);
                }
            };
            return {
                serialize: (fn) => fn(),
                run: (sql, p, cb) => runWith((st, a) => { const r = st.run(...a); return { ctx: { changes: r.changes, lastID: Number(r.lastInsertRowid || 0) } }; }, sql, p, cb),
                get: (sql, p, cb) => runWith((st, a) => ({ val: st.get(...a) }), sql, p, cb),
                all: (sql, p, cb) => runWith((st, a) => ({ val: st.all(...a) }), sql, p, cb),
            };
        } catch (err2) {
            console.warn('[DB] SQLite unavailable, using in-memory fallback:', err.message);
            return null;
        }
    }
}
const path = require('path');
const fs = require('fs');

// Ensure data directory exists
const DATA_DIR = path.join(__dirname, '../../data');
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

const dbPath = path.join(DATA_DIR, 'messages.db');
const db = openDatabase(dbPath);

if (!db) {
    module.exports = {
        saveMessage: () => {},
        getMessage: async (id) => global.messageCache?.get?.(id) || null,
        findMessageById: async (id) => global.messageCache?.get?.(id) || null,
        findLatestMessageByParticipant: async () => null,
        findAssociatedChildMessage: async () => null,
        findAssociatedChildMessages: async () => [],
        getMessageByRowId: async () => null,
        getRecentMessages: async () => [],
    };
    return;
}

db.serialize(() => {
    // Enable WAL (Write-Ahead Logging) & busy_timeout for multi-process concurrency
    db.run(`PRAGMA journal_mode = WAL;`);
    db.run(`PRAGMA busy_timeout = 30000;`);
    db.run(`PRAGMA synchronous = NORMAL;`);
    db.run(`PRAGMA cache_size = -8000;`);

    // Legacy table (kept for safety)
    db.run(`
        CREATE TABLE IF NOT EXISTS message_cache (
            id TEXT PRIMARY KEY,
            data TEXT,
            timestamp INTEGER
        )
    `);

    // V2 Table: Isolated per bot instance using composite key (bot_id, id)
    db.run(`
        CREATE TABLE IF NOT EXISTS message_cache_v2 (
            bot_id TEXT NOT NULL,
            id TEXT NOT NULL,
            data TEXT,
            timestamp INTEGER,
            PRIMARY KEY (bot_id, id)
        )
    `);

    db.run(`CREATE INDEX IF NOT EXISTS idx_msg_v2_lookup ON message_cache_v2(bot_id, id);`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_msg_v2_id ON message_cache_v2(id);`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_msg_v2_ts ON message_cache_v2(timestamp);`);

    // Auto-migrate legacy data into v2 under bot_id '1'
    db.run(`
        INSERT OR IGNORE INTO message_cache_v2 (bot_id, id, data, timestamp)
        SELECT '1', id, data, timestamp FROM message_cache
    `, () => {});

    // ── RETENSI 7 HARI ───────────────────────────────────────────────────────────────────
    // TEMUAN 20 Sep: guard lama `if (global.botNumber !== '2')` TIDAK PERNAH berlaku.
    // `db.js` di-require di `src/index.js:14`, sedangkan `global.botNumber` baru di-set di
    // `src/index.js:64`. Saat baris itu dievaluasi nilainya masih `undefined`, dan
    // `undefined !== '2'` bernilai true ⇒ DELETE retensi dijalankan oleh KEDUA proses setiap
    // restart (terbukti di log: bot1 548x, bot2 59x "Berhasil menghapus …").
    // Jadi bot2 SUDAH terpangkas selama ini — akar masalahnya BUKAN retensi, melainkan query
    // pencarian tanpa index di `findAssociatedChildMessages` (lihat di bawah).
    //
    // Perbaikan: penjadwalan dilakukan SETELAH `global.botNumber` terisi, dan bot2 digeser
    // 5 menit supaya dua DELETE tidak bertabrakan. Retensi juga diulang berkala — sebelumnya
    // hanya sekali saat proses start, sehingga ambang 7 hari melenceng sepanjang uptime
    // (terukur 12.787 baris bot2 melewati ambang hanya dalam 5 jam sejak restart terakhir).
    const RETENTION_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 jam
    const runRetention = () => {
        const t0 = Date.now();
        const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
        db.run(`DELETE FROM message_cache_v2 WHERE timestamp < ?`, [sevenDaysAgo], function(err) {
            if (err) {
                console.error('[DB] Error auto-deleting old messages (v2):', err.message);
            } else if (this.changes > 0) {
                console.log(`[DB] Retensi: ${this.changes} pesan lama (>7 hari) dihapus dari SQLite v2 dalam ${Date.now() - t0} ms.`);
            }
        });
        db.run(`DELETE FROM message_cache WHERE timestamp < ?`, [sevenDaysAgo], () => {
            if (String(global.botNumber) !== '2') {
                db.run(`PRAGMA wal_checkpoint(TRUNCATE);`, (cpErr) => {
                    if (cpErr) console.error('[DB] WAL checkpoint warning:', cpErr.message);
                });
                db.run(`PRAGMA optimize;`, () => {});
            }
        });
    };
    const scheduleRetention = () => {
        const isBot2 = String(global.botNumber) === '2';
        const firstDelay = isBot2 ? 5 * 60 * 1000 : 60 * 1000; // bot1 duluan, bot2 menyusul
        setTimeout(() => {
            runRetention();
            setInterval(runRetention, RETENTION_INTERVAL_MS).unref?.();
        }, firstDelay).unref?.();
    };
    // 1 detik: pastikan `global.botNumber` sudah di-set oleh `src/index.js:64`.
    setTimeout(scheduleRetention, 1000).unref?.();

    // ── FASE C3 (20 Sep 2026) — PEMBERSIH CACHE CRM ───────────────────────────
    // `message_cache_v2` sudah punya retensi 7 hari di atas, tetapi tiga folder cache
    // CRM tidak punya pembersih apa pun (`data/associations`, `data/compiled_crm`,
    // `src/data/compiled_crm`) — begitu juga `global.compiledCodeCache` di RAM yang
    // hanya pernah di-`set()`. Keduanya dimulai di sini karena `db.js` sudah menjadi
    // rumah penjadwal retensi dan dimuat lebih awal oleh `src/index.js:14`.
    // Detail & alasan ambang 7 hari: `src/lib/dataGc.js` dan `src/lib/compiledCache.js`.
    try {
        require('./compiledCache').startGuard();
    } catch (e) {
        console.error('[GC] Gagal memulai penjaga compiledCodeCache:', e.message);
    }
    try {
        require('./dataGc').startDataGc();
    } catch (e) {
        console.error('[GC] Gagal memulai pembersih file cache CRM:', e.message);
    }

    // ── PEMANASAN (WARM-UP) INDEX TIMESTAMP ───────────────────────────────────
    // Store bot1 ~3,9 GB dengan WAL ~1,2 GB. Pembacaan PERTAMA lewat
    // idx_msg_v2_ts setelah proses restart butuh ~11 detik (membangun wal-index),
    // sedangkan pembacaan berikutnya ~7-60 ms. Warm-up ini dijalankan 5 detik
    // setelah boot (di luar jalur startup) supaya perintah `.crm` / `$` pada album
    // lama tidak menanggung biaya cold-start itu.
    setTimeout(() => {
        db.get(
            `SELECT timestamp FROM message_cache_v2 INDEXED BY idx_msg_v2_ts ORDER BY timestamp DESC LIMIT 1`,
            (err) => {
                if (err) console.error('[DB] Warm-up index timestamp gagal:', err.message);
                else console.log('[DB] Warm-up index timestamp selesai (siap untuk pencarian asosiasi album).');
            }
        );
    }, 5000);
});

/**
 * Custom serializer to handle Buffers properly inside Baileys raw messages
 */
function serializeData(data) {
    return JSON.stringify(data, (key, value) => {
        // Jika aslinya Buffer atau Uint8Array
        if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
            return { type: 'Buffer', data: Array.from(value) };
        }
        return value;
    });
}

/**
 * Custom deserializer to revive Buffers
 */
function deserializeData(jsonString) {
    if (!jsonString) return null;
    try {
        return JSON.parse(jsonString, (key, value) => {
            if (value && typeof value === 'object' && value.type === 'Buffer' && Array.isArray(value.data)) {
                return Buffer.from(value.data);
            }
            return value;
        });
    } catch (e) {
        console.error('[DB] Error parsing JSON from SQLite:', e.message);
        return null;
    }
}

/** Helper unwrap container pesan WhatsApp (ephemeral, viewOnce, associatedChild, dll.) */
function getRealMessage(message) {
    if (!message || typeof message !== 'object') return null;
    let cur = message;
    let guard = 0;
    while (cur && guard < 20) {
        if (cur.ephemeralMessage?.message) cur = cur.ephemeralMessage.message;
        else if (cur.viewOnceMessage?.message) cur = cur.viewOnceMessage.message;
        else if (cur.viewOnceMessageV2?.message) cur = cur.viewOnceMessageV2.message;
        else if (cur.viewOnceMessageV2Extension?.message) cur = cur.viewOnceMessageV2Extension.message;
        else if (cur.documentWithCaptionMessage?.message) cur = cur.documentWithCaptionMessage.message;
        else if (cur.associatedChildMessage?.message) cur = cur.associatedChildMessage.message;
        else if (cur.botForwardedMessage?.message) cur = cur.botForwardedMessage.message;
        else break;
        guard++;
    }
    return cur;
}

/** Ambil messageAssociation dari pesan (langsung atau dari container unwrap) */
function getMessageAssociation(message) {
    if (!message || typeof message !== 'object') return null;
    const real = getRealMessage(message);
    return message.messageContextInfo?.messageAssociation
        || real?.messageContextInfo?.messageAssociation
        || null;
}

module.exports = {
    /**
     * Save a message to SQLite isolated by bot ID
     * @param {string} id - Message ID (msg.key.id)
     * @param {object} data - Full message object
     * @param {string} [botId] - Bot Number ('1' or '2')
     */
    saveMessage: (id, data, botId) => {
        if (!id || !data) return;
        const bId = String(botId || global.botNumber || '1');
        const timestamp = Date.now();
        const jsonStr = serializeData(data);
        
        db.run(
            `INSERT OR REPLACE INTO message_cache_v2 (bot_id, id, data, timestamp) VALUES (?, ?, ?, ?)`,
            [bId, id, jsonStr, timestamp],
            (err) => {
                if (err) console.error(`[DB][Bot ${bId}] Error saving message ${id}:`, err.message);
            }
        );
    },

    /**
     * Get a message from SQLite isolated by bot ID
     * @param {string} id - Message ID
     * @param {string} [botId] - Bot Number ('1' or '2')
     * @returns {Promise<object|null>}
     */
    getMessage: (id, botId) => {
        return new Promise((resolve) => {
            if (!id) return resolve(null);
            const bId = String(botId || global.botNumber || '1');
            db.get(`SELECT data FROM message_cache_v2 WHERE bot_id = ? AND id = ?`, [bId, id], (err, row) => {
                if (err) {
                    console.error(`[DB][Bot ${bId}] Error getting message ${id}:`, err.message);
                    return resolve(null);
                }
                if (row && row.data) {
                    return resolve(deserializeData(row.data));
                }

                // Fallback legacy table if bot_id is '1' (for records before migration)
                if (bId === '1') {
                    db.get(`SELECT data FROM message_cache WHERE id = ?`, [id], (legacyErr, legacyRow) => {
                        if (legacyRow && legacyRow.data) {
                            return resolve(deserializeData(legacyRow.data));
                        }
                        resolve(null);
                    });
                } else {
                    resolve(null);
                }
            });
        });
    },

    /**
     * Find a message by exact ID or prefix match across both bot instances
     * @param {string} id - Message ID (full 32-char or prefix >= 6 chars)
     * @returns {Promise<object|null>}
     */
    findMessageById: (id) => {
        return new Promise((resolve) => {
            if (!id || typeof id !== 'string') return resolve(null);
            const cleanId = id.trim();
            if (cleanId.length < 4) return resolve(null);

            // 1. Exact match
            db.get(`SELECT rowid, bot_id, id, timestamp, data FROM message_cache_v2 WHERE id = ? ORDER BY timestamp DESC LIMIT 1`, [cleanId], (err, row) => {
                if (!err && row && row.data) {
                    const msg = deserializeData(row.data);
                    if (msg) {
                        msg._rowid = row.rowid;
                        msg._dbTimestamp = row.timestamp;
                        msg._botId = row.bot_id;
                        return resolve(msg);
                    }
                }

                // 2. Prefix match (jika user meng-copy ID terpotong, misal: 3E046A46A6FE)
                const prefix = cleanId.replace(/[…\s]/g, '');
                if (prefix.length >= 6) {
                    db.get(`SELECT rowid, bot_id, id, timestamp, data FROM message_cache_v2 WHERE id LIKE ? ORDER BY timestamp DESC LIMIT 1`, [`${prefix}%`], (err2, row2) => {
                        if (!err2 && row2 && row2.data) {
                            const msg = deserializeData(row2.data);
                            if (msg) {
                                msg._rowid = row2.rowid;
                                msg._dbTimestamp = row2.timestamp;
                                msg._botId = row2.bot_id;
                                return resolve(msg);
                            }
                        }
                        resolve(null);
                    });
                } else {
                    resolve(null);
                }
            });
        });
    },

    /**
     * Find latest message by participant identifiers in a specific chat
     * @param {string} remoteJid
     * @param {string[]} targetIdentifiers
     * @param {string} [botId]
     * @returns {Promise<object|null>}
     */
    findLatestMessageByParticipant: (remoteJid, targetIdentifiers, botId) => {
        return new Promise((resolve) => {
            if (!remoteJid || !targetIdentifiers || !targetIdentifiers.length) return resolve(null);
            const likePattern = `%"remoteJid":"${remoteJid}"%`;
            db.all(`SELECT rowid, bot_id, id, timestamp, data FROM message_cache_v2 WHERE data LIKE ? ORDER BY timestamp DESC, rowid DESC LIMIT 300`, [likePattern], (err, rows) => {
                if (err || !rows) return resolve(null);
                for (const row of rows) {
                    const msg = deserializeData(row.data);
                    if (!msg || !msg.key || !msg.key.id) continue;
                    if (msg.key.remoteJid !== remoteJid) continue;

                    const p = msg.key.participant || msg.participant || msg.key.remoteJid || '';
                    const pNum = p.split('@')[0].split(':')[0];
                    for (const id of targetIdentifiers) {
                        if (!id) continue;
                        const cleanId = id.split('@')[0].split(':')[0];
                        if (p === id || p.includes(id) || pNum === cleanId || (cleanId.length >= 4 && p.includes(cleanId))) {
                            msg._rowid = row.rowid;
                            msg._dbTimestamp = row.timestamp;
                            msg._botId = row.bot_id;
                            return resolve(msg);
                        }
                    }
                }
                resolve(null);
            });
        });
    },

    /**
     * Find associated child message by parentId (Live Photo / Motion Photo / Album)
     * @param {string} parentId
     * @param {string} [botId]
     * @returns {Promise<object|null>}
     */
    findAssociatedChildMessage: (parentId, botId) => {
        return new Promise((resolve) => {
            if (!parentId) return resolve(null);
            const bId = String(botId || global.botNumber || '1');
            db.all(`SELECT data FROM message_cache_v2 WHERE bot_id = ? ORDER BY rowid DESC LIMIT 1000`, [bId], (err, rows) => {
                if (err || !rows) return resolve(null);
                for (const row of rows) {
                    if (!row.data || !row.data.includes(parentId)) continue;
                    const msg = deserializeData(row.data);
                    const assoc = getMessageAssociation(msg?.message);
                    if (assoc?.parentMessageKey?.id === parentId) {
                        return resolve(getRealMessage(msg.message) || msg.message);
                    }
                }
                resolve(null);
            });
        });
    },

    /**
     * Find ALL associated child messages by parentId (Album / Media Poll / Live Photo).
     *
     * Album WhatsApp = 1 parent `albumMessage` + N child (image/video) yang membawa
     * `messageContextInfo.messageAssociation.parentMessageKey.id = parentId`.
     * Versi tunggal di atas hanya mengembalikan child PERTAMA → album terpotong.
     *
     * Urutan hasil = timestamp NAIK (urutan kirim; `messageIndex` tidak diisi WhatsApp).
     * Mendukung pesan sementara (ephemeralMessage), viewOnceMessage, dll.
     *
     * @param {string} parentId
     * @param {string} [botId]
     * @param {{aroundTs?:number, windowMs?:number, limit?:number}} [opts]
     *        aroundTs = perkiraan timestamp pesan (ms) untuk mempersempit window.
     * @returns {Promise<Array<{id:string,timestamp:number,message:object}>>}
     */
    findAssociatedChildMessages: (parentId, botId, opts = {}) => {
        return new Promise((resolve) => {
            if (!parentId) return resolve([]);
            const bId = String(botId || global.botNumber || '1');
            const limit = Math.min(Number(opts.limit) || 200, 500);
            const windowMs = Number(opts.windowMs) || 5 * 60 * 1000; // ±5 menit (anak album datang dalam detik)
            const like = `%${parentId}%`;

            const collect = (rows) => {
                const out = [];
                const seen = new Set();
                for (const row of rows || []) {
                    if (!row?.data || !row.data.includes(parentId)) continue;
                    const msg = deserializeData(row.data);
                    const assoc = getMessageAssociation(msg?.message);
                    if (assoc?.parentMessageKey?.id !== parentId) continue;
                    if (row.id && seen.has(row.id)) continue;
                    if (row.id) seen.add(row.id);
                    out.push({
                        id: row.id,
                        timestamp: Number(row.timestamp) || 0,
                        message: getRealMessage(msg.message) || msg.message
                    });
                }
                out.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
                return out;
            };

            // 1) Query sempit di sekitar timestamp pesan.
            //    PENTING: `INDEXED BY idx_msg_v2_ts` WAJIB. Tanpa itu SQLite memilih
            //    idx_msg_v2_lookup (bot_id, id) lalu memeriksa `timestamp` per baris →
            //    memindai 54rb baris bot_id dan butuh ~14 DETIK untuk 15 hasil.
            //    Dengan index timestamp: ~43 ms (terukur 16 Sep 2026, store 3,9 GB).
            const windowSql = (forceIndex) =>
                `SELECT id, data, timestamp FROM message_cache_v2 ${forceIndex ? 'INDEXED BY idx_msg_v2_ts' : ''}
                 WHERE bot_id = ? AND timestamp BETWEEN ? AND ? AND data LIKE ?
                 ORDER BY timestamp ASC LIMIT ?`;
            // ── FASE A (A3b) ─────────────────────────────────────────────────────────
            // Pusat window TIDAK BOLEH `Date.now()` saat `aroundTs` tidak diisi.
            // Dulu: `const center = Number(opts.aroundTs) || Date.now()`. Untuk pesan yang
            // berumur > 5 menit, window ±5 menit jadi KOSONG -> langsung jatuh ke fallback
            // tanpa batas (terukur 93 detik di bot2, walau hasilnya nol baris).
            // Sekarang: timestamp baris parent diambil lewat index unik (bot_id, id) —
            // terukur 0,9–4,6 ms — sehingga window selalu berada di sekitar timestamp pesan
            // yang sebenarnya, walaupun pemanggil lupa mengisi `aroundTs`.
            const resolveCenter = (cb) => {
                const given = Number(opts.aroundTs) || 0;
                if (given > 0) return cb(given, true);
                db.get(
                    `SELECT timestamp FROM message_cache_v2 WHERE bot_id = ? AND id = ? LIMIT 1`,
                    [bId, parentId],
                    (err, row) => {
                        if (!err && row && row.timestamp) return cb(Number(row.timestamp), true);
                        cb(Date.now(), false); // baris parent tidak ada di store
                    }
                );
            };

            const afterWindow = (center, centerKnown) => (err, rows) => {
                if (!err && rows && rows.length > 0) {
                    const hits = collect(rows);
                    if (hits.length > 0) return resolve(hits);
                }
                // 2) Fallback: window LEBAR (±30 menit) di sekitar `center`, WAJIB memakai
                //    idx_msg_v2_ts.
                //    ── FASE A (perbaikan performa) ─────────────────────────────────────────
                //    Sebelumnya fallback ini TIDAK punya batas timestamp:
                //      SELECT ... WHERE bot_id = ? AND data LIKE ? ORDER BY timestamp ASC LIMIT ?
                //    Query plan-nya `SEARCH ... idx_msg_v2_lookup (bot_id=?)` + `USE TEMP B-TREE
                //    FOR ORDER BY` -> memindai SELURUH partisi bot dan membaca penuh kolom `data`
                //    (2,6 GB di bot2). Terukur: bot1 3,0 detik · bot2 93,3 detik. Karena
                //    node-sqlite3 berjalan di mode serialized, satu query sepanjang itu juga
                //    memblokir seluruh antrean DB proses (saveMessage, getMessage) selama 93 detik.
                //    Dengan batas timestamp + INDEXED BY idx_msg_v2_ts biayanya turun ke level
                //    milidetik, dan hasilnya tetap benar karena child asosiasi selalu datang
                //    dalam hitungan detik dari parent-nya.
                const WIDE_MS = 30 * 60 * 1000;
                db.all(
                    `SELECT id, data, timestamp FROM message_cache_v2 INDEXED BY idx_msg_v2_ts
                     WHERE bot_id = ? AND timestamp BETWEEN ? AND ? AND data LIKE ?
                     ORDER BY timestamp ASC LIMIT ?`,
                    [bId, Math.max(0, center - WIDE_MS), center + WIDE_MS, like, limit],
                    (err2, rows2) => {
                        if (err2 || !rows2) return resolve([]);
                        const wideHits = collect(rows2);
                        if (wideHits.length > 0) return resolve(wideHits);

                        // 3) JARING PENGAMAN (hanya bila pusat TIDAK diketahui, yaitu baris parent
                        //    tidak ada di store). Kasus ini langka dan tidak bisa dipersempit lagi,
                        //    jadi perilaku lama dipertahankan apa adanya supaya TIDAK ADA regresi
                        //    fungsional — tetapi dicatat di log supaya terlihat.
                        if (centerKnown) return resolve([]);
                        console.warn(`[DB] Pusat asosiasi tidak diketahui untuk ${parentId} — memakai pemindaian penuh (lambat, langka).`);
                        db.all(
                            `SELECT id, data, timestamp FROM message_cache_v2 WHERE bot_id = ? AND data LIKE ? ORDER BY timestamp ASC LIMIT ?`,
                            [bId, like, limit],
                            (err3, rows3) => {
                                if (err3 || !rows3) return resolve([]);
                                resolve(collect(rows3));
                            }
                        );
                    }
                );
            };

            resolveCenter((center, centerKnown) => {
                const from = Math.max(0, center - windowMs);
                const to = center + windowMs;
                const params = [bId, from, to, like, limit];
                db.all(windowSql(true), params, (err, rows) => {
                    if (err) {
                        // Index tidak ada / nama berbeda → ulangi tanpa INDEXED BY
                        db.all(windowSql(false), params, afterWindow(center, centerKnown));
                        return;
                    }
                    afterWindow(center, centerKnown)(null, rows);
                });
            });
        });
    },

    /**
     * Get message entry by rowid directly from SQLite (for .crm #rowid / → #rowid)
     * @param {number|string} rowid
     * @param {string} [botId]
     * @returns {Promise<object|null>}
     */
    getMessageByRowId: (rowid, botId) => {
        return new Promise((resolve) => {
            if (!rowid) return resolve(null);
            const rId = Number(rowid);
            if (!Number.isFinite(rId)) return resolve(null);
            db.get(`SELECT rowid, bot_id, id, timestamp, data FROM message_cache_v2 WHERE rowid = ?`, [rId], (err, row) => {
                if (err || !row) return resolve(null);
                const msg = deserializeData(row.data);
                if (msg) {
                    msg._rowid = row.rowid;
                    msg._dbTimestamp = row.timestamp;
                    msg._botId = row.bot_id;
                    return resolve(msg);
                }
                resolve(null);
            });
        });
    },

    /**
     * Get recent messages for a specific chat (for .lm / list messages)
     * @param {string} remoteJid
     * @param {number} [limit=10]
     * @param {string} [botId]
     * @returns {Promise<Array<{rowid:number, id:string, timestamp:number, bot_id:string, data:object}>>}
     */
    getRecentMessages: (remoteJid, limit = 10, targetParticipant = null, botId = null) => {
        return new Promise((resolve) => {
            if (!remoteJid) return resolve([]);
            const lim = Number(limit);
            const hasLimit = Number.isFinite(lim) && lim > 0;
            const likePattern = `%"remoteJid":"${remoteJid}"%`;

            // Jika ada filter participant, perlebar fetch dari DB agar limit terpenuhi
            const fetchLimit = hasLimit ? (targetParticipant ? Math.max(lim * 30, 500) : lim * 2) : null;

            const sql = fetchLimit
                ? `SELECT rowid, bot_id, id, timestamp, data FROM message_cache_v2 WHERE data LIKE ? ORDER BY timestamp DESC, rowid DESC LIMIT ?`
                : `SELECT rowid, bot_id, id, timestamp, data FROM message_cache_v2 WHERE data LIKE ? ORDER BY timestamp DESC, rowid DESC`;
            const params = fetchLimit ? [likePattern, fetchLimit] : [likePattern];

            db.all(sql, params, (err, rows) => {
                if (err || !rows) return resolve([]);
                const seenIds = new Set();
                const result = [];

                let targetNums = [];
                if (targetParticipant) {
                    const targets = Array.isArray(targetParticipant) ? targetParticipant : [targetParticipant];
                    for (const t of targets) {
                        if (!t) continue;
                        const s = String(t).trim();
                        const num = s.replace(/[^0-9]/g, '');
                        if (num) targetNums.push(num);
                        targetNums.push(s.split('@')[0]);
                    }
                }

                for (const row of rows) {
                    if (seenIds.has(row.id)) continue;
                    seenIds.add(row.id);
                    const parsed = deserializeData(row.data);
                    if (!parsed) continue;

                    // Filter target participant jika ada
                    if (targetParticipant && targetNums.length > 0) {
                        const key = parsed.key || {};
                        const p1 = String(key.participant || '');
                        const p2 = String(key.participantAlt || '');
                        const p3 = String(parsed.sender || '');
                        const p4 = String(key.remoteJid || '');

                        const isMatch = targetNums.some(num =>
                            (num.length >= 4 && (p1.includes(num) || p2.includes(num) || p3.includes(num))) ||
                            (remoteJid.endsWith('@s.whatsapp.net') && p4.includes(num))
                        );

                        if (!isMatch) continue;
                    }

                    result.push({
                        rowid: row.rowid,
                        id: row.id,
                        timestamp: row.timestamp,
                        bot_id: row.bot_id,
                        data: parsed
                    });
                    if (hasLimit && result.length >= lim) break;
                }
                // Urutan: Dari yang paling baru ke yang lama (index 0 = pesan terbaru = paling atas di .lm)
                resolve(result);
            });
        });
    }
};


