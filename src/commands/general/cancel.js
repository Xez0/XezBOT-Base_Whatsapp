const { getUserTaskCount, hasActiveOrQueuedTask, forceUserTaskClear } = require('../../lib/concurrency');

module.exports = {
    name: 'cancel',
    description: 'Membatalkan seluruh proses yang sedang berjalan untuk nomor ini',
    async execute({ sock, msg, from, sender }) {
        // Pastikan cancelledUsers sudah terinisialisasi dengan custom object
        if (!global.cancelledUsers || !global.cancelledUsers.isCustom) {
            global.cancelledUsers = {
                isCustom: true,
                _set: new Set(),
                add(item) {
                    if (!item) return;
                    this._set.add(item);
                    if (typeof item === 'string') {
                        this._set.add(item.split(':')[0]);
                    }
                },
                has(item) {
                    if (!item) return false;
                    if (this._set.has(item)) return true;
                    if (typeof item === 'string') {
                        const norm = item.split(':')[0];
                        if (this._set.has(norm)) return true;
                    }
                    return false;
                },
                delete(item) {
                    if (!item) return;
                    this._set.delete(item);
                    if (typeof item === 'string') {
                        this._set.delete(item.split(':')[0]);
                    }
                },
                clear() {
                    this._set.clear();
                }
            };
        }

        // ── CEK APAKAH ADA PROSES YANG SEDANG BERJALAN ──
        const senderNormalized = typeof sender === 'string' ? sender.split(':')[0] : '';
        let hasRunningProcess = hasActiveOrQueuedTask(sender, from);

        // 2. Cek di global.activeProcesses (child processes: ffmpeg, yt-dlp, dll)
        if (!hasRunningProcess && global.activeProcesses) {
            for (const [key] of global.activeProcesses.entries()) {
                const keyNormalized = String(key).split(':')[0];
                if (key === sender || keyNormalized === senderNormalized || key === from) {
                    hasRunningProcess = true;
                    break;
                }
            }
        }

        // 3. Cek di global._sfSessions
        if (global._sfSessions && (global._sfSessions.has(sender) || global._sfSessions.has(from))) {
            const sess = global._sfSessions.get(from) || global._sfSessions.get(sender);
            if (sess && sess.token) global._sfSessions.delete(`token:${sess.token}`);
            global._sfSessions.delete(sender);
            global._sfSessions.delete(from);
            if (global._sfLastSession && (!sess || global._sfLastSession.token === sess.token)) {
                delete global._sfLastSession;
            }
            hasRunningProcess = true;
        }

        // ── JIKA TIDAK ADA PROSES, TAMPILKAN PESAN ──
        if (!hasRunningProcess) {
            await sock.sendMessage(from, { 
                text: '💤 *Tidak ada proses yang sedang berjalan.*\n\n_Kamu belum menjalankan command apapun saat ini._' 
            }, { quoted: msg });
            return;
        }

        // ── MULAI PEMBATALAN ──

        // 1. Tandai user sebagai dibatalkan (flag untuk checkpoint di semua command)
        global.cancelledUsers.add(sender);

        // 2. Kill semua child processes milik user atau chat (ffmpeg, yt-dlp, etc.)
        if (global.activeProcesses) {
            for (const [key, cp] of global.activeProcesses.entries()) {
                const keyNormalized = String(key).split(':')[0];
                if (key === sender || keyNormalized === senderNormalized || key === from) {
                    try {
                        cp.kill('SIGKILL');
                    } catch (e) { /* process sudah mati */ }
                    global.activeProcesses.delete(key);
                }
            }
        }

        // 3. Force-clear userActiveTasks & lepaskan slot antrian di concurrency manager agar antrian berikutnya langsung jalan
        forceUserTaskClear(sender, from);

        // 4. Kirim konfirmasi pembatalan
        await sock.sendMessage(from, { 
            text: '🛑 *Seluruh proses berhasil dibatalkan!*' 
        }, { quoted: msg });

        // 5. Bersihkan flag cancel setelah 30 detik (atau otomatis saat user memulai task baru di runWithLimit)
        setTimeout(() => {
            if (global.cancelledUsers && getUserTaskCount(sender) === 0) {
                global.cancelledUsers.delete(sender);
            }
        }, 30000);
    }
};

