/**
 * .ads0 — SALINAN TEST dari .ads (judul kartu: "XezBOT Ads" utk FB & IG).
 *
 * Dua rasa kartu, keduanya dikirim sebagai albumMessage parent-only
 * (tanpa extendedTextMessage kosong, tanpa fake quote, tanpa child media):
 *   • FACEBOOK  (gaya .ads3)  — judul "XezBOT Ads", gambar dari sandbox
 *               khusus (gambar .menu), besar & kecil sama-sama gambar itu.
 *   • INSTAGRAM (gaya .ads4)  — judul "XezBOT Ads", gambar besar dari rantai
 *               cache ad_hd_pps.json (PP grup sandbox), icon ad_thumb.jpg/PP bot.
 *
 * Tanpa argumen versi → RANDOM 50:50 tiap kirim.
 * Paksa versi: -fb / --fb / -facebook / --facebook  → Facebook
 *              -ig / --ig / -instagram / --instagram → Instagram
 *
 * Pemakaian:
 *   .ads <pesan>            → random FB/IG ke chat ini
 *   .ads -fb <pesan>        → versi Facebook
 *   .ads -ig <pesan>        → versi Instagram
 *   .ads --all <pesan>      → broadcast ke seluruh grup (satu versi utk semua)
 *   .ads --all -fb <pesan>  → broadcast versi Facebook
 */

'use strict';
const { uploadToImgbb } = require('../../lib/imgbb');

const crypto = require('crypto');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const SIGNATURE_XEZBOT = '「 ✦ XezBOT ✦ 」';

const X11_DIR = path.join(process.cwd(), '.x11media');

// ── Versi FACEBOOK: gambar .menu di sandbox khusus (file cache sama dgn .ads3) ──
const FB_IMG_URL = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';
const FB_SRC_PATH = path.join(X11_DIR, 'ads3_source.jpg');
const FB_SANDBOX_PATH = path.join(X11_DIR, 'sandbox_group_ads3.json');
const FB_PPS_CACHE = path.join(X11_DIR, 'ads3_pps.json');

// ── Versi INSTAGRAM: rantai cache .ads2/.ads4 ──
const IG_PPS_CACHE = path.join(X11_DIR, 'ad_hd_pps.json');
const IG_SANDBOX_PATH = path.join(X11_DIR, 'sandbox_group.json');

function writeJson(p, obj) {
    try {
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, JSON.stringify(obj));
    } catch (_) {}
}

function readJson(p) {
    try {
        if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch (_) {}
    return null;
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


// Sandbox per-sesi: bot2 (auth_session_2) memakai file/group sendiri agar
// tidak bentrok hak akses dengan grup milik bot1
function sandboxSuffix() {
    return global.sessionName && global.sessionName !== 'auth_session' ? '_' + global.sessionName : '';
}

async function downloadImage(url) {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 20000,
        headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    return Buffer.from(res.data);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Sumber gambar versi INSTAGRAM (copy getLivePpsUrl .ads2)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
let cachedIgPpsUrl = null;

async function getIgCdnUrl(sock) {
    if (cachedIgPpsUrl) return cachedIgPpsUrl;

    const cached = readJson(IG_PPS_CACHE);
    if (cached?.url) {
        cachedIgPpsUrl = cached.url;
        return cachedIgPpsUrl;
    }

    try {
        const gid = readJson(IG_SANDBOX_PATH + sandboxSuffix())?.gid || readJson(IG_SANDBOX_PATH)?.gid;
        if (gid) {
            const pps = await sock.profilePictureUrl(gid, 'image').catch(() => null);
            if (pps) {
                cachedIgPpsUrl = pps;
                writeJson(IG_PPS_CACHE, { url: pps, updatedAt: Date.now() });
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

// Icon kecil versi IG — ad_thumb.jpg 300x300 (Jimp) + PP bot (URL)
async function makeAdThumbBuffer() {
    const thumbPath = path.join(process.cwd(), 'src/assets/ad_thumb.jpg');
    try {
        const Jimp = require('jimp');
        if (fs.existsSync(thumbPath)) {
            const img = await Jimp.read(thumbPath);
            img.cover(300, 300).quality(80);
            return await img.getBufferAsync(Jimp.MIME_JPEG);
        }
    } catch (_) {}
    try {
        if (fs.existsSync(thumbPath)) return fs.readFileSync(thumbPath);
    } catch (_) {}
    return Buffer.alloc(0);
}

async function getBotPpUrl(sock) {
    try {
        const myJid = sock.user?.id || sock.authState?.creds?.me?.id;
        if (myJid) {
            const cleanJid = String(myJid).split(':')[0] + '@s.whatsapp.net';
            const url = await sock.profilePictureUrl(cleanJid, 'image').catch(() => null);
            if (url) return url;
        }
    } catch (_) {}
    try {
        return await sock.profilePictureUrl('6285748527258@s.whatsapp.net', 'image').catch(() => null);
    } catch (_) {}
    return null;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Sumber gambar versi FACEBOOK (copy pola .ads3)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
async function getFbSourceImage() {
    try {
        if (fs.existsSync(FB_SRC_PATH) && fs.statSync(FB_SRC_PATH).size > 0) {
            return fs.readFileSync(FB_SRC_PATH);
        }
    } catch (_) {}
    const raw = await downloadImage(FB_IMG_URL);
    try {
        fs.mkdirSync(X11_DIR, { recursive: true });
        fs.writeFileSync(FB_SRC_PATH, raw);
    } catch (_) {}
    return raw;
}

// Icon kecil versi FB: salinan DEFAULT yang DIBEKUKAN (terpisah dari gambar besar)
// agar --img hanya mengganti gambar besar, icon kecil tetap default.
const FB_ICON_PATH = path.join(X11_DIR, 'fb_icon_default.jpg');

async function getFbIconSource() {
    try {
        if (fs.existsSync(FB_ICON_PATH) && fs.statSync(FB_ICON_PATH).size > 0) {
            return fs.readFileSync(FB_ICON_PATH);
        }
    } catch (_) {}
    const raw = await downloadImage(FB_IMG_URL);
    try {
        fs.mkdirSync(X11_DIR, { recursive: true });
        fs.writeFileSync(FB_ICON_PATH, raw);
    } catch (_) {}
    return raw;
}

async function getFbSandbox(sock) {
    const gid = readJson(FB_SANDBOX_PATH + sandboxSuffix())?.gid || readJson(FB_SANDBOX_PATH)?.gid;
    if (gid) return gid;
    try {
        const created = await sock.groupCreate('XezBOT Ads3', []);
        if (created?.id) {
            writeJson(FB_SANDBOX_PATH, { gid: created.id, createdAt: Date.now() });
            console.log('[ADS0] sandbox grup FB dibuat:', created.id);
            return created.id;
        }
    } catch (e) {
        console.log('[ADS0] sandbox FB create gagal:', e.message);
    }
    return null;
}

async function getFbCdnUrl(sock) {
    const cached = readJson(FB_PPS_CACHE)?.url;
    if (cached) return cached;

    const gid = await getFbSandbox(sock);
    if (!gid) return getIgCdnUrl(sock);
    try {
        const img = await getFbSourceImage();
        await sock.updateProfilePicture(gid, img);
        for (let i = 0; i < 6; i++) {
            await new Promise(r => setTimeout(r, 1500));
            const url = await sock.profilePictureUrl(gid, 'image').catch(() => null);
            if (url) {
                writeJson(FB_PPS_CACHE, { url, updatedAt: Date.now() });
                console.log('[ADS0] pps sandbox FB siap:', url.slice(0, 48) + '...');
                return url;
            }
        }
    } catch (e) {
        console.log('[ADS0] upload PP sandbox FB gagal:', e.message);
    }
    console.log('[ADS0] fallback FB → rantai IG');
    return getIgCdnUrl(sock);
}

async function makeFbThumbBuffer() {
    try {
        return await makeThumbBuffer(await getFbIconSource());
    } catch (_) {
        return Buffer.alloc(0);
    }
}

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

// Ganti gambar iklan FB: upload jadi PP grup sandbox FB → cache URL baru
// Default beku utk gambar besar IG (one-shot restore & --img=reset)
const IG_DEFAULT_PATH = path.join(X11_DIR, 'ig_default.jpg');

async function getIgDefaultSource() {
    try {
        if (fs.existsSync(IG_DEFAULT_PATH) && fs.statSync(IG_DEFAULT_PATH).size > 0) {
            return fs.readFileSync(IG_DEFAULT_PATH);
        }
    } catch (_) {}
    try {
        const p = path.join(process.cwd(), 'src/assets/ad_default.jpg');
        if (fs.existsSync(p)) return fs.readFileSync(p);
    } catch (_) {}
    return Buffer.alloc(0);
}

// ONE-SHOT --img: kembalikan PP sandbox FB ke gambar default di background
async function restoreFbDefault(sock, gid) {
    const def = await getFbIconSource();
    await sock.updateProfilePicture(gid, def);
    for (let i = 0; i < 6; i++) {
        await new Promise(r => setTimeout(r, 1500));
        const u = await sock.profilePictureUrl(gid, 'image').catch(() => null);
        if (u) {
            writeJson(FB_PPS_CACHE, { url: u, updatedAt: Date.now() });
            console.log('[ADS0] IMG: default FB dipulihkan');
            return;
        }
    }
}

// ONE-SHOT --img: kembalikan PP sandbox IG ke gambar default di background
async function restoreIgDefault(sock, gid) {
    const def = await getIgDefaultSource();
    if (!def || !def.length) return;
    await sock.updateProfilePicture(gid, def);
    for (let i = 0; i < 6; i++) {
        await new Promise(r => setTimeout(r, 1500));
        const u = await sock.profilePictureUrl(gid, 'image').catch(() => null);
        if (u) {
            writeJson(IG_PPS_CACHE, { url: u, updatedAt: Date.now() });
            cachedIgPpsUrl = u;
            console.log('[ADS0] IMG: default IG dipulihkan');
            return;
        }
    }
}

async function setFbImage(sock, buffer, opts = {}) {
    const sandboxFile = FB_SANDBOX_PATH + sandboxSuffix();
    let gid = readJson(sandboxFile)?.gid || readJson(FB_SANDBOX_PATH)?.gid;
    let ok = false;
    if (gid) {
        ok = await sock.updateProfilePicture(gid, buffer)
            .then(() => true)
            .catch(e => { console.log('[ADS0] IMG: PP sandbox ditolak (' + e.message + '), bikin grup baru...'); return false; });
    }
    if (!ok) {
        const created = await sock.groupCreate('XezBOT Ads3' + (sandboxSuffix() ? ' 2' : ''), []).catch(() => null);
        gid = created?.id || null;
        if (!gid) throw new Error('gagal membuat grup sandbox baru');
        writeJson(sandboxFile, { gid, createdAt: Date.now() });
        await sock.updateProfilePicture(gid, buffer);
    }
    for (let i = 0; i < 6; i++) {
        await new Promise(r => setTimeout(r, 1500));
        const url = await sock.profilePictureUrl(gid, 'image').catch(() => null);
        if (url) {
            writeJson(FB_PPS_CACHE, { url, updatedAt: Date.now() });
            console.log('[ADS0] gambar FB baru terpasang (sekali kirim):', url.slice(0, 48) + '...');
            if (!opts.skipRestore) restoreFbDefault(sock, gid).catch(() => {});
            return url;
        }
    }
    throw new Error('URL pps belum siap setelah upload gambar');
}

// Ganti gambar iklan IG: upload jadi PP grup sandbox → cache URL baru
async function setIgImage(sock, buffer, opts = {}) {
    const sandboxFile = IG_SANDBOX_PATH + sandboxSuffix();
    let gid = readJson(sandboxFile)?.gid || readJson(IG_SANDBOX_PATH)?.gid;
    let ok = false;
    if (gid) {
        ok = await sock.updateProfilePicture(gid, buffer)
            .then(() => true)
            .catch(e => { console.log('[ADS0] IMG: PP sandbox ditolak (' + e.message + '), bikin grup baru...'); return false; });
    }
    if (!ok) {
        const created = await sock.groupCreate('XezBOT Sandbox' + (sandboxSuffix() ? ' 2' : ''), []).catch(() => null);
        gid = created?.id || null;
        if (!gid) throw new Error('gagal membuat grup sandbox baru');
        writeJson(sandboxFile, { gid, createdAt: Date.now() });
        await sock.updateProfilePicture(gid, buffer);
    }
    for (let i = 0; i < 6; i++) {
        await new Promise(r => setTimeout(r, 1500));
        const url = await sock.profilePictureUrl(gid, 'image').catch(() => null);
        if (url) {
            writeJson(IG_PPS_CACHE, { url, updatedAt: Date.now() });
            cachedIgPpsUrl = url;
            console.log('[ADS0] gambar IG baru terpasang (sekali kirim):', url.slice(0, 48) + '...');
            if (!opts.skipRestore) restoreIgDefault(sock, gid).catch(() => {});
            return url;
        }
    }
    throw new Error('URL pps belum siap setelah upload gambar');
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  SKDM (grup saja) + pengiriman album parent-only
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
async function buildSkdm(sock, groupJid) {
    try {
        const creds = sock.authState?.creds || {};
        const meta = await sock.groupMetadata(groupJid).catch(() => null);
        const mode = meta?.addressingMode || 'lid';
        const meId = (mode === 'lid' && creds.me?.lid) ? creds.me.lid : sock.user.id;
        return await sock.signalRepository.getSenderKeyDistributionMessage({ group: groupJid, meId });
    } catch (e) {
        console.log('[ADS0] SKDM generate gagal:', e.message);
        return null;
    }
}

async function sendAlbumCard(sock, from, variant, pesanUtama, opts = {}) {
    try {
        console.log(`[ADS0] ── START (${variant}) parent-only album ──`);

        const isGroup = from.endsWith('@g.us');
        const skdmBlob = isGroup ? await buildSkdm(sock, from) : null;

        const randomId = crypto.randomBytes(4).toString('hex');
        const ctwaClid = crypto.randomBytes(16).toString('hex');
        const sourceId = crypto.randomBytes(8).toString('hex');
        const invChar = '\u200E'.repeat(Math.floor(Math.random() * 3) + 1);
        const invChar2 = '\u200B'.repeat(Math.floor(Math.random() * 2) + 1);
        const adBody = pesanUtama ? `${pesanUtama}\n\n\n${SIGNATURE_XEZBOT}` : SIGNATURE_XEZBOT;

        let externalAdReply;
        if (variant === 'fb') {
            const url = opts.customUrl || await getFbCdnUrl(sock);
            const thumbBuffer = await makeFbThumbBuffer();
            console.log('[ADS0] FB mediaUrl:', url);
            externalAdReply = {
                title: `XezBOT Facebook Ads${invChar}`,
                body: `${adBody}${invChar2}`,
                sourceType: 'ad',
                sourceUrl: 'https://www.facebook.com',
                mediaUrl: url,
                originalImageUrl: url,
                thumbnailUrl: url,
                ...(thumbBuffer.length ? { thumbnail: thumbBuffer } : {}),
                mediaType: 1,
                renderLargerThumbnail: true,
                showAdAttribution: true,
                containsAutoReply: true,
                clickToWhatsappCall: true,
                // TEST label sumber: --src=none (tanpa sourceApp, header jatuh ke judul)
                //                    --src=custom (mis. xezbot) → sourceApp custom
                //                    default / --src=fb → 'facebook' (header "Iklan facebook")
                ...(opts.srcMode === 'none' ? {} : { sourceApp: opts.srcMode || 'facebook' }),
                automatedGreetingMessageShown: true,
                greetingMessageBody: opts.greet || 'XezBOT',
                automatedGreetingMessageCtaType: 'voice_call',
                wtwaAdFormat: true,
                ctwaClid,
                sourceId,
                adSequenceNumber: Math.floor(Math.random() * 9999) + 1
            };
        } else {
            const url = opts.customUrl || await getIgCdnUrl(sock);
            const thumbUrl = await getBotPpUrl(sock);
            const thumbBuffer = await makeAdThumbBuffer();
            console.log('[ADS0] IG mediaUrl:', url);
            externalAdReply = {
                title: `XezBOT Instagram Ads${invChar}`,
                body: `${adBody}${invChar2}`,
                sourceType: 'ad',
                sourceUrl: `https://www.instagram.com/p/Cidl5gGPBzZ/?igsh=${randomId}`,
                mediaUrl: url,
                originalImageUrl: url,
                thumbnailUrl: thumbUrl || url,
                ...(thumbBuffer.length ? { thumbnail: thumbBuffer } : {}),
                mediaType: 1,
                renderLargerThumbnail: true,
                showAdAttribution: true,
                containsAutoReply: true,
                automatedGreetingMessageShown: true,
                greetingMessageBody: opts.greet ? `${opts.greet}${invChar}` : `「 ✦ 𝙿𝚎𝚗𝚐𝚞𝚖𝚞𝚖𝚊𝚗 ✦ 」${invChar}`,
                wtwaAdFormat: true,
                ctwaClid,
                sourceId,
                adSequenceNumber: Math.floor(Math.random() * 9999) + 1
            };
        }

        await sock.relayMessage(from, {
            ...(skdmBlob ? {
                senderKeyDistributionMessage: {
                    groupId: from,
                    axolotlSenderKeyDistributionMessage: skdmBlob
                }
            } : {}),
            messageContextInfo: {
                messageSecret: crypto.randomBytes(32)
            },
            albumMessage: {
                expectedImageCount: 1,
                expectedVideoCount: 0,
                contextInfo: { externalAdReply }
            }
        }, {});

        console.log(`[ADS0] ── SENT OK (${variant}) ──`);
        return true;
    } catch (err) {
        console.error(`[ADS0] Error (${variant}):`, err);
        return false;
    }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Command: .ads
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

module.exports = {
    name: 'ads0',
    aliases: ['ad0'],
    ownerOnly: true,
    description: '[TEST] Kartu iklan album parent-only — judul XezBOT Ads (Owner Only)',
    async execute({ sock, from, msg, args, isOwner, usedPrefix, text }) {
        if (!isOwner) return;

        if (args.length === 0) {
            const usageText = `📢 *U S A G E  —  .ads0*  (TEST)

✦ *${usedPrefix}ads0 <pesan>* — Random Facebook / Instagram ke chat ini
✦ *${usedPrefix}ads0 -fb <pesan>* — Paksa versi Facebook
✦ *${usedPrefix}ads0 -ig <pesan>* — Paksa versi Instagram
✦ *${usedPrefix}ads0 --all <pesan>* — Broadcast ke seluruh grup
✦ *${usedPrefix}ads0 -s <pesan>* — Silent: pesan command dihapus

🖼️ *Ganti Gambar Iklan* (sekali kirim)
✦ Reply gambar + *${usedPrefix}ads0 --img <pesan>*
✦ *${usedPrefix}ads0 --img=<url> <pesan>*
✦ *${usedPrefix}ads0 --img=reset* — kembalikan gambar default

🧪 *Test Label Sumber (varian FB)*
✦ *--src=fb* — default (header "Iklan facebook")
✦ *--src=none* — tanpa sourceApp (header jatuh ke judul)
✦ *--src=xezbot* — sourceApp custom

🛠️ *Pengumuman Custom*
✦ Tambahkan *| <pengumuman>* di belakang pesan

📋 *Contoh*
✦ *${usedPrefix}ads0 Selamat datang di toko kami*
✦ *${usedPrefix}ads0 -fb Promo akhir tahun*
✦ *${usedPrefix}ads0 -ig Flash sale malam ini*
✦ *${usedPrefix}ads0 Diskon 50% | Info Resmi*
✦ *${usedPrefix}ads0 --all Buka lapak baru | Grand Opening*
✦ *${usedPrefix}ads0 -s Diskon 50% | Info Resmi*

_Tanda tangan 「 ✦ XezBOT ✦ 」 bersifat tetap._`;
            await sock.sendMessage(from, { text: usageText }, { quoted: msg });
            return;
        }

        // -s / --silent: hapus pesan command untuk semua
        const silent = /(^|\s)-{1,2}s(?:ilent)?(?=\s|$)/i.test(String(text || ''));
        if (silent) {
            await sock.sendMessage(from, { delete: msg.key }).catch(() => {});
        }

        // Parsing: buang token command → deteksi flag di POSISI MANA PUN → sisa = pesan
        let body = String(text || '').trim().replace(/^[.!/]\s*ads0\b/i, '').trim();
        body = body.replace(/(^|\s)-{1,2}s(?:ilent)?(?=\s|$)/gi, ' ').trim();

        let isBroadcast = false;
        if (/(^|\s)(--all|-all)(?=\s|$)/i.test(body)) {
            isBroadcast = true;
            body = body.replace(/(^|\s)(--all|-all)(?=\s|$)/gi, ' ').trim();
        }

        let forced = null;
        const fm = body.match(/(^|\s)(-{1,2}(?:fb|facebook|ig|instagram))(?=\s|$)/i);
        if (fm) forced = /^-{1,2}f/i.test(fm[2]) ? 'fb' : 'ig';
        // buang semua flag versi di posisi mana pun
        body = body.replace(/(^|\s)-{1,2}(?:fb|facebook|ig|instagram)(?=\s|$)/gi, ' ').trim();

        const imgUrl = (body.match(/--?(?:setimg|img|image)=(\S+)/i) || [])[1] || null;
        const wantSetImg = /(^|\s)--?(?:setimg|img|image)(?=\s|$)/i.test(body) || !!imgUrl;
        body = body.replace(/(^|\s)--?(?:setimg|img|image)(?=\s|$)/gi, ' ')
                   .replace(/(^|\s)--?(?:setimg|img|image)=\S+/gi, ' ')
                   .trim();

        // TEST: --src=<mode> untuk label sumber kartu FB
        const srcMode = (body.match(/--?src=(\S+)/i) || [])[1] || null;
        body = body.replace(/(^|\s)--?src=\S+/gi, ' ').trim();

        const { clean, greet } = splitGreet(body);
        body = clean;

        if (!body && !forced && !greet) {
            await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Pesan iklan tidak boleh kosong!_' }, { quoted: msg });
            return;
        }

        const variant = forced || (Math.random() < 0.5 ? 'fb' : 'ig');
        const formattedMessage = body.replace(/\\n/g, '\n');
        let customUrl = null;

        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

            if (wantSetImg) {
                const isReset = /^(reset|default)$/i.test(imgUrl || '');
                if (isReset) {
                    const imgBuf = variant === 'fb' ? await getFbIconSource() : await getIgDefaultSource();
                    if (variant === 'fb') await setFbImage(sock, imgBuf, { skipRestore: true });
                    else await setIgImage(sock, imgBuf, { skipRestore: true });
                } else {
                    // ONE-SHOT via imgbb: sandbox TIDAK disentuh, default tetap utuh
                    const imgBuf = await resolveImageInput(sock, msg, imgUrl, null);
                    customUrl = await uploadToImgbb(imgBuf);
                    console.log('[ADS0] IMG one-shot (imgbb):', String(customUrl).slice(0, 48) + '...');
                }
            }

            const customOpts = { greet, srcMode, customUrl };

            if (isBroadcast) {
                const groupsObj = await sock.groupFetchAllParticipating();
                const groups = Object.keys(groupsObj);

                if (groups.length === 0) {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
                    await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Bot tidak terdaftar di grup manapun!_' }, { quoted: msg });
                    return;
                }

                await sock.sendMessage(from, {
                    text: `> ​​🚀 *B R O A D C A S T   A D S*\n> \u200B\u200Bㅤ\n> \u200B\u200BSedang menyebarkan iklan versi *${variant === 'fb' ? 'Facebook' : 'Instagram'}* ke *${groups.length} grup*...\n> \u200B\u200B_Estimasi selesai: ${groups.length * 1.5} - ${groups.length * 2.5} detik._`
                }, { quoted: msg });

                let successCount = 0, failCount = 0;

                for (const groupJid of groups) {
                    try {
                        const success = await sendAlbumCard(sock, groupJid, variant, formattedMessage, customOpts);
                        success ? successCount++ : failCount++;
                    } catch (err) {
                        console.error(`[ADS BC] Gagal kirim ke ${groupJid}:`, err);
                        failCount++;
                    }
                    await new Promise(r => setTimeout(r, Math.floor(Math.random() * 1000) + 1500));
                }

                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
                await sock.sendMessage(from, {
                    text: `> ​​📊 *B R O A D C A S T   R E S U L T*\n> \u200B\u200Bㅤ\n> \u200B\u200B✦ Sukses: *${successCount}*\n> \u200B\u200B✦ Gagal: *${failCount}*\n> \u200B\u200B✦ Total Grup: *${groups.length}*\n> \u200B\u200B✦ Versi: *${variant === 'fb' ? 'Facebook' : 'Instagram'}*`
                }, { quoted: msg });

            } else {
                const success = await sendAlbumCard(sock, from, variant, formattedMessage, customOpts);
                if (success) {
                    await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
                } else {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
                    await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Gagal mengirim iklan ke chat ini._' }, { quoted: msg });
                }
            }

        } catch (err) {
            console.error('[ADS0] Command Error:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
            await sock.sendMessage(from, { text: `> ​​❌ *E R R O R*\n> \u200B\u200B_Terjadi kesalahan: ${err.message}_` }, { quoted: msg });
        }
    }
};

