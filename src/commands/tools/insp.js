/**
 * ← (Inspect Message)
 * 
 * Inspects the exact structure of a replied message and outputs it as JSON.
 * Prefix: ← or .insp or react ⬅️
 */

'use strict';

const { initBaileys } = require('../../lib/baileys');
const crm = require('./crm');
const { findContextInfo, getRealMessage } = crm;

// Format buffer for JSON preview (full base64 for secrets/signatures <= 128 bytes, truncated for large media)
function replacer(key, value) {
    if (value && value.type === 'Buffer' && Array.isArray(value.data)) {
        const b = Buffer.from(value.data);
        if (b.length <= 128) {
            return `Buffer.from('${b.toString('base64')}', 'base64')`;
        }
        return `[Buffer: ${b.toString('base64').slice(0, 30)}...]`;
    }
    if (value instanceof Uint8Array) {
        const b = Buffer.from(value);
        if (b.length <= 128) {
            return `Buffer.from('${b.toString('base64')}', 'base64')`;
        }
        return `[Uint8Array: ${b.toString('base64').slice(0, 30)}...]`;
    }
    // Handle Long (int64) objects
    if (value && typeof value === 'object' && 'low' in value && 'high' in value) {
        return typeof value.toNumber === 'function' ? value.toNumber() : (value.high ? (value.low + value.high * 0x100000000) : value.low);
    }
    return value;
}

module.exports = {
    name: 'insp',
    aliases: ['←', 'ins'],
    ownerOnly: false,
    description: 'Inspects the full JSON structure of a replied message.',
    async execute({ sock, from, msg, text, isOwner, sender }) {
        if (!isOwner) {
            const { isGroupTrustAllowed } = require('../../lib/groupTrust');
            const isTrusted = from && sender && from.endsWith('@g.us') && (isGroupTrustAllowed(from, sender, 'insp') || isGroupTrustAllowed(from, sender, 'ins') || isGroupTrustAllowed(from, sender, '←'));
            if (!isTrusted) return;
        }

        const isSilent = !!(msg?._isReactionTrigger || (msg?.key?.remoteJid && msg.key.remoteJid !== from));
        let targetJid = from;

        if (from === '245612486389970@lid') {
            const sender = msg.key.fromMe ? sock.user?.id : (msg.key.participant || from);
            let pChatId = sender.split('@')[0].split(':')[0];
            if (sender.endsWith('@lid')) {
                try {
                    const { getPnForLid } = require('../../lib/lidCache');
                    const mappedPn = getPnForLid(sender);
                    if (mappedPn) pChatId = mappedPn.split('@')[0].split(':')[0];
                } catch (_) {}
            }
            targetJid = pChatId + '@s.whatsapp.net';
        }

        if (!isSilent) {
            await sock.sendMessage(from, { react: { text: '🔍', key: msg.key } }).catch(() => {});
        }

        const cmdRaw = (text || '').trim().split(/\s+/)[0];
        const isEmoji = cmdRaw.includes('⬅️') || cmdRaw.includes('⬅');
        const arrowCount = (cmdRaw.match(/←/g) || []).length;

        const contextInfo = findContextInfo(msg.message);
        if (!contextInfo?.stanzaId) {
            if (isEmoji) return;
            if (!isSilent) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            }
            await sock.sendMessage(targetJid, { text: 'Reply pesan lalu ketik ← untuk melihat struktur pesannya' });
            return;
        }

        try {
            let fullMsgObj = null;
            const stanzaId = contextInfo.stanzaId;

            if (global.messageCache) {
                const cached = await global.getMessageFromCacheAsync(stanzaId);
                if (cached) {
                    fullMsgObj = cached;
                }
            }

            if (!fullMsgObj && contextInfo.quotedMessage) {
                fullMsgObj = { message: contextInfo.quotedMessage };
            }

            if (!fullMsgObj) {
                if (!isSilent) {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                }
                await sock.sendMessage(targetJid, { text: 'Gagal membaca pesan. Pesan mungkin sudah expired dari cache.' });
                return;
            }

            // Attach rawStanza / additionalNodes if available
            if (!fullMsgObj._rawStanza) {
                let rawStanza = global.rawStanzaCache ? global.rawStanzaCache.get(stanzaId) : null;
                if (!rawStanza) {
                    try {
                        const fs = require('fs');
                        const path = require('path');
                        const botId = String(global.botNumber || '1');
                        let filePath = path.join(__dirname, '..', 'data', 'rawstanza', `bot_${botId}`, stanzaId + '.json');
                        if (!fs.existsSync(filePath)) {
                            filePath = path.join(__dirname, '..', 'data', 'rawstanza', stanzaId + '.json');
                        }
                        if (fs.existsSync(filePath)) {
                            const fileData = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                            rawStanza = { tag: 'message', content: fileData };
                        }
                    } catch (_) {}
                }
                if (rawStanza) {
                    fullMsgObj._rawStanza = rawStanza;
                }
            }

            const jsonStr = JSON.stringify(fullMsgObj, replacer, 2);
            
            // Resolusi quoteTarget yang konsisten & tersanitasi (mencegah kebocoran raw via quotedMessage)
            const { sanitizeQuotedMessage } = require('../../lib/antiCrm');
            const safeQuotedMessage = sanitizeQuotedMessage(fullMsgObj?.message || fullMsgObj);
            const quoteTarget = (msg?._isReactionTrigger || (msg?.key?.remoteJid && msg.key.remoteJid !== targetJid))
                ? {
                    key: {
                        remoteJid: contextInfo?.remoteJid || (msg?.key?.remoteJid) || targetJid,
                        id: stanzaId,
                        participant: contextInfo?.participant || (msg?.key?.participant) || undefined,
                        fromMe: contextInfo?.participant ? (contextInfo.participant === sock.user?.id) : false
                    },
                    message: safeQuotedMessage
                }
                : msg;

            // 1. Kirim sebagai file document
            await sock.sendMessage(targetJid, {
                document: Buffer.from(jsonStr, 'utf8'),
                fileName: 'inspect_' + stanzaId.slice(-8) + '.json',
                mimetype: 'application/json',
                caption: '🔍 Struktur Pesan (JSON)'
            }, { quoted: quoteTarget }).catch(() => {
                return sock.sendMessage(targetJid, {
                    document: Buffer.from(jsonStr, 'utf8'),
                    fileName: 'inspect_' + stanzaId.slice(-8) + '.json',
                    mimetype: 'application/json',
                    caption: '🔍 Struktur Pesan (JSON)'
                });
            });

            // 2. Kirim Code Block seperti di .demo6 (AIRich MessageBuilder V4.7 dengan auto edit/unduh)
            try {
                if (arrowCount === 2) {
                    await sock.sendMessage(targetJid, { text: jsonStr }, { quoted: quoteTarget });
                } else if (jsonStr.length > 10000) {
                    await sock.sendMessage(targetJid, { text: '⚠️ Pesan melebihi batas karakter (JSON lebih dari 10.000 karakter, silakan buka file dokumen di atas).' }, { quoted: quoteTarget });
                } else {
                    const { AIRich } = require('../../lib/MessageBuilder');
                    const rich = new AIRich(sock)
                        .setTitle('Inspect')
                        .addCode('json', jsonStr);

                    await rich.send(targetJid, { quoted: quoteTarget, bypassDownload: true });
                }
            } catch (err) {
                console.error('[INSP] Gagal kirim code block via AIRich, fallback text:', err?.message);
                const fallbackText = `\`\`\`json\n${jsonStr.length > 10000 ? jsonStr.substring(0, 10000) + '...' : jsonStr}\n\`\`\``;
                await sock.sendMessage(targetJid, { text: fallbackText }, { quoted: quoteTarget }).catch(() => {});
            }

            if (!isSilent) {
                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            }
        } catch (e) {
            if (!isSilent) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            }
            await sock.sendMessage(targetJid, { text: 'Gagal inspect: ' + (e?.message || e) });
        }
    }
};

