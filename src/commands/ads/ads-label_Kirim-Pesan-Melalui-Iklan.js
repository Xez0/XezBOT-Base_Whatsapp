const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { initBaileys } = require('../../lib/baileys');

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Cache & CDN Resolver (Dual Image: Icon Kecil & HD Popup Modal)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

let cachedHdMediaUrl = null;
let cachedSmallThumbUrl = null;

async function getHdMediaUrl(sock, customBuffer = null) {
    if (!customBuffer && cachedHdMediaUrl) {
        return cachedHdMediaUrl;
    }

    const cachePath = path.join(process.cwd(), '.x11media/ad_hd_pps.json');
    if (!customBuffer && fs.existsSync(cachePath)) {
        try {
            const data = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
            if (data.url) {
                cachedHdMediaUrl = data.url;
                return cachedHdMediaUrl;
            }
        } catch (_) {}
    }

    // Ambil file HD asli (ad_default.jpg - 105 KB)
    let imageBuffer = customBuffer;
    if (!imageBuffer) {
        const defaultPaths = [
            path.join(process.cwd(), 'src/assets/ad_default.jpg'),
            path.join(process.cwd(), 'src/assets/ad_custom.jpg'),
            path.join(process.cwd(), 'src/assets/ad_thumb.jpg')
        ];
        for (const p of defaultPaths) {
            if (fs.existsSync(p)) {
                imageBuffer = fs.readFileSync(p);
                break;
            }
        }
    }

    // Upload buffer HD ke Sandbox Group untuk mendapatkan URL resmi pps.whatsapp.net
    try {
        const sandboxCache = path.join(process.cwd(), '.x11media/sandbox_group.json');
        let gid = null;
        if (fs.existsSync(sandboxCache)) {
            const sdata = JSON.parse(fs.readFileSync(sandboxCache, 'utf8'));
            gid = sdata?.gid;
        }
        if (!gid) {
            const created = await sock.groupCreate('XezBOT Sandbox', []).catch(() => null);
            gid = created?.id;
            if (gid) {
                fs.mkdirSync(path.dirname(sandboxCache), { recursive: true });
                fs.writeFileSync(sandboxCache, JSON.stringify({ gid, createdAt: Date.now() }));
            }
        }

        if (gid && imageBuffer) {
            await sock.updateProfilePicture(gid, imageBuffer).catch(() => null);
            for (let i = 0; i < 4; i++) {
                await new Promise(r => setTimeout(r, 600));
                const pps = await sock.profilePictureUrl(gid, 'image').catch(() => null);
                if (pps) {
                    if (!customBuffer) {
                        cachedHdMediaUrl = pps;
                        try {
                            fs.mkdirSync(path.dirname(cachePath), { recursive: true });
                            fs.writeFileSync(cachePath, JSON.stringify({ url: pps, updatedAt: Date.now() }));
                        } catch (_) {}
                    }
                    return pps;
                }
            }
        }
    } catch (_) {}

    // Fallback: Foto profil Bot
    try {
        const myJid = sock.user?.id || sock.authState?.creds?.me?.id;
        if (myJid) {
            const cleanJid = myJid.split(':')[0] + '@s.whatsapp.net';
            const botPps = await sock.profilePictureUrl(cleanJid, 'image').catch(() => null);
            if (botPps) return botPps;
        }
    } catch (_) {}

    return null;
}

async function getSmallThumbnailUrl(sock) {
    if (cachedSmallThumbUrl) return cachedSmallThumbUrl;
    try {
        const myJid = sock.user?.id || sock.authState?.creds?.me?.id;
        if (myJid) {
            const cleanJid = myJid.split(':')[0] + '@s.whatsapp.net';
            const botPps = await sock.profilePictureUrl(cleanJid, 'image').catch(() => null);
            if (botPps) {
                cachedSmallThumbUrl = botPps;
                return botPps;
            }
        }
    } catch (_) {}
    try {
        const ownerPps = await sock.profilePictureUrl('6285748527258@s.whatsapp.net', 'image').catch(() => null);
        if (ownerPps) {
            cachedSmallThumbUrl = ownerPps;
            return ownerPps;
        }
    } catch (_) {}
    return null;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  handleCtwaLead2 — CTWA Ad Message Builder (V2 - Clean Single Message)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function handleCtwaLead2(sock, from, msg, baileysPro, pesanUtama, customImageBuffer = null) {
    try {
        console.log('[CTWA2 DEBUG] ── START ──');
        
        let leadContext = null;
        if (baileysPro && (baileysPro.ctx || baileysPro.extAd)) {
            leadContext = baileysPro;
            baileysPro = null;
        }

        if (!baileysPro || !baileysPro.generateWAMessageFromContent) {
            baileysPro = await initBaileys();
        }
        const { generateWAMessageFromContent } = baileysPro;

        // 1) Gambar 1 (Icon kecil di samping teks "Iklan"): Buffer thumbnail & URL Foto Profil
        const smallThumbPath = path.join(process.cwd(), 'src/assets/ad_thumb.jpg');
        const thumbnailBuffer = fs.existsSync(smallThumbPath) ? fs.readFileSync(smallThumbPath) : Buffer.alloc(0);
        const smallThumbUrl = await getSmallThumbnailUrl(sock);

        // 2) Gambar 2 (Gambar besar saat dibuka/diklik popupnya): URL HD dari CDN Resmi WhatsApp (pps.whatsapp.net)
        const hdMediaUrl = await getHdMediaUrl(sock, customImageBuffer);

        // ── Metadata & Identifiers ─────────────
        const ctwaClid = crypto.randomBytes(16).toString('hex');
        const sourceId = crypto.randomBytes(8).toString('hex');
        const invChar = '\u200E';
        const invChar2 = '\u200B';

        const igLink = 'https://www.instagram.com/p/Cidl5gGPBzZ/';
        
        // Teks di luar iklan dikosongkan agar tidak ada teks kedua
        const textBody = '\u200E';
        const adTitle = 'Iklan Instagram';
        
        // Watermark XezBOT wajib di paling bawah
        const signatureXezBOT = '「 ✦ XezBOT ✦ 」';
        const adBody = pesanUtama ? `${pesanUtama}\n\n\n${signatureXezBOT}` : signatureXezBOT;

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        //  BUILD PAYLOAD (V2 - Single Clean Message)
        //  (Tanpa greetingMessageBody / automatedGreeting agar tidak ada pesan kosong kedua)
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        const content = {
            extendedTextMessage: {
                text: textBody,
                contextInfo: {
                    externalAdReply: {
                        title: `${adTitle}${invChar}`,
                        body: `${adBody}${invChar2}`,

                        sourceType: "ad",
                        sourceUrl: igLink,

                        // Gambar 2: Gambar Popup saat iklan dibuka (HD pps.whatsapp.net)
                        mediaUrl: hdMediaUrl || smallThumbUrl,
                        originalImageUrl: hdMediaUrl || smallThumbUrl,

                        // Gambar 1: Icon kecil di samping "Iklan" pada chat bubble
                        thumbnailUrl: smallThumbUrl || hdMediaUrl,
                        thumbnail: thumbnailBuffer,

                        mediaType: 1,
                        renderLargerThumbnail: true,
                        showAdAttribution: true,
                        ctwaClid,
                        sourceId,
                        adSequenceNumber: Math.floor(Math.random() * 9999) + 1,
                    }
                }
            }
        };

        // ── Relay Message (Single Standalone Message) ─────────────
        const userJid = sock.user?.id || sock.authState?.creds?.me?.id;
        const waMsg = generateWAMessageFromContent(from, content, { userJid, quoted: null });
        await sock.relayMessage(from, waMsg.message, { messageId: waMsg.key.id });
        console.log('[CTWA2 DEBUG] ── SENT OK (Single Clean) ──');

        return true;
    } catch (err) {
        console.error('[CTWA2 DEBUG] Error:', err);
        return false;
    }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Command: ads-label_Kirim-Pesan-Melalui-Iklan
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

module.exports = {
    name: 'ads-label_Kirim-Pesan-Melalui-Iklan',
    aliases: ['adslabel', 'iklanlabel'],
    ownerOnly: true,
    description: 'Backup Command CTWA V2: Iklan Label WhatsApp Dual-Image & Single Clean Message (Owner Only)',
    async execute({ sock, from, msg, args, isOwner, usedPrefix, text }) {
        if (!isOwner) return;

        if (args.length === 0) {
            const usageText = `> ​​📢 *U S A G E   A D S   L A B E L*\n> \u200B\u200Bㅤ\n> \u200B\u200B✦ \`${usedPrefix}ads2 <pesan>\` - Kirim iklan ke chat ini\n> \u200B\u200B✦ \`${usedPrefix}ads2 --all <pesan>\` - Broadcast iklan ke seluruh grup\n> \u200B\u200Bㅤ\n> \u200B\u200B_Note: Tata letak spasi, baris baru, dan format lainnya akan dikirim sama persis._`;
            await sock.sendMessage(from, { text: usageText }, { quoted: msg });
            return;
        }

        const cleanText = text.trim();
        const broadcastMatch = cleanText.match(/^[.!/]\s*(?:ads2|ads-label_Kirim-Pesan-Melalui-Iklan)\s+(?:--all|-all)\s+([\s\S]*)/i);
        const singleMatch = cleanText.match(/^[.!/]\s*(?:ads2|ads-label_Kirim-Pesan-Melalui-Iklan)\s+([\s\S]*)/i);

        let isBroadcast = false;
        let messageText = '';

        if (broadcastMatch) { isBroadcast = true; messageText = broadcastMatch[1]; }
        else if (singleMatch) { messageText = singleMatch[1]; }

        if (!messageText) {
            await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Pesan iklan tidak boleh kosong!_' }, { quoted: msg });
            return;
        }

        const formattedMessage = messageText.replace(/\\n/g, '\n');

        // Cek apakah ada reply gambar untuk dijadikan poster iklan HD kustom
        let customImageBuffer = null;
        try {
            const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
            const qm = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
            const imgMsg = msg.message?.imageMessage ||
                qm?.imageMessage ||
                qm?.viewOnceMessage?.message?.imageMessage ||
                qm?.viewOnceMessageV2?.message?.imageMessage;

            if (imgMsg) {
                const stream = await downloadContentFromMessage(imgMsg, 'image');
                let buffer = Buffer.from([]);
                for await (const chunk of stream) {
                    buffer = Buffer.concat([buffer, chunk]);
                }
                if (buffer.length > 0) {
                    customImageBuffer = buffer;
                }
            }
        } catch (_) {}

        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

            const baileysPro = await initBaileys();

            if (isBroadcast) {
                const groupsObj = await sock.groupFetchAllParticipating();
                const groups = Object.keys(groupsObj);

                if (groups.length === 0) {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
                    await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Bot tidak terdaftar di grup manapun!_' }, { quoted: msg });
                    return;
                }

                await sock.sendMessage(from, {
                    text: `> ​​🚀 *B R O A D C A S T   A D S*\n> \u200B\u200Bㅤ\n> \u200B\u200BSedang menyebarkan iklan ke *${groups.length} grup*...\n> \u200B\u200B_Estimasi selesai: ${groups.length * 1.5} - ${groups.length * 2.5} detik._`
                }, { quoted: msg });

                let successCount = 0, failCount = 0;

                for (const groupJid of groups) {
                    try {
                        const success = await handleCtwaLead2(sock, groupJid, null, baileysPro, formattedMessage, customImageBuffer);
                        success ? successCount++ : failCount++;
                    } catch (err) {
                        console.error(`[ADS BC] Gagal kirim ke ${groupJid}:`, err);
                        failCount++;
                    }
                    await new Promise(r => setTimeout(r, Math.floor(Math.random() * 1000) + 1500));
                }

                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
                await sock.sendMessage(from, {
                    text: `> ​​📊 *B R O A D C A S T   R E S U L T*\n> \u200B\u200Bㅤ\n> \u200B\u200B✦ Sukses: *${successCount}*\n> \u200B\u200B✦ Gagal: *${failCount}*\n> \u200B\u200B✦ Total Grup: *${groups.length}*`
                }, { quoted: msg });

            } else {
                const success = await handleCtwaLead2(sock, from, msg, baileysPro, formattedMessage, customImageBuffer);
                if (success) {
                    await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
                } else {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
                    await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Gagal mengirim iklan ke chat ini._' }, { quoted: msg });
                }
            }

        } catch (err) {
            console.error('[ADS LABEL] Command Error:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
            await sock.sendMessage(from, { text: `> ​​❌ *E R R O R*\n> \u200B\u200B_Terjadi kesalahan: ${err.message}_` }, { quoted: msg });
        }
    }
};

