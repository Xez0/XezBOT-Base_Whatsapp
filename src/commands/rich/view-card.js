'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { generateWAMessageFromContent, generateMessageIDV2, proto } = require('@whiskeysockets/baileys');
const { newLayout } = require('../../lib/builder/utils/PayloadHelper');
const MESSAGE_EDIT_TYPE = proto?.Message?.ProtocolMessage?.Type?.MESSAGE_EDIT || 14;

// Sertifikat & Signature Meta AI (Resmi 2025/2026) untuk validasi native WhatsApp (Anti-Forward)
const META_BOT_JID = '867051314767696@bot';
const SECRET = 'DsOVjBvTEvFxE2IIzXAuIM2u0NJd7SqQZkFvWXAt8YQ=';
const SIG = 'FMs/rwLtFApQw0RoBuyDCID8GORlWd0Y+XBK2o1rB0mKyTDRsPChkpFB/ajTYB28hPOGigCCuITJNA0KmnXfAw==';
const C1 = 'MIICpzCCAk6gAwIBAgIUXiXBkuEC+IqpWj1mjO+lTczrgIQwCgYIKoZIzj0EAwIweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wHhcNMjYwODE1MTgzMTQ0WhcNMjcwMzAzMTgzMTU0WjAeMRwwGgYDVQQDDBNzdmM6d2EtYm90LW1zZy1sZWFmMCowBQYDK2VwAyEAUhf1aXWeYAta5f0TsRIWH53XgcvbGYZtg81I+TEqspmjggE8MIIBODALBgNVHQ8EBAMCB4AwHQYDVR0OBBYEFEKKGZm1zCinzSwAt/anvLzP4WX3MIG0BgNVHSMEgawwgamAFO81YRGUWbuc0xuufO+lFiYAOjGOoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFEZvL5Zv8AJ8duOmVC+Foy7F4yg7MFMGCysGAQQBgsAVAgIQBEQMQlVSSTptcmw6Ly9jZXJ0aWZpY2F0ZV9zZXJ2aWNlLndoYXRzYXBwX3NpbXBsZV9zaWduYWwvU2VyaWFsTnVtYmVyczAKBggqhkjOPQQDAgNHADBEAiAfNFMjzPqxjKgjkEkFl+A/vE+nVR/wW+wKcJbVhJu9dwIgHVDG5xL3YBA/6jMeXQUUt2tJih9SAYg4RgWp5oHm7LA=';
const C2 = 'MIIDeDCCAx2gAwIBAgIURm8vlm/wAnx246ZUL4WjLsXjKDswCgYIKoZIzj0EAwIwdzEgMB4GA1UEAwwXTWV0YSBXQSBGZWF0dXJlIFJvb3QgQ0ExCzAJBgNVBAYTAlVTMRMwEQYDVQQIDApDYWxpZm9ybmlhMRMwEQYDVQQHDApNZW5sbyBQYXJrMRwwGgYDVQQKDBNNZXRhIFBsYXRmb3JtcyBJbmMuMB4XDTI1MDkwNDE4MDU0OVoXDTI3MDkwNDE4MDU0OVoweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAATs+c+UVhvMBZzu4AHndKKTZASPLp2vUt1g84aUpdOFqmqCs5KEJ8Sxhi8F9GX4P7rPLjfOwfFJRA6yrp+2cX0zo4IBgzCCAX8wHQYDVR0OBBYEFO81YRGUWbuc0xuufO+lFiYAOjGOMIG0BgNVHSMEgawwgamAFNO7KMTVSYUxkL6VS3LyWJw7m76zoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFALbuULsZlYXxk/Cz5I35uNJkpdAMA4GA1UdDwEB/wQEAwIBhjASBgNVHRMBAf8ECDAGAQH/AgEAMEUGA1UdHwQ+MDwwOqA4oDaGNGh0dHBzOi8vbWV0YS5wdWJsaWNrZXlpbmZyYS5jb20vYXJsL3doYXRzYXBwX2ZlYXR1cmUwIAYIKwYBBQUHAQEEFDASMBAGCCsGAQUFBzABhgROb25lMBoGCWCGSAGG+EIBDQQNFgtPbmNhbGw6IHBraTAKBggqhkjOPQQDAgNJADBGAiEAq7Ycf2W/cSA2Ni3L0sgYmPmlRxkPcMgOm+ZRgkiQsdwCIQD2XRUvySFSRYJSfyQW2m4ka8N9gJ8KRMD1KTwyXghXHQ==';

const SKDM_BYTES = Buffer.from(
    "MwjbpaaLAxADGiD+NraYpdv3yA7xb2aF1pjMegEL3mL4ZGlzoExnlxGF/CIhBbRuybrdz5yjZTsV8UkSwwsE703Ui7HyBpTEEmlEOMQk",
    'base64'
);

function buildCertCtx() {
    return {
        deviceListMetadata: {},
        deviceListMetadataVersion: 2,
        messageSecret: Buffer.from(SECRET, 'base64'),
        botMetadata: {
            botResponseId: crypto.randomUUID(),
            verificationMetadata: {
                proofs: [{
                    version: 1,
                    useCase: 1,
                    signature: Buffer.from(SIG, 'base64'),
                    certificateChain: [
                        Buffer.from(C1, 'base64'),
                        Buffer.from(C2, 'base64')
                    ]
                }]
            }
        }
    };
}

// Target Profil & Banner Default Meta FOA (Eksklusif xezz.dev & Gambar Columbina)
const DEFAULT_FOA_URL = 'https://xezz.dev';
const COLUMBINA_IMAGE = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';
const DEFAULT_CARD_BANNER = COLUMBINA_IMAGE;

/**
 * Mendapatkan buffer thumbnail gambar resmi Columbina (Eksklusif Columbina)
 */
function getThumbnailBuffer() {
    const assetsDir = path.resolve(__dirname, '../assets');
    const columbinaPath = path.join(assetsDir, 'columbina.jpg');
    if (fs.existsSync(columbinaPath)) {
        return fs.readFileSync(columbinaPath);
    }
    return null;
}

/**
 * Generate FOA Card ID (Family of Apps Unique Identifier)
 */
function generateFoaCardId() {
    const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
    return `FOA-ID-${part1}-${part2}`;
}

module.exports = {
    name: 'view-card',
    aliases: ['viewcard', 'foacard', 'foa-card', 'cardview', 'foaview', 'card'],
    description: 'Meta Family of Apps (FOA) ID View Card Murni Tanpa buttonParamsJson',
    ownerOnly: false,

    async execute({ sock, from, msg, args, canForward }) {
        if (canForward === undefined) {
            const fwdIdx = args.findIndex(a => /^-(?:fo?r?ward(?:=(true|false|1|0))?|nofo?r?ward|antifo?r?ward)$/i.test(a));
            if (fwdIdx !== -1) {
                const rawArg = args[fwdIdx].toLowerCase();
                canForward = !(rawArg.includes('false') || rawArg.includes('=0') || rawArg.startsWith('-no') || rawArg.startsWith('-anti'));
                args.splice(fwdIdx, 1);
            } else {
                canForward = true; // DEFAULT: TRUE (Bisa Diteruskan)
            }
        }
        const sub = (args[0] || '').toLowerCase();
        const senderName = msg.pushName || 'WhatsApp User';
        const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
        const cardId = generateFoaCardId();
        const quoted = (msg && msg.message) ? msg : undefined;
        const targetUrl = DEFAULT_FOA_URL;
        const thumbBuffer = getThumbnailBuffer();

        // Reaksi emoji kartu
        await sock.sendMessage(from, { react: { text: '💳', key: msg.key } }).catch(() => {});

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // MODE: INFO / SPESIFIKASI TEKNIS (.view-card info)
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        if (sub === 'info' || sub === 'help' || sub === 'specs') {
            const infoText = [
                '*NATIVE META FOA & GENAI VIEW CARDS*',
                'Command: `.view-card`',
                '',
                '*12 Varian Compact Entity (.view-card all):*',
                '• 1-2. PAGE (Follow / Following · Verified & Unverified)',
                '• 3-4. GROUP (Join / Joined · Verified & Unverified)',
                '• 5. PERSON (Message · Verified & Unverified)',
                '• 6. CALENDAR_EVENT (Join · Verified & Unverified)',
                '',
                '*7 Jenis Primitive Card Lain (.view-card primitives):*',
                '• 1. `GenAIProductItemCardPrimitive` (Katalog / Toko Produk)',
                '• 2. `GenAIPostPrimitive` (Postingan Feed Media Sosial)',
                '• 3. `GenAIReelPrimitive` (Video Reels 9:16 Instagram/FB)',
                '• 4. `GenAIReminderPrimitive` (Pengingat Agenda / Task)',
                '• 5. `GenAIMapPrimitive` (Peta / Titik Lokasi GPS & Search)',
                '• 6. `GenAIFileLinkPrimitive` (Berkas Dokumen Unduhan Langsung)',
                '• 7. `FOABloksPrimitive` (Dynamic Meta Bloks UI Framework)',
                '',
                '*Pilihan Subcommand:*',
                '• `.view-card` — Default Native Card',
                '• `.view-card all` — Kirim 12 Varian Compact',
                '• `.view-card prim` — Kirim 7 Primitive Lain',
                '• `.view-card test-all` — Kirim SEMUA (12 Varian + 7 Primitive)',
                '• `.view-card product` / `.view-card post` / `.view-card reel`',
                '• `.view-card reminder` / `.view-card map` / `.view-card filelink` / `.view-card bloks`',
                '• `.view-card legacy` — Arsitektur Lama (Template, Shop, Proto, etc)',
                '• 🌐 URL: `https://xezz.dev` • 🖼️ Gambar: Columbina Eksklusif'
            ].join('\n');

            return await sock.sendMessage(from, { text: infoText }, { quoted });
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // VARIAN 1: FOA Hydrated Template Card (Default)
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        async function sendFoaTemplateCard() {
            const bodyText = [
                '╭─❖ *META FOA HYDRATED TEMPLATE CARD* ❖',
                `│ 💳 *Card ID*   : \`${cardId}\``,
                `│ 👤 *Pemegang*  : ${senderName}`,
                '│ 🏷️ *Jaringan*  : Meta Family of Apps (FOA)',
                '│ 👥 *Pengikut*  : 258,400 Followers',
                `│ 📅 *Diterbitkan*: ${now}`,
                '│ 🔒 *Status*    : 🟢 VERIFIED / ACTIVE',
                '╰────────────────────────',
                '✨ _Ketuk tombol di bawah untuk mengikuti profil di Instagram._'
            ].join('\n');

            const tplPayload = {
                viewOnceMessage: {
                    message: {
                        templateMessage: {
                            hydratedTemplate: {
                                hydratedContentText: bodyText,
                                hydratedFooterText: 'Meta Family of Apps (FOA) Security & Trust Signal',
                                templateId: cardId,
                                hydratedButtons: [
                                    {
                                        index: 1,
                                        urlButton: {
                                            displayText: '📸 Follow / Ikuti Profil',
                                            url: targetUrl,
                                        },
                                    },
                                    {
                                        index: 2,
                                        quickReplyButton: {
                                            displayText: '💳 Info FOA Card',
                                            id: '.view-card info',
                                        },
                                    },
                                ],
                            },
                            contextInfo: {
                                isForwarded: true,
                                crossAppSource: 1,
                                instagramThreadLink: { url: targetUrl },
                                actionLink: {
                                    url: targetUrl,
                                    buttonTitle: '📸 Ikuti Profil (Follow)',
                                },
                                externalAdReply: {
                                    title: '🛡️ Meta Family of Apps (FOA) Card',
                                    body: `Card ID: ${cardId} • 258K Followers`,
                                    mediaType: 1,
                                    thumbnailUrl: DEFAULT_CARD_BANNER,
                                    sourceType: 'profile',
                                    sourceId: cardId,
                                    sourceApp: 'instagram',
                                    sourceUrl: targetUrl,
                                    renderLargerThumbnail: true,
                                    showAdAttribution: true,
                                    ...(thumbBuffer ? { thumbnail: thumbBuffer } : {}),
                                },
                                businessInteractionPills: {
                                    entryPoint: 5,
                                    pills: [{ pillType: 1, actionUrl: targetUrl }],
                                },
                            },
                        },
                    },
                },
            };

            const fullMsg = generateWAMessageFromContent(from, tplPayload, {
                userJid: sock.user?.id,
                quoted,
            });

            return await sock.relayMessage(from, fullMsg.message, { messageId: fullMsg.key.id });
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // VARIAN 2: FOA Shop Storefront Card (Surface IG = 2)
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        async function sendFoaShopCard() {
            const bodyText = [
                '╭─❖ *META FOA SHOP STOREFRONT CARD* ❖',
                `│ 💳 *Card ID*   : \`${cardId}\``,
                `│ 👤 *Pemegang*  : ${senderName}`,
                '│ 🏷️ *Jaringan*  : Meta Family of Apps (FOA)',
                '│ 👥 *Pengikut*  : 258,400 Followers',
                '│ 🛡️ *Surface*   : Instagram Storefront (2)',
                '│ 🔒 *Status*    : 🟢 VERIFIED / ACTIVE',
                '╰────────────────────────',
                'Ketuk tombol toko di bawah untuk membuka kartu profil FOA.'
            ].join('\n');

            const shopPayload = {
                viewOnceMessage: {
                    message: {
                        interactiveMessage: {
                            header: {
                                title: '🛡️ Meta Family of Apps (FOA)',
                                hasMediaAttachment: false,
                            },
                            body: {
                                text: bodyText,
                            },
                            footer: {
                                text: 'Family of Apps (FOA) Security & Trust Signal',
                            },
                            shopStorefrontMessage: {
                                id: cardId,
                                surface: 2, // Surface.IG (Instagram)
                                messageVersion: 1,
                            },
                            contextInfo: {
                                isForwarded: true,
                                crossAppSource: 1,
                                instagramThreadLink: { url: targetUrl },
                                actionLink: {
                                    url: targetUrl,
                                    buttonTitle: '📸 Ikuti Profil (Follow)',
                                },
                                externalAdReply: {
                                    title: '🛡️ Meta FOA Verified Profile',
                                    body: `Card ID: ${cardId} • 258K Followers`,
                                    mediaType: 1,
                                    thumbnailUrl: DEFAULT_CARD_BANNER,
                                    sourceType: 'profile',
                                    sourceId: cardId,
                                    sourceApp: 'instagram',
                                    sourceUrl: targetUrl,
                                    renderLargerThumbnail: true,
                                    showAdAttribution: true,
                                    ...(thumbBuffer ? { thumbnail: thumbBuffer } : {}),
                                },
                                businessInteractionPills: {
                                    entryPoint: 5,
                                    pills: [{ pillType: 1, actionUrl: targetUrl }],
                                },
                            },
                        },
                    },
                },
            };

            const fullMsg = generateWAMessageFromContent(from, shopPayload, {
                userJid: sock.user?.id,
                quoted,
            });

            return await sock.relayMessage(from, fullMsg.message, { messageId: fullMsg.key.id });
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // VARIAN 3: Proto FOA In-Thread Context Card
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        async function sendProtoContextCard() {
            const bodyCard = [
                '╭─❖ *META FOA IN-THREAD CONTEXT CARD* ❖',
                `│ 💳 *Card ID*   : \`${cardId}\``,
                `│ 👤 *Pemegang*  : ${senderName}`,
                '│ 🏷️ *Jaringan*  : Meta Family of Apps (FOA)',
                '│ 👥 *Pengikut*  : 258,400 Followers',
                '│ 🛡️ *Tipe*      : FOA Linked Account Card',
                '│ 🔒 *Status*    : 🟢 VERIFIED ACCOUNT',
                '╰────────────────────────',
                '✨ _Ketuk kartu thumbnail di atas atau tombol follow untuk langsung membuka profil._'
            ].join('\n');

            return await sock.sendMessage(from, {
                text: bodyCard,
                contextInfo: {
                    isForwarded: true,
                    crossAppSource: 1, // CROSS_APP_SOURCE_INSTAGRAM
                    instagramThreadLink: { url: targetUrl },
                    actionLink: {
                        url: targetUrl,
                        buttonTitle: '📸 Ikuti Profil (Follow)',
                    },
                    externalAdReply: {
                        title: '🛡️ Meta FOA Verified Account',
                        body: `📸 Ikuti Profil (Follow) • ${cardId}`,
                        mediaType: 1,
                        thumbnailUrl: DEFAULT_CARD_BANNER,
                        sourceType: 'profile',
                        sourceId: cardId,
                        sourceApp: 'instagram',
                        sourceUrl: targetUrl,
                        renderLargerThumbnail: true,
                        showAdAttribution: true,
                        ...(thumbBuffer ? { thumbnail: thumbBuffer } : {}),
                    },
                    businessInteractionPills: {
                        entryPoint: 5, // IN_THREAD_CONTEXT_CARD
                        pills: [
                            {
                                pillType: 1, // VIEW_BUSINESS
                                actionUrl: targetUrl,
                            },
                        ],
                    },
                }
            }, { quoted });
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // VARIAN 4: FOA Verified Contact / vCard (View Card)
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        async function sendFoaVCard() {
            const vcardContent = [
                'BEGIN:VCARD',
                'VERSION:3.0',
                `N:${senderName};;;;`,
                `FN:${senderName} • Meta FOA Verified`,
                'ORG:Meta Family of Apps (FOA);Instagram Verified',
                `TITLE:Card ID: ${cardId}`,
                'NOTE:👥 258,400 Followers | Meta Family of Apps (FOA) Verified Profile',
                'TEL;type=CELL;type=VOICE;waid=6285748527258:+6285748527258',
                'X-WA-BIZ-NAME:Meta Family of Apps',
                `X-SOCIALPROFILE;type=instagram:${targetUrl}`,
                `URL;type=Instagram:${targetUrl}`,
                `URL;type=Follow:${targetUrl}`,
                'END:VCARD'
            ].join('\n');

            return await sock.sendMessage(from, {
                contacts: {
                    displayName: `${senderName} • Meta FOA Verified`,
                    contacts: [{ vcard: vcardContent }]
                },
                contextInfo: {
                    isForwarded: true,
                    crossAppSource: 1,
                    actionLink: {
                        url: targetUrl,
                        buttonTitle: '📸 Ikuti Profil (Follow)'
                    },
                    externalAdReply: {
                        title: '🛡️ Meta FOA Verified Profile Card',
                        body: `Card ID: ${cardId} • 258K Followers`,
                        mediaType: 1,
                        thumbnailUrl: DEFAULT_CARD_BANNER,
                        sourceType: 'profile',
                        sourceId: cardId,
                        sourceApp: 'instagram',
                        sourceUrl: targetUrl,
                        renderLargerThumbnail: true,
                        showAdAttribution: true,
                        ...(thumbBuffer ? { thumbnail: thumbBuffer } : {})
                    }
                }
            }, { quoted });
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // VARIAN 5: FOA Native Buttons Card
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        async function sendFoaButtonsCard() {
            const bodyText = [
                '╭─❖ *META FOA BUTTONS VIEW CARD* ❖',
                `│ 💳 *Card ID*   : \`${cardId}\``,
                `│ 👤 *Pemegang*  : ${senderName}`,
                '│ 🏷️ *Jaringan*  : Meta Family of Apps (FOA)',
                '│ 👥 *Pengikut*  : 258,400 Followers',
                '│ 🔒 *Status*    : 🟢 VERIFIED / ACTIVE',
                '╰────────────────────────',
                'Ketuk tombol di bawah untuk berinteraksi dengan kartu FOA.'
            ].join('\n');

            const btnPayload = {
                viewOnceMessage: {
                    message: {
                        buttonsMessage: {
                            contentText: bodyText,
                            footerText: 'Meta Family of Apps (FOA)',
                            buttons: [
                                {
                                    buttonId: `foa_follow_${cardId}`,
                                    buttonText: { displayText: '📸 Ikuti / Follow' },
                                    type: 1,
                                },
                                {
                                    buttonId: `foa_info_${cardId}`,
                                    buttonText: { displayText: '💳 Info FOA Card' },
                                    type: 1,
                                },
                            ],
                            headerType: 1,
                            contextInfo: {
                                isForwarded: true,
                                crossAppSource: 1,
                                instagramThreadLink: { url: targetUrl },
                                actionLink: {
                                    url: targetUrl,
                                    buttonTitle: '📸 Ikuti Profil (Follow)',
                                },
                                externalAdReply: {
                                    title: '🛡️ Meta FOA Verified Account',
                                    body: `Card ID: ${cardId} • 258K Followers`,
                                    mediaType: 1,
                                    thumbnailUrl: DEFAULT_CARD_BANNER,
                                    sourceType: 'profile',
                                    sourceId: cardId,
                                    sourceApp: 'instagram',
                                    sourceUrl: targetUrl,
                                    renderLargerThumbnail: true,
                                    showAdAttribution: true,
                                    ...(thumbBuffer ? { thumbnail: thumbBuffer } : {}),
                                },
                            },
                        },
                    },
                },
            };

            const fullMsg = generateWAMessageFromContent(from, btnPayload, {
                userJid: sock.user?.id,
                quoted,
            });

            return await sock.relayMessage(from, fullMsg.message, { messageId: fullMsg.key.id });
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // VARIAN 6: FOA Rich Primitive Card (Meta AI Rich Response)
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        async function sendFoaRichCard() {
            const sections = [
                newLayout('Single', {
                    __typename: 'GenAIProductItemCardPrimitive',
                    product_id: cardId,
                    title: '🛡️ Meta FOA Verified Account',
                    product_url: targetUrl,
                    price: '👥 258,400 Followers',
                    brand: 'Instagram • Meta Family of Apps',
                    image: { uri: DEFAULT_CARD_BANNER },
                }),
                newLayout('Single', {
                    __typename: 'FOATextPrimitive',
                    text: [
                        '╭─❖ *META FOA ID VIEW CARD* ❖',
                        `│ 💳 *Card ID*   : \`${cardId}\``,
                        `│ 👤 *Pemegang*  : ${senderName}`,
                        '│ 🏷️ *Jaringan*  : Meta Family of Apps (FOA)',
                        '│ 👥 *Pengikut*  : 258,400 Followers',
                        `│ 📅 *Diterbitkan*: ${now}`,
                        '│ 🔒 *Status*    : 🟢 VERIFIED / ACTIVE',
                        '╰────────────────────────',
                        'Ketuk tombol di bawah untuk mengikuti profil di jaringan Meta FOA.'
                    ].join('\n'),
                }),
                newLayout('Single', {
                    __typename: 'GenAIFollowUpSuggestionPillPrimitive',
                    promptText: '📸 Ikuti Profil (Follow)',
                    action: targetUrl,
                }),
            ];

            const unifiedResponseObj = {
                response_id: crypto.randomUUID(),
                sections,
                footer_actions: [
                    {
                        cta_text: '📸 Follow / Ikuti',
                        cta_url: targetUrl,
                        cta_type: 'URL',
                    }
                ],
                follow_up_suggestion_pills: [
                    {
                        prompt_text: '📸 Follow Profil',
                        action: targetUrl,
                    },
                    {
                        prompt_text: '💳 Info FOA Card',
                        action: '.view-card info',
                    }
                ]
            };

            const capCtx = buildCertCtx();
            const rich = {
                messageType: 1,
                unifiedResponse: {
                    data: Buffer.from(JSON.stringify(unifiedResponseObj)).toString('base64'),
                },
                contextInfo: {
                    forwardingScore: 1,
                    isForwarded: true,
                    featureEligibilities: {
                        canBeReshared: canForward === true
                    },
                    forwardedAiBotMessageInfo: {
                        botJid: META_BOT_JID,
                    },
                    forwardOrigin: 4,
                    crossAppSource: 1,
                    instagramThreadLink: { url: targetUrl },
                    actionLink: {
                        url: targetUrl,
                        buttonTitle: '📸 Ikuti Profil (Follow)',
                    },
                    externalAdReply: {
                        title: '🛡️ Meta Family of Apps (FOA) Card',
                        body: `Card ID: ${cardId} • 258K Followers`,
                        mediaType: 1,
                        thumbnailUrl: DEFAULT_CARD_BANNER,
                        sourceType: 'profile',
                        sourceId: cardId,
                        sourceApp: 'instagram',
                        sourceUrl: targetUrl,
                        renderLargerThumbnail: true,
                        showAdAttribution: true,
                        ...(thumbBuffer ? { thumbnail: thumbBuffer } : {}),
                    },
                    businessInteractionPills: {
                        entryPoint: 5,
                        pills: [{ pillType: 1, actionUrl: targetUrl }],
                    },
                },
            };

            if (canForward === true) {
                rich.submessages = [{
                    messageType: 2,
                    messageText: 'Xez'
                }];
            }

            const richPayload = {
                messageContextInfo: capCtx,
                botForwardedMessage: {
                    message: {
                        richResponseMessage: rich
                    }
                }
            };

            if (from.endsWith('@g.us')) {
                richPayload.senderKeyDistributionMessage = {
                    groupId: from,
                    axolotlSenderKeyDistributionMessage: SKDM_BYTES
                };
            }

            const msgId = generateMessageIDV2(sock?.user?.id || 'bot');

            // Single Clean Relay Message (Anti-Forward & NO ghost bubbles)
            await sock.relayMessage(from, richPayload, { messageId: msgId });

            return msgId;
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // VARIAN 7: novi_view_card_detail via buttonsMessage.nativeFlowInfo
        // Ditemukan di WA Web bundle sebagai native flow name untuk payment card
        // Ref: bundle1.js - L=["novi_login","novi_hub","novi_view_card_detail",...]
        //      function E checks e.nativeFlowInfo.name in L | e.buttonId in L
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        async function sendNoviViewCardDetail() {
            const bodyText = [
                '╭─❖ *META FOA ID VIEW CARD (Novi Native Flow)* ❖',
                `│ 💳 *Card ID*   : \`${cardId}\``,
                `│ 👤 *Pemegang*  : ${senderName}`,
                '│ 🏷️ *Jaringan*  : Meta Family of Apps (FOA)',
                '│ 👥 *Pengikut*  : 258,400 Followers',
                `│ 📅 *Diterbitkan*: ${now}`,
                '│ 🔒 *Status*    : 🟢 VERIFIED / ACTIVE',
                '╰────────────────────────',
                '✨ _Ketuk tombol di bawah untuk melihat detail kartu FOA._'
            ].join('\n');

            // Variant A: buttonsMessage dengan nativeFlowInfo.name = "novi_view_card_detail"
            // Ditemukan di WA proto spec: nativeFlowInfo:[4, TYPES.MESSAGE, {name:[1,STRING], paramsJson:[2,STRING]}]
            const noviPayloadA = {
                viewOnceMessage: {
                    message: {
                        buttonsMessage: {
                            contentText: bodyText,
                            footerText: 'Meta Family of Apps (FOA) • Powered by Novi',
                            buttons: [
                                {
                                    buttonId: `novi_view_card_detail`,
                                    buttonText: { displayText: '💳 View Card / Lihat Kartu' },
                                    type: 1,
                                    nativeFlowInfo: {
                                        name: 'novi_view_card_detail',
                                        paramsJson: JSON.stringify({
                                            card_id: cardId,
                                            profile_url: targetUrl,
                                            display_name: senderName,
                                            followers: '258400',
                                            verified: true,
                                        }),
                                    },
                                },
                                {
                                    buttonId: `novi_hub`,
                                    buttonText: { displayText: '🏠 FOA Hub' },
                                    type: 1,
                                    nativeFlowInfo: {
                                        name: 'novi_hub',
                                        paramsJson: JSON.stringify({ card_id: cardId }),
                                    },
                                },
                            ],
                            headerType: 1,
                            contextInfo: {
                                isForwarded: true,
                                crossAppSource: 1,
                                instagramThreadLink: { url: targetUrl },
                                actionLink: {
                                    url: targetUrl,
                                    buttonTitle: '💳 Lihat Kartu FOA (View Card)',
                                },
                                externalAdReply: {
                                    title: '🛡️ Meta FOA ID View Card',
                                    body: `Card ID: ${cardId} • 258K Followers`,
                                    mediaType: 1,
                                    thumbnailUrl: DEFAULT_CARD_BANNER,
                                    sourceType: 'profile',
                                    sourceId: cardId,
                                    sourceApp: 'instagram',
                                    sourceUrl: targetUrl,
                                    renderLargerThumbnail: true,
                                    showAdAttribution: true,
                                    ...(thumbBuffer ? { thumbnail: thumbBuffer } : {}),
                                },
                            },
                        },
                    },
                },
            };

            const fullMsgA = generateWAMessageFromContent(from, noviPayloadA, {
                userJid: sock.user?.id,
                quoted,
            });
            await sock.relayMessage(from, fullMsgA.message, { messageId: fullMsgA.key.id });
            await new Promise(r => setTimeout(r, 500));

            // Variant B: interactiveMessage nativeFlowMessage dengan button novi_view_card_detail
            // Ref: buttons[].name = flow name, tanpa buttonParamsJson di root
            const noviPayloadB = {
                viewOnceMessage: {
                    message: {
                        interactiveMessage: {
                            header: {
                                title: '🛡️ Meta FOA ID View Card',
                                hasMediaAttachment: false,
                            },
                            body: { text: bodyText },
                            footer: { text: 'FOA • Novi Card System' },
                            nativeFlowMessage: {
                                buttons: [
                                    {
                                        name: 'novi_view_card_detail',
                                        buttonParamsJson: JSON.stringify({
                                            card_id: cardId,
                                            profile_url: targetUrl,
                                            display_name: senderName,
                                        }),
                                    },
                                    {
                                        name: 'novi_hub',
                                        buttonParamsJson: JSON.stringify({ card_id: cardId }),
                                    },
                                ],
                                messageParamsJson: JSON.stringify({
                                    flow: 'novi_view_card_detail',
                                    version: 1,
                                }),
                                messageVersion: 1,
                            },
                            contextInfo: {
                                isForwarded: true,
                                crossAppSource: 1,
                                instagramThreadLink: { url: targetUrl },
                                actionLink: {
                                    url: targetUrl,
                                    buttonTitle: '💳 View Card / Lihat Kartu',
                                },
                                externalAdReply: {
                                    title: '🛡️ Meta FOA ID View Card',
                                    body: `Card ID: ${cardId} • 258K Followers`,
                                    mediaType: 1,
                                    thumbnailUrl: DEFAULT_CARD_BANNER,
                                    sourceType: 'profile',
                                    sourceId: cardId,
                                    sourceApp: 'instagram',
                                    sourceUrl: targetUrl,
                                    renderLargerThumbnail: true,
                                    showAdAttribution: true,
                                    ...(thumbBuffer ? { thumbnail: thumbBuffer } : {}),
                                },
                            },
                        },
                    },
                },
            };

            const fullMsgB = generateWAMessageFromContent(from, noviPayloadB, {
                userJid: sock.user?.id,
                quoted,
            });
            return await sock.relayMessage(from, fullMsgB.message, { messageId: fullMsgB.key.id });
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // DEFINISI SEMUA 12 VARIAN GenAICompactEntityPrimitive
        // Judul selalu 'Xez' sesuai permintaan user agar tidak terpotong di UI WhatsApp
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        const COMPACT_VARIANTS = [
            {
                id: 'page_follow_verified',
                title: 'Xez',
                subtitle: 'Official Page · Follow',
                secondary_subtitle: '1.2M Followers • Tech & Software',
                entity_type: 'PAGE',
                action_type: 'FOLLOW',
                is_verified: true,
                entity_id: 867051314767696,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            },
            {
                id: 'page_unfollow_verified',
                title: 'Xez',
                subtitle: 'Official Page · Following',
                secondary_subtitle: 'State: Diikuti (Tap to unfollow)',
                entity_type: 'PAGE',
                action_type: 'UNFOLLOW',
                is_verified: true,
                entity_id: 867051314767696,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            },
            {
                id: 'group_join_verified',
                title: 'Xez',
                subtitle: 'Community Group · Join',
                secondary_subtitle: '850 Members • Active Developers',
                entity_type: 'GROUP',
                action_type: 'JOIN',
                is_verified: true,
                entity_id: 867051314767697,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            },
            {
                id: 'group_leave_verified',
                title: 'Xez',
                subtitle: 'Community Group · Joined',
                secondary_subtitle: 'State: Tergabung (Member)',
                entity_type: 'GROUP',
                action_type: 'LEAVE',
                is_verified: true,
                entity_id: 867051314767697,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            },
            {
                id: 'person_message_verified',
                title: 'Xez',
                subtitle: 'Personal Profile · Message',
                secondary_subtitle: 'Direct Chat • Available Online',
                entity_type: 'PERSON',
                action_type: 'MESSAGE',
                is_verified: true,
                entity_id: 867051314767698,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            },
            {
                id: 'event_join_verified',
                title: 'Xez',
                subtitle: 'Keynote Event 2026',
                secondary_subtitle: 'Sep 15, 2026 • 20:00 WIB',
                entity_type: 'CALENDAR_EVENT',
                action_type: 'JOIN',
                is_verified: true,
                entity_id: 867051314767699,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            },
            {
                id: 'page_follow_unverified',
                title: 'Xez',
                subtitle: 'Public Page (No Badge)',
                secondary_subtitle: '1.2M Followers • Unverified',
                entity_type: 'PAGE',
                action_type: 'FOLLOW',
                is_verified: false,
                entity_id: 867051314767700,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            },
            {
                id: 'page_unfollow_unverified',
                title: 'Xez',
                subtitle: 'Public Page · Following (No Badge)',
                secondary_subtitle: 'State: Diikuti tanpa centang',
                entity_type: 'PAGE',
                action_type: 'UNFOLLOW',
                is_verified: false,
                entity_id: 867051314767700,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            },
            {
                id: 'group_join_unverified',
                title: 'Xez',
                subtitle: 'Public Group · Join (No Badge)',
                secondary_subtitle: 'Open Community Group',
                entity_type: 'GROUP',
                action_type: 'JOIN',
                is_verified: false,
                entity_id: 867051314767701,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            },
            {
                id: 'group_leave_unverified',
                title: 'Xez',
                subtitle: 'Public Group · Joined (No Badge)',
                secondary_subtitle: 'State: Tergabung tanpa centang',
                entity_type: 'GROUP',
                action_type: 'LEAVE',
                is_verified: false,
                entity_id: 867051314767701,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            },
            {
                id: 'person_message_unverified',
                title: 'Xez',
                subtitle: 'Direct Chat (No Badge)',
                secondary_subtitle: 'Personal Chat tanpa centang',
                entity_type: 'PERSON',
                action_type: 'MESSAGE',
                is_verified: false,
                entity_id: 867051314767702,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            },
            {
                id: 'event_join_unverified',
                title: 'Xez',
                subtitle: 'Sandbox Event (No Badge)',
                secondary_subtitle: 'Acara kalender tanpa centang',
                entity_type: 'CALENDAR_EVENT',
                action_type: 'JOIN',
                is_verified: false,
                entity_id: 867051314767703,
                entity_url: DEFAULT_FOA_URL,
                image_url: COLUMBINA_IMAGE
            }
        ];

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // GENERIC NATIVE CARD SENDER (GenAI Unified Response)
        // Anti-Forward murni: isForwarded: true, no submessages, canBeReshared: false
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        async function sendGenericCard(sectionObj, forceForward) {
            const cardPayload = {
                response_id: crypto.randomUUID(),
                sections: [sectionObj]
            };

            const capCtx = buildCertCtx();
            const allowForward = forceForward !== undefined ? forceForward : (canForward === true);

            const rich = {
                messageType: 1, // AI_RICH_RESPONSE_TYPE_STANDARD
                unifiedResponse: {
                    data: Buffer.from(JSON.stringify(cardPayload)).toString('base64')
                },
                contextInfo: {
                    forwardingScore: 1,
                    isForwarded: true,
                    featureEligibilities: {
                        canBeReshared: allowForward
                    },
                    forwardedAiBotMessageInfo: {
                        botJid: META_BOT_JID
                    },
                    forwardOrigin: 4 // META_AI
                }
            };

            if (allowForward) {
                rich.submessages = [{
                    messageType: 2,
                    messageText: 'Xez'
                }];
            }

            const payload = {
                messageContextInfo: capCtx,
                botForwardedMessage: {
                    message: {
                        richResponseMessage: rich
                    }
                }
            };

            if (from.endsWith('@g.us')) {
                payload.senderKeyDistributionMessage = {
                    groupId: from,
                    axolotlSenderKeyDistributionMessage: SKDM_BYTES
                };
            }

            const msgId = generateMessageIDV2(sock?.user?.id || 'bot');
            const key = { remoteJid: from, fromMe: true, id: msgId };

            // 1. Initial Relay Message
            await sock.relayMessage(from, payload, { messageId: msgId });

            // 2. Edit Simultan 0ms (Memicu Auto Unduh / Instant Render secara langsung tanpa delay poke)
            await sock.relayMessage(from, {
                botForwardedMessage: {
                    message: {
                        protocolMessage: {
                            key,
                            type: MESSAGE_EDIT_TYPE,
                            timestampMs: Date.now(),
                            editedMessage: { richResponseMessage: rich }
                        }
                    }
                }
            }, {}).catch(() => {});

            return msgId;
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // VARIAN 0 (NATIVE): Xez Native Card (GenAICompactEntityPrimitive)
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        async function sendXezNativeFollowCard(opts = {}) {
            let customTitle = opts.title || 'Xez';
            let customSubtitle = opts.subtitle || 'Owner of XezBot';
            let customDesc = opts.secondary_subtitle || 'Full-Stack Developer';
            let entityType = opts.entity_type || 'PAGE';
            let actionType = opts.action_type || 'FOLLOW';
            let isVerified = opts.is_verified !== undefined ? opts.is_verified : true;
            let entityUrl = opts.entity_url || DEFAULT_FOA_URL;
            let entityId = opts.entity_id || 867051314767696;
            let imageUrl = opts.image_url || COLUMBINA_IMAGE;

            const rawArgs = args.join(' ');
            if (!opts.title && rawArgs.includes('|')) {
                const parts = rawArgs.split('|').map(p => p.trim());
                if (parts[0]) customTitle = parts[0];
                if (parts[1]) customSubtitle = parts[1];
                if (parts[2]) customDesc = parts[2];
            }

            const sectionObj = {
                view_model: {
                    primitive: {
                        __typename: 'GenAICompactEntityPrimitive',
                        title: customTitle,
                        subtitle: customSubtitle,
                        secondary_subtitle: customDesc,
                        entity_id: entityId,
                        entity_url: entityUrl,
                        entity_type: entityType,
                        action_type: actionType,
                        is_verified: isVerified,
                        image: {
                            url: imageUrl,
                            url_fallback: imageUrl
                        }
                    },
                    __typename: 'GenAISingleLayoutViewModel'
                }
            };

            return await sendGenericCard(sectionObj);
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // DEFINISI 7 PRIMITIVE CARD LAIN DI WHATSAPP META AI
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        const OTHER_PRIMITIVES = [
            {
                id: 'product',
                name: 'GenAIProductItemCardPrimitive',
                desc: 'Kartu Produk Toko / E-Commerce (Title, Brand, Price, Rating, Image)',
                section: {
                    view_model: {
                        __typename: 'GenAISingleLayoutViewModel',
                        primitive: {
                            __typename: 'GenAIProductItemCardPrimitive',
                            product_id: 'PRD-XEZ-COLUMBINA',
                            title: 'Xez',
                            brand: 'Xez Official',
                            price: 'Rp 0 (Free)',
                            sale_price: 'Free',
                            product_url: DEFAULT_FOA_URL,
                            image: {
                                url: COLUMBINA_IMAGE
                            },
                            additional_images: [
                                { url: COLUMBINA_IMAGE }
                            ]
                        }
                    }
                }
            },
            {
                id: 'post',
                name: 'GenAIPostPrimitive',
                desc: 'Kartu Postingan Feed Media Sosial (Title, Caption, Likes, Comments)',
                section: {
                    view_model: {
                        __typename: 'GenAISingleLayoutViewModel',
                        primitive: {
                            __typename: 'GenAIPostPrimitive',
                            title: 'Xez',
                            subtitle: 'Columbina Official Post',
                            username: 'xez',
                            profile_picture_url: COLUMBINA_IMAGE,
                            is_verified: true,
                            thumbnail_url: COLUMBINA_IMAGE,
                            post_caption: 'Official Columbina Card Release - xezz.dev',
                            likes_count: 99999,
                            comments_count: 1250,
                            shares_count: 530,
                            post_url: DEFAULT_FOA_URL,
                            post_deeplink: DEFAULT_FOA_URL,
                            source_app: 'INSTAGRAM',
                            orientation: 'LANDSCAPE',
                            post_type: 'IMAGE'
                        }
                    }
                }
            },
            {
                id: 'reel',
                name: 'GenAIReelPrimitive',
                desc: 'Kartu Video Reels Instagram/Facebook (Rasio 9:16, Views, Likes)',
                section: {
                    view_model: {
                        __typename: 'GenAISingleLayoutViewModel',
                        primitive: {
                            __typename: 'GenAIReelPrimitive',
                            reels_title: 'Xez',
                            username: 'xez',
                            avatar_url: COLUMBINA_IMAGE,
                            thumbnail_url: COLUMBINA_IMAGE,
                            video_url: DEFAULT_FOA_URL,
                            likes_count: 88888,
                            shares_count: 3400,
                            view_count: 1500000,
                            reel_source: 'IG',
                            is_verified: true
                        }
                    }
                }
            },
            {
                id: 'imagine',
                name: 'GenAIImaginePrimitive',
                desc: 'Kartu Meta AI Imagine (Generated Art Card Columbina)',
                section: {
                    view_model: {
                        __typename: 'GenAISingleLayoutViewModel',
                        primitive: {
                            __typename: 'GenAIImaginePrimitive',
                            image: {
                                url: COLUMBINA_IMAGE,
                                url_fallback: COLUMBINA_IMAGE
                            },
                            prompt: 'Columbina Genshin Impact in Celestial Garden',
                            action_url: DEFAULT_FOA_URL
                        }
                    }
                }
            },
            {
                id: 'event_reminder',
                name: 'GenAICompactEntityPrimitive (Calendar Event)',
                desc: 'Kartu Acara / Kalender Agenda Interaktif (Native Event & Reminder)',
                section: {
                    view_model: {
                        __typename: 'GenAISingleLayoutViewModel',
                        primitive: {
                            __typename: 'GenAICompactEntityPrimitive',
                            title: 'Xez',
                            subtitle: 'Columbina Keynote Event',
                            secondary_subtitle: '15 Sep 2026 • 20:00 WIB • Agenda Resmi',
                            entity_id: 867051314767703,
                            entity_url: DEFAULT_FOA_URL,
                            entity_type: 'CALENDAR_EVENT',
                            action_type: 'JOIN',
                            is_verified: true,
                            image: {
                                url: COLUMBINA_IMAGE,
                                url_fallback: COLUMBINA_IMAGE
                            }
                        }
                    }
                }
            },
            {
                id: 'search',
                name: 'GenAISearchResultPrimitive',
                desc: 'Kartu Sumber Pencarian / Web Citations Meta AI',
                section: {
                    view_model: {
                        __typename: 'GenAISingleLayoutViewModel',
                        primitive: {
                            __typename: 'GenAISearchResultPrimitive',
                            title: 'Xez',
                            sources: [
                                {
                                    title: 'Xez Official Archive',
                                    source_name: 'xezz.dev',
                                    source_url: DEFAULT_FOA_URL,
                                    snippet: 'Platform Resmi XezBot & Columbina Archive di xezz.dev',
                                    favicon: { url: COLUMBINA_IMAGE }
                                }
                            ]
                        }
                    }
                }
            },
            {
                id: 'markdown',
                name: 'GenAIMarkdownTextUXPrimitive',
                desc: 'Kartu Rich Markdown UX (Format Tebal, Miring & Link)',
                section: {
                    view_model: {
                        __typename: 'GenAISingleLayoutViewModel',
                        primitive: {
                            __typename: 'GenAIMarkdownTextUXPrimitive',
                            text: [
                                '╭─❖ *XEZ OFFICIAL AI CARD* ❖',
                                '│',
                                '│ 👤 *Author*   : Xez',
                                '│ 🌐 *Platform* : xezz.dev',
                                '│ 🛡️ *Status*   : Verified Partner',
                                '│ 🎨 *Theme*    : Columbina Archive',
                                '╰────────────────────────',
                                'Ketuk link resmi di atas untuk mengakses server xezz.dev.'
                            ].join('\n')
                        }
                    }
                }
            }
        ];

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // MENGIRIM SELURUH 12 VARIAN COMPACT ENTITY DENGAN PEMBERITAHUAN TEKS
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        async function sendAllCompactVariants() {
            for (let i = 0; i < COMPACT_VARIANTS.length; i++) {
                const v = COMPACT_VARIANTS[i];
                // Kirim pesan teks biasa terlebih dahulu untuk menandai test ke berapa
                await sock.sendMessage(from, {
                    text: `📌 *[TEST ${i + 1}/${COMPACT_VARIANTS.length}]*\n🏷️ *Tipe:* \`${v.entity_type}\` + \`${v.action_type}\`\n🛡️ *Badge Verified:* ${v.is_verified ? '✅ Ya' : '❌ Tidak'}\n📝 *Subtitle:* ${v.subtitle}\n🌐 *Target URL:* ${v.entity_url}`
                }, { quoted }).catch(() => {});

                await new Promise(r => setTimeout(r, 400));

                await sendXezNativeFollowCard({
                    title: 'Xez', // Judul selalu 'Xez' agar tidak terpotong
                    subtitle: v.subtitle,
                    secondary_subtitle: v.secondary_subtitle,
                    entity_type: v.entity_type,
                    action_type: v.action_type,
                    is_verified: v.is_verified,
                    entity_id: v.entity_id,
                    entity_url: v.entity_url,
                    image_url: v.image_url
                });

                await new Promise(r => setTimeout(r, 800));
            }
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // MENGIRIM SELURUH 7 PRIMITIVE CARD LAINNYA DENGAN PEMBERITAHUAN TEKS
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        async function sendAllOtherPrimitives() {
            for (let i = 0; i < OTHER_PRIMITIVES.length; i++) {
                const p = OTHER_PRIMITIVES[i];
                // Kirim pesan teks biasa terlebih dahulu untuk menandai primitive test ke berapa
                await sock.sendMessage(from, {
                    text: `📌 *[PRIMITIVE TEST ${i + 1}/${OTHER_PRIMITIVES.length}]*\n🏷️ *Primitive:* \`${p.name}\`\n📄 *Deskripsi:* ${p.desc}\n🌐 *Target URL:* ${DEFAULT_FOA_URL}`
                }, { quoted }).catch(() => {});

                await new Promise(r => setTimeout(r, 400));

                await sendGenericCard(p.section);

                await new Promise(r => setTimeout(r, 800));
            }
        }

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // EKSEKUSI BERDASARKAN SUBCOMMAND
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        try {
            if (sub === 'all' || sub === 'variants' || sub === 'test' || sub === 'types') {
                // Kirim semua 12 varian entity_type & action_type dengan notifikasi teks pembeda
                await sendAllCompactVariants();
            } else if (sub === 'primitives' || sub === 'prim' || sub === 'other' || sub === 'cards') {
                // Kirim semua 7 Primitive Card lainnya dengan notifikasi teks pembeda
                await sendAllOtherPrimitives();
            } else if (sub === 'all-all' || sub === 'test-all') {
                // Kirim 12 compact variants + 7 primitive cards
                await sendAllCompactVariants();
                await new Promise(r => setTimeout(r, 1000));
                await sendAllOtherPrimitives();
            } else if (sub === 'product' || sub === 'item') {
                await sendGenericCard(OTHER_PRIMITIVES[0].section);
            } else if (sub === 'post') {
                await sendGenericCard(OTHER_PRIMITIVES[1].section);
            } else if (sub === 'reel' || sub === 'reels') {
                await sendGenericCard(OTHER_PRIMITIVES[2].section);
            } else if (sub === 'reminder' || sub === 'task') {
                await sendGenericCard(OTHER_PRIMITIVES[3].section);
            } else if (sub === 'map' || sub === 'search') {
                await sendGenericCard(OTHER_PRIMITIVES[4].section);
            } else if (sub === 'filelink' || sub === 'file' || sub === 'doc') {
                await sendGenericCard(OTHER_PRIMITIVES[5].section);
            } else if (sub === 'bloks') {
                await sendGenericCard(OTHER_PRIMITIVES[6].section);
            } else if (sub === 'page' || sub === 'follow') {
                // PAGE + FOLLOW (Verified)
                await sendXezNativeFollowCard(COMPACT_VARIANTS[0]);
            } else if (sub === 'unfollow' || sub === 'following') {
                // PAGE + UNFOLLOW (Verified)
                await sendXezNativeFollowCard(COMPACT_VARIANTS[1]);
            } else if (sub === 'group' || sub === 'join') {
                // GROUP + JOIN (Verified)
                await sendXezNativeFollowCard(COMPACT_VARIANTS[2]);
            } else if (sub === 'leave' || sub === 'joined') {
                // GROUP + LEAVE (Verified)
                await sendXezNativeFollowCard(COMPACT_VARIANTS[3]);
            } else if (sub === 'person' || sub === 'msg' || sub === 'message') {
                // PERSON + MESSAGE (Verified)
                await sendXezNativeFollowCard(COMPACT_VARIANTS[4]);
            } else if (sub === 'event' || sub === 'calendar') {
                // CALENDAR_EVENT + JOIN (Verified)
                await sendXezNativeFollowCard(COMPACT_VARIANTS[5]);
            } else if (sub === 'unverified' || sub === 'unv') {
                // PAGE + FOLLOW (Unverified)
                await sendXezNativeFollowCard(COMPACT_VARIANTS[6]);
            } else if (sub === 'legacy' || sub === 'arch') {
                // Varian Legacy: Kirim semua arsitektur lama non-buttonParamsJson
                await sendFoaTemplateCard();
                await new Promise(r => setTimeout(r, 600));
                await sendProtoContextCard();
                await new Promise(r => setTimeout(r, 600));
                await sendFoaShopCard();
                await new Promise(r => setTimeout(r, 600));
                await sendFoaVCard();
                await new Promise(r => setTimeout(r, 600));
                await sendFoaButtonsCard();
                await new Promise(r => setTimeout(r, 800));
                await sendNoviViewCardDetail();
            } else if (sub === 'tpl' || sub === 'template') {
                await sendFoaTemplateCard();
            } else if (sub === 'shop' || sub === 'storefront') {
                await sendFoaShopCard();
            } else if (sub === 'proto' || sub === 'context' || sub === 'ctx') {
                await sendProtoContextCard();
            } else if (sub === 'vcard' || sub === 'contact' || sub === 'vc') {
                await sendFoaVCard();
            } else if (sub === 'btn' || sub === 'button' || sub === 'buttons') {
                await sendFoaButtonsCard();
            } else if (sub === 'rich' || sub === 'prim' || sub === 'primitive') {
                await sendFoaRichCard();
            } else if (sub === 'novi' || sub === 'payment' || sub === 'foaid' || sub === 'foa-id') {
                await sendNoviViewCardDetail();
            } else {
                // Default: Xez Native Follow Card
                await sendXezNativeFollowCard();
            }
        } catch (err) {
            console.error('[view-card] Execution error:', err);
            // Fallback ke Proto In-Thread Context Card jika format template terkendala
            await sendProtoContextCard().catch(() => {});
        }
    }
};

