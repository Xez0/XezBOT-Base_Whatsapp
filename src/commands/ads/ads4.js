/**
 * .ads4 — Versi klasik .ads2 lama: extendedTextMessage text kosong +
 * fake contact quote (centang biru WA Business) + kartu iklan besar.
 * Dikirim via generateWAMessageFromContent + relayMessage.
 *
 * Pemakaian:
 *   .ads4 <pesan>        → kirim ke chat ini
 *   .ads4 --all <pesan>  → broadcast ke seluruh grup
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');
const { uploadToImgbb } = require('../../lib/imgbb');
const { initBaileys } = require('../../lib/baileys');

// Format sederhana: "<pesan> | <pengumuman>" — pengumuman opsional.
// Tanda tangan 「 ✦ XezBOT ✦ 」 mutlak, tidak bisa diubah.
function splitGreet(body) {
    const s = String(body || '');
    const idx = s.indexOf('|');
    if (idx === -1) return { clean: s.trim(), greet: null };
    return {
        clean: s.slice(0, idx).trim(),
        greet: s.slice(idx + 1).trim() || null
    };
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  handleCtwaLead4 — CTWA Ad Message Builder (extendedTextMessage kosong + quote)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

let cachedPpsUrl = null;

async function getLivePpsUrl(sock) {
    if (cachedPpsUrl) return cachedPpsUrl;

    const cachePath = path.join(process.cwd(), '.x11media/ad_hd_pps.json');
    if (fs.existsSync(cachePath)) {
        try {
            const data = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
            if (data.url) {
                cachedPpsUrl = data.url;
                return cachedPpsUrl;
            }
        } catch (_) {}
    }

    try {
        const sandboxCache = path.join(process.cwd(), '.x11media/sandbox_group.json');
        let gid = null;
        if (fs.existsSync(sandboxCache)) {
            const sdata = JSON.parse(fs.readFileSync(sandboxCache, 'utf8'));
            gid = sdata?.gid;
        }

        if (gid) {
            const pps = await sock.profilePictureUrl(gid, 'image').catch(() => null);
            if (pps) {
                cachedPpsUrl = pps;
                try {
                    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
                    fs.writeFileSync(cachePath, JSON.stringify({ url: pps, updatedAt: Date.now() }));
                } catch (_) {}
                return pps;
            }
        }
    } catch (_) {}

    try {
        const myJid = sock.user?.id || sock.authState?.creds?.me?.id;
        if (myJid) {
            const cleanJid = myJid.split(':')[0] + '@s.whatsapp.net';
            const botPps = await sock.profilePictureUrl(cleanJid, 'image').catch(() => null);
            if (botPps) return botPps;
        }
    } catch (_) {}

    return 'https://files.catbox.moe/en572v.jpg';
}

async function downloadImage(url) {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 20000,
        headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    return Buffer.from(res.data);
}

// Ambil buffer gambar: prioritas reply gambar → --img=<url> → fallbackFn
async function resolveImageInput(sock, msg, urlArg, fallbackFn) {
    const quoted = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (quoted?.imageMessage) {
        const { downloadMediaMessage } = require('@whiskeysockets/baileys');
        const buf = await downloadMediaMessage({ key: msg.key, message: quoted }, 'buffer', {});
        if (buf && buf.length) return Buffer.from(buf);
        throw new Error('gagal mengunduh gambar dari reply');
    }
    if (urlArg) return await downloadImage(urlArg);
    if (fallbackFn) {
        const b = await fallbackFn().catch(() => null);
        if (b && b.length) return b;
    }
    throw new Error('Reply sebuah gambar atau pakai --img=<url>');
}

// Ganti gambar iklan IG: upload jadi PP grup sandbox → cache URL baru
// Default beku utk gambar besar IG (one-shot restore & --img=reset)
async function getIgDefaultSource4() {
    const p = path.join(process.cwd(), '.x11media/ig_default.jpg');
    try { if (fs.existsSync(p) && fs.statSync(p).size > 0) return fs.readFileSync(p); } catch (_) {}
    try {
        const a = path.join(process.cwd(), 'src/assets/ad_default.jpg');
        if (fs.existsSync(a)) return fs.readFileSync(a);
    } catch (_) {}
    return Buffer.alloc(0);
}

async function restoreIgDefault(sock, gid) {
    const def = await getIgDefaultSource4();
    if (!def || !def.length) return;
    const cachePath = path.join(process.cwd(), '.x11media/ad_hd_pps.json');
    await sock.updateProfilePicture(gid, def);
    for (let i = 0; i < 6; i++) {
        await new Promise(r => setTimeout(r, 1500));
        const u = await sock.profilePictureUrl(gid, 'image').catch(() => null);
        if (u) {
            try {
                fs.mkdirSync(path.dirname(cachePath), { recursive: true });
                fs.writeFileSync(cachePath, JSON.stringify({ url: u, updatedAt: Date.now() }));
            } catch (_) {}
            cachedPpsUrl = u;
            console.log('[ADS4] IMG: default IG dipulihkan');
            return;
        }
    }
}

async function setIgImage(sock, buffer, opts = {}) {
    const suffix = global.sessionName && global.sessionName !== 'auth_session' ? '_' + global.sessionName : '';
    const sandboxPath = path.join(process.cwd(), '.x11media/sandbox_group' + suffix + '.json');
    const legacyPath = path.join(process.cwd(), '.x11media/sandbox_group.json');
    const cachePath = path.join(process.cwd(), '.x11media/ad_hd_pps.json');
    let gid = null;
    for (const p of [sandboxPath, legacyPath]) {
        try {
            if (fs.existsSync(p)) gid = JSON.parse(fs.readFileSync(p, 'utf8')).gid;
        } catch (_) {}
        if (gid) break;
    }
    let ok = false;
    if (gid) {
        ok = await sock.updateProfilePicture(gid, buffer)
            .then(() => true)
            .catch(e => { console.log('[ADS4] IMG: PP sandbox ditolak (' + e.message + '), bikin grup baru...'); return false; });
    }
    if (!ok) {
        const created = await sock.groupCreate('XezBOT Sandbox' + (suffix ? ' 2' : ''), []).catch(() => null);
        gid = created?.id || null;
        if (!gid) throw new Error('gagal membuat grup sandbox baru');
        try {
            fs.mkdirSync(path.dirname(sandboxPath), { recursive: true });
            fs.writeFileSync(sandboxPath, JSON.stringify({ gid, createdAt: Date.now() }));
        } catch (_) {}
        await sock.updateProfilePicture(gid, buffer);
    }
    for (let i = 0; i < 6; i++) {
        await new Promise(r => setTimeout(r, 1500));
        const url = await sock.profilePictureUrl(gid, 'image').catch(() => null);
        if (url) {
            try {
                fs.mkdirSync(path.dirname(cachePath), { recursive: true });
                fs.writeFileSync(cachePath, JSON.stringify({ url, updatedAt: Date.now() }));
            } catch (_) {}
            cachedPpsUrl = url;
            console.log('[ADS4] gambar IG baru terpasang (sekali kirim):', url.slice(0, 48) + '...');
            if (!opts.skipRestore) restoreIgDefault(sock, gid).catch(() => {});
            return url;
        }
    }
    throw new Error('URL pps belum siap setelah upload gambar');
}

async function handleCtwaLead4(sock, from, msg, baileysPro, pesanUtama, quotedMsg = null, opts = {}) {
    try {
        console.log('[ADS4] ── START ──');

        let leadContext = null;
        if (baileysPro && (baileysPro.ctx || baileysPro.extAd)) {
            leadContext = baileysPro;
            baileysPro = null;
        }

        if (!baileysPro || !baileysPro.generateWAMessageFromContent) {
            baileysPro = await initBaileys();
        }
        const { generateWAMessageFromContent } = baileysPro;

        // 1) Buat buffer thumbnail kecil dari ad_thumb.jpg (JPEG)
        let thumbnailBuffer;
        try {
            const Jimp = require('jimp');
            const thumbPath = path.join(process.cwd(), 'src/assets/ad_thumb.jpg');
            if (fs.existsSync(thumbPath)) {
                const img = await Jimp.read(thumbPath);
                img.cover(300, 300).quality(80);
                thumbnailBuffer = await img.getBufferAsync(Jimp.MIME_JPEG);
            }
        } catch (e) {
            console.log('[ADS4] Jimp resize gagal:', e.message);
        }

        if (!thumbnailBuffer) {
            const thumbPath = path.join(process.cwd(), 'src/assets/ad_thumb.jpg');
            if (fs.existsSync(thumbPath)) {
                thumbnailBuffer = fs.readFileSync(thumbPath);
            } else {
                thumbnailBuffer = Buffer.alloc(0);
            }
        }

        // 2) Ambil foto profil bot/owner untuk icon kecil di samping "Iklan"
        let profilePicUrl = null;
        try {
            const myJid = sock.user?.id || sock.authState?.creds?.me?.id;
            if (myJid) {
                const cleanJid = myJid.split(':')[0] + '@s.whatsapp.net';
                profilePicUrl = await sock.profilePictureUrl(cleanJid, 'image');
            }
        } catch (_) {}

        if (!profilePicUrl) {
            try {
                profilePicUrl = await sock.profilePictureUrl('6285748527258@s.whatsapp.net', 'image');
            } catch (_) {}
        }

        // 3) URL HD CDN Resmi WhatsApp untuk modal popup saat iklan di-klik
        const liveCdnUrl = opts.customUrl || await getLivePpsUrl(sock);
        const thumbUrl = profilePicUrl || liveCdnUrl;
        const finalMediaUrl = liveCdnUrl;

        console.log('[ADS4] thumbnailUrl:', thumbUrl);
        console.log('[ADS4] mediaUrl:', finalMediaUrl);

        // ── Metadata & Random Strings ─────────────
        const randomId = crypto.randomBytes(4).toString('hex');
        const ctwaClid = crypto.randomBytes(16).toString('hex');
        const sourceId = crypto.randomBytes(8).toString('hex');
        const invChar = '\u200E'.repeat(Math.floor(Math.random() * 3) + 1);
        const invChar2 = '\u200B'.repeat(Math.floor(Math.random() * 2) + 1);

        const igLink = `https://www.instagram.com/p/Cidl5gGPBzZ/?igsh=${randomId}`;

        // Tanpa teks banner extendedTextMessage
        const textBody = '';
        const adTitle = 'XezBOT Instagram Ads';
        const adBody = pesanUtama ? `${pesanUtama}\n\n\n「 ✦ XezBOT ✦ 」` : '「 ✦ XezBOT ✦ 」';

        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        //  BUILD PAYLOAD (Struktur .ads2 klasik: text kosong + quote)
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

                        // URL CDN WhatsApp HD (Fix popup tidak error lagi saat di-klik)
                        mediaUrl: finalMediaUrl,
                        originalImageUrl: finalMediaUrl,

                        thumbnailUrl: thumbUrl,
                        thumbnail: thumbnailBuffer,

                        mediaType: 1,
                        renderLargerThumbnail: true,
                        showAdAttribution: true,
                        containsAutoReply: true,
                        automatedGreetingMessageShown: true,
                        greetingMessageBody: opts.greet ? `${opts.greet}${invChar}` : `「 ✦ 𝙿𝚎𝚗𝚐𝚞𝚖𝚞𝚖𝚊𝚗 ✦ 」${invChar}`,
                        wtwaAdFormat: true,
                        ctwaClid,
                        sourceId,
                        adSequenceNumber: Math.floor(Math.random() * 9999) + 1,
                    }
                }
            }
        };

        // ── Relay Message (dengan Fake Contact Quote) ─────────────
        const userJid = sock.user?.id || sock.authState?.creds?.me?.id;
        const waMsg = generateWAMessageFromContent(from, content, { userJid, quoted: quotedMsg ?? msg });
        await sock.relayMessage(from, waMsg.message, { messageId: waMsg.key.id });
        console.log('[ADS4] ── SENT OK ──');

        return true;
    } catch (err) {
        console.error('[ADS4] Error:', err);
        return false;
    }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Command: .ads4
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

module.exports = {
    name: 'ads4',
    aliases: ['ad4', 'iklan4'],
    ownerOnly: true,
    getLivePpsUrl,
    description: 'Kartu iklan Instagram klasik (.ads2 lama: text kosong + quote) (Owner Only)',
    async execute({ sock, from, msg, args, isOwner, usedPrefix, text, config }) {
        if (!isOwner) return;

        if (args.length === 0) {
            const usageText = `📢 *U S A G E  —  .ads4*

✦ *${usedPrefix}ads4 <pesan>* — Iklan Instagram versi klasik ke chat ini
✦ *${usedPrefix}ads4 --all <pesan>* — Broadcast ke seluruh grup
✦ *${usedPrefix}ads4 -s <pesan>* — Silent: pesan command dihapus

🖼️ *Ganti Gambar Iklan* (sekali kirim)
✦ Reply gambar + *${usedPrefix}ads4 --img <pesan>*
✦ *${usedPrefix}ads4 --img=<url> <pesan>*
✦ *${usedPrefix}ads4 --img=reset* — kembalikan gambar default

🛠️ *Pengumuman Custom*
✦ Tambahkan *| <pengumuman>* di belakang pesan

📋 *Contoh*
✦ *${usedPrefix}ads4 Jual murah hari ini*
✦ *${usedPrefix}ads4 Limited edition | Info Resmi*
✦ *${usedPrefix}ads4 --all Promo nasional*
✦ *${usedPrefix}ads4 -s Jual murah hari ini*

_Tanda tangan 「 ✦ XezBOT ✦ 」 bersifat tetap._`;
            await sock.sendMessage(from, { text: usageText }, { quoted: msg });
            return;
        }

        // -s / --silent: hapus pesan command untuk semua
        const silent = /(^|\s)-{1,2}s(?:ilent)?(?=\s|$)/i.test(String(text || ''));
        if (silent) {
            await sock.sendMessage(from, { delete: msg.key }).catch(() => {});
        }

        // Parsing: buang token command → opsi custom → --all → sisa = pesan
        let body = String(text || '').trim().replace(/^[.!/]\s*ads4\b/i, '').trim();
        body = body.replace(/(^|\s)-{1,2}s(?:ilent)?(?=\s|$)/gi, ' ').trim();
        const imgUrl = (body.match(/--?(?:setimg|img|image)=(\S+)/i) || [])[1] || null;
        const wantSetImg = /(^|\s)--?(?:setimg|img|image)(?=\s|$)/i.test(body) || !!imgUrl;
        body = body.replace(/(^|\s)--?(?:setimg|img|image)(?=\s|$)/gi, ' ')
                   .replace(/(^|\s)--?(?:setimg|img|image)=\S+/gi, ' ')
                   .trim();

        const { clean, greet } = splitGreet(body);
        body = clean;

        let isBroadcast = false;
        if (/(^|\s)(--all|-all)(?=\s|$)/i.test(body)) {
            isBroadcast = true;
            body = body.replace(/(^|\s)(--all|-all)(?=\s|$)/gi, ' ').trim();
        }

        if (!body && !greet) {
            await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Pesan iklan tidak boleh kosong!_' }, { quoted: msg });
            return;
        }

        const formattedMessage = body.replace(/\\n/g, '\n');
        let customUrl = null;

        // ── FAKE CONTACT QUOTE (centang biru WA Business) ──────────
        const ownerNumber = '6285748527258';
        const contactName = config?.botName ?? 'XezBOT';

        const fakeContactQuote = {
            key: {
                fromMe: false,
                participant: '0@s.whatsapp.net',
                remoteJid: '0@s.whatsapp.net',
                id: 'ADS4-' + Math.random().toString(36).substring(2, 10).toUpperCase()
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
        // ───────────────────────────────────────────────────────────────────

        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

            if (wantSetImg) {
                const isReset = /^(reset|default)$/i.test(imgUrl || '');
                if (isReset) {
                    await setIgImage(sock, await getIgDefaultSource4(), { skipRestore: true });
                } else {
                    customUrl = await uploadToImgbb(await resolveImageInput(sock, msg, imgUrl, null));
                    console.log('[ADS4] IMG one-shot (imgbb):', String(customUrl).slice(0, 48) + '...');
                }
            }

            const customOpts = { greet, customUrl };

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
                    text: `> ​​🚀 *B R O A D C A S T   A D S   4*\n> \u200B\u200Bㅤ\n> \u200B\u200BSedang menyebarkan iklan ke *${groups.length} grup*...\n> \u200B\u200B_Estimasi selesai: ${groups.length * 1.5} - ${groups.length * 2.5} detik._`
                }, { quoted: msg });

                let successCount = 0, failCount = 0;

                for (const groupJid of groups) {
                    try {
                        const success = await handleCtwaLead4(sock, groupJid, null, baileysPro, formattedMessage, fakeContactQuote, customOpts);
                        success ? successCount++ : failCount++;
                    } catch (err) {
                        console.error(`[ADS4 BC] Gagal kirim ke ${groupJid}:`, err);
                        failCount++;
                    }
                    await new Promise(r => setTimeout(r, Math.floor(Math.random() * 1000) + 1500));
                }

                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
                await sock.sendMessage(from, {
                    text: `> ​​📊 *B R O A D C A S T   R E S U L T*\n> \u200B\u200Bㅤ\n> \u200B\u200B✦ Sukses: *${successCount}*\n> \u200B\u200B✦ Gagal: *${failCount}*\n> \u200B\u200B✦ Total Grup: *${groups.length}*`
                }, { quoted: msg });

            } else {
                const success = await handleCtwaLead4(sock, from, msg, baileysPro, formattedMessage, fakeContactQuote, customOpts);
                if (success) {
                    await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
                } else {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
                    await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Gagal mengirim iklan ke chat ini._' }, { quoted: msg });
                }
            }

        } catch (err) {
            console.error('[ADS4] Command Error:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
            await sock.sendMessage(from, { text: `> ​​❌ *E R R O R*\n> \u200B\u200B_Terjadi kesalahan: ${err.message}_` }, { quoted: msg });
        }
    }
};

