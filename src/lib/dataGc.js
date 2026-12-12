'use strict';

/**
 * Fase C3 (20 Sep 2026) — pembersih file cache CRM yang tidak punya pembersih.
 *
 * LATAR BELAKANG
 * Bot menulis file cache ke disk terus-menerus. Sebagian sudah punya pembersih:
 *   - `data/msgcache`   → dipotong di 1.000 file (`src/index.js:132`)
 *   - `data/rawstanza`  → dipotong di 500 file  (`src/index.js:264`)
 *   - `message_cache_v2` (SQLite) → retensi 7 hari (`src/lib/db.js`)
 * Yang TIDAK punya pembersih sama sekali:
 *   - `data/associations`        (cache Live Photo / album; terukur 839 file)
 *   - `data/compiled_crm`        (hasil `.crm`; terukur 129 file)
 *   - `src/data/compiled_crm`    (LEGACY — ditulis `byspr.js`; terukur 587 file)
 *
 * ATURAN UMUR — 7 HARI, sama dengan retensi database
 * Ketiga folder itu murni cache yang dikunci oleh id pesan:
 *   - `data/associations/<parentId>.json` dibaca `crm.js:866` saat cache memori & DB meleset
 *   - `data/compiled_crm/<id>.js` dibaca `runcrm.js` TIER 2 (fallback `$`)
 * Karena retensi DB sudah menghapus pesan >7 hari, file yang lebih tua dari 7 hari
 * sudah tidak bisa dirujuk lagi. Ambang 7 hari juga menjamin aktivitas owner hari ini
 * MUSTAHIL tersentuh.
 *
 * ⚠️ PELAJARAN LAMA YANG DIHORMATI
 * Dulu (`memory/2026-09-16.md:104`) sebuah skrip ad-hoc pernah membersihkan
 * `data/compiled_crm` TANPA kriteria umur dan ikut menghapus 4 file hasil `→` owner.
 * Karena itu modul ini:
 *   1. HANYA menghapus file yang mtime-nya lebih tua dari 7 hari;
 *   2. punya mode `dryRun` untuk melihat rencana penghapusan sebelum dijalankan;
 *   3. setiap kegagalan baca/stat → file DISIMPAN, tidak dihapus (fail-safe);
 *   4. memakai fs async supaya tidak memblokir event loop.
 */

const fs = require('fs');
const path = require('path');

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const GC_INTERVAL_MS = 6 * 60 * 60 * 1000;
const FIRST_DELAY_BOT1_MS = 10 * 60 * 1000;   // bot1 duluan
const FIRST_DELAY_BOT2_MS = 20 * 60 * 1000;   // bot2 menyusul (hindari tabrakan)

const ROOT = path.join(__dirname, '..', '..');

const TARGET_DIRS = [
    path.join(ROOT, 'data', 'associations'),
    path.join(ROOT, 'data', 'compiled_crm'),
    path.join(ROOT, 'src', 'data', 'compiled_crm'),
    path.join(ROOT, 'data', 'meta_thinking')
];

/**
 * Bersihkan satu folder.
 * @returns {Promise<null|{deleted:number,kept:number,freed:number,oldestKept:number}>}
 *          null = folder tidak ada / tidak bisa dibaca (dilewati)
 */
async function sweepDir(dir, cutoff, dryRun) {
    let names;
    try {
        names = await fs.promises.readdir(dir);
    } catch (_) {
        return null;
    }

    let deleted = 0;
    let kept = 0;
    let freed = 0;
    let oldestKept = 0;

    for (const name of names) {
        const full = path.join(dir, name);
        try {
            const st = await fs.promises.stat(full);
            if (!st.isFile()) {
                kept++;
                continue;
            }
            if (st.mtimeMs < cutoff) {
                if (dryRun) {
                    deleted++;
                    freed += st.size;
                    continue;
                }
                await fs.promises.unlink(full);
                deleted++;
                freed += st.size;
            } else {
                kept++;
                if (st.mtimeMs > oldestKept) oldestKept = st.mtimeMs;
            }
        } catch (_) {
            // Ragu-ragu (stat/unlink gagal) → JANGAN hapus.
            kept++;
        }
    }

    return { deleted, kept, freed, oldestKept };
}

/**
 * Jalankan pembersihan.
 * @param {string} reason label untuk log
 * @param {{dryRun?: boolean, cutoffMs?: number}} [opts]
 */
async function runGc(reason, opts = {}) {
    const dryRun = !!opts.dryRun;
    const cutoff = Number.isFinite(opts.cutoffMs) ? opts.cutoffMs : (Date.now() - SEVEN_DAYS_MS);

    // Pengaman: jangan pernah jalan dengan cutoff yang tidak masuk akal.
    if (!Number.isFinite(cutoff) || cutoff <= 0) return [];

    const results = [];
    for (const dir of TARGET_DIRS) {
        const r = await sweepDir(dir, cutoff, dryRun);
        if (!r) continue;
        const label = path.relative(ROOT, dir).replace(/\\/g, '/');
        results.push({ dir: label, ...r });
        if (r.deleted > 0) {
            console.log(
                `[GC]${dryRun ? ' (DRY-RUN)' : ''} Cache CRM ${label} >7 hari (${reason}): ` +
                `${r.deleted} file ${dryRun ? 'AKAN dihapus' : 'dihapus'} ` +
                `(${Math.round(r.freed / 1024)} KB), ${r.kept} disimpan.`
            );
        }
    }
    return results;
}

/** Mulai pembersih berkala. Dipanggil dari `src/lib/db.js` setelah `global.botNumber` terisi. */
function startDataGc() {
    const isBot2 = String(global.botNumber) === '2';
    const firstDelay = isBot2 ? FIRST_DELAY_BOT2_MS : FIRST_DELAY_BOT1_MS;

    setTimeout(() => {
        runGc('awal').catch(() => {});
        setInterval(() => { runGc('berkala').catch(() => {}); }, GC_INTERVAL_MS).unref?.();
    }, firstDelay).unref?.();
}

module.exports = { startDataGc, runGc, sweepDir, TARGET_DIRS, SEVEN_DAYS_MS };
