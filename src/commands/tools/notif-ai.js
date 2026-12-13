'use strict';

const { generateMessageIDV2 } = require('@whiskeysockets/baileys');

module.exports = {
    name: 'notif-ai',
    aliases: ['notifai'],
    description: 'Kirim notifikasi sistem AI Transparency / Break Reminder di tengah chat (Zero Bubble)',
    ownerOnly: true,

    async execute({ sock, from, msg, text, args, usedPrefix, isOwner }) {
        if (!isOwner) return;

        const prefix = typeof usedPrefix === 'string' && usedPrefix ? usedPrefix : '.';

        // Menu penjelasan jika tanpa argumen atau -h / --help
        if (!args || args.length === 0 || ['-h', '--help', 'help'].includes(String(args[0]).toLowerCase())) {
            const menuText = "```\n" +
                `$ ${prefix}notif-ai\n\n` +
                `[COMMAND]\n` +
                `  notif-ai - AI Transparency / Break Reminder Pill\n\n` +
                `[USAGE]\n` +
                `  ${prefix}notif-ai <jumlah>\n` +
                `  ${prefix}notif-ai <jumlah> <delay_ms>\n` +
                `  ${prefix}notif-ai <jumlah> <preset_kecepatan>\n` +
                `  ${prefix}notif-ai <jumlah> [delay] [jid_grup]\n\n` +
                `[SPEED PRESETS]\n` +
                `  turbo   : 0ms (instan burst)\n` +
                `  fast    : 30ms\n` +
                `  normal  : 100ms (default)\n` +
                `  slow    : 300ms\n\n` +
                `[EXAMPLES]\n` +
                `  ${prefix}notif-ai 5\n` +
                `  ${prefix}notif-ai 10 turbo\n` +
                `  ${prefix}notif-ai 20 fast\n` +
                `  ${prefix}notif-ai 30 turbo 120363...@g.us\n` +
                "```";
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            // Pastikan tidak ada status mengetik
            sock.sendPresenceUpdate('paused', from).catch(() => {});

            let amount = 0;
            let delayMs = 100; // default 100ms
            let targetJid = from;

            for (const arg of args) {
                const s = String(arg).trim();
                const sLower = s.toLowerCase();

                if (s.endsWith('@g.us') || s.endsWith('@s.whatsapp.net')) {
                    targetJid = s;
                } else if (sLower === 'turbo') {
                    delayMs = 0;
                } else if (sLower === 'fast') {
                    delayMs = 30;
                } else if (sLower === 'normal') {
                    delayMs = 100;
                } else if (sLower === 'slow') {
                    delayMs = 300;
                } else if (/^\d+ms$/i.test(s)) {
                    delayMs = Math.max(0, parseInt(s));
                } else if (/^\d+s$/i.test(s)) {
                    delayMs = Math.max(0, parseInt(s) * 1000);
                } else if (!isNaN(s) && parseInt(s) >= 0) {
                    const n = parseInt(s);
                    if (amount === 0) {
                        amount = Math.min(n, 100);
                    } else {
                        delayMs = n;
                    }
                }
            }

            if (amount === 0) {
                amount = 1;
            }

            const disclaimer = "Sekadar mengingatkan bahwa Anda mengobrol dengan AI, bukan orang yang sebenarnya. Sudah 3 jam, waktunya istirahat? Pelajari selengkapnya";
            const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

            // Pipelined non-blocking dispatch
            for (let i = 0; i < amount; i++) {
                const uniqueMsgId = (sock.generateMessageIDV2 && typeof sock.generateMessageIDV2 === 'function')
                    ? sock.generateMessageIDV2(targetJid)
                    : (generateMessageIDV2 ? generateMessageIDV2() : "AI-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6));

                const uniqueHcaId = "hca_" + Date.now() + "_" + i + "_" + Math.random().toString(36).slice(2, 6);
                const dummyId = "DUMMY_" + Date.now() + "_" + i + "_" + Math.random().toString(36).slice(2, 6);

                const content = {
                    messageContextInfo: {
                        deviceListMetadata: {},
                        deviceListMetadataVersion: 2,
                        botMetadata: {
                            messageDisclaimerText: disclaimer,
                            sessionTransparencyMetadata: {
                                disclaimerText: disclaimer,
                                hcaId: uniqueHcaId,
                                sessionTransparencyType: 1
                            }
                        }
                    },
                    reactionMessage: {
                        key: {
                            remoteJid: targetJid,
                            fromMe: false,
                            id: dummyId
                        },
                        text: ''
                    }
                };

                // Fire-and-forget dengan skipAntiCrm agar tidak terhambat middleware / blocking roundtrip
                sock.relayMessage(targetJid, content, {
                    messageId: uniqueMsgId,
                    skipAntiCrm: true
                }).catch(err => {
                    console.error('[NOTIF-AI] Relay error:', err.message);
                });

                if (delayMs > 0 && amount > 1 && i < amount - 1) {
                    await delay(delayMs);
                }
            }

            // Hentikan typing presence secara instan
            sock.sendPresenceUpdate('paused', targetJid).catch(() => {});

        } catch (error) {
            console.error('[NOTIF-AI] Error:', error);
            try {
                const errMsg = "```\n" +
                    `$ .notif-ai: error\n` +
                    `> reason : ${error.message || error}\n` +
                    "```";
                await sock.sendMessage(from, { text: errMsg }, { quoted: msg });
            } catch (_) {}
        }
    }
};

