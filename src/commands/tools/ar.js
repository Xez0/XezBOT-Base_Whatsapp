/**
 * .ar (After Read)
 * 
 * Mengirim pesan yang akan lenyap otomatis setelah dibaca (After Read Duration).
 * Mendukung format:
 *   .ar <pesan> | <durasi>
 *   .ar <durasi> | <pesan>
 *   Reply pesan + .ar <durasi>
 *   .ar <pesan> (default 5 detik)
 */

'use strict';

module.exports = {
    name: 'ar',
    aliases: ['afterread', 'after-read'],
    description: 'Mengirim pesan yang lenyap otomatis setelah dibaca (After Read)',
    ownerOnly: false,

    async execute({ sock, from, msg, text, args, usedPrefix }) {
        const prefix = typeof usedPrefix === 'string' && usedPrefix ? usedPrefix : '.';

        // Ambil isi teks setelah nama command
        const rawTokens = (text || '').trim().split(/\s+/);
        const cmdName = rawTokens.shift();
        const rawContent = rawTokens.join(' ').trim();

        // Cek quoted message jika ada
        const quotedCtx = msg?.message?.extendedTextMessage?.contextInfo;
        let quotedText = '';
        if (quotedCtx?.quotedMessage) {
            const qm = quotedCtx.quotedMessage;
            quotedText = qm.conversation ||
                         qm.extendedTextMessage?.text ||
                         qm.imageMessage?.caption ||
                         qm.videoMessage?.caption ||
                         qm.documentMessage?.caption ||
                         '';
        }

        // Cek bantuan (help)
        const isHelp = (!rawContent && !quotedText) || ['-h', '--help', 'help', '-?', '?'].includes(rawContent.toLowerCase());

        if (isHelp) {
            const menuText = "```\n" +
                `$ .ar --help\n\n` +
                `[COMMAND]\n` +
                `  ar - After Read (Pure Disappearing Message)\n\n` +
                `[USAGE]\n` +
                `  ${prefix}ar <pesan> | <durasi>\n` +
                `  ${prefix}ar <durasi> | <pesan>\n` +
                `  ${prefix}ar <durasi>          (reply pesan target)\n` +
                `  ${prefix}ar <pesan>           (default: 5 detik)\n\n` +
                `[DESCRIPTION]\n` +
                `  Kirim pesan rahasia yang otomatis lenyap murni\n` +
                `  setelah dibuka & dibaca oleh penerima pesan.\n` +
                `  Tanpa meninggalkan jejak 'Pesan ini dihapus'.\n\n` +
                `[DURATION]\n` +
                `  Detik : 5, 10, 30, 60 (atau 5s, 10s)\n` +
                `  Menit : 1m, 2m, 5m (dikonversi otomatis)\n` +
                `  Batas : Minimal 1 detik | Default 5 detik\n\n` +
                `[EXAMPLES]\n` +
                `  ${prefix}ar Rahasia negara | 5\n` +
                `  ${prefix}ar 10s | Password wifi: 123456\n` +
                `  ${prefix}ar 5                 (reply pesan target)\n` +
                `  ${prefix}ar Pesan rahasia\n` +
                "```";

            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            // Helper parsing durasi
            function parseDurationString(str) {
                if (!str) return null;
                const s = str.trim().toLowerCase();
                const match = s.match(/^(\d+(?:\.\d+)?)\s*(s|sec|detik|m|min|menit)?$/i);
                if (!match) return null;
                const val = parseFloat(match[1]);
                if (isNaN(val) || val <= 0) return null;
                const unit = (match[2] || 's').toLowerCase();
                if (unit.startsWith('m')) {
                    return Math.round(val * 60);
                }
                return Math.round(val);
            }

            let messageText = '';
            let duration = 5;

            if (rawContent && rawContent.includes('|')) {
                const parts = rawContent.split('|').map(p => p.trim());
                const firstDur = parseDurationString(parts[0]);
                const lastDur = parseDurationString(parts[parts.length - 1]);

                if (firstDur !== null && parts.length >= 2) {
                    duration = firstDur;
                    messageText = parts.slice(1).join('|').trim();
                } else if (lastDur !== null && parts.length >= 2) {
                    duration = lastDur;
                    messageText = parts.slice(0, -1).join('|').trim();
                } else {
                    messageText = rawContent;
                    duration = 5;
                }
            } else if (rawContent) {
                const durOnly = parseDurationString(rawContent);
                if (durOnly !== null && quotedText) {
                    duration = durOnly;
                    messageText = quotedText;
                } else {
                    const words = rawContent.trim().split(/\s+/);
                    if (words.length > 1) {
                        const lastWord = words[words.length - 1];
                        const lastDur = parseDurationString(lastWord);
                        if (lastDur !== null && /^\d+(?:s|sec|detik|m|min|menit)$/i.test(lastWord)) {
                            duration = lastDur;
                            messageText = words.slice(0, -1).join(' ').trim();
                        } else {
                            messageText = rawContent;
                            duration = 5;
                        }
                    } else {
                        messageText = rawContent;
                        duration = 5;
                    }
                }
            } else if (quotedText) {
                messageText = quotedText;
                duration = 5;
            }

            if (!messageText && quotedText) {
                messageText = quotedText;
            }

            if (!messageText) {
                await sock.sendMessage(from, {
                    text: "```\n" +
                          `$ .ar: error: pesan tidak boleh kosong\n` +
                          `ketik '${prefix}ar' untuk melihat panduan terminal.\n` +
                          "```"
                }, { quoted: msg });
                return;
            }

            // Pastikan durasi minimal 1 detik
            duration = Math.max(1, duration);

            // Deteksi mention @628xxx dalam teks jika ada
            const mentionedJid = [];
            const phoneMatches = messageText.match(/@(\d{9,16})/g);
            if (phoneMatches) {
                for (const pm of phoneMatches) {
                    const jid = pm.replace('@', '') + '@s.whatsapp.net';
                    if (!mentionedJid.includes(jid)) {
                        mentionedJid.push(jid);
                    }
                }
            }

            // Payload After Read sesuai WhatsApp Protobuf native
            const afterReadPayload = {
                extendedTextMessage: {
                    text: messageText,
                    previewType: 0,
                    contextInfo: {
                        expiration: 0,
                        ephemeralSettingTimestamp: Date.now(),
                        disappearingMode: {
                            initiator: 0,
                            trigger: 1
                        },
                        afterReadDuration: duration,
                        ...(mentionedJid.length > 0 ? { mentionedJid } : {})
                    },
                    inviteLinkGroupTypeV2: 0
                }
            };

            await sock.relayMessage(from, afterReadPayload, {});

        } catch (err) {
            console.error('[AR ERROR]', err);
            await sock.sendMessage(from, {
                text: "```\n" +
                      `$ .ar: fatal error\n` +
                      `> ${err.message || err}\n` +
                      "```"
            }, { quoted: msg });
        }
    }
};

