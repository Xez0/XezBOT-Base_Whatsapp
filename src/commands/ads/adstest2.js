const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { initBaileys } = require('../../lib/baileys');

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Alternative CTWA / Ad Methods Testing
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

module.exports = {
    name: 'adstest2',
    aliases: ['testads2'],
    ownerOnly: true,
    description: 'Mengirim 5 metode alternatif CTWA Ads tanpa gelembung kedua (Owner Only)',
    async execute({ sock, from, msg, isOwner }) {
        if (!isOwner) return;

        const baileysPro = await initBaileys();
        const { generateWAMessageFromContent } = baileysPro;

        await sock.sendMessage(from, { react: { text: '🧪', key: msg.key } });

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

        const methods = [
            // METODE 1: Compact CTWA (renderLargerThumbnail: false, thumbnail kecil di kiri)
            {
                name: 'Metode 1: Compact CTWA (Thumb Kecil di Kiri, Tanpa Bubble Kedua)',
                payload: {
                    extendedTextMessage: {
                        text: '\u200E',
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Metode 1]',
                                body: `Halo Test 1\n\n\n${signatureXezBOT}`,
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
                                containsAutoReply: true
                            }
                        }
                    }
                }
            },

            // METODE 2: Native Interactive Button CTA Message
            {
                name: 'Metode 2: Native Interactive Card (Tombol CTA Buka Instagram)',
                payload: {
                    interactiveMessage: {
                        header: {
                            title: 'Iklan Instagram [Metode 2]',
                            hasMediaAttachment: false
                        },
                        body: {
                            text: `Halo Test 2\n\nSelamat datang di layanan kami.`
                        },
                        footer: {
                            text: signatureXezBOT
                        },
                        nativeFlowMessage: {
                            buttons: [
                                {
                                    name: 'cta_url',
                                    buttonParamsJson: JSON.stringify({
                                        display_text: 'Lihat di Instagram ↗',
                                        url: igLink,
                                        merchant_url: igLink
                                    })
                                }
                            ]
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
                }
            },

            // METODE 3: CTWA with WhatsApp Catalog/Business Ad Attribution
            {
                name: 'Metode 3: CTWA Business Ad Format',
                payload: {
                    extendedTextMessage: {
                        text: `Halo Test 3\n\n\n${signatureXezBOT}`,
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Metode 3]',
                                body: 'Lihat detail promo',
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
                }
            },

            // METODE 4: Pure Ad Card with Text inside Title & Body
            {
                name: 'Metode 4: Title + Body Embedded Ad Card',
                payload: {
                    extendedTextMessage: {
                        text: '\u200B',
                        contextInfo: {
                            externalAdReply: {
                                title: '📢 Halo Test 4',
                                body: `Iklan Instagram\n\n${signatureXezBOT}`,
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
                                ctaPayload: 'Lihat di Instagram'
                            }
                        }
                    }
                }
            },

            // METODE 5: Compact WhatsApp Link Card (renderLargerThumbnail: false, text terisi)
            {
                name: 'Metode 5: Compact Card dengan Teks Chat',
                payload: {
                    extendedTextMessage: {
                        text: `Halo Test 5\n\n${signatureXezBOT}`,
                        contextInfo: {
                            externalAdReply: {
                                title: 'Iklan Instagram [Metode 5]',
                                body: 'instagram.com',
                                sourceType: 'ad',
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
                }
            }
        ];

        for (let i = 0; i < methods.length; i++) {
            const m = methods[i];
            console.log(`[TEST ADS 2] Sending ${m.name}...`);
            try {
                const waMsg = generateWAMessageFromContent(from, m.payload, {
                    userJid,
                    quoted: null
                });
                await sock.relayMessage(from, waMsg.message, { messageId: waMsg.key.id });
            } catch (err) {
                console.error(`[TEST ADS 2] Error on ${m.name}:`, err.message);
            }
            await sleep(2500);
        }

        await sock.sendMessage(from, {
            text: `> ✅ *S E L E S A I   5   M E T O D E   A L T E R N A T I F*\n> \u200B\u200Bㅤ\n> \u200B\u200B✦ Semua 5 metode telah dikirim ke chat ini.\n> \u200B\u200B✦ Silakan cek di HP & WhatsApp Web kamu, lalu pilih nomor *Metode* mana yang tampilannya paling pas!`
        });
    }
};

