const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { initBaileys } = require('../../lib/baileys');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

module.exports = {
    name: 'adstest10',
    aliases: ['test10ads', 'testad10'],
    ownerOnly: true,
    description: 'Mengirim 10 uji coba presisi Baileys Proto untuk mencari 1 Bubble Header Ad murni (Owner Only)',
    async execute({ sock, from, msg, isOwner, config }) {
        if (!isOwner) return;

        const baileysPro = await initBaileys();
        const { generateWAMessageFromContent, proto } = baileysPro;

        await sock.sendMessage(from, { react: { text: '🔬', key: msg.key } });
        await sock.sendMessage(from, {
            text: `> 🔬 *U J I   C O B A   1 0   P R O T O C O L   B A I L E Y S*\n> \u200B\u200Bㅤ\n> \u200B\u200BSedang mengirim 10 uji coba struktur Baileys Proto (delay 1.5 detik).\n> \u200B\u200BCek di HP kamu mana yang menghasilkan *1 BUBBLE HEADER AD MURNI* tanpa gelembung kedua!`
        }, { quoted: msg });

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

        let hdPpsUrl = profilePicUrl || 'https://files.catbox.moe/en572v.jpg';
        try {
            const cachePath = path.join(process.cwd(), '.x11media/ad_hd_pps.json');
            if (fs.existsSync(cachePath)) {
                const d = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
                if (d.url) hdPpsUrl = d.url;
            }
        } catch (_) {}

        const userJid = sock.user?.id || sock.authState?.creds?.me?.id;
        const igLink = 'https://www.instagram.com/p/Cidl5gGPBzZ/';
        const signatureXezBOT = '「 ✦ XezBOT ✦ 」';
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

        const tests = [
            // UJI 1: extendedTextMessage tanpa property 'text' (omitted) + CTWA Greeting
            {
                label: 'Uji 1: extendedTextMessage Omit Text + CTWA Greeting (quoted: null)',
                payload: {
                    extendedTextMessage: {
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Uji 1]',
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
                                containsAutoReply: true,
                                automatedGreetingMessageShown: true,
                                greetingMessageBody: '「 ✦ Pengumuman Uji 1 ✦ 」',
                                wtwaAdFormat: true
                            }
                        }
                    }
                },
                quoted: null
            },

            // UJI 2: CTWA Greeting dengan greetingMessageBody = Pesan Utama Penuh
            {
                label: 'Uji 2: CTWA Greeting Body = Pesan Lengkap',
                payload: {
                    extendedTextMessage: {
                        text: '\u200E',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Uji 2]',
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
                                containsAutoReply: true,
                                automatedGreetingMessageShown: true,
                                greetingMessageBody: `Halo Ini Pesan Iklan Uji 2\n\n${signatureXezBOT}`,
                                wtwaAdFormat: true
                            }
                        }
                    }
                },
                quoted: null
            },

            // UJI 3: ContextInfo QuotedAd (Meta Native Quoted Ad Header)
            {
                label: 'Uji 3: ContextInfo QuotedAd (Native Ad Header)',
                payload: {
                    extendedTextMessage: {
                        text: `Pesan Iklan Uji 3\n\n${signatureXezBOT}`,
                        contextInfo: {
                            quotedAd: {
                                advertiserName: 'Instagram Ad',
                                mediaType: 1,
                                jpegThumbnail: thumbnailBuffer,
                                caption: 'Iklan Instagram'
                            },
                            alwaysShowAdAttribution: true,
                            externalAdReply: {
                                title: 'Iklan Instagram [Uji 3]',
                                body: signatureXezBOT,
                                sourceType: 'ad',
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

            // UJI 4: Compact CTWA (renderLargerThumbnail: false, greeting: false)
            {
                label: 'Uji 4: Compact CTWA (renderLargerThumbnail: false)',
                payload: {
                    extendedTextMessage: {
                        text: '\u200E',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Uji 4]',
                                body: `Pesan Iklan Uji 4\n\n\n${signatureXezBOT}`,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: false,
                                showAdAttribution: true,
                                wtwaAdFormat: true,
                                containsAutoReply: true,
                                ctaPayload: 'Lihat di Instagram'
                            }
                        }
                    }
                },
                quoted: null
            },

            // UJI 5: Interactive Message Native CTWA
            {
                label: 'Uji 5: Interactive Message Native CTWA',
                payload: {
                    interactiveMessage: {
                        header: {
                            title: 'Iklan Instagram [Uji 5]',
                            hasMediaAttachment: false
                        },
                        body: {
                            text: `Pesan Iklan Uji 5\n\n${signatureXezBOT}`
                        },
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram',
                                body: signatureXezBOT,
                                sourceType: 'ad',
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

            // UJI 6: CTWA dengan automatedGreetingMessageCtaType: "CONTINUE_TO_CHAT"
            {
                label: 'Uji 6: CTWA Greeting with automatedGreetingMessageCtaType',
                payload: {
                    extendedTextMessage: {
                        text: '',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Uji 6]',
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
                                containsAutoReply: true,
                                automatedGreetingMessageShown: true,
                                greetingMessageBody: '「 ✦ Pengumuman Uji 6 ✦ 」',
                                automatedGreetingMessageCtaType: 'CONTINUE_TO_CHAT',
                                wtwaAdFormat: true
                            }
                        }
                    }
                },
                quoted: null
            },

            // UJI 7: Contact Message Carrier + CTWA contextInfo
            {
                label: 'Uji 7: Contact Carrier with CTWA ContextInfo',
                payload: {
                    contactMessage: {
                        displayName: 'Iklan Instagram',
                        vcard: `BEGIN:VCARD\nVERSION:3.0\nN:;Iklan;;;\nFN:Iklan Instagram\nORG:Meta Ads\nEND:VCARD`,
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Uji 7]',
                                body: `Pesan Iklan Uji 7\n\n\n${signatureXezBOT}`,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true,
                                wtwaAdFormat: true
                            }
                        }
                    }
                },
                quoted: null
            },

            // UJI 8: Single Card Large Banner (text: zero-width, greeting: false, quote: null)
            {
                label: 'Uji 8: Single Card Large Banner Standalone',
                payload: {
                    extendedTextMessage: {
                        text: '\u200E',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Uji 8]',
                                body: `Pesan Iklan Uji 8\n\n\n${signatureXezBOT}`,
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
            },

            // UJI 9: CTWA dengan Quoted Fake Contact persis .ads tapi text: empty
            {
                label: 'Uji 9: CTWA Quoted Contact (text: empty string)',
                payload: {
                    extendedTextMessage: {
                        text: '',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Uji 9]',
                                body: `Pesan Iklan Uji 9\n\n\n${signatureXezBOT}`,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true,
                                containsAutoReply: true,
                                automatedGreetingMessageShown: true,
                                greetingMessageBody: '「 ✦ Pengumuman Uji 9 ✦ 」',
                                wtwaAdFormat: true
                            }
                        }
                    }
                },
                quoted: fakeContactQuote
            },

            // UJI 10: Pure Protobuf direct encode tanpa text node
            {
                label: 'Uji 10: Direct Encoded Proto (Pure Ad Context)',
                payload: {
                    extendedTextMessage: {
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Uji 10]',
                                body: `Pesan Iklan Uji 10\n\n\n${signatureXezBOT}`,
                                sourceType: 'ad',
                                sourceUrl: igLink,
                                mediaUrl: hdPpsUrl,
                                originalImageUrl: hdPpsUrl,
                                thumbnailUrl: profilePicUrl || hdPpsUrl,
                                thumbnail: thumbnailBuffer,
                                mediaType: 1,
                                renderLargerThumbnail: true,
                                showAdAttribution: true,
                                containsAutoReply: true,
                                automatedGreetingMessageShown: true,
                                greetingMessageBody: `Pesan Iklan Uji 10\n\n${signatureXezBOT}`,
                                wtwaAdFormat: true
                            }
                        }
                    }
                },
                quoted: null
            }
        ];

        for (let i = 0; i < tests.length; i++) {
            const t = tests[i];
            console.log(`[TEST PROTO 10] Sending ${t.label}...`);
            try {
                const waMsg = generateWAMessageFromContent(from, t.payload, {
                    userJid,
                    quoted: t.quoted
                });
                await sock.relayMessage(from, waMsg.message, { messageId: waMsg.key.id });
            } catch (err) {
                console.error(`[TEST PROTO 10] Error on ${t.label}:`, err.message);
            }
            await sleep(1500); // 1.5 detik delay: cepat & aman anti-spam
        }

        await sock.sendMessage(from, {
            text: `> ✅ *S E L E S A I   1 0   P R O T O   T E S T*\n> \u200B\u200Bㅤ\n> \u200B\u200B✦ Semua 10 variasi proto telah dikirimkan.\n> \u200B\u200B✦ Silakan cek di HP kamu dan pilih nomor *Uji (1 - 10)* yang menghasilkan tampilan paling sempurna!`
        });
    }
};

