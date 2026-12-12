const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { initBaileys } = require('../../lib/baileys');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

module.exports = {
    name: 'adshack',
    aliases: ['adsglitch', 'adexploit'],
    ownerOnly: true,
    description: 'Menguji 10 exploit/glitch rendering WhatsApp untuk menghilangkan gelembung kedua secara paksa (Owner Only)',
    async execute({ sock, from, msg, isOwner }) {
        if (!isOwner) return;

        const baileysPro = await initBaileys();
        const { generateWAMessageFromContent } = baileysPro;

        await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } });
        await sock.sendMessage(from, {
            text: `> ⚡ *M E N G U J I   1 0   G L I T C H / E X P L O I T   C E L A H   W A*\n> \u200B\u200Bㅤ\n> \u200B\u200BSedang mengeksekusi 10 teknik exploit rendering WhatsApp untuk meremukkan gelembung chat kedua.\n> \u200B\u200BCek di HP kamu mana yang berhasil memunculkan *HANYA KARTU HIJAU SAJA*!`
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

        // Base Ad Reply Header
        const baseAdReply = {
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
            showAdAttribution: true,
            containsAutoReply: true,
            automatedGreetingMessageShown: true,
            greetingMessageBody: '「 ✦ Pengumuman Iklan ✦ 」',
            wtwaAdFormat: true
        };

        const exploits = [
            // EXPLOIT 1: Invisible Empty vCard Collapse
            // Mengirim contactMessage dengan vcard kosong agar card kontak tidak di-render sama sekali
            {
                name: 'Exploit 1: Empty vCard Collapse Carrier',
                payload: {
                    contactMessage: {
                        displayName: '\u200E',
                        vcard: '',
                        contextInfo: {
                            externalAdReply: { ...baseAdReply, title: 'Iklan Instagram [Exploit 1]' }
                        }
                    }
                }
            },

            // EXPLOIT 2: Zero Location Ghost Carrier
            // Mengirim locationMessage dengan koordinat 0,0 dan tanpa nama
            {
                name: 'Exploit 2: Zero Location Ghost Carrier',
                payload: {
                    locationMessage: {
                        degreesLatitude: 0,
                        degreesLongitude: 0,
                        name: '\u200E',
                        contextInfo: {
                            externalAdReply: { ...baseAdReply, title: 'Iklan Instagram [Exploit 2]' }
                        }
                    }
                }
            },

            // EXPLOIT 3: FutureProof Container Message (viewOnceMessageV2)
            // Membungkus pesan ke dalam future proof container
            {
                name: 'Exploit 3: FutureProof Container',
                payload: {
                    viewOnceMessageV2: {
                        message: {
                            extendedTextMessage: {
                                text: '',
                                contextInfo: {
                                    externalAdReply: { ...baseAdReply, title: 'Iklan Instagram [Exploit 3]' }
                                }
                            }
                        }
                    }
                }
            },

            // EXPLOIT 4: Group Invite Ghost (Broken Invite Code)
            // Mengirim groupInviteMessage palsu yang runtuh karena null
            {
                name: 'Exploit 4: Broken Group Invite Ghost',
                payload: {
                    groupInviteMessage: {
                        groupJid: '0@g.us',
                        inviteCode: '',
                        inviteExpiration: 0,
                        groupName: '\u200E',
                        contextInfo: {
                            externalAdReply: { ...baseAdReply, title: 'Iklan Instagram [Exploit 4]' }
                        }
                    }
                }
            },

            // EXPLOIT 5: RTL + Word Joiner Negative Space Override
            // Memanfaatkan escape sequence Unicode untuk menyembunyikan TextView
            {
                name: 'Exploit 5: RTL Word Joiner Negative Space (\u202E\u2060)',
                payload: {
                    extendedTextMessage: {
                        text: '\u202E\u2060\u200B\uFEFF',
                        contextInfo: {
                            externalAdReply: { ...baseAdReply, title: 'Iklan Instagram [Exploit 5]' }
                        }
                    }
                }
            },

            // EXPLOIT 6: Bot Forwarded Message Wrapper (Meta AI Ghost Wrapper)
            // Mengelabui WhatsApp agar merender sebagai AI message
            {
                name: 'Exploit 6: Bot Forwarded AI Wrapper',
                payload: {
                    botForwardedMessage: {
                        message: {
                            extendedTextMessage: {
                                text: '',
                                contextInfo: {
                                    externalAdReply: { ...baseAdReply, title: 'Iklan Instagram [Exploit 6]' }
                                }
                            }
                        }
                    }
                }
            },

            // EXPLOIT 7: Zero-byte Audio / PTV Ghost
            {
                name: 'Exploit 7: LiveLocation Invisible Ghost',
                payload: {
                    liveLocationMessage: {
                        degreesLatitude: 0,
                        degreesLongitude: 0,
                        accuracyInMeters: 0,
                        speedInMps: 0,
                        degreesClockwiseFromMagneticNorth: 0,
                        caption: '',
                        sequenceNumber: 0,
                        timeOffset: 0,
                        contextInfo: {
                            externalAdReply: { ...baseAdReply, title: 'Iklan Instagram [Exploit 7]' }
                        }
                    }
                }
            },

            // EXPLOIT 8: Null Conversation Carrier (proto conversation raw)
            {
                name: 'Exploit 8: Pure Conversation Null Node',
                payload: {
                    conversation: '',
                    messageContextInfo: {
                        deviceListMetadata: {
                            senderKeyHash: crypto.randomBytes(32),
                            senderTimestamp: Date.now()
                        }
                    }
                }
            },

            // EXPLOIT 9: Product Message Ghost Carrier
            {
                name: 'Exploit 9: Product Ghost Carrier',
                payload: {
                    productMessage: {
                        product: {
                            productId: '0',
                            title: '\u200E',
                            currencyCode: 'IDR',
                            priceAmount1000: 0
                        },
                        businessOwnerJid: '0@s.whatsapp.net',
                        contextInfo: {
                            externalAdReply: { ...baseAdReply, title: 'Iklan Instagram [Exploit 9]' }
                        }
                    }
                }
            },

            // EXPLOIT 10: Self-Referencing Quoted Ad Exploit (Context QuotedAd Only)
            {
                name: 'Exploit 10: Self-Referencing QuotedAd Exploit',
                payload: {
                    extendedTextMessage: {
                        text: '\u200E',
                        contextInfo: {
                            quotedAd: {
                                advertiserName: 'Iklan Instagram',
                                mediaType: 1,
                                jpegThumbnail: thumbnailBuffer,
                                caption: '「 ✦ Pengumuman Iklan ✦ 」'
                            },
                            alwaysShowAdAttribution: true,
                            externalAdReply: { ...baseAdReply, title: 'Iklan Instagram [Exploit 10]' }
                        }
                    }
                }
            }
        ];

        for (let i = 0; i < exploits.length; i++) {
            const exp = exploits[i];
            console.log(`[EXPLOIT ADS] Sending ${exp.name}...`);
            try {
                const waMsg = generateWAMessageFromContent(from, exp.payload, {
                    userJid,
                    quoted: null
                });
                await sock.relayMessage(from, waMsg.message, { messageId: waMsg.key.id });
            } catch (err) {
                console.error(`[EXPLOIT ADS] Error on ${exp.name}:`, err.message);
            }
            await sleep(1500);
        }

        await sock.sendMessage(from, {
            text: `> ⚡ *S E L E S A I   1 0   E X P L O I T   T E S T*\n> \u200B\u200Bㅤ\n> \u200B\u200B✦ Semua 10 exploit telah dikirimkan.\n> \u200B\u200B✦ Cek di HP kamu, apakah ada nomor Exploit yang berhasil me-render HANYA KARTU HIJAU tanpa gelembung chat kedua!`
        });
    }
};

