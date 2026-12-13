const { downloadContentFromMessage, downloadMediaMessage } = require('@whiskeysockets/baileys');
const { sendRawPlaceholderResend } = require('../../lib/pdoResend');

const VIEW_ONCE_WRAPPERS = [
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension'
];

// Recursive helper to unwrap ephemeral, view-once, or document-with-caption wrappers
function getRealMessage(message) {
    if (!message || typeof message !== 'object') return null;
    let cur = message;
    let guard = 0;
    while (cur && guard < 25) {
        if (cur.ephemeralMessage?.message) cur = cur.ephemeralMessage.message;
        else if (cur.viewOnceMessage?.message) cur = cur.viewOnceMessage.message;
        else if (cur.viewOnceMessageV2?.message) cur = cur.viewOnceMessageV2.message;
        else if (cur.viewOnceMessageV2Extension?.message) cur = cur.viewOnceMessageV2Extension.message;
        else if (cur.documentWithCaptionMessage?.message) cur = cur.documentWithCaptionMessage.message;
        else if (cur.groupStatusMessageV2?.message) cur = cur.groupStatusMessageV2.message;
        else if (cur.groupStatusMessage?.message) cur = cur.groupStatusMessage.message;
        else if (cur.deviceSentMessage?.message) cur = cur.deviceSentMessage.message;
        else if (cur.botInvokeMessage?.message) cur = cur.botInvokeMessage.message;
        else if (cur.associatedChildMessage?.message) cur = cur.associatedChildMessage.message;
        else if (cur.botForwardedMessage?.message) cur = cur.botForwardedMessage.message;
        else if (cur.editedMessage?.message) cur = cur.editedMessage.message;
        else if (cur.interactiveMessage?.header?.hasMediaAttachment && cur.interactiveMessage.header) {
            cur = cur.interactiveMessage.header;
        }
        else break;
        guard++;
    }
    return cur;
}

function hasViewOnceWrapper(message) {
    if (!message || typeof message !== 'object') return false;
    let cur = message;
    for (let depth = 0; cur && typeof cur === 'object' && depth < 12; depth++) {
        if (VIEW_ONCE_WRAPPERS.some(k => Boolean(cur[k]))) return true;
        if (cur.ephemeralMessage?.message) cur = cur.ephemeralMessage.message;
        else if (cur.deviceSentMessage?.message) cur = cur.deviceSentMessage.message;
        else if (cur.documentWithCaptionMessage?.message) cur = cur.documentWithCaptionMessage.message;
        else if (cur.editedMessage?.message) cur = cur.editedMessage.message;
        else break;
    }
    const real = getRealMessage(message);
    if (!real || typeof real !== 'object') return false;
    for (const k of Object.keys(real)) {
        if (real[k] && typeof real[k] === 'object' && real[k].viewOnce === true) {
            return true;
        }
    }
    return Boolean(real.viewOnce);
}

function hasMediaDownloadKeys(mediaObj) {
    if (!mediaObj || typeof mediaObj !== 'object') return false;
    return Boolean((mediaObj.url || mediaObj.directPath) && (mediaObj.mediaKey || mediaObj.fileSha256));
}

function findMedia(content) {
    if (!content || typeof content !== 'object') return null;
    const isWrappedViewOnce = hasViewOnceWrapper(content);
    const real = getRealMessage(content);
    if (!real || typeof real !== 'object') return null;

    const supportedTypes = [
        'imageMessage',
        'videoMessage',
        'audioMessage',
        'documentMessage',
        'ptvMessage',
        'stickerMessage'
    ];
    const mediaType = supportedTypes.find(type => real[type]);
    if (mediaType) {
        return {
            mediaType,
            mediaObj: real[mediaType],
            realMsg: real,
            isRelayFallback: false
        };
    }

    // Dukungan untuk pesan teks sekali lihat (View Once Text / .vot atau conversation dalam viewOnceMessage)
    if (typeof real.conversation === 'string' && isWrappedViewOnce) {
        return {
            mediaType: 'conversation',
            mediaObj: { text: real.conversation },
            realMsg: real,
            isRelayFallback: false
        };
    }
    if (real.extendedTextMessage && (real.extendedTextMessage.viewOnce || isWrappedViewOnce)) {
        return {
            mediaType: 'extendedTextMessage',
            mediaObj: real.extendedTextMessage,
            realMsg: real,
            isRelayFallback: false
        };
    }

    // Jika objek media diberikan langsung
    if (hasMediaDownloadKeys(real)) {
        const mime = real.mimetype || '';
        if (mime.startsWith('image/')) return { mediaType: 'imageMessage', mediaObj: real, realMsg: { imageMessage: real }, isRelayFallback: false };
        if (mime.startsWith('video/')) return { mediaType: 'videoMessage', mediaObj: real, realMsg: { videoMessage: real }, isRelayFallback: false };
        if (mime.startsWith('audio/')) return { mediaType: 'audioMessage', mediaObj: real, realMsg: { audioMessage: real }, isRelayFallback: false };
        return { mediaType: 'documentMessage', mediaObj: real, realMsg: { documentMessage: real }, isRelayFallback: false };
    }

    // Fallback untuk tipe pesan lain yang dibungkus viewOnce (lokasi, kontak, poll, dll.)
    if (isWrappedViewOnce) {
        const otherKey = Object.keys(real).find(k => k.endsWith('Message') && k !== 'senderKeyDistributionMessage' && k !== 'messageContextInfo');
        if (otherKey && real[otherKey]) {
            return {
                mediaType: otherKey,
                mediaObj: real[otherKey],
                realMsg: real,
                isRelayFallback: true
            };
        }
    }

    return null;
}

function isMediaReady(found) {
    if (!found) return false;
    if (found.mediaType === 'conversation' || found.mediaType === 'extendedTextMessage' || found.isRelayFallback) {
        return true;
    }
    return hasMediaDownloadKeys(found.mediaObj);
}

async function resolveCachedMessage(id) {
    if (!id || typeof id !== 'string') return null;
    const cleanId = id.trim();

    if (global.messageCache && global.messageCache.has(cleanId)) {
        const m = global.messageCache.get(cleanId);
        if (m?.message) return m;
    }

    if (typeof global.getMessageFromCacheAsync === 'function') {
        try {
            const m = await global.getMessageFromCacheAsync(cleanId);
            if (m?.message) return m;
        } catch (_) {}
    }

    if (typeof global.getMessageFromCache === 'function') {
        try {
            const m = global.getMessageFromCache(cleanId);
            if (m?.message) return m;
        } catch (_) {}
    }

    let stubFallback = global.messageCache?.get(cleanId) || null;
    try {
        const db = require('../../lib/db');
        if (typeof db.findMessageById === 'function') {
            const m = await db.findMessageById(cleanId);
            if (m?.message) return m;
            if (!stubFallback && m) stubFallback = m;
        }
        if (typeof db.getMessage === 'function') {
            const m = await db.getMessage(cleanId);
            if (m?.message) return m;
            if (!stubFallback && m) stubFallback = m;
        }
    } catch (_) {}

    if (global.currentSock?.storez && global.currentSock.storez[cleanId]) {
        return global.currentSock.storez[cleanId].node || global.currentSock.storez[cleanId];
    }

    return stubFallback;
}

function stripCommandCaption(rawCaption) {
    if (typeof rawCaption !== 'string') return '';
    const trimmed = rawCaption.trim();
    if (/^[.!#/\\]?(?:view|viewonce|vo|rvo|read|readviewonce)$/i.test(trimmed)) {
        return '';
    }
    return rawCaption;
}

module.exports = {
    name: 'view',
    aliases: ['viewonce', 'vo', 'rvo', 'read', 'readviewonce'],
    description: 'Lihat pesan satu kali lihat (view once) secara permanen',
    async execute({ sock, from, msg, usedPrefix }) {
        const prefix = usedPrefix || '.';
        try {
            const realCommandMsg = getRealMessage(msg.message) || msg.message;
            const quotedMsg = realCommandMsg?.extendedTextMessage?.contextInfo ||
                realCommandMsg?.imageMessage?.contextInfo ||
                realCommandMsg?.videoMessage?.contextInfo ||
                realCommandMsg?.documentMessage?.contextInfo ||
                realCommandMsg?.audioMessage?.contextInfo ||
                msg.message?.extendedTextMessage?.contextInfo ||
                msg.message?.[Object.keys(msg.message || {})[0]]?.contextInfo;

            const selfIsViewOnce = hasViewOnceWrapper(msg.message);
            const hasQuoted = Boolean(quotedMsg && (quotedMsg.quotedMessage || quotedMsg.stanzaId));

            if (!hasQuoted && !selfIsViewOnce) {
                await sock.sendMessage(from, {
                    text: `❌ *Format salah!*\n\n*Penggunaan:*\nBalas (reply) pesan satu kali lihat (view once) dengan \`${prefix}view\`, atau kirim media view-once dengan caption \`${prefix}view\`.`
                }, { quoted: msg });
                return;
            }

            const stanzaId = hasQuoted ? quotedMsg.stanzaId : msg.key?.id;
            let realMsg = null;
            let mediaType = null;
            let mediaObj = null;
            let isRelayFallback = false;
            let cachedMsg = null;
            let isSelfSource = false;

            const applyFound = (found, fromSelf = false) => {
                realMsg = found.realMsg;
                mediaType = found.mediaType;
                mediaObj = found.mediaObj;
                isRelayFallback = Boolean(found.isRelayFallback);
                isSelfSource = fromSelf;
            };

            // 0. Jika pesan command itu sendiri adalah View-Once dengan caption .view
            if (!hasQuoted && selfIsViewOnce) {
                const foundSelf = findMedia(msg.message);
                if (isMediaReady(foundSelf)) {
                    applyFound(foundSelf, true);
                }
            }

            // 1. Cari di cache memory / disk / SQLite
            if (!mediaObj && stanzaId) {
                cachedMsg = await resolveCachedMessage(stanzaId);
                if (cachedMsg?.message) {
                    const found = findMedia(cachedMsg.message);
                    if (isMediaReady(found)) {
                        applyFound(found, false);
                    }
                }
            }

            // 2. Cek apakah quotedMessage langsung memiliki media siap pakai
            if (!mediaObj && quotedMsg?.quotedMessage) {
                const found = findMedia(quotedMsg.quotedMessage);
                if (isMediaReady(found)) {
                    applyFound(found, false);
                }
            }

            // 3. Jika media keys belum ada dan ada stanzaId, minta resend ke primary phone (Raw Non-DSM PDO)
            if (!mediaObj && stanzaId) {
                await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

                const baseParticipant =
                    cachedMsg?.key?.participant ||
                    quotedMsg?.participant ||
                    msg.key?.participant ||
                    undefined;

                let altParticipant = cachedMsg?.key?.participantAlt || null;
                if (!altParticipant && baseParticipant) {
                    try {
                        const { getPnForLid } = require('../../lib/lidCache');
                        if (baseParticipant.endsWith('@lid') && typeof getPnForLid === 'function') {
                            const pn = getPnForLid(baseParticipant);
                            if (pn) altParticipant = pn.includes('@') ? pn : `${pn}@s.whatsapp.net`;
                        }
                    } catch (_) {}
                }

                const remoteTarget = cachedMsg?.key?.remoteJid || quotedMsg?.remoteJid || from;
                const isFromMeTarget = Boolean(cachedMsg?.key?.fromMe ?? quotedMsg?.fromMe ?? false);

                const resendKeys = [{
                    remoteJid: remoteTarget,
                    fromMe: isFromMeTarget,
                    id: stanzaId,
                    ...(baseParticipant ? { participant: baseParticipant } : {})
                }];

                if (altParticipant && altParticipant !== baseParticipant) {
                    resendKeys.push({
                        remoteJid: remoteTarget,
                        fromMe: isFromMeTarget,
                        id: stanzaId,
                        participant: altParticipant
                    });
                }

                const metaById = {
                    [stanzaId]: cachedMsg || {
                        key: resendKeys[0],
                        messageTimestamp: Math.floor(Date.now() / 1000)
                    }
                };

                try {
                    await sendRawPlaceholderResend(sock, resendKeys, metaById);
                } catch (pdoErr) {
                    console.error('[VIEW] PDO resend error:', pdoErr.message);
                }

                // Polling menunggu jawaban PDO dari perangkat utama (hingga 22 x 300ms ~ 6.6 detik)
                for (let i = 0; i < 22; i++) {
                    await new Promise(r => setTimeout(r, 300));
                    if (i === 8) {
                        sendRawPlaceholderResend(sock, resendKeys, metaById).catch(() => {});
                    }
                    const fresh = await resolveCachedMessage(stanzaId);
                    if (fresh?.message) {
                        const found = findMedia(fresh.message);
                        if (isMediaReady(found)) {
                            applyFound(found, false);
                            cachedMsg = fresh;
                            break;
                        }
                    }
                }
            }

            // 4. Fallback jika quotedMessage memiliki media (walaupun keys terbatas)
            if (!realMsg && quotedMsg?.quotedMessage) {
                const found = findMedia(quotedMsg.quotedMessage);
                if (found) applyFound(found, false);
            }

            // 5. Fallback ke cachedMsg tanpa filter keys lengkap
            if (!realMsg && cachedMsg?.message) {
                const found = findMedia(cachedMsg.message);
                if (found) applyFound(found, false);
            }

            // 6. Jika terbukti stub View-Once yang ditahan server/perangkat utama WhatsApp
            if (!realMsg || !mediaType || !mediaObj) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                if (cachedMsg?.key?.isViewOnce || cachedMsg?._rawStanza?.content?.some?.(n => n?.tag === 'unavailable' && n?.attrs?.type === 'view_once')) {
                    await sock.sendMessage(from, {
                        text: `❌ *Gagal membuka View-Once:*\nServer WhatsApp memblokir payload media ini untuk perangkat tertaut (\`unavailable: view_once\`) dan perangkat utama bot sedang tidak mengirimkan salinan ulangnya (pastikan HP utama bot aktif/online dan pesan belum dibuka).`
                    }, { quoted: msg });
                    return;
                }
                await sock.sendMessage(from, {
                    text: `❌ *Format salah!* Hanya mendukung reply untuk pesan gambar, video, audio, dokumen, stiker, atau teks satu kali lihat.`
                }, { quoted: msg });
                return;
            }

            // Jika tipe media adalah pesan teks sekali lihat (.vot / conversation), langsung kirimkan teksnya
            if (mediaType === 'conversation' || mediaType === 'extendedTextMessage') {
                const secretText = (isSelfSource ? stripCommandCaption(mediaObj.text) : mediaObj.text) || '';
                if (!secretText.trim()) {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                    await sock.sendMessage(from, {
                        text: `❌ *Gagal:* Pesan teks satu kali lihat ini kosong.`
                    }, { quoted: msg });
                    return;
                }
                const mentions = mediaObj.contextInfo?.mentionedJid || [];
                const sendOptions = { text: secretText };
                if (mentions.length > 0) sendOptions.mentions = mentions;
                await sock.sendMessage(from, sendOptions, { quoted: msg });
                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
                return;
            }

            // Fallback relayMessage untuk tipe non-standar yang dibungkus viewOnce
            if (isRelayFallback) {
                const inner = JSON.parse(JSON.stringify(realMsg));
                if (inner[mediaType] && typeof inner[mediaType] === 'object') {
                    delete inner[mediaType].viewOnce;
                }
                await sock.relayMessage(from, inner, {});
                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
                return;
            }

            // Validasi apakah pesan memiliki parameter download (url atau directPath)
            if (!mediaObj.directPath && !mediaObj.url) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                const isStrippedByWa = Boolean(
                    cachedMsg?.key?.isViewOnce ||
                    cachedMsg?._rawStanza?.content?.some?.(n => n?.tag === 'unavailable' && n?.attrs?.type === 'view_once')
                );
                await sock.sendMessage(from, {
                    text: isStrippedByWa
                        ? `❌ *Dibatasi Server WhatsApp (\`unavailable: view_once\`):*\nSesi bot saat ini tertaut sebagai *WhatsApp Web (Chrome)*, sehingga server WA otomatis menghapus enkripsi media 1x lihat dari HP resmi sebelum sampai ke bot (dan HP utama menolak kirim ulang via PDO).`
                        : `❌ *Gagal mengunduh:* Kunci dekripsi media satu kali lihat tidak disertakan oleh WhatsApp.`
                }, { quoted: msg });
                return;
            }

            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

            let downloadType = 'image';
            if (mediaType === 'videoMessage' || mediaType === 'ptvMessage') downloadType = 'video';
            if (mediaType === 'audioMessage') downloadType = 'audio';
            if (mediaType === 'documentMessage') downloadType = 'document';
            if (mediaType === 'stickerMessage') downloadType = 'sticker';

            let buffer = null;

            // Metode 1: downloadContentFromMessage (stream langsung dari server MMS WhatsApp)
            if (mediaObj.directPath || mediaObj.url) {
                try {
                    const stream = await downloadContentFromMessage(mediaObj, downloadType);
                    const chunks = [];
                    for await (const chunk of stream) {
                        chunks.push(chunk);
                    }
                    buffer = Buffer.concat(chunks);
                } catch (e) {
                    console.log(`[VIEW] downloadContentFromMessage gagal: ${e.message}`);
                }
            }

            // Metode 2: downloadMediaMessage (fallback menggunakan konteks stanza)
            if (!buffer || buffer.length === 0) {
                try {
                    const downloadMsg = {
                        key: {
                            remoteJid: from,
                            fromMe: Boolean(cachedMsg?.key?.fromMe ?? quotedMsg?.fromMe ?? false),
                            id: stanzaId || msg.key.id,
                            participant: cachedMsg?.key?.participant || quotedMsg?.participant || msg.key.participant
                        },
                        message: realMsg
                    };
                    buffer = await downloadMediaMessage(
                        downloadMsg,
                        'buffer',
                        {},
                        {
                            reuploadRequest: sock.updateMediaMessage
                        }
                    );
                } catch (e) {
                    console.log(`[VIEW] downloadMediaMessage gagal: ${e.message}`);
                }
            }

            if (!buffer || buffer.length === 0) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                await sock.sendMessage(from, {
                    text: `❌ *Gagal mengunduh media dari pesan tersebut (mungkin sudah kedaluwarsa atau sudah dibuka pengirim).*`
                }, { quoted: msg });
                return;
            }

            const cleanedCaption = isSelfSource ? stripCommandCaption(mediaObj.caption) : (typeof mediaObj.caption === 'string' ? mediaObj.caption : '');
            const hasCaption = cleanedCaption.trim().length > 0;
            const mimetype = mediaObj.mimetype || (
                downloadType === 'image' ? 'image/jpeg' :
                downloadType === 'video' ? 'video/mp4' :
                downloadType === 'audio' ? 'audio/ogg; codecs=opus' :
                'application/octet-stream'
            );
            const mentions = mediaObj.contextInfo?.mentionedJid || [];

            if (mediaType === 'imageMessage') {
                const sendOptions = { image: buffer };
                if (hasCaption) {
                    sendOptions.caption = cleanedCaption;
                    if (mentions.length > 0) sendOptions.mentions = mentions;
                }
                await sock.sendMessage(from, sendOptions, { quoted: msg });
            } else if (mediaType === 'videoMessage' || mediaType === 'ptvMessage') {
                const sendOptions = {
                    video: buffer,
                    mimetype: mimetype
                };
                if (mediaType === 'ptvMessage') sendOptions.ptv = true;
                if (hasCaption) {
                    sendOptions.caption = cleanedCaption;
                    if (mentions.length > 0) sendOptions.mentions = mentions;
                }
                await sock.sendMessage(from, sendOptions, { quoted: msg });
            } else if (mediaType === 'audioMessage') {
                const isPtt = Boolean(mediaObj.ptt);
                await sock.sendMessage(from, {
                    audio: buffer,
                    mimetype: mimetype,
                    ptt: isPtt
                }, { quoted: msg });
            } else if (mediaType === 'documentMessage') {
                const sendOptions = {
                    document: buffer,
                    mimetype: mimetype,
                    fileName: mediaObj.fileName || `viewonce-${Date.now()}`
                };
                if (hasCaption) {
                    sendOptions.caption = cleanedCaption;
                    if (mentions.length > 0) sendOptions.mentions = mentions;
                }
                await sock.sendMessage(from, sendOptions, { quoted: msg });
            } else if (mediaType === 'stickerMessage') {
                await sock.sendMessage(from, { sticker: buffer }, { quoted: msg });
            }

            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
        } catch (err) {
            console.error('Error executing view command:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            await sock.sendMessage(from, {
                text: `❌ *Terjadi kesalahan:* ${err.message}`
            }, { quoted: msg });
        }
    }
};

