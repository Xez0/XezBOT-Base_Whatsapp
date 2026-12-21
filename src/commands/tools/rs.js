/**
 * React Sticker (.rs / .reactsticker) — XezBOT
 * 
 * Memberikan reaksi stiker WhatsApp (associationType: 11) ke suatu pesan.
 * 
 * Fitur:
 *   .rs                 → 1x reaksi stiker ke pesan target (atau pesan sendiri)
 *   .rs <jumlah>        → Kirim banyak reaksi stiker sekaligus (contoh: .rs 5)
 *   .rs -add (reply)    → Masukkan stiker yang di-reply ke database saja (tanpa mengaktifkan)
 *   .rs -set -a (reply) → Masukkan stiker ke database & langsung jadikan stiker aktif
 *   .rs -set <nomor>    → Ganti stiker utama reaksi berdasarkan nomor urut (contoh: .rs -set 2)
 *   .rs -list           → Menampilkan daftar seluruh stiker reaksi terdaftar & stiker aktif
 *   .rs -del <nomor>    → Menghapus stiker dari database
 *   .rs -h / --help     → Menampilkan panduan dan bantuan penggunaan
 *   Reaksi Emoji 🌙     → Reaksi pesan manapun dengan emoji bulan (🌙)
 */

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '../../../data/rs_stickers.json');

const DEFAULT_STICKER = {
    url: "https://mmg.whatsapp.net/v/t62.15575-24/877291190_1589533635767726_7373723511081421783_n.enc?ccb=11-4&oh=01_Q5Aa5wG58onjTx_3LZZc-Ek3aJ1TUjWGdwluNs4j_hIHdUOpKQ&oe=6B0A5005&_nc_sid=5e03e0&mms3=true",
    fileSha256: Buffer.from("dev7NAWrdq1TTnIAjTLBjrv5p0Z8PsrnF5en98t5t48=", "base64"),
    fileEncSha256: Buffer.from("3kS5hJlRpvt61ArkgtTG21+C0D49gl0SHlGXcNvn0B4=", "base64"),
    mediaKey: Buffer.from("glzVkt2E/zhVgHBrM6Y5PSq4OsUuo3ZP4r9IOzb5xxI=", "base64"),
    mimetype: "image/webp",
    directPath: "/v/t62.15575-24/877291190_1589533635767726_7373723511081421783_n.enc?ccb=11-4&oh=01_Q5Aa5wG58onjTx_3LZZc-Ek3aJ1TUjWGdwluNs4j_hIHdUOpKQ&oe=6B0A5005&_nc_sid=5e03e0",
    fileLength: 9358,
    mediaKeyTimestamp: 1793246284,
    height: 512,
    width: 512,
    isAnimated: false,
    contextInfo: {
        experienceIds: [13002],
        mediaDomainInfo: {
            mediaKeyDomain: 1,
            e2EeMediaKey: Buffer.from("glzVkt2E/zhVgHBrM6Y5PSq4OsUuo3ZP4r9IOzb5xxI=", "base64")
        }
    },
    stickerSentTs: 1788951316892,
    isAvatar: true,
    isAiSticker: true,
    isLottie: false,
    premium: 0,
    emojis: "💎 ✨"
};

function toBase64(val) {
    if (!val) return null;
    if (typeof val === 'string') return val;
    if (Buffer.isBuffer(val)) return val.toString('base64');
    if (val instanceof Uint8Array) return Buffer.from(val).toString('base64');
    if (val.type === 'Buffer' && Array.isArray(val.data)) return Buffer.from(val.data).toString('base64');
    return String(val);
}

function toBuffer(val) {
    if (!val) return null;
    if (Buffer.isBuffer(val)) return val;
    if (val instanceof Uint8Array) return Buffer.from(val);
    if (typeof val === 'string') return Buffer.from(val, 'base64');
    if (val.type === 'Buffer' && Array.isArray(val.data)) return Buffer.from(val.data);
    return val;
}

function extractStickerData(rawSticker) {
    if (!rawSticker) return null;

    const fileSha256 = toBase64(rawSticker.fileSha256);
    const fileEncSha256 = toBase64(rawSticker.fileEncSha256);
    const mediaKey = toBase64(rawSticker.mediaKey);

    let cleanContextInfo = null;
    if (rawSticker.contextInfo) {
        cleanContextInfo = { ...rawSticker.contextInfo };
        delete cleanContextInfo.quotedMessage;
        delete cleanContextInfo.participant;
        delete cleanContextInfo.stanzaId;
        delete cleanContextInfo.remoteJid;
        if (cleanContextInfo.mediaDomainInfo?.e2EeMediaKey) {
            cleanContextInfo.mediaDomainInfo = {
                ...cleanContextInfo.mediaDomainInfo,
                e2EeMediaKey: toBase64(cleanContextInfo.mediaDomainInfo.e2EeMediaKey)
            };
        }
    }

    return {
        url: rawSticker.url || (rawSticker.directPath ? `https://mmg.whatsapp.net${rawSticker.directPath}` : ""),
        fileSha256,
        fileEncSha256,
        mediaKey,
        mimetype: rawSticker.mimetype || "image/webp",
        directPath: rawSticker.directPath || "",
        fileLength: typeof rawSticker.fileLength === 'object' && rawSticker.fileLength?.low !== undefined 
            ? rawSticker.fileLength.low 
            : (Number(rawSticker.fileLength) || 0),
        mediaKeyTimestamp: typeof rawSticker.mediaKeyTimestamp === 'object' && rawSticker.mediaKeyTimestamp?.low !== undefined
            ? rawSticker.mediaKeyTimestamp.low
            : (Number(rawSticker.mediaKeyTimestamp) || Math.floor(Date.now() / 1000)),
        height: Number(rawSticker.height) || 512,
        width: Number(rawSticker.width) || 512,
        isAnimated: Boolean(rawSticker.isAnimated),
        isAvatar: Boolean(rawSticker.isAvatar),
        isAiSticker: Boolean(rawSticker.isAiSticker),
        isLottie: Boolean(rawSticker.isLottie),
        emojis: rawSticker.emojis || "",
        contextInfo: cleanContextInfo
    };
}

function prepareStickerForSending(stickerData) {
    if (!stickerData) return null;
    const s = { ...stickerData };

    if (s.fileSha256) s.fileSha256 = toBuffer(s.fileSha256);
    if (s.fileEncSha256) s.fileEncSha256 = toBuffer(s.fileEncSha256);
    if (s.mediaKey) s.mediaKey = toBuffer(s.mediaKey);

    if (s.contextInfo) {
        s.contextInfo = { ...s.contextInfo };
        if (s.contextInfo.mediaDomainInfo?.e2EeMediaKey) {
            s.contextInfo.mediaDomainInfo = {
                ...s.contextInfo.mediaDomainInfo,
                e2EeMediaKey: toBuffer(s.contextInfo.mediaDomainInfo.e2EeMediaKey)
            };
        }
    }

    return s;
}

let cachedDb = null;
let lastMtime = 0;

function loadDatabase() {
    try {
        if (!fs.existsSync(DB_PATH)) {
            const initial = {
                activeId: 1,
                stickers: [
                    {
                        id: 1,
                        name: "Default Moon / Avatar",
                        addedAt: 1788951316892,
                        addedBy: "system",
                        data: extractStickerData(DEFAULT_STICKER)
                    }
                ]
            };
            fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
            fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf-8');
            cachedDb = initial;
            lastMtime = fs.statSync(DB_PATH).mtimeMs;
            return initial;
        }

        const stat = fs.statSync(DB_PATH);
        if (cachedDb && stat.mtimeMs === lastMtime) {
            return cachedDb;
        }

        const raw = fs.readFileSync(DB_PATH, 'utf-8');
        cachedDb = JSON.parse(raw);
        lastMtime = stat.mtimeMs;
        return cachedDb;
    } catch (e) {
        console.error('[RS] Gagal membaca database stiker:', e.message);
        return cachedDb || {
            activeId: 1,
            stickers: [
                {
                    id: 1,
                    name: "Default Moon / Avatar",
                    addedAt: 1788951316892,
                    addedBy: "system",
                    data: extractStickerData(DEFAULT_STICKER)
                }
            ]
        };
    }
}

function saveDatabase(db) {
    try {
        fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
        fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
        cachedDb = db;
        lastMtime = fs.statSync(DB_PATH).mtimeMs;
        return true;
    } catch (e) {
        console.error('[RS] Gagal menyimpan database stiker:', e.message);
        return false;
    }
}

function getActiveSticker() {
    const db = loadDatabase();
    const activeEntry = db.stickers?.find(s => s.id === db.activeId);
    if (activeEntry && activeEntry.data) {
        return prepareStickerForSending(activeEntry.data);
    }
    if (db.stickers && db.stickers[0] && db.stickers[0].data) {
        return prepareStickerForSending(db.stickers[0].data);
    }
    return DEFAULT_STICKER;
}

function getContextInfo(msg) {
    if (!msg || !msg.message) return null;
    let m = msg.message;
    while (m) {
        if (m.ephemeralMessage?.message) m = m.ephemeralMessage.message;
        else if (m.viewOnceMessage?.message) m = m.viewOnceMessage.message;
        else if (m.viewOnceMessageV2?.message) m = m.viewOnceMessageV2.message;
        else if (m.documentWithCaptionMessage?.message) m = m.documentWithCaptionMessage.message;
        else if (m.groupStatusMessageV2?.message) m = m.groupStatusMessageV2.message;
        else if (m.botForwardedMessage?.message) m = m.botForwardedMessage.message;
        else break;
    }
    return (
        m.extendedTextMessage?.contextInfo ||
        m.imageMessage?.contextInfo ||
        m.videoMessage?.contextInfo ||
        m.audioMessage?.contextInfo ||
        m.documentMessage?.contextInfo ||
        m.stickerMessage?.contextInfo ||
        m.interactiveResponseMessage?.contextInfo ||
        m.buttonsResponseMessage?.contextInfo ||
        m.listResponseMessage?.contextInfo ||
        m.templateButtonReplyMessage?.contextInfo ||
        m.conversationContextInfo?.contextInfo ||
        m.contextInfo ||
        null
    );
}

function getRealMessage(message) {
    if (!message) return null;
    if (message.ephemeralMessage) return getRealMessage(message.ephemeralMessage.message);
    if (message.viewOnceMessage) return getRealMessage(message.viewOnceMessage.message);
    if (message.viewOnceMessageV2) return getRealMessage(message.viewOnceMessageV2.message);
    if (message.documentWithCaptionMessage) return getRealMessage(message.documentWithCaptionMessage.message);
    if (message.groupStatusMessageV2) return getRealMessage(message.groupStatusMessageV2.message);
    if (message.botForwardedMessage) return getRealMessage(message.botForwardedMessage.message);
    return message;
}

/**
 * Mengirim reaksi stiker ke pesan target menggunakan relayMessage
 */
async function sendStickerReaction(sock, chatJid, targetKey, stickerData = null) {
    if (!targetKey) {
        throw new Error('Target message key tidak ditemukan');
    }

    const parentMessageKey = {
        remoteJid: targetKey.remoteJid || chatJid,
        fromMe: Boolean(targetKey.fromMe),
        id: targetKey.id || targetKey.stanzaId
    };
    if (targetKey.participant) {
        parentMessageKey.participant = targetKey.participant;
    }
    if (targetKey.participantAlt) {
        parentMessageKey.participantAlt = targetKey.participantAlt;
    }
    if (targetKey.addressingMode) {
        parentMessageKey.addressingMode = targetKey.addressingMode;
    }

    const stickerToUse = prepareStickerForSending(stickerData) || getActiveSticker();

    const payload = {
        messageContextInfo: {
            messageAssociation: {
                associationType: 11,
                parentMessageKey
            }
        },
        stickerMessage: stickerToUse
    };

    return await sock.relayMessage(chatJid, payload, {});
}

module.exports = {
    name: 'rs',
    aliases: ['reactsticker'],
    ownerOnly: false,
    description: 'Memberikan reaksi stiker ke pesan (bisa custom jumlah reaksi, set stiker database, dan via emoji 🌙)',
    DEFAULT_STICKER,
    sendStickerReaction,
    getActiveSticker,
    loadDatabase,
    saveDatabase,
    extractStickerData,
    prepareStickerForSending,

    async execute({ sock, from, msg, args, usedPrefix = '.', isOwner }) {
        const p = usedPrefix || '.';
        const argList = Array.isArray(args) ? args : (args ? [args] : []);

        // 1. HELP MENU (.rs -h)
        const isHelp = argList.some(a => ['-h', '--help', '-help', 'help', '-?'].includes(String(a).toLowerCase()));
        if (isHelp) {
            const helpText = `*React Sticker (${p}rs)*

*Penggunaan:*
• ${p}rs
• ${p}rs <jumlah>
• ${p}rs -add (reply stiker)
• ${p}rs -set -a (reply stiker)
• ${p}rs -set <nomor>
• ${p}rs -list
• ${p}rs -del <nomor>

*Contoh:*
• ${p}rs
• ${p}rs 3
• ${p}rs 5
• ${p}rs -add (sambil balas stiker)
• ${p}rs -set -a (sambil balas stiker)
• ${p}rs -set 2
• ${p}rs -list

*Opsi:*
• <jumlah>          : Jumlah reaksi stiker yang dikirim (1-20x, default: 1x)
• -add (reply)      : Masukkan stiker yang di-reply ke database saja (tanpa aktifkan)
• -set -a (reply)   : Masukkan stiker ke database & langsung jadikan stiker aktif
• -set <nomor>      : Ubah stiker utama reaksi berdasarkan nomor urut di daftar
• -list             : Menampilkan seluruh daftar stiker reaksi yang tersimpan
• -del <nomor>      : Menghapus stiker dari database
• -h / --help       : Menampilkan bantuan dan panduan penggunaan ini

*Via Reaksi Emoji:*
• Cukup beri reaksi emoji bulan (🌙) langsung pada pesan target
• Setiap kali emoji bulan (🌙) di-react ulang, reaksi stiker akan terus bertambah

*Catatan:*
• Balas (reply) pesan target untuk memberikan reaksi stiker ke pesan tersebut.
• Jika diketik langsung tanpa reply, stiker akan direaksikan ke pesanmu sendiri.`;

            await sock.sendMessage(from, { text: helpText }, { quoted: msg });
            return;
        }

        const contextInfo = getContextInfo(msg);
        const quotedMsg = contextInfo?.quotedMessage;
        const realQuoted = getRealMessage(quotedMsg);
        const quotedSticker = realQuoted?.stickerMessage;

        // 2. LIST STICKERS (.rs -list / .rs -l)
        const isList = argList.some(a => ['-list', '--list', 'list', '-l'].includes(String(a).toLowerCase()));
        if (isList) {
            const db = loadDatabase();
            let listText = `*DAFTAR STIKER REAKSI (${p}rs)*\n\n`;
            if (!db.stickers || db.stickers.length === 0) {
                listText += `_Belum ada stiker yang terdaftar di database._\n\n`;
            } else {
                for (const s of db.stickers) {
                    const isAktif = s.id === db.activeId ? ' *[AKTIF]*' : '';
                    const isAnim = s.data?.isAnimated ? ' (Animated)' : '';
                    const mime = s.data?.mimetype || 'image/webp';
                    listText += `• *Stiker #${s.id}*${isAktif} — ${mime}${isAnim}\n`;
                }
                listText += `\n*Total:* ${db.stickers.length} stiker\n`;
                listText += `*Stiker Aktif:* #${db.activeId}\n\n`;
            }
            listText += `*Tips:*\n`;
            listText += `• Balas stiker dengan *${p}rs -add* untuk menambah ke daftar saja.\n`;
            listText += `• Balas stiker dengan *${p}rs -set -a* untuk menambah & langsung mengaktifkan.\n`;
            listText += `• Ketik *${p}rs -set <nomor>* untuk mengganti stiker aktif.`;

            await sock.sendMessage(from, { text: listText }, { quoted: msg });
            return;
        }

        const hasSet = argList.some(a => ['-set', '--set', 'set'].includes(String(a).toLowerCase()));
        const hasA = argList.some(a => ['-a', '--a', 'a'].includes(String(a).toLowerCase()));
        const hasSetA = argList.some(a => ['-seta', '--seta', '-aset', '--aset'].includes(String(a).toLowerCase()));
        const isSetAndAdd = (hasSet && hasA) || hasSetA;
        const isAdd = argList.some(a => ['-add', '--add', 'add', '-tambah'].includes(String(a).toLowerCase()));

        // Cari apakah ada argumen angka (untuk .rs -set <nomor>)
        let numCandidate = null;
        for (const a of argList) {
            if (/^\d+$/.test(a)) {
                numCandidate = parseInt(a, 10);
                break;
            }
        }

        // 3. SET & ADD STICKER (.rs -set -a reply stiker) -> DAFTARKAN & LANGSUNG JADIKAN AKTIF
        // Juga berlaku jika .rs -set dipanggil sambil reply stiker tanpa menyertakan nomor
        if (isSetAndAdd || (hasSet && quotedSticker && numCandidate === null)) {
            if (!quotedSticker) {
                return await sock.sendMessage(from, {
                    text: `*Cara Mendaftarkan & Mengaktifkan Stiker:*\n\n` +
                          `• Balas (reply) stiker lalu ketik *${p}rs -set -a*\n\n` +
                          `_Stiker akan otomatis masuk ke daftar dan langsung dijadikan stiker reaksi aktif._\n` +
                          `_Ketik *${p}rs -list* untuk melihat daftar stiker terdaftar._`
                }, { quoted: msg });
            }

            const db = loadDatabase();
            const extracted = extractStickerData(quotedSticker);
            if (!extracted || (!extracted.fileSha256 && !extracted.directPath)) {
                return await sock.sendMessage(from, { text: '❌ Metadata stiker tidak lengkap atau tidak valid untuk disimpan.' }, { quoted: msg });
            }

            const existing = db.stickers.find(s => 
                (s.data && s.data.fileSha256 && s.data.fileSha256 === extracted.fileSha256) ||
                (s.data && s.data.directPath && s.data.directPath === extracted.directPath)
            );

            let targetId = 1;
            let resMsg = '';
            if (existing) {
                existing.data = extracted; // Perbarui metadata
                db.activeId = existing.id;
                targetId = existing.id;
                saveDatabase(db);

                resMsg = `ℹ️ *Stiker Sudah Terdaftar*\n\n` +
                         `Stiker ini sudah ada di daftar sebagai *Stiker #${existing.id}*.\n` +
                         `Status saat ini telah diubah menjadi *Stiker Reaksi Aktif*!\n\n` +
                         `_Mulai sekarang perintah ${p}rs dan reaksi emoji 🌙 akan menggunakan stiker ini._`;
            } else {
                const nextId = db.stickers.length > 0 ? Math.max(...db.stickers.map(s => s.id)) + 1 : 1;
                db.stickers.push({
                    id: nextId,
                    name: `Stiker #${nextId}`,
                    addedAt: Date.now(),
                    addedBy: msg.key?.participant || msg.key?.remoteJid || from,
                    data: extracted
                });
                db.activeId = nextId;
                targetId = nextId;
                saveDatabase(db);

                resMsg = `✅ *Berhasil Menyimpan Stiker & Dijadikan Aktif*\n\n` +
                         `• Nomor Daftar: *Stiker #${nextId}*\n` +
                         `• Status: *Aktif untuk reaksi (${p}rs & 🌙)*\n` +
                         `• Format: ${extracted.isAnimated ? 'Animated' : 'Static'} (${extracted.mimetype})\n\n` +
                         `_Mulai sekarang semua reaksi ${p}rs dan emoji 🌙 akan menggunakan stiker ini!_\n` +
                         `_Gunakan ${p}rs -set <nomor> untuk mengganti stiker aktif._`;
            }

            await sock.sendMessage(from, { text: resMsg }, { quoted: msg });
            // Reaksi balik ke pesan user sebagai konfirmasi
            await sendStickerReaction(sock, from, msg.key, prepareStickerForSending(extracted)).catch(() => {});
            return;
        }

        // 4. ADD STICKER ONLY (.rs -add reply stiker) -> MASUKKAN KE DAFTAR SAJA (TIDAK MENGUBAH STIKER AKTIF)
        if (isAdd) {
            if (!quotedSticker) {
                return await sock.sendMessage(from, {
                    text: `*Cara Menambahkan Stiker ke Daftar:*\n\n` +
                          `• Balas (reply) sebuah stiker lalu ketik *${p}rs -add*\n\n` +
                          `_Stiker akan masuk ke daftar tanpa mengubah stiker aktif saat ini._\n` +
                          `_Jika ingin langsung menjadikannya stiker aktif, gunakan *${p}rs -set -a*._\n` +
                          `_Ketik *${p}rs -list* untuk melihat daftar stiker terdaftar._`
                }, { quoted: msg });
            }

            const db = loadDatabase();
            const extracted = extractStickerData(quotedSticker);
            if (!extracted || (!extracted.fileSha256 && !extracted.directPath)) {
                return await sock.sendMessage(from, { text: '❌ Metadata stiker tidak lengkap atau tidak valid untuk disimpan.' }, { quoted: msg });
            }

            const existing = db.stickers.find(s => 
                (s.data && s.data.fileSha256 && s.data.fileSha256 === extracted.fileSha256) ||
                (s.data && s.data.directPath && s.data.directPath === extracted.directPath)
            );

            if (existing) {
                return await sock.sendMessage(from, {
                    text: `ℹ️ *Stiker Sudah Ada di Daftar*\n\n` +
                          `Stiker ini sudah terdaftar sebagai *Stiker #${existing.id}*.\n` +
                          `Stiker reaksi aktif saat ini tetap: *Stiker #${db.activeId}*.\n\n` +
                          `_Ketik *${p}rs -set ${existing.id}* jika ingin mengaktifkannya._`
                }, { quoted: msg });
            }

            // Tambahkan sebagai stiker baru TANPA mengubah db.activeId
            const nextId = db.stickers.length > 0 ? Math.max(...db.stickers.map(s => s.id)) + 1 : 1;
            db.stickers.push({
                id: nextId,
                name: `Stiker #${nextId}`,
                addedAt: Date.now(),
                addedBy: msg.key?.participant || msg.key?.remoteJid || from,
                data: extracted
            });
            saveDatabase(db);

            await sock.sendMessage(from, {
                text: `✅ *Stiker Berhasil Ditambahkan ke Daftar*\n\n` +
                      `• Nomor Daftar: *Stiker #${nextId}*\n` +
                      `• Format: ${extracted.isAnimated ? 'Animated' : 'Static'} (${extracted.mimetype})\n` +
                      `• Stiker Aktif Saat Ini: *Stiker #${db.activeId}*\n\n` +
                      `_Ketik *${p}rs -set ${nextId}* untuk menjadikan stiker ini sebagai stiker reaksi aktif._`
            }, { quoted: msg });
            return;
        }

        // 5. SET ACTIVE STICKER (.rs -set <nomor>)
        if (hasSet) {
            const db = loadDatabase();

            if (numCandidate !== null) {
                const target = db.stickers.find(s => s.id === numCandidate);
                if (!target) {
                    return await sock.sendMessage(from, {
                        text: `❌ *Stiker Tidak Ditemukan*\n\n` +
                              `Stiker #${numCandidate} tidak ada di dalam daftar.\n` +
                              `Ketik *${p}rs -list* untuk melihat daftar stiker yang tersedia (Total: ${db.stickers.length}).`
                    }, { quoted: msg });
                }

                db.activeId = numCandidate;
                saveDatabase(db);

                await sock.sendMessage(from, {
                    text: `✅ *Stiker Reaksi Aktif Diubah*\n\n` +
                          `Stiker utama untuk reaksi sekarang adalah *Stiker #${numCandidate}*.\n` +
                          `Semua perintah ${p}rs dan reaksi emoji 🌙 akan menggunakan stiker ini.`
                }, { quoted: msg });

                // Reaksi balik dengan stiker yang baru diaktifkan sebagai konfirmasi
                await sendStickerReaction(sock, from, msg.key, prepareStickerForSending(target.data)).catch(() => {});
                return;
            }

            // Jika dipanggil tanpa nomor
            return await sock.sendMessage(from, {
                text: `*Cara Mengubah Stiker Aktif:*\n\n` +
                      `• Ketik *${p}rs -set <nomor>* (contoh: *${p}rs -set 1*) untuk mengganti stiker reaksi aktif.\n` +
                      `• Balas stiker dengan *${p}rs -set -a* untuk menambah & langsung mengaktifkannya.\n` +
                      `• Balas stiker dengan *${p}rs -add* untuk menambah ke daftar saja.\n\n` +
                      `_Ketik *${p}rs -list* untuk melihat seluruh stiker terdaftar._`
            }, { quoted: msg });
        }

        // 6. DELETE STICKER (.rs -del <nomor>)
        const isDel = argList.some(a => ['-del', '--del', '-delete', 'del', 'delete'].includes(String(a).toLowerCase()));
        if (isDel) {
            const db = loadDatabase();
            const delArgIdx = argList.findIndex(a => ['-del', '--del', '-delete', 'del', 'delete'].includes(String(a).toLowerCase()));
            let delId = null;
            if (delArgIdx !== -1 && argList[delArgIdx + 1] && /^\d+$/.test(argList[delArgIdx + 1])) {
                delId = parseInt(argList[delArgIdx + 1], 10);
            } else if (numCandidate !== null) {
                delId = numCandidate;
            }

            if (delId === null) {
                return await sock.sendMessage(from, {
                    text: `*Gunakan:* *${p}rs -del <nomor>*\n_Contoh: ${p}rs -del 2_`
                }, { quoted: msg });
            }

            if (db.stickers.length <= 1) {
                return await sock.sendMessage(from, {
                    text: '❌ Tidak dapat menghapus satu-satunya stiker yang tersisa di database.'
                }, { quoted: msg });
            }

            const idx = db.stickers.findIndex(s => s.id === delId);
            if (idx === -1) {
                return await sock.sendMessage(from, {
                    text: `❌ Stiker #${delId} tidak ditemukan dalam daftar.`
                }, { quoted: msg });
            }

            db.stickers.splice(idx, 1);
            if (db.activeId === delId) {
                db.activeId = db.stickers[0].id;
            }
            saveDatabase(db);

            await sock.sendMessage(from, {
                text: `✅ *Stiker #${delId} Berhasil Dihapus*\n\nStiker reaksi aktif sekarang beralih ke *Stiker #${db.activeId}*.`
            }, { quoted: msg });
            return;
        }

        // 7. NORMAL REACTION EXECUTION (.rs / .rs <jumlah>)
        let count = 1;
        if (numCandidate !== null) {
            count = Math.min(numCandidate, 20);
        }

        const stanzaId = contextInfo?.stanzaId;
        let targetKey = null;

        if (stanzaId) {
            // Target adalah pesan yang di-reply
            if (global.getMessageFromCacheAsync) {
                try {
                    const cached = await global.getMessageFromCacheAsync(stanzaId);
                    if (cached && cached.key) {
                        targetKey = cached.key;
                    }
                } catch (_) {}
            }
            if (!targetKey) {
                const botJidNormalized = sock.user?.id ? sock.user.id.split('@')[0].split(':')[0] : '';
                const senderNorm = contextInfo.participant ? contextInfo.participant.split('@')[0].split(':')[0] : '';
                const isFromMe = Boolean(senderNorm && botJidNormalized && senderNorm === botJidNormalized);
                targetKey = {
                    remoteJid: contextInfo.remoteJid || from,
                    id: stanzaId,
                    participant: contextInfo.participant,
                    fromMe: isFromMe
                };
            }
        } else {
            // Target adalah pesan pengguna sendiri yang mengetik .rs
            targetKey = msg.key;
        }

        // Tentukan stiker yang digunakan (selalu menggunakan stiker aktif dari database)
        const stickerToUse = getActiveSticker();

        try {
            for (let i = 0; i < count; i++) {
                await sendStickerReaction(sock, from, targetKey, stickerToUse);
                if (i < count - 1) {
                    await new Promise(r => setTimeout(r, 300));
                }
            }
        } catch (err) {
            console.error('[RS] Gagal mengirim reaksi stiker:', err);
            await sock.sendMessage(from, { text: '❌ Gagal mengirim reaksi stiker: ' + (err.message || err) }, { quoted: msg });
        }
    }
};

