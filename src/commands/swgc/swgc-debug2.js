'use strict';

const crypto = require('crypto');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { execFile } = require('child_process');
const {
    generateMessageID,
    downloadMediaMessage,
    prepareWAMessageMedia
} = require('@whiskeysockets/baileys');
const axios = require('axios');
let sharp;
try { sharp = require('sharp'); } catch (_) {}

const {
    isBlacklisted,
    addBlacklist,
    removeBlacklist,
    getBlacklistList,
    resolveGroupTarget
} = require('../../lib/swgcBlacklist');
const {
    handleCancelBroadcast,
    handleDeleteBroadcast,
    recordSentStatus
} = require('./swgc2');

const COLORS = {
    merah: 0xFFFF0000, hijau: 0xFF00FF00, biru: 0xFF0000FF, kuning: 0xFFFFFF00,
    hitam: 0xFF000000, putih: 0xFFFFFFFF, ungu: 0xFF800080, purple: 0xFF7B2CBF,
    pink: 0xFFFFC0CB, orange: 0xFFFFA500, blue: 0xFF1DA1F2, green: 0xFF25D366
};
const FONTS = { system: 0, sans: 1, serif: 2, script: 3, morning: 4, calistoga: 5, oswald: 6, courier: 7 };
const RANDOM_BG = [0xFF7B2CBF, 0xFF1D3557, 0xFF2B2D42, 0xFFD90429, 0xFF0077B6, 0xFF5A189A];

const HELP_TEXT = `*📝 SWGC-DEBUG2 — Group Status V2 Native*
_Border ungu dengan emoji & nama custom (Native Baileys schema)_

━━━━━━━━━━━━━━━━━━━━
🚀 *CARA PAKAI*
━━━━━━━━━━━━━━━━━━━━
> • Reply teks/gambar/video/voice → \`.swgc-debug2\`
> • Langsung teks → \`.swgc-debug2 Halo semuanya\`
> • Kirim ke grup lain → \`.swgc-debug2 <jid grup> Halo\`
> • Kirim N kali → \`.swgc-debug2 <N> <jid grup> Halo\`
> • Kirim ke semua grup → \`.swgc-debug2 --allgc Halo\`

━━━━━━━━━━━━━━━━━━━━
⚙️ *FLAGS*
━━━━━━━━━━━━━━━━━━━━
> \`--bot1\` / \`--bot2\` — target instance bot
> \`--allgc\` — broadcast seluruh grup
> \`--cancel\` — batalkan broadcast berjalan
> \`--del [id/quoted]\` — hapus / tarik status story
> \`--bl [jid/link]\` — blacklist grup
> \`--unbl [jid/link]\` — hapus grup dari blacklist
> \`--listbl\` — lihat daftar blacklist
> \`-e <emoji>\` — emoji author (default 🤖)
> \`-t <nama>\` — nama author (default XezBOT)
> \`-c <teks>\` — caption khusus
> \`-bg <warna>\` — background
> \`-color <warna>\` — warna teks
> \`-font <0-7|nama>\` — font teks
> \`-link [url]\` — link preview otomatis
> \`--s\` — silent mode`;

async function _xEz_fetchLinkPreview(url) {
    try {
        const res = await axios.get(url, {
            timeout: 10000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            }
        });
        const html = String(res.data);
        const meta = (prop) => {
            const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)`, 'i')) ||
                      html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i'));
            return m ? m[1] : '';
        };
        let image = meta('og:image') || meta('twitter:image');
        if (image && image.startsWith('//')) image = 'https:' + image;
        else if (image && image.startsWith('/')) {
            try { const u = new URL(url); image = u.protocol + '//' + u.host + image; } catch (_) {}
        }
        let jpegThumbnail = null;
        if (image) {
            try {
                const r = await axios.get(image, { responseType: 'arraybuffer', timeout: 6000, headers: { 'User-Agent': 'Mozilla/5.0' } });
                let buf = Buffer.from(r.data);
                if (sharp) {
                    try {
                        const out = await sharp(buf).jpeg({ quality: 70 }).toBuffer();
                        if (out && out.length) buf = out;
                    } catch (_) {}
                }
                if (buf.length > 0 && buf.length < 300 * 1024) jpegThumbnail = buf;
            } catch (_) {}
        }
        return {
            title: meta('og:title') || meta('twitter:title') || (function(){ try { return new URL(url).hostname; } catch (_) { return ''; } })(),
            description: meta('og:description') || meta('description') || '',
            canonicalUrl: url,
            matchedText: url,
            jpegThumbnail
        };
    } catch (_) {
        return null;
    }
}

// convert ke opus ogg biar voice note status kebaca whatsapp
function _Xez_toOpus(buf) {
    return new Promise((resolve) => {
        const tmpIn = path.join(os.tmpdir(), `aud_in_${Date.now()}.bin`);
        const tmpOut = path.join(os.tmpdir(), `aud_out_${Date.now()}.ogg`);
        try { fs.writeFileSync(tmpIn, buf); } catch { return resolve(buf); }

        execFile('ffmpeg', [
            '-y', '-i', tmpIn,
            '-c:a', 'libopus', '-b:a', '64k',
            '-ar', '48000', '-ac', '1',
            '-application', 'voip', tmpOut
        ], { timeout: 25000 }, (err) => {
            try { fs.unlinkSync(tmpIn); } catch {}
            if (err) {
                try { fs.unlinkSync(tmpOut); } catch {}
                return resolve(buf);
            }
            try {
                const res = fs.readFileSync(tmpOut);
                fs.unlinkSync(tmpOut);
                resolve(res);
            } catch {
                resolve(buf);
            }
        });
    });
}

// bikin visual bar audio status
function _xEz1_getWaveform(buf) {
    return new Promise((resolve) => {
        const fallback = () => {
            const b = Buffer.alloc(64);
            for (let i = 0; i < 64; i++) b[i] = Math.floor(20 + 50 * Math.abs(Math.sin(i / 4)));
            return b;
        };

        const tmpIn = path.join(os.tmpdir(), `aud_wf_${Date.now()}.bin`);
        try { fs.writeFileSync(tmpIn, buf); } catch { return resolve(fallback()); }

        execFile('ffmpeg', [
            '-y', '-i', tmpIn,
            '-f', 'u8', '-ar', '8000', '-ac', '1',
            'pipe:1'
        ], { encoding: 'buffer', maxBuffer: 5 * 1024 * 1024, timeout: 15000 }, (err, stdout) => {
            try { fs.unlinkSync(tmpIn); } catch {}
            if (err || !stdout || !stdout.length) return resolve(fallback());

            const bars = 64;
            const size = Math.floor(stdout.length / bars);
            const wf = Buffer.alloc(bars);
            for (let i = 0; i < bars; i++) {
                let sum = 0;
                const start = i * size;
                const end = Math.min(start + size, stdout.length);
                for (let j = start; j < end; j++) sum += Math.abs(stdout[j] - 128);
                const avg = size > 0 ? (sum / size) : 0;
                wf[i] = Math.max(0, Math.min(100, Math.round((avg / 128) * 100)));
            }
            resolve(wf);
        });
    });
}

function $Xez2_parseFlags(str = '') {
    const get = (f) => (str.match(new RegExp(`-${f}\\s+(?:"([^"]+)"|'([^']+)'|([^\\s]+))`, 'i')) || []).slice(1).find(Boolean);
    const bgVal = get('bg');
    const colorVal = get('color');
    const fontStr = (get('font') || '').toLowerCase();
    const fontVal = FONTS[fontStr] !== undefined ? FONTS[fontStr] : parseInt(fontStr, 10);
    const linkMatch = str.match(/--?link(?:\s+(?:"([^"]+)"|'([^']+)'|([^\s]+)))?/i);
    let customLink = null;
    if (linkMatch) {
        const rawVal = linkMatch.slice(1).find(Boolean);
        if (rawVal && /^(https?:\/\/|www\.)?[^\s]+\.[^\s]{2,}$/i.test(rawVal) && !rawVal.startsWith('-')) {
            customLink = /^https?:\/\//i.test(rawVal) ? rawVal : 'https://' + rawVal;
        }
    }
    const isAllGc = /--?all(?:gc)?\b/i.test(str);
    const botMatch = str.match(/--?bot([12])\b/i);
    return {
        name: get('t') || 'XezBOT',
        emoji: get('e') || '🤖',
        caption: get('c'),
        bg: bgVal ? (COLORS[bgVal.toLowerCase()] || (bgVal.startsWith('#') ? parseInt('FF' + bgVal.slice(1), 16) : parseInt('FF' + bgVal, 16))) : null,
        color: colorVal ? (COLORS[colorVal.toLowerCase()] || (colorVal.startsWith('#') ? parseInt('FF' + colorVal.slice(1), 16) : parseInt('FF' + colorVal, 16))) : 0xFFFFFFFF,
        font: isNaN(fontVal) ? 0 : fontVal,
        useLinkPreview: Boolean(linkMatch),
        customLink,
        isAllGc,
        targetBot: botMatch ? botMatch[1] : null,
        isCancel: /--?(?:cancel|stop)\b/i.test(str),
        isDelete: /--?del(?:ete)?\b/i.test(str),
        isBlacklist: /--?bl(?:acklist)?\b/i.test(str),
        isUnblacklist: /--?(?:unbl|delbl|unblacklist)\b/i.test(str),
        isListBlacklist: /--?(?:listbl|bllist|blist)\b/i.test(str),
        isSilent: /--?s(ilent)?\b/i.test(str),
        clean: str
            .replace(/--?bot[12]\b/gi, '')
            .replace(/--?(?:cancel|stop)\b/gi, '')
            .replace(/--?del(?:ete)?\b/gi, '')
            .replace(/--?(?:unbl|delbl|unblacklist|listbl|bllist|blist|bl|blacklist)\b/gi, '')
            .replace(/--?all(?:gc)?\b/gi, '')
            .replace(/--?link(?:\s+(?:"[^"]+"|'[^']+'|[^\s]+))?/gi, '')
            .replace(/-[a-z]+\s+(?:"[^"]+"|'[^']+'|[^\s]+)/gi, '')
            .replace(/--?s(ilent)?\b/gi, '')
            .trim()
    };
}

function _xEz3_unwrap(m) {
    if (!m) return null;
    return m.ephemeralMessage?.message || m.viewOnceMessage?.message || m.viewOnceMessageV2?.message || m.documentWithCaptionMessage?.message || m;
}

// original schema bawaan whatsapp di protobuf baileys
function _XEZ_audienceMeta(name, emoji) {
    return {
        audienceType: 2,
        listName: name,
        listEmoji: emoji
    };
}

async function $_xEz4_buildMedia(sock, targetMsg, mtype, caption, flags, selfMedia, msg, ctxInfo, from) {
    const isVid = mtype === 'videoMessage';
    const buf = await downloadMediaMessage(
        selfMedia ? { key: msg.key, message: msg.message } : { key: { remoteJid: from, id: ctxInfo.stanzaId }, message: targetMsg },
        'buffer', {}, { reuploadRequest: sock.updateMediaMessage }
    );
    const prep = await prepareWAMessageMedia(isVid ? { video: buf } : { image: buf }, { upload: sock.waUploadToServer });
    const key = isVid ? 'videoMessage' : 'imageMessage';
    prep[key].caption = caption;
    prep[key].contextInfo = {
        isGroupStatus: true,
        featureEligibilities: { canBeReshared: true, canReceiveMultiReact: true },
        statusSourceType: isVid ? 1 : 0,
        statusAttributions: [{ type: 10 }],
        statusAudienceMetadata: _XEZ_audienceMeta(flags.name, flags.emoji)
    };
    return {
        type: isVid ? 'Video' : 'Gambar',
        inner: { [key]: prep[key], messageContextInfo: { messageSecret: crypto.randomBytes(32) } }
    };
}

async function xeZ5$_buildAudio(sock, targetMsg, caption, flags, selfMedia, msg, ctxInfo, from) {
    let buf = await downloadMediaMessage(
        selfMedia ? { key: msg.key, message: msg.message } : { key: { remoteJid: from, id: ctxInfo.stanzaId }, message: targetMsg },
        'buffer', {}, { reuploadRequest: sock.updateMediaMessage }
    );
    buf = await _Xez_toOpus(buf);
    const prep = await prepareWAMessageMedia({ audio: buf, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { upload: sock.waUploadToServer });
    prep.audioMessage.ptt = true;
    prep.audioMessage.backgroundArgb = flags.bg || RANDOM_BG[Math.floor(Math.random() * RANDOM_BG.length)];
    prep.audioMessage.waveform = await _xEz1_getWaveform(buf);
    prep.audioMessage.contextInfo = {
        isGroupStatus: true,
        statusSourceType: 3,
        statusAttributions: [{ type: 10 }],
        statusAudienceMetadata: _XEZ_audienceMeta(flags.name, flags.emoji)
    };
    return {
        type: 'Voice Note',
        inner: { audioMessage: prep.audioMessage, messageContextInfo: { messageSecret: crypto.randomBytes(32) } }
    };
}

function Xez6$_buildText(caption, flags, linkPreview = null) {
    const et = {
        text: caption || '(empty)',
        textArgb: flags.color,
        backgroundArgb: flags.bg || RANDOM_BG[Math.floor(Math.random() * RANDOM_BG.length)],
        font: flags.font,
        contextInfo: {
            isGroupStatus: true,
            statusSourceType: 4,
            statusAttributions: [{ type: 10 }],
            statusAudienceMetadata: _XEZ_audienceMeta(flags.name, flags.emoji)
        }
    };
    if (linkPreview) {
        if (linkPreview.title) et.title = linkPreview.title;
        if (linkPreview.description) et.description = linkPreview.description;
        if (linkPreview.canonicalUrl) et.canonicalUrl = linkPreview.canonicalUrl;
        if (linkPreview.matchedText) et.matchedText = linkPreview.matchedText;
        if (linkPreview.jpegThumbnail) et.jpegThumbnail = linkPreview.jpegThumbnail;
        et.previewType = 0;
    }
    return {
        type: linkPreview ? 'Teks (Link Preview)' : 'Teks',
        inner: { extendedTextMessage: et }
    };
}

async function xEz7$_sendStatus(sock, targetJid, inner, count) {
    const payload = {
        groupStatusMessageV2: { message: inner }
    };
    let lastId = null;
    for (let i = 0; i < count; i++) {
        const msgId = generateMessageID();
        await sock.relayMessage(targetJid, payload, {
            messageId: msgId,
            additionalNodes: [{ tag: 'meta', attrs: { is_group_status: 'true' } }]
        });
        lastId = msgId;
        if (i < count - 1) await new Promise(r => setTimeout(r, 500));
    }
    return lastId;
}

async function handleBlacklist({ sock, from, msg, action, targetInput, isOwner, sender, config, targetBot }) {
    const isUserOwner = isOwner || msg?.key?.fromMe || (config?.ownerNumber && String(sender || '').includes(config.ownerNumber));
    if (!isUserOwner) {
        return sock.sendMessage(from, { text: '⚠️ Opsi blacklist SWGC hanya dapat diakses oleh Owner bot.' }, { quoted: msg });
    }

    const currentBotNum = String(global.botNumber || (global.sessionName?.includes('2') ? '2' : '1'));
    if (targetBot && targetBot !== currentBotNum) {
        return;
    }
    const botTag = `[BOT ${currentBotNum}]`;

    if (action === 'list') {
        const list = getBlacklistList(currentBotNum);
        if (!list.length) {
            return sock.sendMessage(from, {
                text: `📋 *${botTag} DAFTAR BLACKLIST SWGC*\n\n_Belum ada grup yang dimasukkan ke dalam blacklist untuk Bot ${currentBotNum}._\n\n💡 _Tambahkan dengan:_\n\`.swgc-debug2 --bl <jid grup atau link grup> --bot${currentBotNum}\``
            }, { quoted: msg });
        }

        let out = `📋 *${botTag} DAFTAR BLACKLIST SWGC*\n`;
        out += `_Total: ${list.length} grup di-blacklist untuk Bot ${currentBotNum}_\n\n`;
        list.forEach((item, idx) => {
            const dateStr = item.addedAt ? new Date(item.addedAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
            out += `*${idx + 1}.* *${item.name || 'Grup Tanpa Nama'}*\n`;
            out += `   🆔 \`${item.id}\`\n`;
            out += `   📅 ${dateStr}\n\n`;
        });
        out += `💡 _Hapus dari blacklist:_\n\`.swgc-debug2 --unbl <jid atau link> --bot${currentBotNum}\``;

        return sock.sendMessage(from, { text: out.trim() }, { quoted: msg });
    }

    if (action === 'add') {
        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});
            const resolved = await resolveGroupTarget(sock, targetInput, from);
            if (!resolved || !resolved.jid) {
                return sock.sendMessage(from, {
                    text: `⚠️ *Gagal menambahkan ke blacklist!*\n\nTarget tidak dikenali. Masukkan JID grup (contoh: \`120363xxx@g.us\`) atau link undangan grup WhatsApp (\`https://chat.whatsapp.com/...\`).\n\n_Jika diketik langsung di dalam grup, cukup ketik \`.swgc-debug2 --bl\`._`
                }, { quoted: msg });
            }

            if (isBlacklisted(resolved.jid, currentBotNum)) {
                return sock.sendMessage(from, {
                    text: `ℹ️ *${botTag}* Grup *${resolved.name}* (\`${resolved.jid}\`) sudah ada dalam daftar blacklist SWGC Bot ${currentBotNum}.`
                }, { quoted: msg });
            }

            const entry = addBlacklist(resolved.jid, resolved.name, sender, currentBotNum);
            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            return sock.sendMessage(from, {
                text: `✅ *${botTag} BERHASIL DITAMBAHKAN KE BLACKLIST*\n\n` +
                      `👥 *Nama Grup:* ${entry.name}\n` +
                      `🆔 *JID:* \`${entry.id}\`\n\n` +
                      `🚫 _Bot ${currentBotNum} tidak akan pernah mengirim status SWGC ke grup ini._`
            }, { quoted: msg });
        } catch (err) {
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            return sock.sendMessage(from, {
                text: `❌ Gagal menambahkan ke blacklist: ${err.message}`
            }, { quoted: msg });
        }
    }

    if (action === 'del') {
        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});
            const resolved = await resolveGroupTarget(sock, targetInput, from);
            const targetJid = resolved?.jid || (targetInput && targetInput.endsWith('@g.us') ? targetInput : null);

            if (!targetJid) {
                return sock.sendMessage(from, {
                    text: `⚠️ *Target tidak ditemukan!*\nMasukkan JID grup atau link grup yang ingin dihapus dari blacklist.`
                }, { quoted: msg });
            }

            const removed = removeBlacklist(targetJid, currentBotNum);
            if (!removed) {
                return sock.sendMessage(from, {
                    text: `⚠️ *${botTag}* Grup (\`${targetJid}\`) tidak ditemukan dalam daftar blacklist SWGC Bot ${currentBotNum}.`
                }, { quoted: msg });
            }

            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            return sock.sendMessage(from, {
                text: `✅ *${botTag} BERHASIL DIHAPUS DARI BLACKLIST*\n\n` +
                      `🆔 *JID:* \`${targetJid}\`\n\n` +
                      `_Grup ini sekarang dapat menerima status SWGC dari Bot ${currentBotNum} kembali._`
            }, { quoted: msg });
        } catch (err) {
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            return sock.sendMessage(from, {
                text: `❌ Gagal menghapus dari blacklist: ${err.message}`
            }, { quoted: msg });
        }
    }
}

module.exports = {
    name: 'swgc-debug2',
    aliases: ['swgcdebug2'],
    description: 'Status grup v2 native tanpa monkey patch',
    execute: async function XezMain$swgcDebug2({ sock, from, msg, text = '', args = [], sender, isOwner, config }) {
        const start = Date.now();
        try {
            const currentBotNum = String(global.botNumber || (global.sessionName?.includes('2') ? '2' : '1'));
            const subCmd = (args[0] || '').toLowerCase();
            const raw = text.replace(/^[.!/]?\s*(?:swgc-debug2|swgcdebug2)\s*/i, '').trim();
            const flags = $Xez2_parseFlags(raw);

            // Filter bot targeting: jika ada flag --bot1 atau --bot2 dan tidak cocok dengan bot saat ini, abaikan
            if (flags.targetBot && flags.targetBot !== currentBotNum) {
                return;
            }

            // Subcommands / flags cancel: .swgc-debug2 --cancel / .swgc-debug2 cancel / .swgc-debug2 stop
            const isCancelSub = ['--cancel', '-cancel', 'cancel', 'stop', '--stop', '-stop'].includes(subCmd);
            if (isCancelSub || flags.isCancel) {
                return await handleCancelBroadcast({ sock, from, msg, isOwner, sender, config, targetBot: flags.targetBot });
            }

            // Subcommands / flags delete: .swgc-debug2 --del / .swgc-debug2 del / .swgc-debug2 delete
            const isDelSub = ['--del', '-del', 'del', 'delete', '--delete', '-delete'].includes(subCmd);
            if (isDelSub || flags.isDelete) {
                const targetInput = isDelSub
                    ? args.slice(1).filter(a => !['--bot1', '-bot1', 'bot1', '--bot2', '-bot2', 'bot2'].includes(a.toLowerCase())).join(' ').trim()
                    : flags.clean;
                return await handleDeleteBroadcast({
                    sock, from, msg, isOwner, sender, config, targetBot: flags.targetBot, targetInput
                });
            }

            // Subcommands / flags blacklist: .swgc-debug2 --bl / .swgc-debug2 bl / .swgc-debug2 --unbl / .swgc-debug2 --listbl
            const isBlSub = ['--bl', '-bl', 'bl', 'blacklist', '--blacklist'].includes(subCmd);
            const isUnblSub = ['--unbl', '-unbl', 'unbl', 'delbl', '--delbl', 'unblacklist', '--unblacklist'].includes(subCmd);
            const isListblSub = ['--listbl', '-listbl', 'listbl', 'bllist', '--bllist', '--blist'].includes(subCmd);

            if (isBlSub || isUnblSub || isListblSub || flags.isBlacklist || flags.isUnblacklist || flags.isListBlacklist) {
                let action = 'list';
                if (isBlSub || flags.isBlacklist) action = 'add';
                else if (isUnblSub || flags.isUnblacklist) action = 'del';
                else if (isListblSub || flags.isListBlacklist) action = 'list';

                const targetInput = (isBlSub || isUnblSub)
                    ? args.slice(1).filter(a => !['--bot1', '-bot1', 'bot1', '--bot2', '-bot2', 'bot2'].includes(a.toLowerCase())).join(' ').trim() || flags.clean
                    : flags.clean;

                return await handleBlacklist({
                    sock, from, msg, action, targetInput, isOwner, sender, config, targetBot: flags.targetBot
                });
            }

            let targetJid = from;
            let count = 1;
            const tokens = flags.clean.split(/\s+/).filter(Boolean);
            if (tokens.length >= 2 && /^\d+$/.test(tokens[0]) && tokens[1].endsWith('@g.us')) {
                count = Math.min(Math.max(parseInt(tokens.shift(), 10), 1), 20);
                targetJid = tokens.shift();
            } else if (tokens[0]?.endsWith('@g.us')) {
                targetJid = tokens.shift();
            }

            if (!flags.isAllGc && !targetJid.endsWith('@g.us')) {
                return sock.sendMessage(from, { text: 'Target harus grup (@g.us) atau gunakan flag `--allgc`' }, { quoted: msg });
            }

            // Proteksi target grup blacklist
            if (!flags.isAllGc && isBlacklisted(targetJid, currentBotNum)) {
                return sock.sendMessage(from, {
                    text: `🚫 *GRUP INI DI-BLACKLIST*\n\nGrup (\`${targetJid}\`) terdaftar dalam blacklist SWGC Bot ${currentBotNum}. Status story tidak dapat dikirim ke grup ini.\n\n💡 _Gunakan \`.swgc-debug2 --unbl ${targetJid}\` jika ingin menghapus dari blacklist._`
                }, { quoted: msg });
            }

            const ctxInfo = msg.message?.extendedTextMessage?.contextInfo;
            const quoted = ctxInfo?.quotedMessage ? _xEz3_unwrap(ctxInfo.quotedMessage) : null;
            const selfMedia = !quoted && msg.message && ['imageMessage', 'videoMessage', 'audioMessage'].find(k => _xEz3_unwrap(msg.message)[k]);
            const targetMsg = quoted || (selfMedia ? _xEz3_unwrap(msg.message) : null);

            const mtype = targetMsg ? Object.keys(targetMsg).find(k => ['imageMessage', 'videoMessage', 'audioMessage'].includes(k)) : null;
            const cleanText = tokens.join(' ').trim();
            let caption = flags.caption || cleanText || targetMsg?.conversation || targetMsg?.extendedTextMessage?.text || targetMsg?.[mtype]?.caption || flags.customLink || '';

            if (!targetMsg && !caption && !flags.customLink) {
                return sock.sendMessage(from, { text: HELP_TEXT }, { quoted: msg });
            }

            if (!flags.isSilent) await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

            let item;
            if (mtype === 'imageMessage' || mtype === 'videoMessage') {
                item = await $_xEz4_buildMedia(sock, targetMsg, mtype, caption, flags, !!selfMedia, msg, ctxInfo, from);
            } else if (mtype === 'audioMessage') {
                item = await xeZ5$_buildAudio(sock, targetMsg, caption, flags, !!selfMedia, msg, ctxInfo, from);
            } else {
                let linkPreview = null;
                if (flags.useLinkPreview || flags.customLink || /(?:https?:\/\/|www\.)[^\s]+/i.test(caption)) {
                    const autoUrl = (caption.match(/https?:\/\/[^\s]+/i) || caption.match(/www\.[^\s]+/i) || [])[0] || null;
                    const bareDomain = flags.useLinkPreview && !autoUrl && !flags.customLink
                        ? (caption.match(/(^|\s)([a-z0-9-]{2,}\.(com|dev|net|org|io|id|co|me|app|xyz|info|site|online|store|tech|ai)(\/[^\s]*)?)/i) || [])[2] || null
                        : null;
                    const finalUrl0 = flags.customLink || autoUrl || (bareDomain ? 'https://' + bareDomain : null);
                    const targetUrl = finalUrl0 ? (finalUrl0.startsWith('http') ? finalUrl0 : 'https://' + finalUrl0) : null;
                    if (targetUrl) {
                        const cleanTargetNoProto = targetUrl.replace(/^https?:\/\//i, '');
                        const hostOnly = cleanTargetNoProto.split('/')[0].replace(/^www\./i, '');
                        const trimmed = (caption || '').trim().toLowerCase();
                        const isOnlyUrl = trimmed === cleanTargetNoProto.toLowerCase() ||
                                          trimmed === ('www.' + cleanTargetNoProto).toLowerCase() ||
                                          trimmed === hostOnly.toLowerCase() ||
                                          trimmed === ('www.' + hostOnly).toLowerCase() ||
                                          trimmed === targetUrl.toLowerCase();

                        if (isOnlyUrl || !caption) {
                            caption = targetUrl;
                        } else if (!caption.toLowerCase().includes(hostOnly.toLowerCase()) && !caption.includes(targetUrl)) {
                            caption = caption + ' ' + targetUrl;
                        }
                        linkPreview = await _xEz_fetchLinkPreview(targetUrl);
                    }
                }
                item = Xez6$_buildText(caption, flags, linkPreview);
            }

            if (flags.isAllGc) {
                let targetGroups = [];
                try {
                    const chats = await sock.groupFetchAllParticipating();
                    for (const gid of Object.keys(chats || {})) {
                        if (gid && gid.endsWith('@g.us') && !isBlacklisted(gid, currentBotNum)) {
                            targetGroups.push(gid);
                        }
                    }
                } catch (e) {
                    console.error('[swgc-debug2] Gagal fetch groups:', e);
                }

                if (!targetGroups.length) {
                    return sock.sendMessage(from, { text: '❌ Tidak ada grup tujuan yang ditemukan.' }, { quoted: msg });
                }

                const broadcastCtrl = {
                    cancelled: false,
                    abortDelay: null,
                    startedAt: Date.now(),
                    from,
                    sender,
                    botNum: currentBotNum,
                    totalGroups: targetGroups.length
                };
                global._swgc2ActiveBroadcast = broadcastCtrl;

                if (!flags.isSilent) {
                    await sock.sendMessage(from, {
                        text: `🚀 *[BOT ${currentBotNum}] Broadcast Status Dimulai*\n\n` +
                              `👥 *Target:* ${targetGroups.length} grup\n` +
                              `📊 *Tipe:* ${item.type}\n` +
                              `⏱️ *Anti-Spam:* Delay ~3-5 detik per grup\n` +
                              `💡 _Ketik \`.swgc-debug2 --cancel --bot${currentBotNum}\` untuk stop kapan saja._`
                    }, { quoted: msg });
                }

                let success = 0;
                let failed = 0;

                try {
                    for (let i = 0; i < targetGroups.length; i++) {
                        if (broadcastCtrl.cancelled) break;
                        const gid = targetGroups[i];
                        try {
                            const msgId = await xEz7$_sendStatus(sock, gid, item.inner, 1);
                            success++;
                            try {
                                recordSentStatus({
                                    id: msgId,
                                    targetJid: gid,
                                    groupName: gid,
                                    fromJid: from,
                                    senderJid: sock.user?.id,
                                    botNumber: currentBotNum,
                                    timestamp: Date.now()
                                }, currentBotNum);
                            } catch (_) {}
                        } catch (err) {
                            console.error(`[swgc-debug2] Gagal kirim ke ${gid}:`, err.message);
                            failed++;
                        }
                        if (broadcastCtrl.cancelled) break;
                        if (i < targetGroups.length - 1) {
                            const delay = Math.floor(Math.random() * 2000) + 3000;
                            await new Promise(r => setTimeout(r, delay));
                        }
                    }
                } finally {
                    global._swgc2ActiveBroadcast = null;
                }

                if (!flags.isSilent) {
                    await sock.sendMessage(from, { react: { text: broadcastCtrl.cancelled ? '🛑' : '✅', key: msg.key } }).catch(() => {});
                    const sec = ((Date.now() - start) / 1000).toFixed(1);
                    await sock.sendMessage(from, {
                        text: `${broadcastCtrl.cancelled ? '🛑 *[SWGC-DEBUG2] Broadcast Dihentikan!*' : '✅ *[SWGC-DEBUG2] Broadcast Selesai!*'}\n\n` +
                              `> ✦ Berhasil: *${success} grup*\n` +
                              `> ✦ Gagal: *${failed} grup*\n` +
                              `> ✦ Total: *${targetGroups.length} grup*\n` +
                              `> ⏱️ Waktu: *${sec}s*`
                    }, { quoted: msg });
                }
                return;
            }

            const lastMsgId = await xEz7$_sendStatus(sock, targetJid, item.inner, count);
            try {
                recordSentStatus({
                    id: lastMsgId,
                    targetJid,
                    groupName: targetJid,
                    fromJid: from,
                    senderJid: sock.user?.id,
                    botNumber: currentBotNum,
                    timestamp: Date.now()
                }, currentBotNum);
            } catch (_) {}

            if (!flags.isSilent) {
                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
                const sec = ((Date.now() - start) / 1000).toFixed(2);
                await sock.sendMessage(from, {
                    text: `✅ Status grup terkirim!\n\nTipe: ${item.type}\nNama: ${flags.name}\nEmoji: ${flags.emoji}\nTarget: ${targetJid}${count > 1 ? ` (${count}x)` : ''}\nWaktu: ${sec}s`
                }, { quoted: msg });
            }
        } catch (err) {
            console.error('[swgc-debug2 error]', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            await sock.sendMessage(from, { text: `Gagal kirim status: ${err.message || err}` }, { quoted: msg });
        }
    }
};

