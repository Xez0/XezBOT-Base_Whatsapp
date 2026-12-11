'use strict';

const { AIRich } = require('../../lib/MessageBuilder');
const { generateMessageIDV2, proto } = require('@whiskeysockets/baileys');

module.exports = {
    name: 'thinking',
    aliases: ['progress', 'think'],
    ownerOnly: true,
    description: '.thinking <pesan> atau .thinking -demo (Meta AI Native Progress/Thinking Bubble)',
    async execute({ sock, from, msg, args }) {
        try {
            const rawInput = (args || []).join(' ').trim();
            // Hanya aktifkan mode demo jika argumen secara eksplisit bernilai '-demo'
            const isDemo = rawInput.toLowerCase() === '-demo';

            let thinkingTitle = 'XezBOT sedang berfikir...';
            if (!isDemo && rawInput) {
                thinkingTitle = rawInput;
            }

            const targetJid = from || msg.key?.remoteJid;

            // ==========================================
            // MODE DEMO (.thinking -demo) — EDIT IN-PLACE ANTI-CRASH
            // ==========================================
            // Riset struktur Meta AI (data/meta_thinking + scratch/wabundle):
            // - Streaming asli Meta AI pakai stanza <bot edit="first/inner/last"> yang
            //   HANYA diterima server dari JID @bot resmi (BOT-STANZA-TEST) — tertutup.
            // - GenAIBotProgressStatusPrimitive (bar spinner) TIDAK BISA di-edit
            //   (bug native ConversationRowBotProgress, 24 varian uji = CRASH Android).
            // - GenAIBotThinkingStatusPrimitive = animasi teks shimmer "thinking" asli
            //   Meta AI (bundle3.js:845), di-render sebagai baris teks shimmer — BUKAN
            //   ConversationRowBotProgress, sehingga aman di-edit ke teks.
            // - Pathway edit via AIRich dynamic (refreshResponseId tiap edit) = pathway demo6.
            if (isDemo) {
                const rich = new AIRich(sock); // dynamic: true (wajib untuk edit)
                rich.addThinking(thinkingTitle, { id: 'thinking_node', inProgress: true });

                // send() sudah otomatis melakukan micro-poke auto-unduh (bypassDownload)
                await rich.send(targetJid);

                // Delay berpikir 2.5 detik (animasi shimmer generating di layar)
                await new Promise(r => setTimeout(r, 2500));

                const fullDesc = `🌸 *Columbina Hyposelenia — Sang Damselette*\n\nColumbina adalah *Harbinger ke-3 Fatui* yang dikenal dengan julukan "Damselette". Berpenampilan anggun bak malaikat dengan gaun hitam-putih, pita rambut bermotif sayap kecil, dan mata yang selalu terpejam dengan penutup renda, ia memancarkan aura misterius dan sakral.\n\nMeskipun selalu bersenandung merdu dengan tutur kata lembut dan polos, Columbina menyimpan kekuatan Abyssal kuno yang luar biasa dahsyat. Kehadirannya membuat seisi Teyvat dan bahkan Harbinger lainnya sangat waspada. Ia adalah perwujudan dari keindahan yang mematikan, kesunyian sebelum badai besar melanda. ✨\n\n_Powered by XezBOT AI • Meta AI Mode_`;

                // Edit in-place: ganti node thinking dengan teks Columbina.
                // Transisi Thinking(shimmer text) -> MarkdownText = text-to-text edit
                // (WATCH-TEST: 100% anti-crash).
                rich.addText(fullDesc, { replace: 'thinking_node' });
                await rich.sendEdit();
                return;
            }

            // ==========================================
            // MODE BIASA (.thinking) — JANGAN DIUBAH
            // ==========================================
            // Gunakan addProgress (GenAIBotProgressStatusPrimitive), primitive resmi
            // Meta AI dengan spinner berputar & ikon SEARCH. Berputar selamanya tanpa edit.
            const rich = new AIRich(sock, { dynamic: false });
            rich.addProgress(thinkingTitle, {
                id: 'bot_progress',
                icon: 'SEARCH',
                inProgress: true,
            });

            // Build pesan — TANPA QUOTED sesuai instruksi mandat user!
            const builtMsg = await rich.build(targetJid);
            const msgId = generateMessageIDV2(sock.user?.id);
            builtMsg.key.id = msgId;

            // Relay initial thinking message
            await sock.relayMessage(targetJid, builtMsg.message, { messageId: msgId });

            // Micro-poke 150ms untuk auto-unduh (menghilangkan tombol unduh secara otomatis)
            await new Promise(r => setTimeout(r, 150));
            await sock.relayMessage(targetJid, {
                botForwardedMessage: {
                    message: {
                        protocolMessage: {
                            key: { remoteJid: targetJid, fromMe: true, id: msgId },
                            type: proto.Message.ProtocolMessage.Type.MESSAGE_EDIT,
                            timestampMs: Date.now(),
                            editedMessage: builtMsg.message
                        }
                    }
                }
            }, {}).catch(() => {});

        } catch (err) {
            console.error('[THINKING] Error:', err);
            await sock.sendMessage(from, { text: `❌ thinking gagal: ${err.message}` }, { quoted: msg }).catch(() => {});
        }
    }
};

