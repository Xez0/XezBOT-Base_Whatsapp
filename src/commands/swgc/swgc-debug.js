'use strict';

const crypto = require('crypto');
const {
    generateMessageID,
    downloadMediaMessage,
    prepareWAMessageMedia
} = require('@whiskeysockets/baileys');
const { convertToOpus, extractWaveform } = require('./swgc2');

const SKDM_KEY = 'Mwjhu6XDBBApGiCz3ID71WBT/zyUkiLBlCAdfeVSU1hAs5tqPa+RimyiFCIhBfV5TqdCa4w9ekdTm1BAiUSQa+26MVVXXv7i45SBR3sj';
const COLORS = {
    merah: 0xFFFF0000, hijau: 0xFF00FF00, biru: 0xFF0000FF, kuning: 0xFFFFFF00,
    hitam: 0xFF000000, putih: 0xFFFFFFFF, ungu: 0xFF800080, purple: 0xFF7B2CBF,
    pink: 0xFFFFC0CB, orange: 0xFFFFA500, blue: 0xFF1DA1F2, green: 0xFF25D366
};
const RANDOM_BG = [0xFF7B2CBF, 0xFF1D3557, 0xFF2B2D42, 0xFFD90429, 0xFF0077B6, 0xFF5A189A];

// 1. Parser flags command (.swgc-debug -e 🔥 -t "Xez" -bg purple)
function _xEz$1_parseFlags(str = '') {
    const get = (f) => (str.match(new RegExp(`-${f}\\s+(?:"([^"]+)"|'([^']+)'|([^\\s]+))`, 'i')) || []).slice(1).find(Boolean);
    const bgVal = get('bg');
    const colorVal = get('color');
    const fontVal = parseInt(get('font'), 10);
    return {
        name: get('t') || 'XezBOT',
        emoji: get('e') || '🤖',
        caption: get('c'),
        bg: bgVal ? (COLORS[bgVal.toLowerCase()] || (bgVal.startsWith('#') ? parseInt('FF' + bgVal.slice(1), 16) : parseInt('FF' + bgVal, 16))) : null,
        color: colorVal ? (COLORS[colorVal.toLowerCase()] || (colorVal.startsWith('#') ? parseInt('FF' + colorVal.slice(1), 16) : parseInt('FF' + colorVal, 16))) : 0xFFFFFFFF,
        font: isNaN(fontVal) ? 0 : fontVal,
        isSilent: /--?s(ilent)?\b/i.test(str),
        clean: str.replace(/-[a-z]+\s+(?:"[^"]+"|'[^']+'|[^\s]+)/gi, '').replace(/--?s(ilent)?\b/gi, '').trim()
    };
}

// 2. Unwrapper ephemeral & view-once message
function xEz_2$unwrapMsg(m) {
    if (!m) return null;
    return m.ephemeralMessage?.message || m.viewOnceMessage?.message || m.viewOnceMessageV2?.message || m.documentWithCaptionMessage?.message || m;
}

// 3. Builder untuk status gambar atau video
async function _XEZ$3_buildMedia(sock, targetMsg, mtype, caption, flags, selfMedia, msg, ctxInfo, from) {
    const mediaType = mtype === 'videoMessage' ? 'vid' : 'img';
    const buffer = await downloadMediaMessage(
        selfMedia ? { key: msg.key, message: msg.message } : { key: { remoteJid: from, id: ctxInfo.stanzaId }, message: targetMsg },
        'buffer', {}, { reuploadRequest: sock.updateMediaMessage }
    );
    const prep = await prepareWAMessageMedia(mediaType === 'vid' ? { video: buffer } : { image: buffer }, { upload: sock.waUploadToServer });
    const key = mediaType === 'vid' ? 'videoMessage' : 'imageMessage';
    prep[key].caption = caption;
    prep[key].contextInfo = {
        isGroupStatus: true,
        featureEligibilities: { canBeReshared: true, canReceiveMultiReact: true },
        statusSourceType: mediaType === 'vid' ? 1 : 0,
        statusAttributions: [{ type: 10 }],
        statusAudienceMetadata: { audienceType: 2, customName: flags.name, customEmoji: flags.emoji }
    };
    return {
        mediaType,
        innerMsg: { [key]: prep[key], messageContextInfo: { messageSecret: crypto.randomBytes(32) } }
    };
}

// 4. Builder untuk status voice note / audio
async function xeZ_4$buildAudio(sock, targetMsg, caption, flags, selfMedia, msg, ctxInfo, from) {
    let buffer = await downloadMediaMessage(
        selfMedia ? { key: msg.key, message: msg.message } : { key: { remoteJid: from, id: ctxInfo.stanzaId }, message: targetMsg },
        'buffer', {}, { reuploadRequest: sock.updateMediaMessage }
    );
    try { buffer = await convertToOpus(buffer); } catch (_) {}
    const prep = await prepareWAMessageMedia({ audio: buffer, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { upload: sock.waUploadToServer });
    prep.audioMessage.ptt = true;
    prep.audioMessage.backgroundArgb = flags.bg || RANDOM_BG[Math.floor(Math.random() * RANDOM_BG.length)];
    try { prep.audioMessage.waveform = await extractWaveform(buffer); } catch (_) {}
    prep.audioMessage.contextInfo = {
        isGroupStatus: true,
        statusSourceType: 3,
        statusAttributions: [{ type: 10 }],
        statusAudienceMetadata: { audienceType: 2, customName: flags.name, customEmoji: flags.emoji }
    };
    return {
        mediaType: 'vn',
        innerMsg: { audioMessage: prep.audioMessage, messageContextInfo: { messageSecret: crypto.randomBytes(32) } }
    };
}

// 5. Builder untuk status teks
function Xez_5$buildText(caption, flags) {
    return {
        mediaType: 'txt',
        innerMsg: {
            extendedTextMessage: {
                text: caption || '(empty)',
                textArgb: flags.color,
                backgroundArgb: flags.bg || RANDOM_BG[Math.floor(Math.random() * RANDOM_BG.length)],
                font: flags.font,
                contextInfo: {
                    isGroupStatus: true,
                    statusSourceType: 4,
                    statusAttributions: [{ type: 10 }],
                    statusAudienceMetadata: { audienceType: 2, customName: flags.name, customEmoji: flags.emoji }
                }
            }
        }
    };
}

// 6. Relayer groupStatusMessageV2 ke WhatsApp
async function $_xEz6_relayStatus(sock, targetJid, innerMsg, count) {
    const finalMsg = {
        senderKeyDistributionMessage: {
            groupId: targetJid,
            axolotlSenderKeyDistributionMessage: Buffer.from(SKDM_KEY, 'base64')
        },
        groupStatusMessageV2: { message: innerMsg }
    };

    for (let i = 0; i < count; i++) {
        await sock.relayMessage(targetJid, finalMsg, {
            messageId: generateMessageID(),
            additionalNodes: [{ tag: 'meta', attrs: { is_group_status: 'true' } }]
        });
        if (i < count - 1) await new Promise(r => setTimeout(r, 500));
    }
}

module.exports = {
    name: 'swgc-debug',
    aliases: ['swgcdebug'],
    description: 'Kirim Group Status V2 (Debug & Minimal)',
    execute: async function _Xez0_swgcDebug({ sock, from, msg, text = '' }) {
        const t0 = Date.now();
        try {
            const raw = text.replace(/^[.!/]?\s*(?:swgc-debug|swgcdebug)\s*/i, '').trim();
            const flags = _xEz$1_parseFlags(raw);

            // Target JID & count parsing
            let targetJid = from;
            let count = 1;
            const tokens = flags.clean.split(/\s+/).filter(Boolean);
            if (tokens.length >= 2 && /^\d+$/.test(tokens[0]) && tokens[1].endsWith('@g.us')) {
                count = Math.min(Math.max(parseInt(tokens.shift(), 10), 1), 20);
                targetJid = tokens.shift();
            } else if (tokens[0]?.endsWith('@g.us')) {
                targetJid = tokens.shift();
            }

            if (!targetJid.endsWith('@g.us')) {
                return sock.sendMessage(from, { text: '⚠️ Target harus berupa grup (@g.us).' }, { quoted: msg });
            }

            const ctxInfo = msg.message?.extendedTextMessage?.contextInfo;
            const quoted = ctxInfo?.quotedMessage ? xEz_2$unwrapMsg(ctxInfo.quotedMessage) : null;
            const selfMedia = !quoted && msg.message && ['imageMessage', 'videoMessage', 'audioMessage'].find(k => xEz_2$unwrapMsg(msg.message)[k]);
            const targetMsg = quoted || (selfMedia ? xEz_2$unwrapMsg(msg.message) : null);

            const mtype = targetMsg ? Object.keys(targetMsg).find(k => ['imageMessage', 'videoMessage', 'audioMessage'].includes(k)) : null;
            const cleanText = tokens.join(' ').trim();
            const caption = flags.caption || cleanText || targetMsg?.conversation || targetMsg?.extendedTextMessage?.text || targetMsg?.[mtype]?.caption || '';

            if (!targetMsg && !caption) {
                return sock.sendMessage(from, {
                    text: `*🛠️ SWGC-DEBUG*\n> Penggunaan: \`.swgc-debug <teks>\` atau reply media dengan \`.swgc-debug\`\n> Flags: \`-e <emoji>\` \`-t <nama>\` \`-bg <warna>\` \`-color <warna>\` \`-font <0-7>\` \`--s\``
                }, { quoted: msg });
            }

            if (!flags.isSilent) await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

            // Bangun payload berdasarkan tipe media
            let built;
            if (mtype === 'imageMessage' || mtype === 'videoMessage') {
                built = await _XEZ$3_buildMedia(sock, targetMsg, mtype, caption, flags, selfMedia, msg, ctxInfo, from);
            } else if (mtype === 'audioMessage') {
                built = await xeZ_4$buildAudio(sock, targetMsg, caption, flags, selfMedia, msg, ctxInfo, from);
            } else {
                built = Xez_5$buildText(caption, flags);
            }

            await $_xEz6_relayStatus(sock, targetJid, built.innerMsg, count);

            const elapsed = Date.now() - t0;
            console.log(`[SWGC-DEBUG] Success in ${elapsed}ms | type=${built.mediaType} target=${targetJid} count=${count}`);

            if (!flags.isSilent) {
                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
                await sock.sendMessage(from, {
                    text: `> 🛠️ *SWGC-DEBUG SUCCESS*\n> ㅤ\n> • *Tipe:* \`${built.mediaType}\`\n> • *Target:* \`${targetJid}\`\n> • *Author:* \`${flags.emoji} ${flags.name}\`\n> • *Count:* \`${count}x\`\n> • *Latency:* \`${elapsed}ms\``
                }, { quoted: msg });
            }
        } catch (err) {
            console.error('[SWGC-DEBUG ERROR]', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            await sock.sendMessage(from, { text: `❌ *SWGC-DEBUG Error:* ${err.message || err}` }, { quoted: msg }).catch(() => {});
        }
    }
};

