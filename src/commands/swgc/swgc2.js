/**
 * .swgc2 (Group Status V2 — border ungu dengan custom emoji & nama)
 *
 * Reply pesan teks/gambar/video/voice dengan .swgc2, atau langsung
 * .swgc2 <teks>. Emoji & nama custom disimpan di contextInfo.statusAudienceMetadata
 * (customName/customEmoji — field yang di-patch global di index.js).
 *
 * Flags:
 *   --allgc      kirim ke seluruh grup (delay manusia anti-spam)
 *   -e emoji     emoji custom author (default 🤖) — dengan/tanpa kutip
 *   -t nama      nama custom author (default XezBOT) — dengan/tanpa kutip
 *   -c "teks"    caption khusus
 *   -bg warna    background (hex/nama, contoh: -bg purple / -bg 7B2CBF)
 *   -color warna warna teks
 *   -font 0-7    font teks
 *   --s          silent (tanpa notifikasi)
 *   [jid grup]   kirim ke grup lain: .swgc2 120363xxx@g.us Halo
 *   [N] [jid]    multi-status: .swgc2 5 120363xxx@g.us Halo
 */

'use strict';

const {
    generateWAMessageContent,
    generateMessageID,
    downloadMediaMessage,
    prepareWAMessageMedia
} = require('@whiskeysockets/baileys');
const { resolveParticipantCount, buildFakeStatusQuote } = require('../../lib/groupStatusHelper');
const {
    isBlacklisted,
    addBlacklist,
    removeBlacklist,
    getBlacklistList,
    resolveGroupTarget
} = require('../../lib/swgcBlacklist');
const {
    recordSentStatus,
    getAllSentStatuses,
    clearSentStatuses,
    removeStatus
} = require('../../lib/swgcHistory');

const COLORS = {
    merah: 'FF0000', hijau: '00FF00', biru: '0000FF', kuning: 'FFFF00',
    hitam: '000000', putih: 'FFFFFF', ungu: '800080', pink: 'FFC0CB',
    orange: 'FFA500', cyan: '00FFFF', black: '000000', white: 'FFFFFF',
    red: 'FF0000', blue: '1DA1F2', green: '25D366', yellow: 'FFD700',
    purple: '7B2CBF', gray: '808080', navy: '001F5B'
};

const FONTS = {
    system: 0, sans: 1, serif: 2, script: 3, morning: 4,
    calistoga: 5, oswald: 6, courier: 7
};

const TYPE_MAP = {
    audioMessage: 'vn',
    videoMessage: 'vid',
    imageMessage: 'img',
    extendedTextMessage: 'txt',
    conversation: 'txt'
};

const RANDOM_BG = [
    0xFF7B2CBF, 0xFF1D3557, 0xFF2B2D42, 0xFFD90429, 0xFF0077B6,
    0xFF007F5F, 0xFF5A189A, 0xFF6B705C, 0xFFE76F51, 0xFF2A9D8F,
    0xFF3D348B, 0xFF6A040F, 0xFF3F37C9, 0xFF03045E, 0xFF1A1A1D
];

// Sender-key distribution blob untuk status grup (dipakai resep groupStatusMessageV2)
const SKDM_KEY = 'Mwjhu6XDBBApGiCz3ID71WBT/zyUkiLBlCAdfeVSU1hAs5tqPa+RimyiFCIhBfV5TqdCa4w9ekdTm1BAiUSQa+26MVVXXv7i45SBR3sj';

function getRealMsg(message) {
    if (!message) return null;
    if (message.ephemeralMessage) return getRealMsg(message.ephemeralMessage.message);
    if (message.viewOnceMessage) return getRealMsg(message.viewOnceMessage.message);
    if (message.viewOnceMessageV2) return getRealMsg(message.viewOnceMessageV2.message);
    if (message.viewOnceMessageV2Extension) return getRealMsg(message.viewOnceMessageV2Extension.message);
    if (message.documentWithCaptionMessage) return getRealMsg(message.documentWithCaptionMessage.message);
    return message;
}


const axios = require('axios');
const crypto = require('crypto');
const path = require('path');

async function fetchLinkPreview(url) {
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
                try {
                    const sharp = require('sharp');
                    const out = await sharp(buf).jpeg({ quality: 70 }).toBuffer();
                    if (out && out.length) buf = out;
                } catch (_) {}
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

function tokenize(input) {
    const tokens = [];
    if (!input) return tokens;
    let current = '';
    let inQuotes = false;
    let quoteChar = '';
    for (const ch of input) {
        if (inQuotes) {
            if (ch === quoteChar) { tokens.push(current); current = ''; inQuotes = false; }
            else current += ch;
        } else if (ch === '"' || ch === "'") {
            inQuotes = true; quoteChar = ch;
        } else if (/\s/.test(ch)) {
            if (current) { tokens.push(current); current = ''; }
        } else current += ch;
    }
    if (current) tokens.push(current);
    return tokens;
}

function parseFlags(rawText) {
    const tokens = tokenize(rawText || '');
    const result = {
        isSilent: false, isAllGc: false, useLinkPreview: false, customLink: null, textColor: null, bgColor: null,
        textFont: null, customName: null, customEmoji: null, customCaption: null,
        isBlacklist: false, isUnblacklist: false, isListBlacklist: false, isCancel: false, isDelete: false,
        targetBot: null, // '1', '2', or null (both)
        remaining: []
    };
    let i = 0;
    while (i < tokens.length) {
        const tok = tokens[i];
        // Normalisasi unicode dash (em-dash —, en-dash –) menjadi hyphens biasa
        let lower = tok.toLowerCase().replace(/^[—–]+/, '--');
        if (lower.startsWith('---')) lower = '--' + lower.replace(/^-+/, '');

        if (['--bot1', '-bot1', 'bot1'].includes(lower)) { result.targetBot = '1'; i++; continue; }
        if (['--bot2', '-bot2', 'bot2'].includes(lower)) { result.targetBot = '2'; i++; continue; }
        if (['--allgc', '-allgc', '--all', '-all'].includes(lower)) { result.isAllGc = true; i++; continue; }
        if (['--cancel', '-cancel', '--stop', '-stop'].includes(lower)) { result.isCancel = true; i++; continue; }
        if (['--del', '-del', '--delete', '-delete'].includes(lower)) { result.isDelete = true; i++; continue; }
        if (['--s', '-s', '--silent', '-silent'].includes(lower)) { result.isSilent = true; i++; continue; }
        if (['--bl', '-bl', '--blacklist', '-blacklist'].includes(lower)) { result.isBlacklist = true; i++; continue; }
        if (['--unbl', '-unbl', '--delbl', '-delbl', '--unblacklist', '-unblacklist'].includes(lower)) { result.isUnblacklist = true; i++; continue; }
        if (['--listbl', '-listbl', '--bllist', '-bllist', '--blist'].includes(lower)) { result.isListBlacklist = true; i++; continue; }
        if (lower === '-color' && tokens[i + 1] !== undefined) { result.textColor = COLORS[tokens[i+1].toLowerCase()] || tokens[i+1]; i += 2; continue; }
        if (lower === '-bg' && tokens[i + 1] !== undefined) { result.bgColor = COLORS[tokens[i+1].toLowerCase()] || tokens[i+1]; i += 2; continue; }
        if (lower === '-font' && tokens[i + 1] !== undefined) {
            const f = FONTS[tokens[i+1].toLowerCase()] !== undefined ? FONTS[tokens[i+1].toLowerCase()] : parseInt(tokens[i+1], 10);
            result.textFont = isNaN(f) ? null : f; i += 2; continue;
        }
        if (lower === '-t' && tokens[i + 1] !== undefined) { result.customName = tokens[i+1]; i += 2; continue; }
        if (lower === '-e' && tokens[i + 1] !== undefined) { result.customEmoji = tokens[i+1]; i += 2; continue; }
        if (lower === '-c' && tokens[i + 1] !== undefined) { result.customCaption = tokens[i+1]; i += 2; continue; }
        if (lower === '-link' || lower === '--link') {
            result.useLinkPreview = true;
            const val = tokens[i + 1];
            if (val && /^(https?:\/\/|www\.)?[^\s]+\.[^\s]{2,}$/i.test(val) && !val.startsWith('-')) {
                result.customLink = /^https?:\/\//i.test(val) ? val : 'https://' + val.replace(/^www\./i, 'www.');
                i += 2;
            } else {
                i += 1;
            }
            continue;
        }
        result.remaining.push(tok);
        i++;
    }
    return result;
}

/**
 * Pembersih menyeluruh untuk teks caption status:
 * Memastikan tidak ada token command (.swgc2) maupun flags (--allgc, --del, dll.)
 * yang tidak sengaja tertinggal dalam teks status story.
 */
function cleanCaptionText(text) {
    if (!text) return '';
    let cleaned = String(text);
    // 1. Buang prefix command seperti .swgc2, !swgc2, /swgc2, swgc2
    cleaned = cleaned.replace(/^[.!/]?\s*swgc\d*\s*/i, '');
    // 2. Buang flag dan argumennya (termasuk variasi em-dash — dan en-dash –)
    cleaned = cleaned
        .replace(/(?:^|\s)[-—–]{1,2}(?:allgc|all)\b/gi, ' ')
        .replace(/(?:^|\s)[-—–]{1,2}(?:del|delete)\b/gi, ' ')
        .replace(/(?:^|\s)[-—–]{1,2}(?:cancel|stop)\b/gi, ' ')
        .replace(/(?:^|\s)[-—–]{1,2}(?:s|silent)\b/gi, ' ')
        .replace(/(?:^|\s)[-—–]{1,2}bot[12]\b/gi, ' ')
        .replace(/(?:^|\s)[-—–]{1,2}(?:bl|blacklist|unbl|delbl|unblacklist|listbl|bllist|blist)\b/gi, ' ')
        .replace(/(?:^|\s)-(?:bg|color|font)\s+[^\s]+/gi, ' ')
        .replace(/(?:^|\s)-[tec]\s+(?:"[^"]*"|'[^']*'|[^\s]+)/gi, ' ')
        .replace(/(?:^|\s)[-—–]{1,2}link(?:\s+[^\s]+)?/gi, ' ');
    // 3. Buang JID grup jika ada di awal teks (misal 120363xxx@g.us)
    cleaned = cleaned.replace(/^[0-9]{15,20}@g\.us\s*/i, '');
    return cleaned.trim();
}

/**
 * Mengirim pesan panjang dengan membaginya per chunk rapi agar tidak melampaui batas payload WhatsApp
 */
async function sendChunkedText(sock, to, text, quoted = null) {
    if (!text) return;
    const MAX_LEN = 3500;
    if (text.length <= MAX_LEN) {
        return await sock.sendMessage(to, { text }, { quoted }).catch(() => {});
    }

    const lines = text.split('\n');
    let chunk = '';

    for (const line of lines) {
        if ((chunk + '\n' + line).length > MAX_LEN) {
            await sock.sendMessage(to, { text: chunk }, { quoted }).catch(() => {});
            chunk = line;
            await new Promise(r => setTimeout(r, 400));
        } else {
            chunk = chunk ? chunk + '\n' + line : line;
        }
    }
    if (chunk.trim()) {
        await sock.sendMessage(to, { text: chunk }, { quoted }).catch(() => {});
    }
}



// Helper to convert any audio to WhatsApp compliant OGG Opus (48kHz mono)
function convertToOpus(inputBuffer) {
    const { execFile } = require('child_process');
    const os = require('os');
    const fsMod = require('fs');
    return new Promise((resolve, reject) => {
        const tmpIn = path.join(os.tmpdir(), 'aud_in_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6) + '.bin');
        const tmpOut = path.join(os.tmpdir(), 'aud_out_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6) + '.ogg');
        fsMod.writeFileSync(tmpIn, inputBuffer);
        execFile('ffmpeg', [
            '-y',
            '-i', tmpIn,
            '-c:a', 'libopus',
            '-b:a', '64k',
            '-ar', '48000',
            '-ac', '1',
            '-application', 'voip',
            tmpOut
        ], { timeout: 30000 }, (err) => {
            try { fsMod.unlinkSync(tmpIn); } catch (_) {}
            if (err) {
                try { fsMod.unlinkSync(tmpOut); } catch (_) {}
                return reject(err);
            }
            try {
                const outBuf = fsMod.readFileSync(tmpOut);
                fsMod.unlinkSync(tmpOut);
                resolve(outBuf);
            } catch (e) {
                reject(e);
            }
        });
    });
}

// Extract 64-byte waveform from audio buffer using ffmpeg PCM output
function extractWaveform(audioBuffer) {
    const { execFile } = require('child_process');
    const os = require('os');
    const fsMod = require('fs');
    return new Promise((resolve) => {
        const tmpIn = path.join(os.tmpdir(), 'aud_wf_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6) + '.bin');
        fsMod.writeFileSync(tmpIn, audioBuffer);
        execFile('ffmpeg', [
            '-y',
            '-i', tmpIn,
            '-f', 'u8',
            '-ar', '8000',
            '-ac', '1',
            'pipe:1'
        ], { encoding: 'buffer', maxBuffer: 10 * 1024 * 1024, timeout: 15000 }, (err, stdout) => {
            try { fsMod.unlinkSync(tmpIn); } catch (_) {}
            if (err || !stdout || stdout.length === 0) {
                const buf = Buffer.alloc(64);
                for (let i = 0; i < 64; i++) buf[i] = Math.floor(20 + 50 * Math.abs(Math.sin(i / 4)));
                return resolve(buf);
            }
            const samples = stdout;
            const bars = 64;
            const blockSize = Math.floor(samples.length / bars);
            const waveform = Buffer.alloc(bars);
            for (let i = 0; i < bars; i++) {
                let sum = 0;
                const start = i * blockSize;
                const end = Math.min(start + blockSize, samples.length);
                for (let j = start; j < end; j++) {
                    sum += Math.abs(samples[j] - 128);
                }
                const avg = blockSize > 0 ? (sum / blockSize) : 0;
                waveform[i] = Math.max(0, Math.min(100, Math.round((avg / 128) * 100)));
            }
            resolve(waveform);
        });
    });
}

async function prepareGroupStatusPayload(sock, rawContent, customName, customEmoji) {
    const content = { ...rawContent };
    const { backgroundColor, textColor, textFont, linkPreview } = content;
    delete content.backgroundColor;
    delete content.textColor;
    delete content.textFont;
    delete content.linkPreview;

    if (content.audio) {
        console.log('[SWGC2] Processing native audio group status...');
        const audioBuf = content.audio;
        const bgChoice = backgroundColor || RANDOM_BG[Math.floor(Math.random() * RANDOM_BG.length)];
        let bgHex = typeof bgChoice === 'number' ? bgChoice : (COLORS[String(bgChoice).toLowerCase()] || String(bgChoice).replace('#', ''));
        if (typeof bgHex === 'string') {
            if (bgHex.length === 6) bgHex = 'FF' + bgHex;
            bgHex = parseInt(bgHex, 16);
        }

        const prepared = await prepareWAMessageMedia(
            { audio: audioBuf, mimetype: content.mimetype || 'audio/ogg; codecs=opus', ptt: true },
            { upload: sock.waUploadToServer }
        );
        const am = { ...prepared.audioMessage };
        am.ptt = true;
        am.backgroundArgb = isNaN(bgHex) ? RANDOM_BG[Math.floor(Math.random() * RANDOM_BG.length)] : bgHex;

        try {
            am.waveform = await extractWaveform(audioBuf);
        } catch (_) {
            const buf = Buffer.alloc(64);
            for (let i = 0; i < 64; i++) buf[i] = Math.floor(20 + 50 * Math.abs(Math.sin(i / 4)));
            am.waveform = buf;
        }

        am.contextInfo = {
            isGroupStatus: true,
            featureEligibilities: {
                canReceiveMultiReact: true,
                canBeReshared: true
            },
            statusSourceType: 3, // 3 = AUDIO
            statusAttributions: [{ type: 10 }],
            statusAudienceMetadata: {
                audienceType: 2,
                customName: customName || 'XezBOT',
                customEmoji: customEmoji || '🤖'
            }
        };

        return { audioMessage: am };
    }

    if (content.image || content.video) {
        const { image, video, caption } = content;
        // Video & gambar: upload sekali — resep terbukti (capture 10:17
        // yang render baik; reuse media chat justru ditolak player status).
        const mediaInput = video ? { video } : { image };
        const key = video ? 'videoMessage' : 'imageMessage';
        const prepared = await prepareWAMessageMedia(mediaInput, { upload: sock.waUploadToServer });
        const mediaMsg = { ...prepared[key] };
        mediaMsg.caption = caption || '';
        mediaMsg.contextInfo = {
            isGroupStatus: true,
            featureEligibilities: {
                canBeReshared: true,
                canReceiveMultiReact: true
            },
            statusSourceType: video ? 1 : 0,
            statusAttributions: [{ type: 10 }],
            statusAudienceMetadata: {
                audienceType: 2,
                customName: customName || 'XezBOT',
                customEmoji: customEmoji || '🤖'
            }
        };

        return { [key]: mediaMsg };
    }

    const waMsgContent = await generateWAMessageContent(content, { upload: sock.waUploadToServer });
    if (!waMsgContent) throw new Error('generateWAMessageContent gagal');
    const innerMsg = waMsgContent.message || waMsgContent;

    if (innerMsg.extendedTextMessage) {
        const et = innerMsg.extendedTextMessage;
        let hex = String(textColor || 'FFFFFF').replace('#', '');
        if (hex.length === 6) hex = 'FF' + hex;
        et.textArgb = parseInt(hex, 16);
        let bghex = String(backgroundColor || '').replace('#', '');
        et.backgroundArgb = bghex
            ? parseInt((bghex.length === 6 ? 'FF' + bghex : bghex), 16)
            : RANDOM_BG[Math.floor(Math.random() * RANDOM_BG.length)];
        et.font = textFont != null ? textFont : 0;
        if (linkPreview) {
            if (linkPreview.title) et.title = linkPreview.title;
            if (linkPreview.description) et.description = linkPreview.description;
            if (linkPreview.canonicalUrl) et.canonicalUrl = linkPreview.canonicalUrl;
            if (linkPreview.matchedText) et.matchedText = linkPreview.matchedText;
            if (linkPreview.jpegThumbnail) et.jpegThumbnail = linkPreview.jpegThumbnail;
            et.previewType = 0;
        }
    }

    const msgKey = Object.keys(innerMsg).find(k => innerMsg[k] && typeof innerMsg[k] === 'object' && k !== 'messageContextInfo');
    if (!msgKey) throw new Error('konten pesan tidak dikenali');

    innerMsg[msgKey] = { ...innerMsg[msgKey] };
    innerMsg[msgKey].contextInfo = { ...(innerMsg[msgKey].contextInfo || {}) };
    innerMsg[msgKey].contextInfo.isGroupStatus = true;
    innerMsg[msgKey].contextInfo.featureEligibilities = {
        canReceiveMultiReact: true,
        canBeReshared: true
    };
    innerMsg[msgKey].contextInfo.statusAttributions = [{ type: 10 }];
    innerMsg[msgKey].contextInfo.pairedMediaType = 0;
    innerMsg[msgKey].contextInfo.statusSourceType =
        innerMsg.imageMessage ? 0 :
        innerMsg.videoMessage ? 1 :
        innerMsg.audioMessage ? 3 : 4;
    innerMsg[msgKey].contextInfo.statusAudienceMetadata = {
        audienceType: 2,
        ...(customName ? { customName } : {}),
        ...(customEmoji ? { customEmoji } : {})
    };

    return innerMsg;
}

async function relayGroupStatusPayload(sock, jid, msgPayload) {
    const msgId = generateMessageID();
    const finalMsg = {
        senderKeyDistributionMessage: {
            groupId: jid,
            axolotlSenderKeyDistributionMessage: Buffer.from(SKDM_KEY, 'base64')
        },
        groupStatusMessageV2: {
            message: {
                ...msgPayload,
                messageContextInfo: {
                    ...(msgPayload?.messageContextInfo || {}),
                    messageSecret: crypto.randomBytes(32)
                }
            }
        }
    };

    const relayOpts = {
        messageId: msgId,
        additionalNodes: [
            { tag: 'meta', attrs: { is_group_status: 'true' } }
        ]
    };

    await sock.relayMessage(jid, finalMsg, relayOpts);
    return msgId;
}

async function sendGroupStatus(sock, jid, rawContent, customName, customEmoji) {
    const payload = await prepareGroupStatusPayload(sock, rawContent, customName, customEmoji);
    const msgId = await relayGroupStatusPayload(sock, jid, payload);
    try {
        recordSentStatus({
            id: msgId,
            targetJid: jid,
            senderJid: sock.user?.id,
            timestamp: Date.now()
        });
    } catch (_) {}
    return msgId;
}

const HELP_TEXT = `*📝 SWGC2 — Group Status V2*
_Border ungu dengan emoji & nama custom_

━━━━━━━━━━━━━━━━━━━━
🚀 *CARA PAKAI*
━━━━━━━━━━━━━━━━━━━━
> • Reply teks/gambar/video/voice → \`.swgc2\`
> • Atau langsung → \`.swgc2 Halo semuanya\`
> • Kirim ke grup lain → \`.swgc2 <jid grup> Halo\`
> • Kirim N kali → \`.swgc2 <N> <jid grup> Halo\`
> • Kirim ke semua grup → \`.swgc2 --allgc Halo semuanya\`

━━━━━━━━━━━━━━━━━━━━
⚙️ *FLAGS*
━━━━━━━━━━━━━━━━━━━━
> \`--bot1\` — jalankan khusus Bot 1 saja
> \`--bot2\` — jalankan khusus Bot 2 saja
> \`--allgc\` — broadcast ke seluruh grup (delay manusia anti-spam)
> \`--cancel\` — batalkan / force stop broadcast yang sedang berjalan (tanpa konfirmasi)
> \`--del\` — hapus / tarik seluruh status SWGC2 yang pernah dibuat dari semua grup (tanpa konfirmasi)
> \`--bl [jid/link]\` — blacklist grup (jangan pernah kirim status ke sini)
> \`--unbl [jid/link]\` — hapus grup dari blacklist
> \`--listbl\` — daftar grup yang di-blacklist
> \`-e\` — emoji author _(default 🤖)_
> \`-t\` — nama author _(default XezBOT)_
> \`-c\` — caption khusus
> \`-bg\` — warna background
> \`-color\` — warna teks
> \`-font\` — jenis font (0-7)
> \`-link [url]\` — link preview otomatis
> \`--s\` — silent mode

━━━━━━━━━━━━━━━━━━━━
🎨 *WARNA* (untuk -bg / -color)
━━━━━━━━━━━━━━━━━━━━
> *Nama:*
> merah • hijau • biru • kuning • hitam
> putih • ungu • pink • orange • cyan
> purple • gray • navy • red • blue
> green • yellow
> *Hex:* \`-bg 7B2CBF\`

━━━━━━━━━━━━━━━━━━━━
✏️ *FONT* (untuk -font)
━━━━━━━━━━━━━━━━━━━━
> \`0\` — system
> \`1\` — sans
> \`2\` — serif
> \`3\` — script
> \`4\` — morning
> \`5\` — calistoga
> \`6\` — oswald
> \`7\` — courier
> _Bisa angka atau nama: \`-font script\`_

━━━━━━━━━━━━━━━━━━━━
📚 *CONTOH*
━━━━━━━━━━━━━━━━━━━━
> \`.swgc2 Halo\`
> _Status default: 🤖 + XezBOT, bg acak_
> ​ㅤ
> \`.swgc2 Promo besar --allgc --bot1\`
> _Broadcast khusus Bot 1 ke seluruh grupnya_
> ​ㅤ
> \`.swgc2 Promo besar --allgc --bot2\`
> _Broadcast khusus Bot 2 ke seluruh grupnya_
> ​ㅤ
> \`.swgc2 --cancel --bot1\`
> _Hentikan broadcast Bot 1 seketika_
> ​ㅤ
> \`.swgc2 --del --bot1\`
> _Hapus seluruh status story yang dikirim oleh Bot 1_
> ​ㅤ
> \`.swgc2 --del --bot2\`
> _Hapus seluruh status story yang dikirim oleh Bot 2_
> ​ㅤ
> \`.swgc2 Halo -e 🥰 -t XezBOT\`
> _Ganti emoji & nama author_
> ​ㅤ
> \`.swgc2 test -e Xez -t Xez\`
> _Tanpa kutip juga bisa_
> ​ㅤ
> \`.swgc2 Selamat datang -bg purple -color putih -font 2\`
> _Bg ungu, teks putih, font serif_
> ​ㅤ
> \`.swgc2 -c "Join grindup kuy" -e 🔥 -t "Admin"\`
> _(Reply gambar/video) caption khusus_
> ​ㅤ
> \`.swgc2 120363xxx@g.us Halo dari grup lain\`
> _Kirim ke grup tertentu_
> ​ㅤ
> \`.swgc2 5 120363xxx@g.us Spam\`
> _Kirim 5 kali (max 50)_
> ​ㅤ
> \`.swgc2 --bl https://chat.whatsapp.com/... --bot1\`
> _Blacklist grup untuk Bot 1_
> ​ㅤ
> \`.swgc2 --listbl\`
> _Lihat daftar grup blacklist_
> ​ㅤ
> \`.swgc2 Halo --s\`
> _Silent, tanpa notifikasi_

━━━━━━━━━━━━━━━━━━━━
💡 *CATATAN*
━━━━━━━━━━━━━━━━━━━━
> • Gunakan \`--bot1\` atau \`--bot2\` untuk mengontrol bot secara spesifik
> • \`--cancel\` dan \`--del\` langsung dieksekusi seketika tanpa perlu konfirmasi
> • Laporan rincian grup (berhasil, gagal, blacklist) dikirim otomatis pada pesan terpisah
> • Nilai ada spasinya? Pakai kutip: \`-t "Nama Panjang"\`
> • Grup di-blacklist otomatis dilewati saat broadcast \`--allgc\``;

async function handleBlacklist({ sock, from, msg, action, targetInput, isOwner, sender, config, targetBot }) {
    const isUserOwner = isOwner || msg?.key?.fromMe || (config?.ownerNumber && String(sender || '').includes(config.ownerNumber));
    if (!isUserOwner) {
        return sock.sendMessage(from, { text: '⚠️ Opsi blacklist SWGC2 hanya dapat diakses oleh Owner bot.' }, { quoted: msg });
    }

    const currentBotNum = String(global.botNumber || (global.sessionName?.includes('2') ? '2' : '1'));
    if (targetBot && targetBot !== currentBotNum) {
        return; // Ditargetkan ke bot lain
    }
    const botTag = `[BOT ${currentBotNum}]`;

    if (action === 'list') {
        const list = getBlacklistList(currentBotNum);
        if (!list.length) {
            return sock.sendMessage(from, {
                text: `📋 *${botTag} DAFTAR BLACKLIST SWGC2*\n\n_Belum ada grup yang dimasukkan ke dalam blacklist untuk Bot ${currentBotNum}._\n\n💡 _Tambahkan dengan:_\n\`.swgc2 --bl <jid grup atau link grup> --bot${currentBotNum}\``
            }, { quoted: msg });
        }

        let out = `📋 *${botTag} DAFTAR BLACKLIST SWGC2*\n`;
        out += `_Total: ${list.length} grup di-blacklist untuk Bot ${currentBotNum}_\n\n`;
        list.forEach((item, idx) => {
            const dateStr = item.addedAt ? new Date(item.addedAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
            out += `*${idx + 1}.* *${item.name || 'Grup Tanpa Nama'}*\n`;
            out += `   🆔 \`${item.id}\`\n`;
            out += `   📅 ${dateStr}\n\n`;
        });
        out += `💡 _Hapus dari blacklist:_\n\`.swgc2 --unbl <jid atau link> --bot${currentBotNum}\``;

        return sock.sendMessage(from, { text: out.trim() }, { quoted: msg });
    }

    if (action === 'add') {
        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});
            const resolved = await resolveGroupTarget(sock, targetInput, from);
            if (!resolved || !resolved.jid) {
                return sock.sendMessage(from, {
                    text: `⚠️ *Gagal menambahkan ke blacklist!*\n\nTarget tidak dikenali. Masukkan JID grup (contoh: \`120363xxx@g.us\`) atau link undangan grup WhatsApp (\`https://chat.whatsapp.com/...\`).\n\n_Jika diketik langsung di dalam grup, cukup ketik \`.swgc2 --bl\`._`
                }, { quoted: msg });
            }

            if (isBlacklisted(resolved.jid, currentBotNum)) {
                return sock.sendMessage(from, {
                    text: `ℹ️ *${botTag}* Grup *${resolved.name}* (\`${resolved.jid}\`) sudah ada dalam daftar blacklist SWGC2 Bot ${currentBotNum}.`
                }, { quoted: msg });
            }

            const entry = addBlacklist(resolved.jid, resolved.name, sender, currentBotNum);
            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            return sock.sendMessage(from, {
                text: `✅ *${botTag} BERHASIL DITAMBAHKAN KE BLACKLIST*\n\n` +
                      `👥 *Nama Grup:* ${entry.name}\n` +
                      `🆔 *JID:* \`${entry.id}\`\n\n` +
                      `🚫 _Bot ${currentBotNum} tidak akan pernah mengirim status SWGC2 ke grup ini (baik via broadcast \`--allgc\` maupun pengiriman langsung)._`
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
                    text: `⚠️ *${botTag}* Grup (\`${targetJid}\`) tidak ditemukan dalam daftar blacklist SWGC2 Bot ${currentBotNum}.`
                }, { quoted: msg });
            }

            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            return sock.sendMessage(from, {
                text: `✅ *${botTag} BERHASIL DIHAPUS DARI BLACKLIST*\n\n` +
                      `🆔 *JID:* \`${targetJid}\`\n\n` +
                      `_Grup ini sekarang dapat menerima status SWGC2 dari Bot ${currentBotNum} kembali._`
            }, { quoted: msg });
        } catch (err) {
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            return sock.sendMessage(from, {
                text: `❌ Gagal menghapus dari blacklist: ${err.message}`
            }, { quoted: msg });
        }
    }
}

function interruptibleSleep(ms, broadcastCtrl) {
    return new Promise((resolve) => {
        if (!broadcastCtrl || broadcastCtrl.cancelled) return resolve();
        let timer = null;
        const abortHandler = () => {
            if (timer) clearTimeout(timer);
            resolve();
        };
        timer = setTimeout(() => {
            if (broadcastCtrl.abortDelay === abortHandler) {
                broadcastCtrl.abortDelay = null;
            }
            resolve();
        }, ms);
        broadcastCtrl.abortDelay = abortHandler;
    });
}

async function handleCancelBroadcast({ sock, from, msg, isOwner, sender, config, targetBot }) {
    const isUserOwner = isOwner || msg?.key?.fromMe || (config?.ownerNumber && String(sender || '').includes(config.ownerNumber));
    if (!isUserOwner) {
        return sock.sendMessage(from, { text: '⚠️ Opsi cancel SWGC2 hanya dapat diakses oleh Owner bot.' }, { quoted: msg });
    }

    const currentBotNum = String(global.botNumber || (global.sessionName?.includes('2') ? '2' : '1'));
    if (targetBot && targetBot !== currentBotNum) {
        return; // Ditargetkan untuk bot lain
    }
    const botTag = `[BOT ${currentBotNum}]`;

    let didCancel = false;

    // 1. Hentikan broadcast aktif jika sedang berjalan
    if (global._swgc2ActiveBroadcast && !global._swgc2ActiveBroadcast.cancelled) {
        global._swgc2ActiveBroadcast.cancelled = true;
        if (typeof global._swgc2ActiveBroadcast.abortDelay === 'function') {
            global._swgc2ActiveBroadcast.abortDelay();
            global._swgc2ActiveBroadcast.abortDelay = null;
        }
        didCancel = true;
    }

    // 2. Batalkan sesi konfirmasi broadcast yang sedang menunggu tombol
    if (global._swgc2Sessions && global._swgc2Sessions.size > 0) {
        global._swgc2Sessions.clear();
        delete global._swgc2LastSession;
        didCancel = true;
    }

    if (!didCancel) {
        return sock.sendMessage(from, {
            text: `ℹ️ *${botTag}* Tidak ada proses broadcast SWGC2 yang sedang berjalan atau menunggu konfirmasi.`
        }, { quoted: msg });
    }

    await sock.sendMessage(from, { react: { text: '🛑', key: msg.key } }).catch(() => {});
    return sock.sendMessage(from, {
        text: `🛑 *${botTag} BROADCAST SWGC2 DIHENTIKAN*\n\n_Perintah stop diterima. Pengiriman status ke grup berikutnya langsung dibatalkan saat ini juga._`
    }, { quoted: msg });
}

/**
 * Menghapus/menarik status grup (Group Status V2 Revoke)
 * Mengirim stanza revoke yang lengkap dengan:
 * 1. additionalAttributes: { edit: '7' } (Wajib agar server & client mengenali ini adalah revoke)
 * 2. additionalNodes: [{ tag: 'meta', attrs: { is_group_status: 'true' } }] (Wajib agar diarahkan ke feed status grup)
 * 3. Participant JID yang dinormalisasi pada MessageKey
 */
async function revokeGroupStatus(sock, targetJid, statusId) {
    if (!sock || !targetJid || !statusId) return { success: false, error: 'Target JID atau ID status kosong' };

    const myJid = sock.user?.id ? (sock.user.id.split(':')[0] + '@s.whatsapp.net') : undefined;
    const keyWithPart = {
        remoteJid: targetJid,
        id: statusId,
        fromMe: true,
        ...(myJid ? { participant: myJid } : {})
    };
    const keySimple = {
        remoteJid: targetJid,
        id: statusId,
        fromMe: true
    };

    let revoked = false;
    let errMessage = '';

    // Layer 1: ProtocolMessage REVOKE dengan participant, edit: '7', dan meta is_group_status="true"
    try {
        await sock.relayMessage(targetJid, {
            protocolMessage: {
                key: keyWithPart,
                type: 0 // REVOKE
            }
        }, {
            messageId: generateMessageID(),
            additionalAttributes: { edit: '7' },
            additionalNodes: [{ tag: 'meta', attrs: { is_group_status: 'true' } }]
        });
        revoked = true;
    } catch (e1) {
        errMessage = e1.message;
    }

    // Layer 2: ProtocolMessage REVOKE tanpa participant, edit: '7', dan meta is_group_status="true"
    try {
        await sock.relayMessage(targetJid, {
            protocolMessage: {
                key: keySimple,
                type: 0 // REVOKE
            }
        }, {
            messageId: generateMessageID(),
            additionalAttributes: { edit: '7' },
            additionalNodes: [{ tag: 'meta', attrs: { is_group_status: 'true' } }]
        });
        revoked = true;
    } catch (e2) {
        if (!errMessage) errMessage = e2.message;
    }

    // Layer 3: groupStatusMessageV2 wrapper dengan edit: '7' dan meta is_group_status="true"
    try {
        await sock.relayMessage(targetJid, {
            senderKeyDistributionMessage: {
                groupId: targetJid,
                axolotlSenderKeyDistributionMessage: Buffer.from(SKDM_KEY, 'base64')
            },
            groupStatusMessageV2: {
                message: {
                    protocolMessage: {
                        key: keyWithPart,
                        type: 0
                    },
                    messageContextInfo: {
                        messageSecret: crypto.randomBytes(32)
                    }
                }
            }
        }, {
            messageId: generateMessageID(),
            additionalAttributes: { edit: '7' },
            additionalNodes: [{ tag: 'meta', attrs: { is_group_status: 'true' } }]
        });
        revoked = true;
    } catch (e3) {
        if (!errMessage) errMessage = e3.message;
    }

    // Layer 4: Standard chat delete sebagai fallback tambahan
    try {
        await sock.sendMessage(targetJid, { delete: keyWithPart }).catch(() => {});
        await sock.sendMessage(targetJid, { delete: keySimple }).catch(() => {});
    } catch (_) {}

    return { success: revoked, error: revoked ? null : errMessage };
}

async function handleDeleteBroadcast({ sock, from, msg, isOwner, sender, config, targetBot, targetInput }) {
    const isUserOwner = isOwner || msg?.key?.fromMe || (config?.ownerNumber && String(sender || '').includes(config.ownerNumber));
    if (!isUserOwner) {
        return sock.sendMessage(from, { text: '⚠️ Opsi hapus SWGC2 hanya dapat diakses oleh Owner bot.' }, { quoted: msg });
    }

    const currentBotNum = String(global.botNumber || (global.sessionName?.includes('2') ? '2' : '1'));
    if (targetBot && targetBot !== currentBotNum) {
        return; // Ditargetkan untuk bot lain
    }
    const botTag = `[BOT ${currentBotNum}]`;

    // 1. Cek apakah me-reply pesan/status tertentu untuk dihapus
    const quotedContext = msg?.message?.extendedTextMessage?.contextInfo ||
                         msg?.message?.[Object.keys(msg?.message || {})[0]]?.contextInfo;
    const quotedId = quotedContext?.stanzaId || msg?.quoted?.id;
    const quotedRemote = (quotedContext?.remoteJid && quotedContext.remoteJid.endsWith('@g.us')) 
        ? quotedContext.remoteJid 
        : (from && from.endsWith('@g.us') ? from : null);

    let targets = [];

    if (quotedId) {
        // Cari di riwayat jika ada info grupnya
        const matchedHistory = getAllSentStatuses(currentBotNum).find(s => s.id === quotedId || s.statusMessageId === quotedId);
        const resolvedGroup = quotedRemote || matchedHistory?.targetJid || (from && from.endsWith('@g.us') ? from : null);
        targets.push({
            id: quotedId,
            targetJid: resolvedGroup,
            groupName: matchedHistory?.groupName || 'Quoted Status'
        });
    } else if (targetInput && !targetInput.endsWith('@g.us') && targetInput.length >= 10 && !targetInput.startsWith('-')) {
        // Direct ID status: .swgc2 --del <id>
        const matchedHistory = getAllSentStatuses(currentBotNum).find(s => s.id === targetInput || s.statusMessageId === targetInput);
        const resolvedGroup = matchedHistory?.targetJid || (from && from.endsWith('@g.us') ? from : null);
        targets.push({
            id: targetInput,
            targetJid: resolvedGroup,
            groupName: matchedHistory?.groupName || 'Direct ID'
        });
    } else {
        // Ambil dari riwayat tersimpan
        let statuses = getAllSentStatuses(currentBotNum);
        if (targetInput && targetInput.endsWith('@g.us')) {
            statuses = statuses.filter(s => s.targetJid === targetInput);
        }
        targets = [...statuses];
    }

    if (!targets || !targets.length) {
        return sock.sendMessage(from, {
            text: `ℹ️ *${botTag} Tidak ada riwayat status SWGC2 yang tersimpan.*\n\n` +
                  `_Catatan: Riwayat hanya mencatat status aktif (kurang dari 36 jam) yang dikirim oleh Bot ${currentBotNum}._\n\n` +
                  `💡 *Tips:* Jika status masih muncul di HP Anda, reply status tersebut dengan \`.swgc2 --del\` atau ketik \`.swgc2 --del <status_id>\` untuk menariknya secara langsung.`
        }, { quoted: msg });
    }

    await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});
    await sock.sendMessage(from, {
        text: `🗑️ *${botTag} MENGHAPUS STATUS SWGC2...*\n\n` +
              `> 👥 Total Status Ditemukan: *${targets.length} status*\n` +
              `> 🤖 Akun Pengirim: *Bot ${currentBotNum}* (\`${sock.user?.id?.split(':')[0] || 'Unknown'}\`)\n` +
              `> ⏱️ Proses: _Menarik dan menghapus status dari story grup..._`
    }, { quoted: msg });

    let deletedCount = 0;
    let failedCount = 0;
    const deletedGroups = [];
    const failedGroups = [];

    for (let i = 0; i < targets.length; i++) {
        const item = targets[i];
        const statusId = item.id || item.statusMessageId;
        const targetJid = item.targetJid || (from && from.endsWith('@g.us') ? from : null);
        const gName = item.groupName || targetJid;

        if (!statusId) continue;
        if (!targetJid) {
            failedCount++;
            failedGroups.push({ jid: 'Unknown', name: gName, id: statusId, reason: 'Target JID grup tidak diketahui (status direct ID tanpa konteks grup)' });
            continue;
        }

        const res = await revokeGroupStatus(sock, targetJid, statusId);

        if (res.success) {
            deletedCount++;
            deletedGroups.push({ jid: targetJid, name: gName, id: statusId });
            // HANYA hapus dari history yang berhasil didelete!
            removeStatus(statusId, currentBotNum);
        } else {
            failedCount++;
            failedGroups.push({ jid: targetJid, name: gName, id: statusId, reason: res.error || 'Server menolak request revoke' });
        }

        // Jeda kecil antar request delete agar tidak socket flood
        if (i < targets.length - 1) {
            await new Promise(r => setTimeout(r, 200));
        }
    }

    await sock.sendMessage(from, { react: { text: '🗑️', key: msg.key } }).catch(() => {});

    // Sisa status di riwayat
    const remainingCount = getAllSentStatuses(currentBotNum).length;

    // Pesan 1: Ringkasan
    await sock.sendMessage(from, {
        text: `🗑️ *${botTag} P E N G H A P U S A N   S W G C 2   S E L E S A I*\n\n` +
              `> ✦ Total Status Diproses: *${targets.length} status*\n` +
              `> ✦ Berhasil Dihapus/Ditarik: *${deletedCount} status*\n` +
              `> ✦ Gagal: *${failedCount} status*\n` +
              `> ✦ Status Tersisa di Riwayat: *${remainingCount}*\n\n` +
              `_Daftar rincian grup dikirim pada pesan terpisah di bawah._`
    }, { quoted: msg });

    // Pesan 2: Pesan Terpisah (Daftar Rincian Grup)
    let delListMsg = `📋 *${botTag} DAFTAR RINCIAN PENGHAPUSAN SWGC2*\n`;
    delListMsg += `_Waktu: ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} WIB_\n\n`;

    delListMsg += `━━━━━━━━━━━━━━━━━━━━\n`;
    delListMsg += `✅ *BERHASIL DIHAPUS (${deletedGroups.length} status):*\n`;
    delListMsg += `━━━━━━━━━━━━━━━━━━━━\n`;
    if (deletedGroups.length === 0) {
        delListMsg += `_(Tidak ada)_\n`;
    } else {
        deletedGroups.forEach((g, idx) => {
            delListMsg += `*${idx + 1}.* *${g.name}*\n   └ \`${g.jid}\` • ID: \`${g.id.substring(0, 16)}...\`\n`;
        });
    }
    delListMsg += `\n`;

    delListMsg += `━━━━━━━━━━━━━━━━━━━━\n`;
    delListMsg += `❌ *GAGAL DIHAPUS (${failedGroups.length} status):*\n`;
    delListMsg += `━━━━━━━━━━━━━━━━━━━━\n`;
    if (failedGroups.length === 0) {
        delListMsg += `_(Tidak ada)_\n`;
    } else {
        failedGroups.forEach((g, idx) => {
            delListMsg += `*${idx + 1}.* *${g.name}*\n   └ \`${g.jid}\`\n   └ _Alasan: ${g.reason}_\n`;
        });
    }

    await sendChunkedText(sock, from, delListMsg, msg);
}

async function sendSuccessConfirmation(sock, from, msg, mediaType, config, participantCount) {
    try {
        const { sendButtons } = require('../../lib/interactive');
        const typeLabel = mediaType === 'img' ? 'Gambar' : mediaType === 'vid' ? 'Video' : mediaType === 'vn' ? 'Audio' : 'Teks';
        const botName = config?.botName || 'XezBOT';

        const statusText = `> 📢 *S T A T U S   S E N T*
> ㅤ
> 📊 *Tipe:* _${typeLabel}_
> ㅤ
> _Status berhasil dipublikasikan ke story grup!_`.trim();

        const fakeStatusQuote = buildFakeStatusQuote(botName, participantCount);

        await sendButtons(sock, from, {
            body: statusText,
            footer: `${botName} • Status Info`,
            buttons: [
                {
                    type: 'select',
                    display_text: 'Sukses',
                    icon: 'REVIEW',
                    sections: []
                }
            ],
            quoted: fakeStatusQuote,
            contextInfo: {
                isForwarded: true,
                forwardingScore: 999,
                forwardedNewsletterMessageInfo: {
                    newsletterJid: '120363233827255152@newsletter',
                    serverMessageId: 1,
                    newsletterName: botName
                }
            }
        });
    } catch (err) {
        console.error('[SWGC2] Error sending confirmation:', err);
        await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
    }
}


if (!global._swgc2Sessions) global._swgc2Sessions = new Map();

function getSessionFor(sender, from, token) {
    if (token) {
        if (global._swgc2Sessions) {
            for (const [, s] of global._swgc2Sessions.entries()) {
                if (s && s.token === token) return s;
            }
        }
        if (global._swgc2LastSession && global._swgc2LastSession.token === token) return global._swgc2LastSession;
    }

    if (!global._swgc2Sessions || !global._swgc2Sessions.size) return global._swgc2LastSession || null;

    if (sender && global._swgc2Sessions.has(sender)) return global._swgc2Sessions.get(sender);

    const cleanSender = String(sender || '').split('@')[0].split(':')[0];
    for (const [key, sess] of global._swgc2Sessions.entries()) {
        const cleanKey = String(key || '').split('@')[0].split(':')[0];
        if (cleanSender && cleanKey === cleanSender) {
            return sess;
        }
    }

    for (const [, sess] of global._swgc2Sessions.entries()) {
        if (sess.from === from) {
            return sess;
        }
    }

    if (global._swgc2Sessions.size === 1) {
        return global._swgc2Sessions.values().next().value;
    }

    if (global._swgc2LastSession) {
        return global._swgc2LastSession;
    }

    return null;
}

async function executeBroadcast({ sock, from, msg, session, config }) {
    const { targetGroups, groupMemberMap, groupNameMap = {}, blacklistedGroups = [], doc, flags, type, botNum } = session;
    const typeLabel = type === 'img' ? 'Gambar' : type === 'vid' ? 'Video' : type === 'vn' ? 'Audio' : 'Teks';
    const currentBotNum = botNum || String(global.botNumber || (global.sessionName?.includes('2') ? '2' : '1'));
    const botTag = `[BOT ${currentBotNum}]`;

    const broadcastCtrl = {
        cancelled: false,
        abortDelay: null,
        startedAt: Date.now(),
        from,
        sender: session?.sender,
        botNum: currentBotNum,
        totalGroups: targetGroups.length
    };
    global._swgc2ActiveBroadcast = broadcastCtrl;

    await sock.sendMessage(from, { react: { text: '🚀', key: msg?.key } }).catch(() => {});
    await sock.sendMessage(from, {
        text: `🚀 *${botTag} SWGC2 BROADCAST DIMULAI*\n\n` +
              `👥 *Total Target:* ${targetGroups.length} grup\n` +
              `📊 *Tipe Status:* ${typeLabel}\n` +
              `⏱️ *Anti-Spam:* Delay manusia (~4–8s) & Batch cool-down aktif\n` +
              `💡 _Proses berjalan di background. Ketik \`.swgc2 --cancel --bot${currentBotNum}\` untuk force stop kapan saja._`
    }, { quoted: msg });

    const statusPayload = await prepareGroupStatusPayload(
        sock, doc,
        flags?.customName || 'XezBOT',
        flags?.customEmoji || '🤖'
    );

    let successCount = 0;
    let failCount = 0;
    let totalMembersReached = 0;
    let wasCancelled = false;

    const successfulGroups = [];
    const failedGroups = [];

    try {
        for (let i = 0; i < targetGroups.length; i++) {
            if (broadcastCtrl.cancelled) {
                console.log(`[SWGC2 BC Bot ${currentBotNum}] Broadcast dihentikan oleh user sebelum kirim ke index ${i}/${targetGroups.length}`);
                wasCancelled = true;
                break;
            }

            const groupJid = targetGroups[i];
            const groupName = groupNameMap[groupJid] || groupJid;

            if (isBlacklisted(groupJid, currentBotNum)) {
                console.log(`[SWGC2 BC Bot ${currentBotNum}] Melewati grup ter-blacklist: ${groupJid}`);
                continue;
            }
            const memberCount = groupMemberMap?.[groupJid] || 1;

            try {
                // Relay status ke grup
                const msgId = await relayGroupStatusPayload(sock, groupJid, statusPayload);
                try {
                    recordSentStatus({
                        id: msgId,
                        targetJid: groupJid,
                        groupName,
                        fromJid: from,
                        senderJid: sock.user?.id,
                        botNumber: currentBotNum,
                        timestamp: Date.now()
                    }, currentBotNum);
                } catch (_) {}
                successCount++;
                totalMembersReached += memberCount;
                successfulGroups.push({ jid: groupJid, name: groupName, members: memberCount });
            } catch (err) {
                console.error(`[SWGC2 BC Bot ${currentBotNum}] Gagal kirim ke ${groupJid}:`, err.message);
                failCount++;
                failedGroups.push({ jid: groupJid, name: groupName, reason: err.message || 'Error kirim' });
            }

            if (broadcastCtrl.cancelled) {
                wasCancelled = true;
                break;
            }

            // Delay manusia antar grup
            if (i < targetGroups.length - 1) {
                const isBatchCoolDown = (i + 1) % 5 === 0;
                const delayMs = isBatchCoolDown
                    ? Math.floor(Math.random() * 10000) + 15000
                    : Math.floor(Math.random() * 4000) + 4000;

                if (isBatchCoolDown) {
                    console.log(`[SWGC2 BC Bot ${currentBotNum}] Cool-down batch (${i + 1}/${targetGroups.length})...`);
                }

                await interruptibleSleep(delayMs, broadcastCtrl);

                if (broadcastCtrl.cancelled) {
                    console.log(`[SWGC2 BC Bot ${currentBotNum}] Broadcast dihentikan seketika saat jeda (index ${i + 1}/${targetGroups.length})`);
                    wasCancelled = true;
                    break;
                }
            }
        }
    } finally {
        global._swgc2ActiveBroadcast = null;
    }

    // Helper untuk membuat teks daftar rincian terpisah
    const buildListReport = () => {
        let listMsg = `📋 *${botTag} DAFTAR RINCIAN GRUP BROADCAST SWGC2*\n`;
        listMsg += `_Waktu: ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} WIB_\n\n`;

        listMsg += `━━━━━━━━━━━━━━━━━━━━\n`;
        listMsg += `✅ *BERHASIL TERKIRIM (${successfulGroups.length} grup):*\n`;
        listMsg += `━━━━━━━━━━━━━━━━━━━━\n`;
        if (successfulGroups.length === 0) {
            listMsg += `_(Tidak ada)_\n`;
        } else {
            successfulGroups.forEach((g, idx) => {
                listMsg += `*${idx + 1}.* *${g.name}*\n   └ \`${g.jid}\` • _${g.members.toLocaleString('id-ID')} member_\n`;
            });
        }
        listMsg += `\n`;

        listMsg += `━━━━━━━━━━━━━━━━━━━━\n`;
        listMsg += `❌ *GAGAL TERKIRIM (${failedGroups.length} grup):*\n`;
        listMsg += `━━━━━━━━━━━━━━━━━━━━\n`;
        if (failedGroups.length === 0) {
            listMsg += `_(Tidak ada)_\n`;
        } else {
            failedGroups.forEach((g, idx) => {
                listMsg += `*${idx + 1}.* *${g.name}*\n   └ \`${g.jid}\`\n   └ _Alasan: ${g.reason}_\n`;
            });
        }
        listMsg += `\n`;

        listMsg += `━━━━━━━━━━━━━━━━━━━━\n`;
        listMsg += `🚫 *DILEWATI / BLACKLIST (${blacklistedGroups.length} grup):*\n`;
        listMsg += `━━━━━━━━━━━━━━━━━━━━\n`;
        if (blacklistedGroups.length === 0) {
            listMsg += `_(Tidak ada)_\n`;
        } else {
            blacklistedGroups.forEach((g, idx) => {
                listMsg += `*${idx + 1}.* *${g.name}*\n   └ \`${g.id}\`\n`;
            });
        }

        return listMsg;
    };

    if (wasCancelled) {
        await sock.sendMessage(from, { react: { text: '🛑', key: msg?.key } }).catch(() => {});
        const remaining = targetGroups.length - (successCount + failCount);
        // Pesan 1: Ringkasan
        await sock.sendMessage(from, {
            text: `🛑 *${botTag} B R O A D C A S T   S W G C 2   D I H E N T I K A N*\n\n` +
                  `> ⚠️ Status: *Force Stopped by Owner*\n` +
                  `> 👥 Total Target: *${targetGroups.length} grup*\n` +
                  `> ✦ Berhasil Terkirim: *${successCount} grup*\n` +
                  `> ✦ Gagal Terkirim: *${failCount} grup*\n` +
                  `> ✦ Sisa Dibatalkan: *${remaining > 0 ? remaining : 0} grup*\n` +
                  `> 🚫 Dilewati (Blacklist): *${blacklistedGroups.length} grup*\n` +
                  `> 👤 Total Anggota Terjangkau: *${totalMembersReached.toLocaleString('id-ID')} orang*\n\n` +
                  `_Daftar rincian grup dikirim pada pesan terpisah di bawah._`
        }, { quoted: msg });

        // Pesan 2: Pesan terpisah untuk rincian
        await sendChunkedText(sock, from, buildListReport(), msg);
        return;
    }

    if (!flags?.isSilent) {
        await sock.sendMessage(from, { react: { text: '✅', key: msg?.key } }).catch(() => {});
        // Pesan 1: Ringkasan
        await sock.sendMessage(from, {
            text: `📊 *${botTag} B R O A D C A S T   S W G C 2   S E L E S A I*\n\n` +
                  `> 👥 Total Target: *${targetGroups.length} grup*\n` +
                  `> ✦ Berhasil Terkirim: *${successCount} grup*\n` +
                  `> ✦ Gagal Terkirim: *${failCount} grup*\n` +
                  `> 🚫 Dilewati (Blacklist): *${blacklistedGroups.length} grup*\n` +
                  `> 👤 Total Anggota Terjangkau: *${totalMembersReached.toLocaleString('id-ID')} orang*\n` +
                  `> ⏱️ Sistem: _Human-delay anti-spam completed_\n\n` +
                  `_Daftar rincian grup dikirim pada pesan terpisah di bawah._`
        }, { quoted: msg });

        // Pesan 2: Pesan terpisah untuk rincian
        await sendChunkedText(sock, from, buildListReport(), msg);
    }
}

async function handleReply({ sock, from, sender, text, msg, isOwner, config }) {
    if (!global._swgc2Sessions || !global._swgc2Sessions.size) return false;

    const currentBotNum = String(global.botNumber || (global.sessionName?.includes('2') ? '2' : '1'));
    const clean = (text || '').trim().toLowerCase();
    const isYes = ['ya', 'yes', 'y', 'iya', 'kirim', 'ok', 'oke', 'gas', 'mulai', '1'].includes(clean);
    const isNo = ['tidak', 'no', 'n', 'batal', 'cancel', 'ga', 'gak', 'engga', '2'].includes(clean);

    if (!isYes && !isNo) return false;

    let session = getSessionFor(sender, from);
    if (!session && global._swgc2Sessions.size > 0) {
        session = global._swgc2Sessions.values().next().value;
    }
    if (!session && global._swgc2LastSession) {
        session = global._swgc2LastSession;
    }

    if (!session) return false;
    if (session.botNum && String(session.botNum) !== currentBotNum) {
        return false; // Sesi ini milik bot lain
    }

    global._swgc2Sessions.delete(sender);
    if (from) global._swgc2Sessions.delete(from);
    if (global._swgc2LastSession && global._swgc2LastSession.token === session.token) {
        delete global._swgc2LastSession;
    }

    if (isNo) {
        await sock.sendMessage(from, { react: { text: '❌', key: msg?.key } }).catch(() => {});
        await sock.sendMessage(from, { text: `❌ *[BOT ${currentBotNum}] Broadcast Status V2 dibatalkan.*` });
        return true;
    }

    if (isYes) {
        await executeBroadcast({ sock, from, msg, session, config });
        return true;
    }

    return false;
}

module.exports = {
    name: 'swgc2',
    ownerOnly: false,
    description: 'Kirim Group Status V2 (border ungu, custom emoji & nama)',
    convertToOpus,
    extractWaveform,
    prepareGroupStatusPayload,
    relayGroupStatusPayload,
    sendGroupStatus,
    resolveParticipantCount,
    handleReply,
    isBlacklisted,
    addBlacklist,
    removeBlacklist,
    getBlacklistList,
    handleCancelBroadcast,
    handleDeleteBroadcast,
    revokeGroupStatus,
    removeStatus,
    getAllSentStatuses,
    clearSentStatuses,
    recordSentStatus,
    async execute({ sock, from, msg, text, args = [], isGroup, config, sender, isOwner }) {
        let flags;
        try {
            const currentBotNum = String(global.botNumber || (global.sessionName?.includes('2') ? '2' : '1'));
            const subCmd = (args[0] || '').toLowerCase();

            // Cek subcommand konfirmasi: .swgc2 confirm yes/no [token] [--bot1/--bot2]
            if (['confirm', 'yes', 'no', 'ya', 'tidak', 'batal'].includes(subCmd)) {
                let action = (args[1] || '').toLowerCase();
                let token = args[2] || null;
                const confirmBotTarget = args.find(a => ['--bot1', '-bot1', 'bot1', '--bot2', '-bot2', 'bot2'].includes(a.toLowerCase()));
                if (confirmBotTarget) {
                    const reqBot = confirmBotTarget.includes('2') ? '2' : '1';
                    if (reqBot !== currentBotNum) {
                        return; // Konfirmasi ini ditargetkan ke bot lain
                    }
                }

                if (!action) {
                    if (['yes', 'ya'].includes(subCmd)) action = 'yes';
                    if (['no', 'tidak', 'batal'].includes(subCmd)) action = 'no';
                } else if (!['yes', 'no', 'ya', 'tidak', 'batal'].includes(action)) {
                    token = action;
                    action = ['yes', 'ya'].includes(subCmd) ? 'yes' : (['no', 'tidak', 'batal'].includes(subCmd) ? 'no' : '');
                }

                console.log(`[SWGC2 Bot ${currentBotNum}] Handling confirmation action: "${action}" (token: ${token}) from ${from}`);

                let session = getSessionFor(sender, from, token);
                if (session && session.botNum && String(session.botNum) !== currentBotNum) {
                    return; // Sesi ini milik bot lain
                }
                if (!session && global._swgc2LastSession && (!global._swgc2LastSession.botNum || String(global._swgc2LastSession.botNum) === currentBotNum)) {
                    session = global._swgc2LastSession;
                }

                if (!session) {
                    return sock.sendMessage(from, { text: `⚠️ *[BOT ${currentBotNum}] Sesi konfirmasi broadcast tidak ditemukan atau sudah kadaluarsa.*` });
                }

                global._swgc2Sessions.delete(sender);
                if (from) global._swgc2Sessions.delete(from);
                if (global._swgc2LastSession && global._swgc2LastSession.token === session.token) {
                    delete global._swgc2LastSession;
                }

                if (action === 'no' || action === 'tidak' || action === 'batal') {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                    return sock.sendMessage(from, { text: `❌ *[BOT ${currentBotNum}] Broadcast Status V2 dibatalkan.*` });
                }

                if (action === 'yes' || action === 'ya') {
                    await executeBroadcast({ sock, from, msg, session, config });
                    return;
                }
                return;
            }

            // Buang prefix dan nama command, baik yang menempel (.swgc2) maupun dipisah spasi (. swgc2)
            const raw = (text || '').trim().replace(/^[.!/]?\s*[^\s]+\s*/, '');
            flags = parseFlags(raw);

            // Filter bot targeting: jika ada flag --bot1 atau --bot2 dan tidak cocok dengan bot saat ini, abaikan
            if (flags.targetBot && flags.targetBot !== currentBotNum) {
                console.log(`[SWGC2] Mengabaikan perintah karena targetBot=${flags.targetBot} sedangkan bot ini adalah Bot ${currentBotNum}`);
                return;
            }

            // Cek subcommand / flags cancel: .swgc2 --cancel / .swgc2 cancel / .swgc2 stop
            const isCancelSub = ['--cancel', '-cancel', 'cancel', 'stop', '--stop', '-stop'].includes(subCmd);
            if (isCancelSub || flags.isCancel) {
                return await handleCancelBroadcast({ sock, from, msg, isOwner, sender, config, targetBot: flags.targetBot });
            }

            // Cek subcommand / flags delete: .swgc2 --del / .swgc2 del / .swgc2 --delete
            const isDelSub = ['--del', '-del', 'del', 'delete', '--delete', '-delete'].includes(subCmd);
            if (isDelSub || flags.isDelete) {
                const targetInput = isDelSub
                    ? args.slice(1).filter(a => !['--bot1', '-bot1', 'bot1', '--bot2', '-bot2', 'bot2'].includes(a.toLowerCase())).join(' ').trim()
                    : flags.remaining.join(' ').trim();
                return await handleDeleteBroadcast({
                    sock, from, msg, isOwner, sender, config, targetBot: flags.targetBot, targetInput
                });
            }

            // Cek subcommand / flags blacklist: .swgc2 --bl / .swgc2 bl / .swgc2 --unbl / .swgc2 --listbl
            const isBlSub = ['--bl', '-bl', 'bl', 'blacklist', '--blacklist'].includes(subCmd);
            const isUnblSub = ['--unbl', '-unbl', 'unbl', 'delbl', '--delbl', 'unblacklist', '--unblacklist'].includes(subCmd);
            const isListblSub = ['--listbl', '-listbl', 'listbl', 'bllist', '--bllist', '--blist'].includes(subCmd);

            if (isBlSub || isUnblSub || isListblSub || flags.isBlacklist || flags.isUnblacklist || flags.isListBlacklist) {
                let action = 'list';
                if (isBlSub || flags.isBlacklist) action = 'add';
                else if (isUnblSub || flags.isUnblacklist) action = 'del';
                else if (isListblSub || flags.isListBlacklist) action = 'list';

                const targetInput = (isBlSub || isUnblSub)
                    ? args.slice(1).filter(a => !['--bot1', '-bot1', 'bot1', '--bot2', '-bot2', 'bot2'].includes(a.toLowerCase())).join(' ').trim() || flags.remaining.join(' ').trim()
                    : flags.remaining.join(' ').trim();

                return await handleBlacklist({
                    sock, from, msg, action, targetInput, isOwner, sender, config, targetBot: flags.targetBot
                });
            }

            let count = 1;
            let targetJid = null;
            let remaining = [...flags.remaining];

            if (!flags.isAllGc) {
                if (remaining.length >= 2 && /^\d+$/.test(remaining[0]) && remaining[1].endsWith('@g.us')) {
                    count = Math.min(Math.max(parseInt(remaining[0], 10), 1), 50);
                    targetJid = remaining[1];
                    remaining = remaining.slice(2);
                } else {
                    const jidIdx = remaining.findIndex(t => t.endsWith('@g.us'));
                    if (jidIdx !== -1) {
                        targetJid = remaining[jidIdx];
                        remaining = remaining.filter((_, i) => i !== jidIdx);
                    }
                }
            }

            const jid = targetJid || from;
            if (!flags.isAllGc && !jid.endsWith('@g.us')) {
                await sock.sendMessage(from, { text: '⚠️ Command ini hanya untuk grup, atau tambahkan flag `--allgc` untuk kirim ke seluruh grup.' }, { quoted: msg });
                return;
            }

            if (!flags.isAllGc && isBlacklisted(jid)) {
                await sock.sendMessage(from, {
                    text: `🚫 *GRUP INI DI-BLACKLIST*\n\n` +
                          `Grup (\`${jid}\`) terdaftar dalam blacklist SWGC2. Status story tidak dapat dikirim ke grup ini.\n\n` +
                          `💡 _Gunakan \`.swgc2 --unbl ${jid}\` jika ingin menghapus dari blacklist._`
                }, { quoted: msg });
                return;
            }

            // Prefetch jumlah anggota grup di awal secara paralel agar tidak terhambat setelah relay status (hanya untuk mode single)
            const participantCountPromise = (!flags.isAllGc && jid.endsWith('@g.us'))
                ? resolveParticipantCount(sock, jid).catch(() => 1)
                : Promise.resolve(1);

            const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
            let realQuoted = contextInfo?.quotedMessage ? getRealMsg(contextInfo.quotedMessage) : null;
            const cleanArgs = remaining.join(' ').trim();

            // Media dengan caption command (pilih gambar lalu ketik .swgc2 sebagai caption):
            // pakai media dari pesan command itu sendiri.
            // Hanya media sungguhan (bukan conversation/extendedTextMessage) —
            // kalau tidak, command teks ".swgc2 Halo" ikut dijadikan teks status.
            const SELF_MEDIA_TYPES = ['imageMessage', 'videoMessage', 'audioMessage'];
            const isSelfMediaMsg = !realQuoted && msg.message && Object.keys(getRealMsg(msg.message) || {}).some(k => SELF_MEDIA_TYPES.includes(k));
            if (isSelfMediaMsg) {
                realQuoted = getRealMsg(msg.message);
                console.log('[SWGC2] Media berasal dari pesan command sendiri (caption)');
            }

            if (!realQuoted && !cleanArgs && !flags.customCaption && !flags.useLinkPreview && !flags.customLink) {
                await sock.sendMessage(from, { text: HELP_TEXT }, { quoted: msg });
                return;
            }

            if (!flags.isSilent) {
                await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});
            }

            const mtype = realQuoted ? Object.keys(realQuoted).find(k => TYPE_MAP[k]) : null;
            const type = realQuoted && mtype ? TYPE_MAP[mtype] : 'txt';
            console.log(`[SWGC2] type=${type} mtype=${mtype} viaReply=${!!(contextInfo && contextInfo.quotedMessage)} isAllGc=${flags.isAllGc}`);

            let captionText = '';
            if (flags.customCaption) {
                captionText = flags.customCaption;
            } else if (cleanArgs) {
                // Gunakan teks argumen command yang sudah dibersihkan dari flags oleh parseFlags
                captionText = cleanArgs;
            } else if (realQuoted) {
                captionText = realQuoted.conversation || realQuoted.extendedTextMessage?.text || realQuoted[mtype]?.caption || '';
            }
            // Bersihkan menyeluruh dari command token (.swgc2) dan flags (--allgc, --bot1, dll.)
            captionText = cleanCaptionText(captionText);

            const doc = {};
            if (type === 'txt') {
                doc.text = captionText || flags.customLink || '(empty)';

                if (flags.useLinkPreview || flags.customLink) {
                    const autoUrl = (doc.text.match(/https?:\/\/[^\s]+/i) || doc.text.match(/www\.[^\s]+/i) || [])[0] || null;
                    const bareDomain = flags.useLinkPreview && !autoUrl && !flags.customLink
                        ? (doc.text.match(/(^|\s)([a-z0-9-]{2,}\.(com|dev|net|org|io|id|co|me|app|xyz|info|site|online|store|tech|ai)(\/[^\s]*)?)/i) || [])[2] || null
                        : null;
                    const finalUrl0 = flags.customLink || autoUrl || (bareDomain ? 'https://' + bareDomain : null);
                    const targetUrl = finalUrl0 ? (finalUrl0.startsWith('http') ? finalUrl0 : 'https://' + finalUrl0) : null;
                    if (targetUrl) {
                        const cleanTargetNoProto = targetUrl.replace(/^https?:\/\//i, '');
                        const hostOnly = cleanTargetNoProto.split('/')[0].replace(/^www\./i, '');
                        const trimmed = doc.text.trim().toLowerCase();
                        const isOnlyUrl = trimmed === cleanTargetNoProto.toLowerCase() ||
                                          trimmed === ('www.' + cleanTargetNoProto).toLowerCase() ||
                                          trimmed === hostOnly.toLowerCase() ||
                                          trimmed === ('www.' + hostOnly).toLowerCase() ||
                                          trimmed === targetUrl.toLowerCase();

                        if (isOnlyUrl) {
                            doc.text = targetUrl;
                        } else if (!doc.text.toLowerCase().includes(hostOnly.toLowerCase()) && !doc.text.includes(targetUrl)) {
                            doc.text = doc.text + ' ' + targetUrl;
                        }
                        doc.linkPreview = await fetchLinkPreview(targetUrl);
                    }
                }
                if (flags.textColor) doc.textColor = flags.textColor;
                if (flags.bgColor) doc.backgroundColor = flags.bgColor;
                if (flags.textFont != null) doc.textFont = flags.textFont;
            } else {
                const mediaMsg = isSelfMediaMsg
                    ? { key: { remoteJid: from, fromMe: true, id: msg.key?.id, participant: msg.key?.participant }, message: msg.message }
                    : {
                        key: {
                            remoteJid: from,
                            fromMe: (contextInfo.participant === sock.user?.id) || false,
                            id: contextInfo.stanzaId || msg.key?.id,
                            participant: contextInfo.participant || msg.key?.participant || msg.key?.remoteJid
                        },
                        message: { [mtype]: realQuoted[mtype] }
                    };
                let buffer = await downloadMediaMessage(
                    mediaMsg,
                    'buffer', {},
                    { reuploadRequest: sock.updateMediaMessage }
                );
                console.log(`[SWGC2] media buffer: ${buffer && buffer.length} bytes (type=${type})`);

                if (type === 'img') { doc.image = buffer; if (captionText) doc.caption = captionText; }
                else if (type === 'vid') { doc.video = buffer; if (captionText) doc.caption = captionText; }
                else if (type === 'vn') {
                    console.log('[SWGC2] Converting audio to WhatsApp Voice Note Opus...');
                    let opusBuffer;
                    try {
                        opusBuffer = await convertToOpus(buffer);
                    } catch (e) {
                        console.error('[SWGC2] convertToOpus failed, fallback to original buffer:', e);
                        opusBuffer = buffer;
                    }
                    doc.audio = opusBuffer;
                    doc.mimetype = 'audio/ogg; codecs=opus';
                    doc.ptt = true;
                    if (flags.bgColor) doc.backgroundColor = flags.bgColor;
                }
            }

            if (flags.isAllGc) {
                // Ambil daftar seluruh grup yang diikuti bot beserta jumlah anggota masing-masing (filter blacklist)
                let targetGroups = [];
                const groupMemberMap = {};
                const groupNameMap = {};
                const blacklistedGroups = [];
                let totalPotentialMembers = 0;
                let blacklistedCount = 0;
                try {
                    const chats = await sock.groupFetchAllParticipating();
                    for (const [gid, meta] of Object.entries(chats)) {
                        if (gid && gid.endsWith('@g.us')) {
                            const gName = meta?.subject || 'Grup';
                            groupNameMap[gid] = gName;
                            if (isBlacklisted(gid, currentBotNum)) {
                                blacklistedCount++;
                                blacklistedGroups.push({ id: gid, name: gName });
                                continue;
                            }
                            targetGroups.push(gid);
                            const count = Array.isArray(meta?.participants) ? meta.participants.length : (meta?.size || 1);
                            groupMemberMap[gid] = count;
                            totalPotentialMembers += count;
                        }
                    }
                } catch (e) {
                    console.error(`[SWGC2 BC Bot ${currentBotNum}] Gagal mengambil daftar grup:`, e);
                }

                if (!targetGroups.length) {
                    const extraMsg = blacklistedCount > 0 ? ` (${blacklistedCount} grup yang ada masuk dalam daftar blacklist Bot ${currentBotNum})` : '';
                    await sock.sendMessage(from, { text: `❌ *[BOT ${currentBotNum}]* Tidak ada grup tujuan yang dapat dikirim.${extraMsg}` }, { quoted: msg });
                    return;
                }

                const typeLabel = type === 'img' ? 'Gambar' : type === 'vid' ? 'Video' : type === 'vn' ? 'Audio VN' : 'Teks';
                const authorName = flags.customName || config?.botName || `XezBOT ${currentBotNum}`;
                const authorEmoji = flags.customEmoji || '🤖';
                const rawPreview = captionText || (type === 'img' ? 'Media Gambar' : type === 'vid' ? 'Media Video' : type === 'vn' ? 'Voice Note' : 'Status Teks');
                const preview = rawPreview.length > 50 ? rawPreview.substring(0, 47) + '...' : rawPreview;

                const sessionToken = Math.random().toString(36).substring(2, 8);
                const sessionData = {
                    token: sessionToken,
                    sender,
                    from,
                    botNum: currentBotNum,
                    targetGroups,
                    groupMemberMap,
                    groupNameMap,
                    blacklistedGroups,
                    totalPotentialMembers,
                    blacklistedCount,
                    doc,
                    flags,
                    type,
                    timestamp: Date.now()
                };

                global._swgc2Sessions.set(sender, sessionData);
                if (from) global._swgc2Sessions.set(from, sessionData);
                global._swgc2LastSession = sessionData;

                setTimeout(() => {
                    const cur = global._swgc2Sessions?.get(sender);
                    if (cur && cur.token === sessionToken) {
                        global._swgc2Sessions.delete(sender);
                        if (from) global._swgc2Sessions.delete(from);
                        if (global._swgc2LastSession && global._swgc2LastSession.token === sessionToken) {
                            delete global._swgc2LastSession;
                        }
                    }
                }, 120000);

                const blNotice = blacklistedCount > 0 ? `\n• *Blacklist:* \`${blacklistedCount} grup dilewati (blacklist)\`` : '';
                const confirmText =
`📢 *[BOT ${currentBotNum}] K O N F I R M A S I   B R O A D C A S T   S W G C 2*

Apakah Anda yakin ingin menyiarkan status story ke seluruh grup?

• *Target Grup:* \`${targetGroups.length} grup (~${totalPotentialMembers.toLocaleString('id-ID')} anggota)\`${blNotice}
• *Tipe Status:* \`${typeLabel}\`
• *Author:* \`${authorEmoji} ${authorName}\`
• *Konten:* _"${preview}"_
• *Anti-Spam:* \`Delay manusia (4–8s) + Cool-down batch\`

💡 _Tekan tombol di bawah atau balas *Ya* / *Tidak*._`.trim();

                const buttons = [
                    {
                        type: 'quick_reply',
                        display_text: '✅ Ya',
                        id: `.swgc2 confirm yes ${sessionToken} --bot${currentBotNum}`
                    },
                    {
                        type: 'quick_reply',
                        display_text: '❌ Tidak',
                        id: `.swgc2 confirm no ${sessionToken} --bot${currentBotNum}`
                    }
                ];

                const { sendButtons } = require('../../lib/interactive');
                try {
                    await sendButtons(sock, from, {
                        body: confirmText,
                        footer: `${config?.botName || 'XezBOT'} (Bot ${currentBotNum}) • Broadcast Confirmation`,
                        buttons,
                        quoted: msg,
                        horizontal: true
                    });
                } catch (err) {
                    console.error('[SWGC2] sendButtons error, fallback to text:', err.message);
                    await sock.sendMessage(from, {
                        text: `${confirmText}\n\n• Ketik \`.swgc2 yes --bot${currentBotNum}\` untuk mulai broadcast\n• Ketik \`.swgc2 no --bot${currentBotNum}\` untuk membatalkan`
                    }, { quoted: msg });
                }
                return;
            } else {
                const statusPayload = await prepareGroupStatusPayload(
                    sock, doc,
                    flags.customName || config?.botName || `XezBOT ${currentBotNum}`,
                    flags.customEmoji || '🤖'
                );

                for (let i = 0; i < count; i++) {
                    const msgId = await relayGroupStatusPayload(sock, jid, statusPayload);
                    try {
                        let gName = jid;
                        try {
                            const m = await sock.groupMetadata(jid).catch(() => null);
                            if (m?.subject) gName = m.subject;
                        } catch (_) {}
                        recordSentStatus({
                            id: msgId,
                            targetJid: jid,
                            groupName: gName,
                            fromJid: from,
                            senderJid: sock.user?.id,
                            botNumber: currentBotNum,
                            timestamp: Date.now()
                        }, currentBotNum);
                    } catch (_) {}
                    if (i < count - 1) await new Promise(r => setTimeout(r, 600));
                }

                if (!flags.isSilent) {
                    await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
                    let participantCount = 1;
                    try {
                        participantCount = await Promise.race([
                            participantCountPromise,
                            new Promise(r => setTimeout(() => r(1), 5000))
                        ]);
                        if (!participantCount || participantCount < 1) participantCount = 1;
                    } catch (_) {}
                    await sendSuccessConfirmation(sock, from, msg, type, config, participantCount);
                }
            }
        } catch (err) {
            console.error('[SWGC2 ERROR]', err);
            await sock.sendMessage(from, { text: '❌ Gagal .swgc2: ' + (err?.message || err) }, { quoted: msg }).catch(() => {});
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
        }
    }
};

