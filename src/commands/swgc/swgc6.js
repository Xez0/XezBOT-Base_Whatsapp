/** 
 * .swgc6 (Group Status V1 — border hijau, tanpa custom emoji & nama)
 *
 * Reply pesan teks/gambar/video/voice dengan .swgc6, atau langsung

 *
 * Flags:
 *   -c "teks"    caption khusus
 *   -bg warna    background (hex/nama, contoh: -bg purple / -bg 7B2CBF)
 *   -color warna warna teks
 *   -font 0-7    font teks
 *   --s          silent (tanpa notifikasi)
 *   [jid grup]   kirim ke grup lain: .swgc6 120363xxx@g.us Halo
 *   [N] [jid]    multi-status: .swgc6 5 120363xxx@g.us Halo
 */

'use strict';

const {
    generateWAMessageContent,
    generateMessageID,
    downloadMediaMessage,
    prepareWAMessageMedia
} = require('@whiskeysockets/baileys');
const { resolveParticipantCount, buildFakeStatusQuote } = require('../../lib/groupStatusHelper');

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
        isSilent: false, useLinkPreview: false, customLink: null, textColor: null, bgColor: null,
        textFont: null, customCaption: null,
        remaining: []
    };
    let i = 0;
    while (i < tokens.length) {
        const tok = tokens[i];
        const lower = tok.toLowerCase();
        if (['--s', '-s', '--silent', '-silent'].includes(lower)) { result.isSilent = true; i++; continue; }
        if (lower === '-color' && tokens[i + 1] !== undefined) { result.textColor = COLORS[tokens[i+1].toLowerCase()] || tokens[i+1]; i += 2; continue; }
        if (lower === '-bg' && tokens[i + 1] !== undefined) { result.bgColor = COLORS[tokens[i+1].toLowerCase()] || tokens[i+1]; i += 2; continue; }
        if (lower === '-font' && tokens[i + 1] !== undefined) {
            const f = FONTS[tokens[i+1].toLowerCase()] !== undefined ? FONTS[tokens[i+1].toLowerCase()] : parseInt(tokens[i+1], 10);
            result.textFont = isNaN(f) ? null : f; i += 2; continue;
        }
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


async function audioToVideoStatus(buffer) {
    const { execFile } = require('child_process');
    const os = require('os');
    const tmpIn = path.join(os.tmpdir(), 'swgc_aud_' + Date.now() + '.bin');
    const tmpOut = tmpIn + '.mp4';
    const fsMod = require('fs');
    fsMod.writeFileSync(tmpIn, buffer);
    await new Promise((resolve, reject) => {
        execFile('ffmpeg', [
            '-y',
            // d=3600: warna statis harus lebih panjang dari audio agar -shortest
            // memotong di akhir audio, bukan memotong audio jadi 1 detik
            '-f', 'lavfi', '-i', 'color=c=0x1a1a2e:s=720x1280:d=3600',
            '-i', tmpIn,
            '-shortest',
            '-c:v', 'libx264', '-tune', 'stillimage', '-pix_fmt', 'yuv420p', '-r', '10',
            '-c:a', 'aac', '-b:a', '96k',
            '-movflags', '+faststart',
            tmpOut
        ], { timeout: 120000 }, (err) => err ? reject(err) : resolve());
    });
    const out = fsMod.readFileSync(tmpOut);
    try { fsMod.unlinkSync(tmpIn); fsMod.unlinkSync(tmpOut); } catch (_) {}
    return out;
}

async function sendGroupStatus(sock, jid, rawContent) {
    const content = { ...rawContent };
    const { backgroundColor, textColor, textFont, linkPreview } = content;
    delete content.backgroundColor;
    delete content.textColor;
    delete content.textFont;
    delete content.linkPreview;

    if (content.audio || content.audioFields) {
        // Audio status via mekanisme mention (media ke status@broadcast +
        // pointer groupStatusMentionMessage ke grup) — anti-bocor by design.
        let am = null;
        if (content.audioFields && (content.audioFields.url || content.audioFields.directPath)) {
            am = { ...content.audioFields };
            delete am.contextInfo;
            console.log('[SWGC6] audio status: reuse field media asli');
        } else {
            const prepared = await prepareWAMessageMedia(
                { audio: content.audio, mimetype: content.mimetype || 'audio/ogg; codecs=opus', ptt: true },
                { upload: sock.waUploadToServer }
            );
            am = { ...prepared.audioMessage };
            console.log('[SWGC6] audio status: upload fresh');
        }
        am.ptt = true;
        if (content.audioSeconds) am.seconds = content.audioSeconds;
        if (content.audioWaveform) {
            am.waveform = Buffer.isBuffer(content.audioWaveform)
                ? content.audioWaveform
                : Buffer.from(content.audioWaveform, 'base64');
        }
        am.contextInfo = { isGroupStatus: true };
        console.log('[SWGC6] audio status: resep V43 (bare + meta node anti-bocor)');
        await sock.relayMessage(jid, {
            messageContextInfo: { messageSecret: crypto.randomBytes(32) },
            audioMessage: am
        }, {
            messageId: generateMessageID(),
            additionalNodes: [{ tag: 'meta', attrs: { is_group_status: 'true' } }]
        });
        return;
    }

    if (content.image || content.video) {
        const { image, video, caption } = content;
        // Video & gambar: upload ulang dari buffer — resep terbukti (capture 10:17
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
            }
        };
        console.log(`[SWGC6] relaying media status (V7 plain recipe, key=${key})`);
        await sock.relayMessage(jid, {
            [key]: mediaMsg,
            messageContextInfo: { messageSecret: crypto.randomBytes(32) }
        }, {
            messageId: generateMessageID(),
            additionalNodes: [{ tag: 'meta', attrs: { is_group_status: 'true' } }]
        });
        return;
    }

    const opts = { upload: sock.waUploadToServer };
    if (backgroundColor) opts.backgroundColor = backgroundColor;

    const waMsgContent = await generateWAMessageContent(content, opts);
    if (!waMsgContent) throw new Error('generateWAMessageContent gagal');
    const innerMsg = waMsgContent.message || waMsgContent;

    if (innerMsg.extendedTextMessage) {
        const et = innerMsg.extendedTextMessage;
        if (textColor) {
            let hex = String(textColor).replace('#', '');
            if (hex.length === 6) hex = 'FF' + hex;
            et.textArgb = parseInt(hex, 16);
        }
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
    innerMsg[msgKey].contextInfo.featureEligibilities = { canReceiveMultiReact: true };
    innerMsg[msgKey].contextInfo.statusAttributions = [{ type: 10 }];
    if (!innerMsg[msgKey].contextInfo.statusSourceType) {
        innerMsg[msgKey].contextInfo.statusSourceType =
            innerMsg.imageMessage ? 0 :
            innerMsg.videoMessage ? 1 :
            innerMsg.audioMessage ? 3 : 4;
    }

    const finalMsg = { groupStatusMessageV2: { message: innerMsg } };
    await sock.relayMessage(jid, finalMsg, { messageId: generateMessageID() });
}

const HELP_TEXT = `*📝 SWGC6 — Group Status V1*
_Border hijau, tanpa custom emoji & nama_

━━━━━━━━━━━━━━━━━━━━
🚀 *CARA PAKAI*
━━━━━━━━━━━━━━━━━━━━
> • Reply teks/gambar/video/voice → \`.swgc6\`
> • Atau langsung → \`.swgc6 Halo semuanya\`
> • Kirim ke grup lain → \`.swgc6 <jid grup> Halo\`
> • Kirim N kali → \`.swgc6 <N> <jid grup> Halo\`

━━━━━━━━━━━━━━━━━━━━
⚙️ *FLAGS*
━━━━━━━━━━━━━━━━━━━━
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
> \`.swgc6 Halo\`
> _Status default, bg acak_
> ​ㅤ
> \`.swgc6 Selamat datang -bg purple -color putih -font 2\`
> _Bg ungu, teks putih, font serif_
> ​ㅤ
> \`.swgc6 Promo -bg 7B2CBF -color FFFFFF -font script\`
> _Pakai kode hex_
> ​ㅤ
> \`.swgc6 -c "Join grindup kuy"\`
> _(Reply gambar/video) caption khusus_
> ​ㅤ
> \`.swgc6 120363xxx@g.us Halo dari grup lain\`
> _Kirim ke grup tertentu_
> ​ㅤ
> \`.swgc6 5 120363xxx@g.us Spam\`
> _Kirim 5 kali (max 50)_
> ​ㅤ
> \`.swgc6 Halo --s\`
> _Silent, tanpa notifikasi_

━━━━━━━━━━━━━━━━━━━━
💡 *CATATAN*
━━━━━━━━━━━━━━━━━━━━
> • Nilai ada spasinya? Pakai kutip: \`-c "Teks Panjang"\`
> • Semua flags bisa dikombinasikan`;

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
        console.error('[SWGC6] Error sending confirmation:', err);
        await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
    }
}

module.exports = {
    name: 'swgc6',
    ownerOnly: false,
    description: 'Kirim Group Status V2 (border ungu, custom emoji & nama)',
    audioToVideoStatus,
    sendGroupStatus,
    resolveParticipantCount,
    async execute({ sock, from, msg, text, args = [], isGroup, config }) {
        let flags;
        try {
            // Buang prefix dan nama command, baik yang menempel (.swgc6) maupun dipisah spasi (. swgc6)
            const raw = (text || '').trim().replace(/^[.!/]?\s*[^\s]+\s*/, '');
            flags = parseFlags(raw);

            let count = 1;
            let targetJid = null;
            let remaining = [...flags.remaining];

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

            const jid = targetJid || from;
            if (!jid.endsWith('@g.us')) {
                await sock.sendMessage(from, { text: '⚠️ Command ini hanya untuk grup.' }, { quoted: msg });
                return;
            }

            // Prefetch jumlah anggota grup di awal secara paralel agar tidak terhambat setelah relay status
            const participantCountPromise = resolveParticipantCount(sock, jid).catch(() => 1);

            const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
            let realQuoted = contextInfo?.quotedMessage ? getRealMsg(contextInfo.quotedMessage) : null;
            const cleanArgs = remaining.join(' ').trim();

            // Media dengan caption command (pilih gambar lalu ketik .swgc5 sebagai caption):
            // pakai media dari pesan command itu sendiri.
            // Hanya media sungguhan (bukan conversation/extendedTextMessage) —
            // kalau tidak, command teks ".swgc5 Halo" ikut dijadikan teks status.
            const SELF_MEDIA_TYPES = ['imageMessage', 'videoMessage', 'audioMessage'];
            const isSelfMediaMsg = !realQuoted && msg.message && Object.keys(getRealMsg(msg.message) || {}).some(k => SELF_MEDIA_TYPES.includes(k));
            if (isSelfMediaMsg) {
                realQuoted = getRealMsg(msg.message);
                console.log('[SWGC6] Media berasal dari pesan command sendiri (caption)');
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
            console.log(`[SWGC6] type=${type} mtype=${mtype} viaReply=${!!(contextInfo && contextInfo.quotedMessage)}`);

            let captionText = '';
            if (flags.customCaption) captionText = flags.customCaption;
            else if (realQuoted) captionText = realQuoted.conversation || realQuoted.extendedTextMessage?.text || realQuoted[mtype]?.caption || '';
            else captionText = cleanArgs;
            // Kalau token command ikut terbawa (mis. reply ke pesan command), buang
            captionText = String(captionText || '').replace(/^[.!/]?\s*swgc\d*\s*/i, '').trim();

            const doc = {};
            if (type === 'txt') {
                doc.text = captionText || flags.customLink || '(empty)';

                if (flags.useLinkPreview || flags.customLink) {
                    const autoUrl = (doc.text.match(/https?:\/\/[^\s]+/i) || doc.text.match(/www\.[^\s]+/i) || [])[0] || null;
                    const bareDomain = flags.useLinkPreview && !autoUrl && !flags.customLink
                        ? (doc.text.match(/(^|\s)([a-z0-9-]{2,}\.(com|dev|net|org|io|id|co|me|app|xyz|info|site|online|store|tech|ai)(\/[^\s]*)?)/i) || [])[2] || null
                        : null;
                    const finalUrl0 = flags.customLink || autoUrl || (bareDomain ? 'https://' + bareDomain : null);
                    const targetUrl = finalUrl0;
                    if (targetUrl) {
                        if (!doc.text.includes(targetUrl)) doc.text = doc.text + ' ' + targetUrl;
                        doc.linkPreview = await fetchLinkPreview(targetUrl);
                    }
                }
                if (flags.textColor) doc.textColor = flags.textColor;
                const bg = flags.bgColor || RANDOM_BG[Math.floor(Math.random() * RANDOM_BG.length)];
                doc.backgroundColor = '#' + (bg.toString(16).padStart(8, '0').slice(2).toUpperCase());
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
                const canReuseAudio = type === 'vn'
                    && (realQuoted[mtype]?.url || realQuoted[mtype]?.directPath);
                let buffer = null;
                if (canReuseAudio) {
                    // Field media asli dipakai ulang — tanpa download/upload
                    console.log('[SWGC6] audio: reuse field asli, skip download');
                } else {
                    buffer = await downloadMediaMessage(
                        mediaMsg,
                        'buffer', {},
                        { reuploadRequest: sock.updateMediaMessage }
                    );
                    console.log(`[SWGC6] media buffer: ${buffer && buffer.length} bytes (type=${type})`);
                }
                if (type === 'img') { doc.image = buffer; if (captionText) doc.caption = captionText; }
                else if (type === 'vid') { doc.video = buffer; if (captionText) doc.caption = captionText; }
                else {
                    if (canReuseAudio) doc.audioFields = realQuoted[mtype];
                    else doc.audio = buffer;
                    const srcAud = realQuoted[mtype] || {};
                    doc.mimetype = srcAud.mimetype || 'audio/ogg; codecs=opus';
                    if (srcAud.seconds) doc.audioSeconds = srcAud.seconds;
                    if (srcAud.waveform) doc.audioWaveform = srcAud.waveform;
                }
            }

            for (let i = 0; i < count; i++) {
                await sendGroupStatus(sock, jid, doc);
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
        } catch (err) {
            console.error('[SWGC6 ERROR]', err);
            await sock.sendMessage(from, { text: '❌ Gagal .swgc6: ' + (err?.message || err) }, { quoted: msg }).catch(() => {});
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
        }
    }
};

