'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');
const { proto, generateMessageIDV2 } = require('@whiskeysockets/baileys');
const { encryptedStream } = require('@whiskeysockets/baileys/lib/Utils/messages-media');

const PREFS_FILE = path.join(__dirname, '..', '..', 'data', 'spotify_design_prefs.json');
const FALLBACK_COVER_PATH = path.join(__dirname, '..', 'assets', 'columbina.jpg');
const VALID_TEMPLATES = ['default', 'rich'];

const SPOTIFY_SECRET = Buffer.from('DsOVjBvTEvFxE2IIzXAuIM2u0NJd7SqQZkFvWXAt8YQ=', 'base64');
const SPOTIFY_BOT_JID = '1807055946647698@bot';

const sha256Hex = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

function normalizeUserKey(sender) {
    return String(sender || '').trim().replace(/:\d+(?=@)/, '');
}

function loadPrefs() {
    try {
        if (!fs.existsSync(PREFS_FILE)) return {};
        const raw = JSON.parse(fs.readFileSync(PREFS_FILE, 'utf8'));
        return raw && typeof raw === 'object' ? raw : {};
    } catch (_) {
        return {};
    }
}

function savePrefs(prefs) {
    const dir = path.dirname(PREFS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(PREFS_FILE, JSON.stringify(prefs, null, 2));
}

function resolveTemplateAlias(input) {
    const raw = String(input || '').toLowerCase().trim();
    if (['1', 'default', 'biasa', 'normal', 'audio'].includes(raw)) return 'default';
    if (['2', 'rich', 'demo', 'podcast', 'spotify', 'genai'].includes(raw)) return 'rich';
    return null;
}

function getUserTemplate(sender) {
    const key = normalizeUserKey(sender);
    if (!key) return 'default';
    const prefs = loadPrefs();
    const tpl = prefs[key];
    return VALID_TEMPLATES.includes(tpl) ? tpl : 'default';
}

function setUserTemplate(sender, templateId) {
    const tpl = resolveTemplateAlias(templateId);
    if (!tpl) return null;
    const key = normalizeUserKey(sender);
    if (!key) return null;
    const prefs = loadPrefs();
    prefs[key] = tpl;
    savePrefs(prefs);
    return tpl;
}

async function fetchBuffer(url, timeoutMs = 20000) {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: timeoutMs,
        maxContentLength: 80 * 1024 * 1024,
        headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    return Buffer.from(res.data);
}

async function uploadEncryptedMedia(sock, buffer, mediaType, mimetype) {
    const enc = await encryptedStream(buffer, mediaType, {});
    const { mediaUrl, directPath } = await sock.waUploadToServer(enc.encFilePath, {
        fileEncSha256B64: enc.fileEncSha256.toString('base64'),
        mediaType,
        timeoutMs: 60000,
    });
    try { fs.unlinkSync(enc.encFilePath); } catch (_) {}
    return {
        url: mediaUrl,
        directPath,
        mediaKey: enc.mediaKey.toString('base64'),
        fileSha256: enc.fileSha256.toString('base64'),
        fileEncSha256: enc.fileEncSha256.toString('base64'),
        mediaKeyTimestamp: Math.floor(Date.now() / 1000),
        fileLength: enc.fileLength,
        mimetype,
    };
}

function mkMut(m, urlForHash = null) {
    const meta = {
        fileSha256: m.fileSha256,
        mediaKey: m.mediaKey,
        fileEncSha256: m.fileEncSha256,
        directPath: m.directPath,
        mediaKeyTimestamp: Number(m.mediaKeyTimestamp || Math.floor(Date.now() / 1000)),
        mimetype: m.mimetype,
    };
    return { id: sha256Hex(urlForHash || m.url), highResMedia: meta, previewMedia: meta };
}

/**
 * Send a Spotify track as a single `GenAIFilePrimitive` Podcast bubble
 * (no lyrics), using the track's cover art or falling back to `columbina.jpg`.
 */
async function sendSpotifyRichCard(sock, from, { title, artist, audioBuf, dlUrl, coverUrl }) {
    const { THINKING_VERIFICATION_METADATA } = require('../commands/rich/thinking2');

    const finalAudioBuf = (Buffer.isBuffer(audioBuf) && audioBuf.length > 1000)
        ? audioBuf
        : await fetchBuffer(dlUrl, 60000);

    let coverBuf = null;
    if (coverUrl && /^https?:\/\//i.test(coverUrl)) {
        try {
            const cBuf = await fetchBuffer(coverUrl, 15000);
            if (cBuf.length > 500) coverBuf = cBuf;
        } catch (_) {}
    }
    if (!coverBuf) {
        coverBuf = fs.readFileSync(FALLBACK_COVER_PATH);
    }

    const [audioMeta, coverMeta] = await Promise.all([
        uploadEncryptedMedia(sock, finalAudioBuf, 'audio', 'audio/mpeg'),
        uploadEncryptedMedia(sock, coverBuf, 'image', 'image/jpeg'),
    ]);

    const rid = crypto.randomUUID();
    const coverJarvisUrl = 'jarvis-media://spotify_cover';
    const displayTitle = (artist && artist !== '-') ? `${title} — ${artist}` : String(title || 'Spotify Audio');

    const data = {
        __typename: 'GenAIUnifiedResponse',
        response_id: rid,
        sections: [
            {
                __typename: 'GenAIUnifiedResponseSection',
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIFilePrimitive',
                        title: displayTitle,
                        url: audioMeta.url,
                        file_extension: 'mp3',
                        file_length: audioMeta.fileLength,
                        page_count: 1,
                        preview_image: {
                            url: coverJarvisUrl,
                            mime_type: 'image/jpeg',
                            width: 640,
                            height: 640,
                        },
                    },
                },
            },
        ],
    };

    const payload = {
        messageContextInfo: {
            messageSecret: SPOTIFY_SECRET,
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                verificationMetadata: THINKING_VERIFICATION_METADATA,
                botResponseId: rid,
                unifiedResponseMutation: {
                    mediaDetailsMetadataList: [
                        mkMut(audioMeta),
                        mkMut(coverMeta, coverJarvisUrl),
                    ],
                },
            },
        },
        botForwardedMessage: {
            message: {
                richResponseMessage: {
                    messageType: proto.AIRichResponseMessageType.AI_RICH_RESPONSE_TYPE_STANDARD,
                    submessages: [{ messageType: 2, messageText: 'XezBOT' }],
                    unifiedResponse: {
                        data: Buffer.from(JSON.stringify(data), 'utf8'),
                    },
                    contextInfo: {
                        forwardingScore: 1,
                        isForwarded: true,
                        forwardOrigin: 4,
                        forwardedAiBotMessageInfo: {
                            botJid: SPOTIFY_BOT_JID,
                            botName: 'Meta AI',
                            creatorName: 'Meta',
                        },
                    },
                },
            },
        },
    };

    const msgId = generateMessageIDV2(sock.user?.id || 'bot');
    await sock.relayMessage(from, payload, { messageId: msgId, additionalNodes: [] });
    return { msgId, usedFallbackCover: coverBuf.length === fs.readFileSync(FALLBACK_COVER_PATH).length };
}

module.exports = {
    getUserTemplate,
    setUserTemplate,
    resolveTemplateAlias,
    sendSpotifyRichCard,
};

