'use strict';

/**
 * label.js - XezBOT Label Badge & Animated Primitive (GenAILabelPrimitive)
 * Mengirim pesan badge/label resmi Meta AI WhatsApp (GenAILabelPrimitive)
 * Menggunakan arsitektur valid hasil reverse engineering Dalvik APK WhatsApp:
 * 
 * HASIL ANALISIS BYTECODE APK & PENYEBAB PESAN BLANK:
 * 1. GenAIHScrollLayoutViewModel mewajibkan `header` di GenAIUnifiedResponseSection (LX/6GI line 87).
 *    Jika header kosong/null, parser mengembalikan null dan seluruh section didrop!
 * 2. Hex Color Override (LX/5Sy) mencocokkan regex `^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$`.
 *    Wajib diawali '#' (contoh: #0A2540FF), jika tanpa '#' deserializer gagal!
 * 3. Fallback `submessages` dengan `messageType: 2` (AI_RICH_RESPONSE_TEXT) wajib disertakan
 *    agar pesan tidak pernah blank jika Litho adapter di perangkat klien belum terinisialisasi.
 * 4. Micro-poke edit (ProtocolMessage Type 14) wajib dibungkus di dalam botForwardedMessage,
 *    bukan di root level, agar dikenali WhatsApp client sebagai bot message update.
 * 5. Parameter `animateid` dipertahankan per sesi animasi dengan UUID konstan.
 */

const crypto = require('crypto');
const { generateMessageIDV2 } = require('@whiskeysockets/baileys');
const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'label',
    aliases: ['xezlabel', 'badgelabel', 'poppio', 'genailabel', 'labelanim', 'animlabel', 'poppioanim'],
    ownerOnly: true,
    description: 'Kirim badge label resmi Meta AI (GenAILabelPrimitive) statis atau animasi (-anim)',

    async execute({ sock, from, msg, args = [], command = '' }) {
        try {
            let fullArg = args.join(' ').trim();
            let isAnim = command.includes('anim') || fullArg.includes('-anim');
            if (isAnim) {
                fullArg = fullArg.replace('-anim', '').trim();
            }

            let variant = 'POSITIVE';
            let bgColor = '#0A2540FF'; // Biru gelap elegan (#RRGGBBAA)
            let fgColor = '#CCE5FFFF'; // Biru muda terang (#RRGGBBAA)
            let header = 'XezBOT';
            let layout = 'Single';

            // Ekstraksi flags
            if (fullArg.includes('-bg=')) {
                const match = fullArg.match(/-bg=(#?[A-Fa-f0-9]{6,8})/);
                if (match) {
                    bgColor = match[1].startsWith('#') ? match[1] : `#${match[1]}`;
                    fullArg = fullArg.replace(match[0], '').trim();
                }
            }
            if (fullArg.includes('-fg=')) {
                const match = fullArg.match(/-fg=(#?[A-Fa-f0-9]{6,8})/);
                if (match) {
                    fgColor = match[1].startsWith('#') ? match[1] : `#${match[1]}`;
                    fullArg = fullArg.replace(match[0], '').trim();
                }
            }
            if (fullArg.includes('-var=')) {
                const match = fullArg.match(/-var=([a-zA-Z_]+)/);
                if (match) {
                    variant = match[1].toUpperCase();
                    fullArg = fullArg.replace(match[0], '').trim();
                }
            }
            if (fullArg.includes('-header=')) {
                const match = fullArg.match(/-header=([^\s]+)/);
                if (match) {
                    header = match[1];
                    fullArg = fullArg.replace(match[0], '').trim();
                }
            }
            if (fullArg.includes('-hscroll')) {
                layout = 'HScroll';
                fullArg = fullArg.replace('-hscroll', '').trim();
            }
            if (fullArg.includes('-single')) {
                layout = 'Single';
                fullArg = fullArg.replace('-single', '').trim();
            }

            // Pastikan format warna valid diawali '#'
            if (bgColor && !bgColor.startsWith('#')) bgColor = `#${bgColor}`;
            if (fgColor && !fgColor.startsWith('#')) fgColor = `#${fgColor}`;

            const META_SIG = 'FMs/rwLtFApQw0RoBuyDCID8GORlWd0Y+XBK2o1rB0mKyTDRsPChkpFB/ajTYB28hPOGigCCuITJNA0KmnXfAw==';
            const META_C1 = 'MIICpzCCAk6gAwIBAgIUXiXBkuEC+IqpWj1mjO+lTczrgIQwCgYIKoZIzj0EAwIweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wHhcNMjYwODE1MTgzMTQ0WhcNMjcwMzAzMTgzMTU0WjAeMRwwGgYDVQQDDBNzdmM6d2EtYm90LW1zZy1sZWFmMCowBQYDK2VwAyEAUhf1aXWeYAta5f0TsRIWH53XgcvbGYZtg81I+TEqspmjggE8MIIBODALBgNVHQ8EBAMCB4AwHQYDVR0OBBYEFEKKGZm1zCinzSwAt/anvLzP4WX3MIG0BgNVHSMEgawwgamAFO81YRGUWbuc0xuufO+lFiYAOjGOoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFEZvL5Zv8AJ8duOmVC+Foy7F4yg7MFMGCysGAQQBgsAVAgIQBEQMQlVSSTptcmw6Ly9jZXJ0aWZpY2F0ZV9zZXJ2aWNlLndoYXRzYXBwX3NpbXBsZV9zaWduYWwvU2VyaWFsTnVtYmVyczAKBggqhkjOPQQDAgNHADBEAiAfNFMjzPqxjKgjkEkFl+A/vE+nVR/wW+wKcJbVhJu9dwIgHVDG5xL3YBA/6jMeXQUUt2tJih9SAYg4RgWp5oHm7LA=';
            const META_C2 = 'MIIDeDCCAx2gAwIBAgIURm8vlm/wAnx246ZUL4WjLsXjKDswCgYIKoZIzj0EAwIwdzEgMB4GA1UEAwwXTWV0YSBXQSBGZWF0dXJlIFJvb3QgQ0ExCzAJBgNVBAYTAlVTMRMwEQYDVQQIDApDYWxpZm9ybmlhMRMwEQYDVQQHDApNZW5sbyBQYXJrMRwwGgYDVQQKDBNNZXRhIFBsYXRmb3JtcyBJbmMuMB4XDTI1MDkwNDE4MDU0OVoXDTI3MDkwNDE4MDU0OVoweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAATs+c+UVhvMBZzu4AHndKKTZASPLp2vUt1g84aUpdOFqmqCs5KEJ8Sxhi8F9GX4P7rPLjfOwfFJRA6yrp+2cX0zo4IBgzCCAX8wHQYDVR0OBBYEFO81YRGUWbuc0xuufO+lFiYAOjGOMIG0BgNVHSMEgawwgamAFNO7KMTVSYUxkL6VS3LyWJw7m76zoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFALbuULsZlYXxk/Cz5I35uNJkpdAMA4GA1UdDwEB/wQEAwIBhjASBgNVHRMBAf8ECDAGAQH/AgEAMEUGA1UdHwQ+MDwwOqA4oDaGNGh0dHBzOi8vbWV0YS5wdWJsaWNrZXlpbmZyYS5jb20vYXJsL3doYXRzYXBwX2ZlYXR1cmUwIAYIKwYBBQUHAQEEFDASMBAGCCsGAQUFBzABhgROb25lMBoGCWCGSAGG+EIBDQQNFgtPbmNhbGw6IHBraTAKBggqhkjOPQQDAgNJADBGAiEAq7Ycf2W/cSA2Ni3L0sgYmPmlRxkPcMgOm+ZRgkiQsdwCIQD2XRUvySFSRYJSfyQW2m4ka8N9gJ8KRMD1KTwyXghXHQ==';

            // Helper pembuat payload pesan yang aman dari signature masking
            const buildPayload = (text, animId) => {
                const isSingle = layout === 'Single';
                const primitive = {
                    __typename: 'GenAILabelPrimitive',
                    variant: variant,
                    text: text,
                    background_color_override: bgColor,
                    text_color_override: fgColor,
                    animateid: animId
                };

                const viewModel = isSingle ? {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: primitive
                } : {
                    __typename: 'GenAIHScrollLayoutViewModel',
                    primitives: [primitive]
                };

                return {
                    messageContextInfo: {
                        deviceListMetadata: {},
                        deviceListMetadataVersion: 2,
                        messageSecret: Buffer.from('gtRamdIgxNx9KXk9vqU0BB3A6KypwkJuPmd2zpDX2h8=', 'base64'),
                        botMetadata: {
                            messageDisclaimerText: '',
                            richResponseSourcesMetadata: {
                                sources: []
                            },
                            verificationMetadata: {
                                proofs: [
                                    {
                                        version: 1,
                                        useCase: 1,
                                        signature: Buffer.from(META_SIG, 'base64'),
                                        certificateChain: [
                                            Buffer.from(META_C1, 'base64'),
                                            Buffer.from(META_C2, 'base64')
                                        ]
                                    }
                                ]
                            },
                            botResponseId: crypto.randomUUID()
                        }
                    },
                    botForwardedMessage: {
                        message: {
                            richResponseMessage: {
                                messageType: 1,
                                submessages: [
                                    {
                                        messageType: 2,
                                        messageText: text
                                    }
                                ],
                                unifiedResponse: {
                                    data: Buffer.from(JSON.stringify({
                                        response_id: crypto.randomUUID(),
                                        sections: [
                                            {
                                                __typename: 'GenAIUnifiedResponseSection',
                                                header: header || 'XezBOT',
                                                view_model: viewModel
                                            }
                                        ]
                                    })).toString('base64')
                                },
                                contextInfo: {
                                    forwardingScore: 2,
                                    isForwarded: true,
                                    forwardOrigin: 4,
                                    featureEligibilities: {
                                        canBeReshared: true
                                    }
                                }
                            }
                        }
                    }
                };
            };

            const animId = crypto.randomUUID();

            if (isAnim) {
                // Mode Animasi Frame Typewriter
                let frames = [];
                if (fullArg.includes('|')) {
                    // Frame manual dipisah tanda '|'
                    frames = fullArg.split('|').map(f => f.trim()).filter(Boolean);
                } else {
                    // Typewriter otomatis dari teks
                    const targetText = fullArg || '░▒▓█ XezBOT █▓▒░';
                    if (targetText.length <= 4) {
                        frames = [targetText];
                    } else {
                        const step = Math.max(1, Math.floor(targetText.length / 5));
                        for (let i = step; i < targetText.length; i += step) {
                            frames.push(targetText.slice(0, i));
                        }
                        frames.push(targetText);
                    }
                }

                if (frames.length === 0) {
                    frames = ['░▒▓█ X', '░▒▓█ Xez', '░▒▓█ XezB', '░▒▓█ XezBOT', '░▒▓█ XezBOT █▓▒░'];
                }

                const msgId = generateMessageIDV2(sock.user?.id);
                const sentKey = {
                    remoteJid: from,
                    fromMe: true,
                    id: msgId
                };

                // Kirim frame pertama
                const initialPayload = buildPayload(frames[0], animId);
                await sock.relayMessage(from, initialPayload, { messageId: msgId, canForward: true });

                // Auto-poke micro edit untuk bypass masking
                const editId = generateMessageIDV2(sock.user?.id);
                await sock.relayMessage(from, {
                    botForwardedMessage: {
                        message: {
                            protocolMessage: {
                                key: sentKey,
                                type: 14,
                                editedMessage: initialPayload
                            }
                        }
                    }
                }, { messageId: editId }).catch(() => {});

                // Jalankan transisi frame berikutnya di background asinkron
                (async () => {
                    for (let i = 1; i < frames.length; i++) {
                        await new Promise(resolve => setTimeout(resolve, 800));
                        await sock.relayMessage(from, {
                            botForwardedMessage: {
                                message: {
                                    protocolMessage: {
                                        key: sentKey,
                                        type: 14,
                                        editedMessage: buildPayload(frames[i], animId)
                                    }
                                }
                            }
                        }, {}).catch(() => {});
                    }
                })();

            } else {
                // Mode Statis Tunggal
                const text = fullArg || '░▒▓█ XezBOT █▓▒░';
                const msgId = generateMessageIDV2(sock.user?.id);
                const payload = buildPayload(text, animId);

                await sock.relayMessage(from, payload, { messageId: msgId, canForward: true });

                // Auto-poke edit (type: 14) untuk memastikan rendering instan
                const editId = generateMessageIDV2(sock.user?.id);
                await sock.relayMessage(from, {
                    botForwardedMessage: {
                        message: {
                            protocolMessage: {
                                key: { remoteJid: from, fromMe: true, id: msgId },
                                type: 14,
                                editedMessage: payload
                            }
                        }
                    }
                }, { messageId: editId }).catch(() => {});
            }

        } catch (err) {
            console.error('[LABEL-COMMAND] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim label: ${err.message}` }, { quoted: msg }).catch(() => {});
        }
    }
};

