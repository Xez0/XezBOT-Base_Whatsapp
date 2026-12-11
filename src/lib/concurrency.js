/**
 * Concurrency Manager
 * 
 * Mengontrol berapa banyak heavy task yang bisa berjalan bersamaan
 * untuk menghindari OOM crash dan mengurangi spam ke WhatsApp.
 * 
 * Pools:
 * - download: Max 1 concurrent (FIFO Queue: TikTok/YT/IG/FB/X)
 * - encode:   Max 3 concurrent (ffmpeg)
 * - ai:       Max 2 concurrent (API calls)
 * 
 * Per-user limit: Max 1 active heavy task (kecuali download yang masuk antrian)
 */

// ========================================
//  SEMAPHORE
// ========================================
class Semaphore {
    constructor(maxConcurrent, name = 'unnamed') {
        this.max = maxConcurrent;
        this.active = 0;
        this.queue = [];
        this.activeTasks = new Set();
        this.name = name;
    }

    /**
     * Acquire a slot. Returns an idempotent release function.
     * If all slots are busy, waits in queue.
     * Throws if queue is too long (overflow protection).
     */
    acquire(timeoutMs = 120000, meta = {}) {
        return new Promise((resolve, reject) => {
            // Overflow protection: max 50 items waiting
            if (this.queue.length >= 50) {
                reject(new Error(`[${this.name}] Queue overflow — terlalu banyak antrian`));
                return;
            }

            const senderNorm = typeof meta.sender === 'string' ? meta.sender.split(':')[0] : null;

            const tryAcquire = () => {
                if (this.active < this.max) {
                    this.active++;
                    let released = false;
                    const taskRecord = {
                        sender: meta.sender || null,
                        senderNorm,
                        from: meta.from || null,
                        startedAt: Date.now(),
                        release: null,
                    };
                    const release = () => {
                        if (released) return;
                        released = true;
                        this.activeTasks.delete(taskRecord);
                        this.active = Math.max(0, this.active - 1);
                        this._drainQueue();
                    };
                    taskRecord.release = release;
                    this.activeTasks.add(taskRecord);
                    resolve(release);
                    return true;
                }
                return false;
            };

            if (tryAcquire()) return;

            // Queue
            const entry = {
                sender: meta.sender || null,
                senderNorm,
                from: meta.from || null,
                onCancel: meta.onCancel || null,
                fn: () => tryAcquire() || null,
                reject,
                timer: null,
            };

            // Timeout
            entry.timer = setTimeout(() => {
                const idx = this.queue.indexOf(entry);
                if (idx >= 0) this.queue.splice(idx, 1);
                reject(new Error(`[${this.name}] Timeout menunggu slot — bot sedang sibuk`));
            }, timeoutMs);

            this.queue.push(entry);
        });
    }

    _drainQueue() {
        while (this.active < this.max && this.queue.length > 0) {
            const next = this.queue.shift();
            if (!next) continue;
            clearTimeout(next.timer);
            next.fn();
        }
    }

    cancelTasks(matchFn, onTaskFound, { onlyActive = false } = {}) {
        let cancelledCount = 0;

        // 1. Batalkan task yang masih mengantri di queue (kecuali onlyActive = true)
        if (!onlyActive) {
            for (let i = this.queue.length - 1; i >= 0; i--) {
                const entry = this.queue[i];
                if (matchFn(entry)) {
                    this.queue.splice(i, 1);
                    clearTimeout(entry.timer);
                    if (onTaskFound && entry.sender) onTaskFound(entry.sender);
                    try { if (entry.onCancel) entry.onCancel(); } catch (_) {}
                    try { entry.reject(new Error('Dibatalkan')); } catch (_) {}
                    cancelledCount++;
                }
            }
        }

        // 2. Lepaskan slot untuk task yang sedang aktif agar antrian berikutnya langsung jalan
        for (const task of Array.from(this.activeTasks)) {
            if (matchFn(task)) {
                if (onTaskFound && task.sender) onTaskFound(task.sender);
                try { task.release(); } catch (_) {}
                cancelledCount++;
            }
        }

        return cancelledCount;
    }

    getStatus() {
        return {
            name: this.name,
            active: this.active,
            max: this.max,
            queued: this.queue.length,
        };
    }
}

// ========================================
//  POOLS
// ========================================
const pools = {
    download: new Semaphore(16, 'download'), // Instabox cloud workers: 2 nodes x 8 concurrent jobs (8 GB RAM each)
    encode: new Semaphore(4, 'encode'),
    ai: new Semaphore(4, 'ai'),
};

// ========================================
//  PER-USER LIMITER
// ========================================
const userActiveTasks = new Map(); // sender -> count
const cancelEpoch = new Map(); // sender -> jumlah cancel (membatalkan task yang masih mengantri)
const { AsyncLocalStorage } = require('async_hooks');
const queueCtx = new AsyncLocalStorage(); // konteks {sock, from, msg} untuk notifikasi antrian

function canUserRun(sender) {
    const count = userActiveTasks.get(sender) || 0;
    return count < 1; // Max 1 heavy task per user
}

function userTaskStart(sender) {
    const count = userActiveTasks.get(sender) || 0;
    userActiveTasks.set(sender, count + 1);
}

function userTaskEnd(sender) {
    const count = userActiveTasks.get(sender) || 0;
    if (count <= 1) {
        userActiveTasks.delete(sender);
    } else {
        userActiveTasks.set(sender, count - 1);
    }
}

function getUserTaskCount(sender) {
    if (!sender) return 0;
    if (userActiveTasks.has(sender)) return userActiveTasks.get(sender) || 0;
    if (typeof sender === 'string') {
        const norm = sender.split(':')[0];
        if (userActiveTasks.has(norm)) return userActiveTasks.get(norm) || 0;
    }
    return 0;
}

function hasActiveOrQueuedTask(sender, from = null) {
    if (getUserTaskCount(sender) > 0) return true;
    const senderNorm = typeof sender === 'string' ? sender.split(':')[0] : null;
    for (const pool of Object.values(pools)) {
        for (const t of pool.activeTasks) {
            if ((sender && (t.sender === sender || t.senderNorm === senderNorm)) || (from && t.from === from)) {
                return true;
            }
        }
        for (const q of pool.queue) {
            if ((sender && (q.sender === sender || q.senderNorm === senderNorm)) || (from && q.from === from)) {
                return true;
            }
        }
    }
    return false;
}

/**
 * Force-clear semua task count dan lepaskan slot antrian untuk user (atau chat `from` jika di grup).
 * Digunakan oleh .cancel untuk membuka slot yang terkunci dan melanjutkan antrian berikutnya.
 */
function forceUserTaskClear(sender, from = null) {
    const markSenderCancelled = (targetSender) => {
        if (!targetSender) return;
        cancelEpoch.set(targetSender, (cancelEpoch.get(targetSender) || 0) + 1);
        userActiveTasks.delete(targetSender);
        if (global.cancelledUsers && typeof global.cancelledUsers.add === 'function') {
            global.cancelledUsers.add(targetSender);
        }
        if (typeof targetSender === 'string') {
            const norm = targetSender.split(':')[0];
            cancelEpoch.set(norm, (cancelEpoch.get(norm) || 0) + 1);
            userActiveTasks.delete(norm);
        }
    };

    markSenderCancelled(sender);

    const senderNorm = typeof sender === 'string' ? sender.split(':')[0] : null;
    let totalCancelled = 0;

    // 1. Batalkan task milik sender di semua pool
    for (const pool of Object.values(pools)) {
        totalCancelled += pool.cancelTasks(
            (item) => Boolean(sender && (item.sender === sender || (senderNorm && item.senderNorm === senderNorm))),
            markSenderCancelled
        );
    }

    // 2. Jika sender tidak punya task langsung tetapi di chat/grup `from` ada task yang sedang berjalan/nyangkut,
    //    batalkan HANYA task yang sedang aktif di `from` agar antrian berikutnya di grup langsung maju.
    if (totalCancelled === 0 && from) {
        for (const pool of Object.values(pools)) {
            totalCancelled += pool.cancelTasks(
                (item) => item.from === from,
                markSenderCancelled,
                { onlyActive: true }
            );
        }
    }

    return totalCancelled;
}

// ========================================
//  HIGH-LEVEL HELPERS
// ========================================

function isTaskAborted(sender, from) {
    if (sender && global.cancelledUsers?.has(sender)) return true;
    if (from && global.mutedGroups?.has(from)) return true;
    return false;
}

/**
 * Jalankan heavy task dengan concurrency control.
 * 
 * @param {string} poolName - 'download', 'encode', atau 'ai'
 * @param {string} sender - JID user yang meminta
 * @param {Function} fn - Async function yang akan dijalankan
 * @param {string} [from] - ID grup/chat (opsional, untuk mengecek mutedGroups)
 * @returns {Promise<any>}
 * @throws Error jika queue overflow atau timeout
 */
async function runWithLimit(poolName, sender, fn, from, opts = {}) {
    const pool = pools[poolName];
    if (!pool) throw new Error(`Pool "${poolName}" tidak ditemukan`);

    // Pool download memakai sistem antrian: permintaan berikutnya menunggu giliran, bukan ditolak.
    const queueable = poolName === 'download';

    if (!queueable && sender && !canUserRun(sender)) {
        throw new Error('Kamu masih punya task yang sedang berjalan. Tunggu sampai selesai atau ketik .cancel untuk membatalkan.');
    }

    const entryEpoch = sender ? (cancelEpoch.get(sender) || 0) : 0;

    if (sender) {
        // Jangan hapus flag cancel jika user masih punya task lain (berjalan/antri)
        if (global.cancelledUsers && getUserTaskCount(sender) === 0) {
            global.cancelledUsers.delete(sender);
        }
        userTaskStart(sender);
    }

    let queueNotice = null;
    const notify = opts.notify || queueCtx.getStore();
    const effectiveFrom = from || notify?.from || null;

    const cleanupQueueNotice = () => {
        if (queueNotice && notify?.sock && notify?.from) {
            queueNotice.then(m => {
                if (m?.key) notify.sock.sendMessage(notify.from, { delete: m.key }).catch(() => {});
            }).catch(() => {});
            queueNotice = null;
        }
    };

    try {
        const position = (queueable && pool.active >= pool.max) ? pool.queue.length + 1 : 0;
        if (position > 0 && notify?.sock && notify?.from) {
            queueNotice = notify.sock.sendMessage(
                notify.from,
                { text: formatQueueMessage(position) },
                notify.msg ? { quoted: notify.msg } : undefined
            ).catch(() => null);
        }

        const release = await pool.acquire(
            queueable ? 6 * 60 * 60 * 1000 : undefined,
            {
                sender,
                from: effectiveFrom,
                onCancel: cleanupQueueNotice,
            }
        );
        try {
            cleanupQueueNotice();
            if (sender && (cancelEpoch.get(sender) || 0) !== entryEpoch) throw new Error('Dibatalkan');
            if (isTaskAborted(sender, effectiveFrom)) throw new Error('Dibatalkan');
            return await fn();
        } finally {
            release();
        }
    } finally {
        cleanupQueueNotice();
        if (sender) userTaskEnd(sender);
    }
}

function formatQueueMessage(position) {
    return [
        '              *[ A N T R I A N ]*',
        '',
        `Posisi       : #${position}`,
        'Status       : Menunggu giliran (Semua Cloud Worker sedang memproses)',
        '',
        '_Proses dimulai otomatis begitu slot worker tersedia. Ketik .cancel untuk membatalkan._',
        '',
        '_*XezBOT*_'
    ].join('\n');
}

/**
 * Get status of all pools
 */
function getAllStatus() {
    return {
        download: pools.download.getStatus(),
        encode: pools.encode.getStatus(),
        ai: pools.ai.getStatus(),
        activeUsers: userActiveTasks.size,
    };
}

// Cleanup stale user entries every 10 minutes
const cleanupTimer = setInterval(() => {
    for (const [sender, count] of userActiveTasks) {
        if (count <= 0) userActiveTasks.delete(sender);
    }
}, 10 * 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

function getBotBusyMessage(errMessage = '', usedPrefix = '.') {
    const msg = String(errMessage || '');
    const isUserTask = msg.includes('task yang sedang berjalan');
    const isTimeout = msg.includes('Timeout') || msg.includes('menunggu slot');
    const isOverflow = msg.includes('overflow') || msg.includes('antrian');

    let status = 'Server Sedang Sibuk';
    let detail = 'Terlalu banyak permintaan antrean';
    let hint = 'Silakan tunggu sebentar lalu coba lagi.';

    if (isUserTask) {
        status = 'Task Sedang Berjalan';
        detail = 'Kamu masih memiliki unduhan yang sedang diproses';
        hint = `Tunggu sampai selesai atau ketik \`${usedPrefix}cancel\` untuk membatalkan.`;
    } else if (isTimeout) {
        status = 'Antrean Penuh';
        detail = 'Waktu tunggu slot antrean habis';
        hint = 'Server sedang sibuk, silakan coba beberapa saat lagi.';
    } else if (isOverflow) {
        status = 'Antrean Penuh';
        detail = 'Kapasitas antrean bot mencapai batas maksimum';
        hint = 'Silakan coba beberapa saat lagi.';
    }

    const lines = [
        '              *[ B O T   S I B U K ]*',
        '',
        `Status       : ${status}`,
        `Keterangan   : ${detail}`,
        '',
        `_${hint}_`,
        '',
        '_*XezBOT*_'
    ];
    return lines.join('\n');
}

module.exports = {
    pools,
    runWithLimit,
    canUserRun,
    getAllStatus,
    Semaphore,
    getUserTaskCount,
    hasActiveOrQueuedTask,
    forceUserTaskClear,
    isTaskAborted,
    userTaskStart,
    userTaskEnd,
    getBotBusyMessage,
    queueCtx,
};
