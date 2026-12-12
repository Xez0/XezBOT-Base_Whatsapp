/**
 * .ads2 — Kartu iklan Instagram (identitas .ads2 lama) dalam cangkang
 * albumMessage PARENT-ONLY (pola .ads3/.ads4):
 * tanpa extendedTextMessage text kosong, tanpa fake contact quote,
 * tanpa child media — kartu hidup di contextInfo.externalAdReply album.
 *
 * Pemakaian:
 *   .ads2 <pesan>        → kirim ke chat ini
 *   .ads2 --all <pesan>  → broadcast ke seluruh grup
 */

'use strict';
const { uploadToImgbb } = require('../../lib/imgbb');

const crypto = require('crypto');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const SIGNATURE_XEZBOT = '「 ✦ XezBOT ✦ 」';

const X11_DIR = path.join(process.cwd(), '.x11media');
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

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  getLivePpsUrl — rantai sumber gambar besar
//  (cache ad_hd_pps.json → PP grup sandbox → PP bot → catbox)
//  Di-export karena .ads3 memakai rantai yang sama.
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
let cachedPpsUrl = null;

async function getLivePpsUrl(sock) {
    if (cachedPpsUrl) return cachedPpsUrl;

    const cached = readJson(IG_PPS_CACHE);
    if (cached?.url) {
        cachedPpsUrl = cached.url;
        return cachedPpsUrl;
    }

    try {
        const gid = readJson(IG_SANDBOX_PATH)?.gid;
        if (gid) {
            const pps = await sock.profilePictureUrl(gid, 'image').catch(() => null);
            if (pps) {
                cachedPpsUrl = pps;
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

// Icon kecil (buffer) — ad_thumb.jpg 300x300 via Jimp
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

// Icon kecil (URL) — PP bot sendiri, fallback PP owner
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
            cachedPpsUrl = u;
            console.log('[ADS2] IMG: default IG dipulihkan');
            return;
        }
    }
}

async function setIgImage(sock, buffer, opts = {}) {
    const suffix = global.sessionName && global.sessionName !== 'auth_session' ? '_' + global.sessionName : '';
    const sandboxFile = IG_SANDBOX_PATH + suffix;
    let gid = readJson(sandboxFile)?.gid || readJson(IG_SANDBOX_PATH)?.gid;
    let ok = false;
    if (gid) {
        ok = await sock.updateProfilePicture(gid, buffer)
            .then(() => true)
            .catch(e => { console.log('[ADS2] IMG: PP sandbox ditolak (' + e.message + '), bikin grup baru...'); return false; });
    }
    if (!ok) {
        const created = await sock.groupCreate('XezBOT Sandbox' + (suffix ? ' 2' : ''), []).catch(() => null);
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
            cachedPpsUrl = url;
            console.log('[ADS2] gambar IG baru terpasang (sekali kirim):', url.slice(0, 48) + '...');
            if (!opts.skipRestore) restoreIgDefault(sock, gid).catch(() => {});
            return url;
        }
    }
    throw new Error('URL pps belum siap setelah upload gambar');
}

// SKDM hanya untuk grup (kripto sender key); PM tidak memerlukan
async function buildSkdm(sock, groupJid) {
    try {
        const creds = sock.authState?.creds || {};
        const meta = await sock.groupMetadata(groupJid).catch(() => null);
        const mode = meta?.addressingMode || 'lid';
        const meId = (mode === 'lid' && creds.me?.lid) ? creds.me.lid : sock.user.id;
        return await sock.signalRepository.getSenderKeyDistributionMessage({ group: groupJid, meId });
    } catch (e) {
        console.log('[ADS2] SKDM generate gagal:', e.message);
        return null;
    }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  handleCtwaLead2 — kartu Instagram dalam album parent-only
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
async function handleCtwaLead2(sock, from, pesanUtama, opts = {}) {
    try {
        console.log('[ADS2] ── START ── parent-only album ──');

        const isGroup = from.endsWith('@g.us');
        const skdmBlob = isGroup ? await buildSkdm(sock, from) : null;

        const finalMediaUrl = opts.customUrl || await getLivePpsUrl(sock);
        const thumbUrl = await getBotPpUrl(sock);
        const thumbnailBuffer = await makeAdThumbBuffer();

        console.log('[ADS2] mediaUrl:', finalMediaUrl);
        console.log('[ADS2] thumbnailUrl:', thumbUrl);

        const randomId = crypto.randomBytes(4).toString('hex');
        const ctwaClid = crypto.randomBytes(16).toString('hex');
        const sourceId = crypto.randomBytes(8).toString('hex');
        const invChar = '\u200E'.repeat(Math.floor(Math.random() * 3) + 1);
        const invChar2 = '\u200B'.repeat(Math.floor(Math.random() * 2) + 1);

        const igLink = `https://www.instagram.com/p/Cidl5gGPBzZ/?igsh=${randomId}`;
        const adTitle = 'XezBOT Instagram Ads';
        const adBody = pesanUtama ? `${pesanUtama}\n\n\n${SIGNATURE_XEZBOT}` : SIGNATURE_XEZBOT;

        const content = {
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
                contextInfo: {
                    externalAdReply: {
                        title: `${adTitle}${invChar}`,
                        body: `${adBody}${invChar2}`,

                        sourceType: 'ad',
                        sourceUrl: igLink,

                        mediaUrl: finalMediaUrl,
                        originalImageUrl: finalMediaUrl,
                        thumbnailUrl: thumbUrl || finalMediaUrl,
                        ...(thumbnailBuffer.length ? { thumbnail: thumbnailBuffer } : {}),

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
                    }
                }
            }
        };

        await sock.relayMessage(from, content, {});
        console.log('[ADS2] ── SENT OK (parent-only) ──');

        return true;
    } catch (err) {
        console.error('[ADS2] Error:', err);
        return false;
    }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Command: .ads2
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

module.exports = {
    name: 'ads2',
    aliases: ['ad2', 'iklan2'],
    ownerOnly: true,
    getLivePpsUrl,
    description: 'Kartu iklan Instagram dalam album parent-only (Owner Only)',
    async execute({ sock, from, msg, args, isOwner, usedPrefix, text }) {
        if (!isOwner) return;

        if (args.length === 0) {
            const usageText = `📢 *U S A G E  —  .ads2*

✦ *${usedPrefix}ads2 <pesan>* — Iklan Instagram (album parent-only) ke chat ini
✦ *${usedPrefix}ads2 --all <pesan>* — Broadcast ke seluruh grup
✦ *${usedPrefix}ads2 -s <pesan>* — Silent: pesan command dihapus

🖼️ *Ganti Gambar Iklan* (sekali kirim)
✦ Reply gambar + *${usedPrefix}ads2 --img <pesan>*
✦ *${usedPrefix}ads2 --img=<url> <pesan>*
✦ *${usedPrefix}ads2 --img=reset* — kembalikan gambar default

🛠️ *Pengumuman Custom*
✦ Tambahkan *| <pengumuman>* di belakang pesan

📋 *Contoh*
✦ *${usedPrefix}ads2 Diskon besar hari ini*
✦ *${usedPrefix}ads2 Promo minggu ini | Info Resmi*
✦ *${usedPrefix}ads2 --all Grand opening | Pengumuman*
✦ *${usedPrefix}ads2 -s Promo minggu ini | Info Resmi*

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
        let body = String(text || '').trim().replace(/^[.!/]\s*ads2\b/i, '').trim();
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

        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

            if (wantSetImg) {
                const isReset = /^(reset|default)$/i.test(imgUrl || '');
                if (isReset) {
                    await setIgImage(sock, await getIgDefaultSource(), { skipRestore: true });
                } else {
                    customUrl = await uploadToImgbb(await resolveImageInput(sock, msg, imgUrl, null));
                    console.log('[ADS2] IMG one-shot (imgbb):', String(customUrl).slice(0, 48) + '...');
                }
            }

            const customOpts = { greet, customUrl };

            if (isBroadcast) {
                const groupsObj = await sock.groupFetchAllParticipating();
                const groups = Object.keys(groupsObj);

                if (groups.length === 0) {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
                    await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Bot tidak terdaftar di grup manapun!_' }, { quoted: msg });
                    return;
                }

                await sock.sendMessage(from, {
                    text: `> ​​🚀 *B R O A D C A S T   A D S   2*\n> \u200B\u200Bㅤ\n> \u200B\u200BSedang menyebarkan iklan ke *${groups.length} grup*...\n> \u200B\u200B_Estimasi selesai: ${groups.length * 1.5} - ${groups.length * 2.5} detik._`
                }, { quoted: msg });

                let successCount = 0, failCount = 0;

                for (const groupJid of groups) {
                    try {
                        const success = await handleCtwaLead2(sock, groupJid, formattedMessage, customOpts);
                        success ? successCount++ : failCount++;
                    } catch (err) {
                        console.error(`[ADS2 BC] Gagal kirim ke ${groupJid}:`, err);
                        failCount++;
                    }
                    await new Promise(r => setTimeout(r, Math.floor(Math.random() * 1000) + 1500));
                }

                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
                await sock.sendMessage(from, {
                    text: `> ​​📊 *B R O A D C A S T   R E S U L T*\n> \u200B\u200Bㅤ\n> \u200B\u200B✦ Sukses: *${successCount}*\n> \u200B\u200B✦ Gagal: *${failCount}*\n> \u200B\u200B✦ Total Grup: *${groups.length}*`
                }, { quoted: msg });

            } else {
                const success = await handleCtwaLead2(sock, from, formattedMessage, customOpts);
                if (success) {
                    await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
                } else {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
                    await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Gagal mengirim iklan ke chat ini._' }, { quoted: msg });
                }
            }

        } catch (err) {
            console.error('[ADS2] Command Error:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
            await sock.sendMessage(from, { text: `> ​​❌ *E R R O R*\n> \u200B\u200B_Terjadi kesalahan: ${err.message}_` }, { quoted: msg });
        }
    }
};

