const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { initBaileys } = require('../../lib/baileys');

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  10 Test Variations for CTWA / Ads
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

module.exports = {
    name: 'adstest',
    aliases: ['testads', 'adstest10'],
    ownerOnly: true,
    description: 'Mengirim 10 variasi uji coba iklan CTWA untuk memilih format terbaik tanpa blank teks (Owner Only)',
    async execute({ sock, from, msg, isOwner, config }) {
        if (!isOwner) return;

        const baileysPro = await initBaileys();
        const { generateWAMessageFromContent } = baileysPro;

        await sock.sendMessage(from, { react: { text: '🧪', key: msg.key } });
        await sock.sendMessage(from, {
            text: `> 🧪 *M E M U L A I   1 0   V A R I A S I   T E S T   A D S*\n> \u200B\u200Bㅤ\n> \u200B\u200BSedang mengirim 10 variasi pesan iklan dengan jeda 2.5 detik per test.\n> \u200B\u200BSilakan cek di HP mana tampilan yang paling sempurna (tanpa blank text / pesan ganda).`
        }, { quoted: msg });

        // Aset
        const thumbPath = path.join(process.cwd(), 'src/assets/ad_thumb.jpg');
        const thumbnailBuffer = fs.existsSync(thumbPath) ? fs.readFileSync(thumbPath) : Buffer.alloc(0);

        let profilePicUrl = null;
        try {
            const myJid = sock.user?.id || sock.authState?.creds?.me?.id;
            if (myJid) profilePicUrl = await sock.profilePictureUrl(myJid.split(':')[0] + '@s.whatsapp.net', 'image').catch(() => null);
        } catch (_) {}
        if (!profilePicUrl) {
            try { profilePicUrl = await sock.profilePictureUrl('6285748527258@s.whatsapp.net', 'image').catch(() => null); } catch (_) {}
        }

        // Cache Sandbox HD URL
        let hdPpsUrl = profilePicUrl || 'https://files.catbox.moe/en572v.jpg';
        try {
            const cachePath = path.join(process.cwd(), '.x11media/ad_hd_pps.json');
            if (fs.existsSync(cachePath)) {
                const d = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
                if (d.url) hdPpsUrl = d.url;
            }
        } catch (_) {}

        const ownerNumber = '6285748527258';
        const contactName = config?.botName ?? 'XezBOT';
        const fakeContactQuote = {
            key: {
                fromMe: false,
                participant: '0@s.whatsapp.net',
                remoteJid: '0@s.whatsapp.net',
                id: 'ADS-' + Math.random().toString(36).substring(2, 10).toUpperCase()
            },
            message: {
                contactMessage: {
                    displayName: contactName,
                    vcard: [
                        'BEGIN:VCARD',
                        'VERSION:3.0',
                        `N:;${contactName};;;`,
                        `FN:${contactName}`,
                        'ORG:WhatsApp Business',
                        `TEL;type=CELL;type=VOICE;waid=${ownerNumber}:+${ownerNumber}`,
                        'END:VCARD'
                    ].join('\n')
                }
            }
        };

        const userJid = sock.user?.id || sock.authState?.creds?.me?.id;
        const igLink = 'https://www.instagram.com/p/Cidl5gGPBzZ/';
        const signatureXezBOT = '「 ✦ XezBOT ✦ 」';

        // ── 10 Variasi ──────────────────────────────────────────────────────────
        const variations = [
            // VARIATION 1: Pure No-Quote, text kosong, adBody terisi
            {
                label: 'Variasi 1: Standalone Card (text: kosong, quoted: null)',
                payload: {
                    extendedTextMessage: {
                        text: '',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Var 1]',
                                body: `Contoh Iklan Var 1\n\n\n${signatureXezBOT}`,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true,
                                wtwaAdFormat: true,
                                containsAutoReply: true
                            }
                        }
                    }
                },
                quoted: null
            },

            // VARIATION 2: Standalone Card dengan text di chat bubble
            {
                label: 'Variasi 2: Standalone Card (text: teks utama, quoted: null)',
                payload: {
                    extendedTextMessage: {
                        text: 'Pesan Iklan Var 2',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Var 2]',
                                body: signatureXezBOT,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true,
                                wtwaAdFormat: true,
                                containsAutoReply: true
                            }
                        }
                    }
                },
                quoted: null
            },

            // VARIATION 3: Quoted Fake Contact dengan text di chat bubble
            {
                label: 'Variasi 3: Quoted Contact + text utama (tidak blank)',
                payload: {
                    extendedTextMessage: {
                        text: 'Pesan Iklan Var 3',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Var 3]',
                                body: signatureXezBOT,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true,
                                wtwaAdFormat: true,
                                containsAutoReply: true
                            }
                        }
                    }
                },
                quoted: fakeContactQuote
            },

            // VARIATION 4: Quoted Fake Contact dengan zero-width character (Tanpa greeting flag)
            {
                label: 'Variasi 4: Quoted Contact (text: zero-width, greeting flag OFF)',
                payload: {
                    extendedTextMessage: {
                        text: '\u200E',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Var 4]',
                                body: `Contoh Iklan Var 4\n\n\n${signatureXezBOT}`,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true,
                                wtwaAdFormat: true,
                                containsAutoReply: true
                            }
                        }
                    }
                },
                quoted: fakeContactQuote
            },

            // VARIATION 5: CTWA Lead dengan Greeting Shown (Asli WhatsApp Lead)
            {
                label: 'Variasi 5: CTWA Lead Asli (automatedGreeting: true)',
                payload: {
                    extendedTextMessage: {
                        text: 'Pesan Iklan Var 5',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Var 5]',
                                body: `Contoh Iklan Var 5\n\n\n${signatureXezBOT}`,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true,
                                wtwaAdFormat: true,
                                containsAutoReply: true,
                                automatedGreetingMessageShown: true,
                                greetingMessageBody: '「 ✦ Pengumuman ✦ 」'
                            }
                        }
                    }
                },
                quoted: fakeContactQuote
            },

            // VARIATION 6: Large Preview Card Standar (Tanpa fake quote, tanpa greeting)
            {
                label: 'Variasi 6: Large Preview Card Murni (renderLargerThumbnail: true)',
                payload: {
                    extendedTextMessage: {
                        text: 'Pesan Iklan Var 6',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Var 6]',
                                body: `Contoh Iklan Var 6\n\n\n${signatureXezBOT}`,
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true
                            }
                        }
                    }
                },
                quoted: null
            },

            // VARIATION 7: Small Thumbnail Card (renderLargerThumbnail: false)
            {
                label: 'Variasi 7: Small Thumbnail Card (renderLargerThumbnail: false)',
                payload: {
                    extendedTextMessage: {
                        text: 'Pesan Iklan Var 7',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Var 7]',
                                body: `Contoh Iklan Var 7\n\n\n${signatureXezBOT}`,
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: false,
                                showAdAttribution: true
                            }
                        }
                    }
                },
                quoted: null
            },

            // VARIATION 8: CTA Payload 'Lihat di Instagram' explicit
            {
                label: 'Variasi 8: Explicit CTA Payload Button',
                payload: {
                    extendedTextMessage: {
                        text: 'Pesan Iklan Var 8',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Var 8]',
                                body: `Contoh Iklan Var 8\n\n\n${signatureXezBOT}`,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true,
                                wtwaAdFormat: true,
                                ctaPayload: 'Lihat di Instagram',
                                containsAutoReply: true
                            }
                        }
                    }
                },
                quoted: null
            },

            // VARIATION 9: Zero-Width Single Card Standalone (Tanpa Quote, Tanpa Greeting)
            {
                label: 'Variasi 9: Zero-Width Single Card Standalone (No-Quote, No-Greeting)',
                payload: {
                    extendedTextMessage: {
                        text: '\u200E',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Var 9]',
                                body: `Contoh Iklan Var 9\n\n\n${signatureXezBOT}`,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true,
                                wtwaAdFormat: true,
                                containsAutoReply: true
                            }
                        }
                    }
                },
                quoted: null
            },

            // VARIATION 10: Meta Direct CTWA Protocol Card (Full Attribution)
            {
                label: 'Variasi 10: Meta Direct CTWA Protocol Card',
                payload: {
                    extendedTextMessage: {
                        text: '\u200B\u200E',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Var 10]',
                                body: `Contoh Iklan Var 10\n\n\n${signatureXezBOT}`,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true,
                                wtwaAdFormat: true,
                                ctwaClid: crypto.randomBytes(16).toString('hex'),
                                sourceId: crypto.randomBytes(8).toString('hex'),
                                adSequenceNumber: Math.floor(Math.random() * 9999) + 1
                            }
                        }
                    }
                },
                quoted: null
            }
        ];

        for (let i = 0; i < variations.length; i++) {
            const v = variations[i];
            console.log(`[TEST ADS] Sending ${v.label}...`);

            try {
                const waMsg = generateWAMessageFromContent(from, v.payload, {
                    userJid,
                    quoted: v.quoted
                });
                await sock.relayMessage(from, waMsg.message, { messageId: waMsg.key.id });
            } catch (err) {
                console.error(`[TEST ADS] Error on ${v.label}:`, err.message);
            }

            // Safe delay: 2.5 detik agar anti-spam aman
            await sleep(2500);
        }

        await sock.sendMessage(from, {
            text: `> ✅ *S E L E S A I   1 0   V A R I A S I*\n> \u200B\u200Bㅤ\n> \u200B\u200B✦ Semua 10 variasi telah berhasil dikirim ke chat ini.\n> \u200B\u200B✦ Silakan cek di HP kamu dan pilih nomor variasi mana yang tampilannya paling kamu sukai (contoh: *Variasi 1*, *Variasi 2*, atau lainnya)!`
        });
    }
};

