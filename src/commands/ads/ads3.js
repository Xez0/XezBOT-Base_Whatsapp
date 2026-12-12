/**
 * .ads3 — Kirim kartu album ber-atribusi iklan (albumMessage + externalAdReply)
 *
 * Struktur asli dipertahankan (albumMessage + SKDM, khusus grup).
 * METODE LINK gambar besar sama persis dengan .ads2 (PP grup sandbox → URL
 * pps.whatsapp.net resmi), tapi dengan GRUP SANDBOX MILIK SENDIRI supaya
 * gambarnya tidak menimpa/menimpa-timpa dengan .ads2:
 *   1. gambar sumber = gambar yang dipakai .menu (AD_IMG_URL), disalin lokal
 *      di .x11media/ads3_source.jpg
 *   2. grup sandbox khusus ads3 dibuat 1x (.x11media/sandbox_group_ads3.json)
 *   3. gambar dipasang sebagai PP grup itu → dipoll sampai URL pps siap
 *   4. URL di-cache di .x11media/ads3_pps.json; --setimg untuk paksa ulang
 * Icon kecil pakai gambar yang sama: thumbnailUrl = URL pps sandbox,
 * buffer thumbnail = gambar sumber 300x300 (Jimp).
 * Fallback: bila sandbox ads3 gagal, pakai rantai getLivePpsUrl milik .ads2.
 *
 * Pemakaian:
 *   .ads3              → kirim ke grup saat ini
 *   .ads3 <teks>       → custom body (default watermark 「 ✦ XezBOT ✦ 」)
 *   .ads3 --setimg     → paksa upload ulang gambar ke sandbox (URL pps fresh)
 *   .ads3 --setpp      → paksa ganti ulang foto profil bot dari PP_SOURCE_URL
 */

'use strict';
const { uploadToImgbb } = require('../../lib/imgbb');

const crypto = require('crypto');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { getLivePpsUrl } = require('./ads2');

// Gambar iklan ads3 — sama dengan yang dipakai .menu (icon kecil & besar)
const AD_IMG_URL = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';
// Gambar PP bot1 (hanya untuk PP bot via --setpp; tidak dipakai di kartu iklan)
const PP_SOURCE_URL = 'https://n.uguu.se/xkQajbBe.jpg';
const SOURCE_URL = 'https://www.facebook.com';
const SIGNATURE_XEZBOT = '「 ✦ XezBOT ✦ 」';

const X11_DIR = path.join(process.cwd(), '.x11media');
const PP_FLAG_PATH = path.join(X11_DIR, 'ads3_pp_flag.json');
const SRC_IMG_PATH = path.join(X11_DIR, 'ads3_source.jpg');
const SANDBOX_PATH = path.join(X11_DIR, 'sandbox_group_ads3.json');
const PPS_CACHE_PATH = path.join(X11_DIR, 'ads3_pps.json');

async function downloadImage(url) {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 20000,
        headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    return Buffer.from(res.data);
}

// Salin gambar sumber ke file lokal
async function getSourceImage() {
    try {
        if (fs.existsSync(SRC_IMG_PATH) && fs.statSync(SRC_IMG_PATH).size > 0) {
            return fs.readFileSync(SRC_IMG_PATH);
        }
    } catch (_) {}
    const raw = await downloadImage(AD_IMG_URL);
    try {
        fs.mkdirSync(X11_DIR, { recursive: true });
        fs.writeFileSync(SRC_IMG_PATH, raw);
    } catch (_) {}
    return raw;
}

// Icon kecil: salinan DEFAULT yang DIBEKUKAN (terpisah dari gambar besar)
// agar --img hanya mengganti gambar besar, icon kecil tetap default.
const ICON_IMG_PATH = path.join(X11_DIR, 'ads3_icon_default.jpg');

async function getIconSource() {
    try {
        if (fs.existsSync(ICON_IMG_PATH) && fs.statSync(ICON_IMG_PATH).size > 0) {
            return fs.readFileSync(ICON_IMG_PATH);
        }
    } catch (_) {}
    const raw = await downloadImage(AD_IMG_URL);
    try {
        fs.mkdirSync(X11_DIR, { recursive: true });
        fs.writeFileSync(ICON_IMG_PATH, raw);
    } catch (_) {}
    return raw;
}

// Icon kecil (buffer) — gambar sumber yang sama, 300x300 (Jimp, fallback sharp)
async function makeThumbBuffer(raw) {
    try {
        const Jimp = require('jimp');
        const img = await Jimp.read(raw);
        img.cover(300, 300).quality(80);
        return await img.getBufferAsync(Jimp.MIME_JPEG);
    } catch (_) {}
    try {
        const sharp = require('sharp');
        return await sharp(raw).resize(300, 300, { fit: 'cover' }).jpeg({ quality: 80 }).toBuffer();
    } catch (_) {}
    return raw;
}

function writeJson(p, obj) {
    try {
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, JSON.stringify(obj));
    } catch (_) {}
}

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

// Pastikan PP bot1 terpasang (sekali saja; --setpp untuk paksa ulang).
// Prioritas sumber: file override .x11media/bot1_pp.jpg (dipasang manual),
// else unduh dari PP_SOURCE_URL.
async function ensureBotPP(sock, force) {
    if (!force && fs.existsSync(PP_FLAG_PATH)) return;
    const override = path.join(X11_DIR, 'bot1_pp.jpg');
    let raw = null;
    let src = PP_SOURCE_URL;
    try {
        if (fs.existsSync(override) && fs.statSync(override).size > 0) {
            raw = fs.readFileSync(override);
            src = 'file ' + override;
        }
    } catch (_) {}
    if (!raw) raw = await downloadImage(PP_SOURCE_URL);
    const meJid = String(sock.user?.id || '').split(':')[0] + '@s.whatsapp.net';
    await sock.updateProfilePicture(meJid, raw);
    writeJson(PP_FLAG_PATH, { setAt: Date.now(), src });
    console.log('[ADS3] PP bot1 diganti dari', src);
}

// Grup sandbox MILIK ads3 (buat 1x; tidak dipakai bot lain)
async function getAds3Sandbox(sock) {
    try {
        if (fs.existsSync(SANDBOX_PATH)) {
            const { gid } = JSON.parse(fs.readFileSync(SANDBOX_PATH, 'utf8'));
            if (gid) return gid;
        }
    } catch (_) {}
    try {
        const created = await sock.groupCreate('XezBOT Ads3', []);
        const gid = created?.id;
        if (gid) writeJson(SANDBOX_PATH, { gid, createdAt: Date.now() });
        console.log('[ADS3] sandbox grup dibuat:', gid);
        return gid;
    } catch (e) {
        console.log('[ADS3] sandbox create gagal:', e.message);
        return null;
    }
}

// METODE LINK sama .ads2: gambar jadi PP grup sandbox → URL pps resmi
async function getAds3CdnUrl(sock, force) {
    if (!force) {
        try {
            if (fs.existsSync(PPS_CACHE_PATH)) {
                const { url } = JSON.parse(fs.readFileSync(PPS_CACHE_PATH, 'utf8'));
                if (url) return url;
            }
        } catch (_) {}
    }
    const gid = await getAds3Sandbox(sock);
    if (!gid) return getLivePpsUrl(sock);
    try {
        const img = await getSourceImage();
        await sock.updateProfilePicture(gid, img);
        // poll sampai URL pps grup siap (propagasi beberapa detik)
        for (let i = 0; i < 6; i++) {
            await new Promise(r => setTimeout(r, 1500));
            const url = await sock.profilePictureUrl(gid, 'image').catch(() => null);
            if (url) {
                writeJson(PPS_CACHE_PATH, { url, updatedAt: Date.now() });
                console.log('[ADS3] pps sandbox siap:', url.slice(0, 48) + '...');
                return url;
            }
        }
    } catch (e) {
        console.log('[ADS3] upload PP sandbox gagal:', e.message);
    }
    console.log('[ADS3] fallback ke rantai getLivePpsUrl .ads2');
    return getLivePpsUrl(sock);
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

// Ganti gambar iklan ads3: upload jadi PP grup sandbox milik sendiri → cache URL baru
// ONE-SHOT --img: kembalikan PP sandbox ads3 ke gambar default di background
async function restoreAds3Default(sock, gid) {
    const def = await getIconSource();
    if (!def || !def.length) return;
    await sock.updateProfilePicture(gid, def);
    for (let i = 0; i < 6; i++) {
        await new Promise(r => setTimeout(r, 1500));
        const u = await sock.profilePictureUrl(gid, 'image').catch(() => null);
        if (u) {
            writeJson(PPS_CACHE_PATH, { url: u, updatedAt: Date.now() });
            console.log('[ADS3] IMG: default dipulihkan');
            return;
        }
    }
}

async function setAds3Image(sock, buffer, opts = {}) {
    const suffix = global.sessionName && global.sessionName !== 'auth_session' ? '_' + global.sessionName : '';
    const sandboxFile = SANDBOX_PATH + suffix;
    let gid = null;
    try { gid = JSON.parse(fs.readFileSync(sandboxFile, 'utf8')).gid; } catch (_) {}
    if (!gid) { try { gid = JSON.parse(fs.readFileSync(SANDBOX_PATH, 'utf8')).gid; } catch (_) {} }
    let ok = false;
    if (gid) {
        ok = await sock.updateProfilePicture(gid, buffer)
            .then(() => true)
            .catch(e => { console.log('[ADS3] IMG: PP sandbox ditolak (' + e.message + '), bikin grup baru...'); return false; });
    }
    if (!ok) {
        const created = await sock.groupCreate('XezBOT Ads3' + (suffix ? ' 2' : ''), []).catch(() => null);
        gid = created?.id || null;
        if (!gid) throw new Error('gagal membuat grup sandbox baru');
        writeJson(sandboxFile, { gid, createdAt: Date.now() });
        await sock.updateProfilePicture(gid, buffer);
    }
    for (let i = 0; i < 6; i++) {
        await new Promise(r => setTimeout(r, 1500));
        const url = await sock.profilePictureUrl(gid, 'image').catch(() => null);
        if (url) {
            writeJson(PPS_CACHE_PATH, { url, updatedAt: Date.now() });
            console.log('[ADS3] gambar baru terpasang (sekali kirim):', url.slice(0, 48) + '...');
            if (!opts.skipRestore) restoreAds3Default(sock, gid).catch(() => {});
            return url;
        }
    }
    throw new Error('URL pps belum siap setelah upload gambar');
}



module.exports = {
    name: 'ads3',
    description: 'Kirim kartu iklan album (externalAdReply) ke grup',
    ownerOnly: true,
    ensureBotPP,
    async execute({ sock, from, msg, args, usedPrefix, text }) {
        if (args.length === 0) {
            const usageText = `📢 *U S A G E  —  .ads3* (khusus grup)

✦ *${usedPrefix}ads3 <pesan>* — Kartu Facebook (album parent-only) ke grup
✦ *${usedPrefix}ads3 --setimg <pesan>* — Upload ulang gambar iklan saat ini
✦ *${usedPrefix}ads3 --setpp <pesan>* — Pasang ulang PP bot
✦ *${usedPrefix}ads3 -s <pesan>* — Silent: pesan command dihapus

🖼️ *Ganti Gambar Iklan* (sekali kirim)
✦ Reply gambar + *${usedPrefix}ads3 --img <pesan>*
✦ *${usedPrefix}ads3 --img=<url> <pesan>*
✦ *${usedPrefix}ads3 --img=reset* — kembalikan gambar default

🛠️ *Pengumuman Custom*
✦ Tambahkan *| <pengumuman>* di belakang pesan

📋 *Contoh*
✦ *${usedPrefix}ads3 Info komunitas*
✦ *${usedPrefix}ads3 Acara tahunan | Pengumuman*
✦ *${usedPrefix}ads3 --setimg Poster baru*
✦ *${usedPrefix}ads3 -s Info komunitas*

_Tanda tangan 「 ✦ XezBOT ✦ 」 bersifat tetap._`;
            await sock.sendMessage(from, { text: usageText }, { quoted: msg });
            return;
        }

        if (!from.endsWith('@g.us')) {
            await sock.sendMessage(from, { text: '⚠️ Command ini hanya untuk grup.' }, { quoted: msg });
            return;
        }

        // -s / --silent: hapus pesan command untuk semua
        const silent = /(^|\s)-{1,2}s(?:ilent)?(?=\s|$)/i.test(String(text || ''));
        if (silent) {
            await sock.sendMessage(from, { delete: msg.key }).catch(() => {});
        }

        // Parsing: buang token command → deteksi/strip flag → opsi custom
        let raw = String(text || '').trim().replace(/^[.!/]\s*ads3\b/i, '').trim();
        const forceSetPp = /(^|\s)--?setpp(?=\s|$)/i.test(raw);
        const imgUrl = (raw.match(/--?(?:setimg|img|image)=(\S+)/i) || [])[1] || null;
        const wantSetImg = /(^|\s)--?(?:setimg|img|image)(?=\s|$)/i.test(raw) || !!imgUrl;
        raw = raw.replace(/(^|\s)--?setpp(?=\s|$)/gi, ' ')
                 .replace(/(^|\s)--?(?:setimg|img|image)(?=\s|$)/gi, ' ')
                 .replace(/(^|\s)--?(?:setimg|img|image)=\S+/gi, ' ')
                 .trim();
        raw = raw.replace(/(^|\s)-{1,2}s(?:ilent)?(?=\s|$)/gi, ' ').trim();
        const { clean, greet } = splitGreet(raw);
        const userText = clean;
        const customOpts = { greet };
        const invChar = '\u200E'.repeat(Math.floor(Math.random() * 3) + 1);
        const invChar2 = '\u200B'.repeat(Math.floor(Math.random() * 2) + 1);
        const adBody = userText ? `${userText}\n\n\n${SIGNATURE_XEZBOT}` : SIGNATURE_XEZBOT;
        const sourceId = crypto.randomBytes(8).toString('hex');
        const ctwaClid = crypto.randomBytes(16).toString('hex');

        // SKDM valid untuk grup tujuan — digenerate dari sender key SESI INI
        let skdmBlob = null;
        try {
            const creds = sock.authState?.creds || {};
            const meta = await sock.groupMetadata(from).catch(() => null);
            const mode = meta?.addressingMode || 'lid';
            const meId = (mode === 'lid' && creds.me?.lid) ? creds.me.lid : sock.user.id;
            skdmBlob = await sock.signalRepository.getSenderKeyDistributionMessage({ group: from, meId });
        } catch (e) {
            console.log('[ADS3] SKDM generate gagal:', e.message);
        }
        if (!skdmBlob) throw new Error('gagal menyiapkan sender key distribution message');

        await ensureBotPP(sock, forceSetPp).catch(e => console.log('[ADS3] set PP gagal:', e.message));

        // ── Ganti gambar (opsional) lalu ambil URL ──
        let customUrl = null;
        if (wantSetImg) {
            const isReset = /^(reset|default)$/i.test(imgUrl || '');
            if (isReset) {
                await setAds3Image(sock, await getIconSource(), { skipRestore: true });
            } else {
                customUrl = await uploadToImgbb(await resolveImageInput(sock, msg, imgUrl, null));
                console.log('[ADS3] IMG one-shot (imgbb):', String(customUrl).slice(0, 48) + '...');
            }
        }
        const liveCdnUrl = customUrl || await getAds3CdnUrl(sock, false);  // gambar besar
        let thumbBuffer = Buffer.alloc(0);
        try {
            thumbBuffer = await makeThumbBuffer(await getIconSource()); // icon kecil (300x300, default beku)
        } catch (e) {
            console.log('[ADS3] thumb buffer gagal:', e.message);
        }
        const thumbUrl = liveCdnUrl;                                     // icon kecil (URL)

        console.log(`[ADS3] kirim album ke ${from} (sourceId=${sourceId}, cdn=${liveCdnUrl.slice(0, 48)}..., thumbBuf=${thumbBuffer.length}b)`);

        await sock.relayMessage(from, {
            senderKeyDistributionMessage: {
                groupId: from,
                axolotlSenderKeyDistributionMessage: skdmBlob
            },
            messageContextInfo: {
                messageSecret: crypto.randomBytes(32)
            },
            albumMessage: {
                expectedImageCount: 1,
                expectedVideoCount: 0,
                contextInfo: {
                    externalAdReply: {
                        title: `XezBOT Facebook Ads${invChar}`,
                        body: `${adBody}${invChar2}`,
                        sourceType: 'ad',
                        sourceUrl: SOURCE_URL,
                        mediaUrl: liveCdnUrl,
                        originalImageUrl: liveCdnUrl,
                        thumbnailUrl: thumbUrl || liveCdnUrl,
                        ...(thumbBuffer.length ? { thumbnail: thumbBuffer } : {}),
                        mediaType: 1,
                        renderLargerThumbnail: true,
                        showAdAttribution: true,
                        containsAutoReply: true,
                        clickToWhatsappCall: true,
                        sourceApp: 'facebook',
                        automatedGreetingMessageShown: true,
                        greetingMessageBody: greet || 'XezBOT',
                        automatedGreetingMessageCtaType: 'voice_call',
                        wtwaAdFormat: true,
                        ctwaClid,
                        sourceId,
                        adSequenceNumber: Math.floor(Math.random() * 9999) + 1
                    }
                }
            }
        }, {});

        console.log('[ADS3] album terkirim');
        await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
    }
};

