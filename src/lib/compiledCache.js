'use strict';

/**
 * Fase C3 (20 Sep 2026) — batas ukuran `global.compiledCodeCache`.
 *
 * MASALAH
 * `global.compiledCodeCache` adalah Map di RAM yang dipakai `$` (runcrm) untuk mengambil
 * kode hasil compile. Ia HANYA pernah di-`set()` — di `crm.js` dan `byspr.js` — dan
 * TIDAK PERNAH ada `delete()`. Setiap `.crm` menambah 2–4 entri (id penuh + 8 karakter
 * terakhir), jadi Map tumbuh tanpa batas sampai proses bot di-restart. Nilainya adalah
 * string kode, dan untuk album bisa puluhan KB per entri.
 *
 * PEMBANDING: `global.messageCache` sudah dibatasi 1.000 entri di `src/index.js:216`.
 * Modul ini menerapkan pola yang sama untuk cache CRM.
 *
 * CARA KERJA
 * - `setCompiledCode(id, code)` — dipakai `crm.js` sebagai pengganti `.set()` langsung.
 *   Id yang sudah ada dihapus lalu dimasukkan ulang supaya menjadi "paling baru" (LRU).
 * - `enforceCap()` — membuang entri dari depan (paling lama) sampai kedua batas terpenuhi.
 *   SELALU menyisakan minimal 1 entri, jadi cache tidak pernah kosong total.
 * - `startGuard()` — timer ringan tiap 5 menit. Ini penting karena `byspr.js` masih
 *   memanggil `.set()` langsung (file itu sengaja TIDAK disentuh: versi lokal dan VPS
 *   berbeda 766 baris). Penjaga berkala tetap menegakkan batas untuk entri dari mana pun.
 *
 * FAIL-SAFE: semua fungsi menelan error dan tidak pernah melempar. Kalau terjadi apa pun
 * yang tidak terduga, cache dibiarkan apa adanya — `$` tetap bekerja lewat TIER 2 (disk)
 * dan seterusnya. Membuang entri TIDAK PERNAH merusak apa pun: entri yang hilang hanya
 * membuat `$` jatuh ke fallback disk.
 */

const MAX_ENTRIES = 1000;              // ±250 compile terakhir (1 compile ≈ 4 entri)
const MAX_CHARS = 20 * 1024 * 1024;    // 20 MB total teks
const GUARD_INTERVAL_MS = 5 * 60 * 1000;

function _len(v) {
    return typeof v === 'string' ? v.length : 0;
}

/** Hitung total karakter cache saat ini (selalu dihitung ulang — murah, ≤1.000 iterasi). */
function _totalChars(map) {
    let total = 0;
    for (const v of map.values()) total += _len(v);
    return total;
}

/**
 * Tegakkan batas entri & karakter. Buang dari depan (paling lama) sampai aman.
 * @returns {number} jumlah entri yang dibuang
 */
function enforceCap() {
    const map = global.compiledCodeCache;
    if (!map || typeof map.size !== 'number' || typeof map.keys !== 'function') return 0;

    let total = _totalChars(map);
    let evicted = 0;

    while ((map.size > MAX_ENTRIES || total > MAX_CHARS) && map.size > 1) {
        const firstKey = map.keys().next().value;
        if (firstKey === undefined) break;
        total -= _len(map.get(firstKey));
        map.delete(firstKey);
        evicted++;
    }
    return evicted;
}

/**
 * Simpan kode compiled dengan batas ukuran. Pengganti `global.compiledCodeCache.set(...)`.
 * @param {string} id  id pesan penuh atau 8 karakter terakhir
 * @param {string} code kode JavaScript hasil compile
 */
function setCompiledCode(id, code) {
    if (!id || typeof code !== 'string' || code.length === 0) return;
    if (!global.compiledCodeCache) global.compiledCodeCache = new Map();
    const map = global.compiledCodeCache;

    // Hapus dulu supaya id ini menjadi entri "paling baru" (perilaku LRU).
    if (map.has(id)) map.delete(id);
    map.set(id, code);

    enforceCap();
}

/** Ringkasan cache — dipakai untuk diagnosa lewat /direct-eval. */
function stats() {
    const map = global.compiledCodeCache;
    if (!map || typeof map.size !== 'number') {
        return { entries: 0, chars: 0, maxEntries: MAX_ENTRIES, maxChars: MAX_CHARS };
    }
    return {
        entries: map.size,
        chars: _totalChars(map),
        maxEntries: MAX_ENTRIES,
        maxChars: MAX_CHARS
    };
}

/**
 * Penjaga berkala. Menangkap entri yang ditulis langsung oleh `byspr.js`
 * (yang tidak lewat `setCompiledCode`).
 */
function startGuard() {
    const timer = setInterval(() => {
        try {
            const n = enforceCap();
            if (n > 0) {
                console.log(`[GC] compiledCodeCache: ${n} entri lama dibuang, sisa ${global.compiledCodeCache?.size ?? 0}.`);
            }
        } catch (_) {}
    }, GUARD_INTERVAL_MS);
    timer.unref?.();
    return timer;
}

module.exports = { setCompiledCode, enforceCap, stats, startGuard, MAX_ENTRIES, MAX_CHARS };
