/**
 * .ces (Custom Ephemeral Setting)
 * 
 * Mengatur durasi pesan sementara (ephemeral) kustom pada grup maupun chat pribadi.
 * Menggunakan protokol w:g2 iq query (grup) & protocolMessage type 3 (private)
 * sesuai spesifikasi WhatsApp Protobuf.
 * 
 * Durasi yang didukung resmi WhatsApp:
 *   60 (1m), 300 (5m), 3600 (1h), 43200 (12h), 86400 (24h), 604800 (7d), 7776000 (90d), off (0)
 */

'use strict';

const SUPPORTED_GROUP_DURATIONS = [0, 60, 300, 3600, 43200, 86400, 604800, 7776000];

module.exports = {
    name: 'ces',
    aliases: ['customephemeral', 'ephemeralsetting'],
    description: 'Mengatur durasi pesan sementara kustom (Custom Ephemeral Setting)',
    ownerOnly: false,

    async execute({ sock, from, msg, text, args, usedPrefix, isOwner, sender, senderPhone, isGroup }) {
        const prefix = typeof usedPrefix === 'string' && usedPrefix ? usedPrefix : '.';

        // Parsing target JID dan argumen durasi
        let targetJid = from;
        let durArg = '';

        if (args && args.length > 0) {
            for (const arg of args) {
                const s = String(arg).trim();
                if (s.includes('@g.us') || s.includes('@s.whatsapp.net')) {
                    targetJid = s;
                } else if (/^\d{15,30}$/.test(s)) {
                    targetJid = `${s}@g.us`;
                } else {
                    durArg = durArg ? `${durArg} ${s}` : s;
                }
            }
        }

        const isTargetGroup = targetJid.endsWith('@g.us');

        // Bantuan / Menu Terminal
        const isHelp = !durArg || ['-h', '--help', 'help', '-?', '?'].includes(durArg.toLowerCase());

        if (isHelp) {
            const menuText = "```\n" +
                `$ .ces --help\n\n` +
                `[COMMAND]\n` +
                `  ces - Custom Ephemeral Setting (Pesan Sementara)\n\n` +
                `[USAGE]\n` +
                `  ${prefix}ces <durasi>\n` +
                `  ${prefix}ces <durasi> [jid_grup]\n` +
                `  ${prefix}ces off / 0 (matikan pesan sementara)\n\n` +
                `[SUPPORTED DURATIONS]\n` +
                `  60     / 1m    : 60 detik (1 menit)\n` +
                `  300    / 5m    : 300 detik (5 menit)\n` +
                `  3600   / 1h    : 1 jam\n` +
                `  43200  / 12h   : 12 jam\n` +
                `  86400  / 24h   : 24 jam (1 hari)\n` +
                `  604800 / 7d    : 7 hari\n` +
                `  7776000/ 90d   : 90 hari\n` +
                `  off    / 0     : Nonaktifkan pesan sementara\n\n` +
                `[DESCRIPTION]\n` +
                `  Mengatur timer pesan sementara kustom pada chat/grup.\n\n` +
                `[EXAMPLES]\n` +
                `  ${prefix}ces 60\n` +
                `  ${prefix}ces 5m\n` +
                `  ${prefix}ces 1h\n` +
                `  ${prefix}ces 24h\n` +
                `  ${prefix}ces off\n` +
                "```";

            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        // Helper parse durasi
        function parseEphemeralDuration(input) {
            if (!input) return null;
            const s = input.trim().toLowerCase();
            if (['off', '0', 'mati', 'disable', 'none', 'false', 'reset'].includes(s)) {
                return 0;
            }
            const match = s.match(/^(\d+(?:\.\d+)?)\s*(s|sec|detik|m|min|menit|h|hr|jam|d|hari|day|w|minggu|week|mo|bulan)?$/i);
            if (!match) return null;
            const val = parseFloat(match[1]);
            if (isNaN(val)) return null;
            const unit = (match[2] || 's').toLowerCase();

            if (unit.startsWith('mo') || unit.startsWith('bulan')) return Math.round(val * 30 * 86400);
            if (unit.startsWith('w') || unit.startsWith('minggu') || unit.startsWith('week')) return Math.round(val * 7 * 86400);
            if (unit.startsWith('d') || unit.startsWith('hari') || unit.startsWith('day')) return Math.round(val * 86400);
            if (unit.startsWith('h') || unit.startsWith('hr') || unit.startsWith('jam')) return Math.round(val * 3600);
            if (unit.startsWith('m') || unit.startsWith('min') || unit.startsWith('menit')) return Math.round(val * 60);
            return Math.round(val);
        }

        function formatDuration(sec) {
            if (!sec || sec === 0) return '0 (OFF)';
            if (sec === 60) return '60s (1 menit)';
            if (sec === 300) return '300s (5 menit)';
            if (sec === 3600) return '3600s (1 jam)';
            if (sec === 43200) return '43200s (12 jam)';
            if (sec === 86400) return '86400s (24 jam / 1 hari)';
            if (sec === 604800) return '604800s (7 hari)';
            if (sec === 7776000) return '7776000s (90 hari)';
            if (sec < 60) return `${sec} detik`;
            if (sec < 3600) return `${sec}s (${Math.round(sec / 60)} menit)`;
            if (sec < 86400) return `${sec}s (${Math.round(sec / 3600)} jam)`;
            return `${sec}s (${Math.round(sec / 86400)} hari)`;
        }

        // Resolusi nama chat
        let chatName = targetJid;
        if (isTargetGroup) {
            try {
                const meta = await sock.groupMetadata(targetJid).catch(() => null);
                if (meta?.subject) chatName = meta.subject;
            } catch (_) {}
        } else {
            chatName = 'Private Chat';
        }

        const duration = parseEphemeralDuration(durArg);

        if (duration === null) {
            return await sock.sendMessage(from, {
                text: "```\n" +
                      `$ .ces: error: format durasi '${durArg}' tidak valid\n` +
                      `> target : ${chatName}\n` +
                      `> jid    : ${targetJid}\n` +
                      `ketik '${prefix}ces' untuk panduan durasi yang didukung.\n` +
                      "```"
            }, { quoted: msg });
        }

        // Validasi durasi resmi WhatsApp untuk grup
        if (isTargetGroup && !SUPPORTED_GROUP_DURATIONS.includes(duration)) {
            return await sock.sendMessage(from, {
                text: "```\n" +
                      `$ .ces: error: durasi '${durArg}' tidak didukung oleh WhatsApp grup\n` +
                      `> target : ${chatName}\n` +
                      `> jid    : ${targetJid}\n` +
                      `> durasi : 60 (1m), 300 (5m), 3600 (1h), 43200 (12h), 86400 (24h), 604800 (7d), 7776000 (90d), off\n` +
                      "```"
            }, { quoted: msg });
        }

        // Security check: jika di grup, pastikan pengirim adalah admin grup atau owner
        if (isTargetGroup && !isOwner) {
            try {
                const groupMetadata = await sock.groupMetadata(targetJid);
                const senderNum = senderPhone || (sender || '').split('@')[0].split(':')[0];
                const participant = groupMetadata?.participants?.find(p => {
                    const pNum = p.id.split('@')[0].split(':')[0];
                    return p.id === sender || pNum === senderNum;
                });
                const isAdmin = participant?.admin === 'admin' || participant?.admin === 'superadmin';
                if (!isAdmin) {
                    return await sock.sendMessage(from, {
                        text: "```\n" +
                              `$ .ces: error: permission denied\n` +
                              `> target : ${chatName}\n` +
                              `> jid    : ${targetJid}\n` +
                              `> reason : hanya admin grup atau bot owner yang dapat mengubah setting pesan sementara.\n` +
                              "```"
                    }, { quoted: msg });
                }
            } catch (permErr) {
                console.log('[CES] Notice checking admin:', permErr.message);
            }
        }

        try {
            if (isTargetGroup) {
                // ── EKSEKUSI PADA GRUP WHATSAPP (Sesuai snippet kode user) ──
                if (duration > 0) {
                    await sock.query({
                        tag: 'iq',
                        attrs: {
                            type: 'set',
                            xmlns: 'w:g2',
                            to: targetJid
                        },
                        content: [
                            {
                                tag: 'ephemeral',
                                attrs: {
                                    expiration: duration.toString(),
                                    trigger: '1'
                                }
                            }
                        ]
                    });
                } else {
                    await sock.query({
                        tag: 'iq',
                        attrs: {
                            type: 'set',
                            xmlns: 'w:g2',
                            to: targetJid
                        },
                        content: [
                            {
                                tag: 'not_ephemeral',
                                attrs: {}
                            }
                        ]
                    });
                }

                // Sinkronisasi internal cache Baileys
                try {
                    if (sock.groupToggleEphemeral) {
                        await sock.groupToggleEphemeral(targetJid, duration);
                    }
                } catch (_) {}

            } else {
                // ── EKSEKUSI PADA PRIVATE CHAT ──
                await sock.relayMessage(
                    targetJid,
                    {
                        protocolMessage: {
                            type: 3, // EPHEMERAL_SETTING
                            ephemeralExpiration: duration,
                            afterReadDuration: duration
                        }
                    },
                    {}
                );
            }

            const responseText = "```\n" +
                `$ .ces: success\n` +
                `> target   : ${chatName}\n` +
                `> jid      : ${targetJid}\n` +
                `> type     : ${isTargetGroup ? 'GROUP CHAT' : 'PRIVATE CHAT'}\n` +
                `> duration : ${formatDuration(duration)}\n` +
                `> status   : ${duration > 0 ? 'ENABLED' : 'DISABLED'}\n` +
                "```";

            await sock.sendMessage(from, { text: responseText }, { quoted: msg });

        } catch (err) {
            console.error('[CES ERROR]', err);
            await sock.sendMessage(from, {
                text: "```\n" +
                      `$ .ces: error: gagal menerapkan setting ephemeral\n` +
                      `> target : ${chatName}\n` +
                      `> jid    : ${targetJid}\n` +
                      `> reason : ${err.message || err}\n` +
                      "```"
            }, { quoted: msg });
        }
    }
};

