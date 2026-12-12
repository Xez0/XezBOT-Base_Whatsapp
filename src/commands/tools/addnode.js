/**
 * ↑ (AddNode — Inspect & Extract Transport Nodes / additionalNodes)
 * 
 * Extracts raw and sanitized additionalNodes (biz, bot, meta) from WhatsApp stanzas.
 * Usage: Reply a message → type ↑ or react ⬆️
 */

'use strict';

const { initBaileys } = require('../../lib/baileys');
const fs = require('fs');
const path = require('path');
const crm = require('./crm');
const { 
    findContextInfo, 
    getRealMessage, 
    deepClone, 
    smartUnwrap, 
    cleanPayload, 
    stringifyToJS, 
    sanitizeAdditionalNodes, 
    generateAdditionalNodes 
} = crm;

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
    if (value && typeof value === 'object' && 'low' in value && 'high' in value) {
        return typeof value.toNumber === 'function' ? value.toNumber() : (value.high ? (value.low + value.high * 0x100000000) : value.low);
    }
    return value;
}

module.exports = {
    name: 'addnode',
    aliases: ['↑', 'adn'],
    ownerOnly: false,
    description: 'Compile a replied message into relay code WITH biz additionalNodes (icon i)',
    async execute({ sock, from, msg, text, isOwner, sender }) {
        if (!isOwner) {
            const { isGroupTrustAllowed } = require('../../lib/groupTrust');
            const isTrusted = from && sender && from.endsWith('@g.us') && (isGroupTrustAllowed(from, sender, 'addnode') || isGroupTrustAllowed(from, sender, 'adn') || isGroupTrustAllowed(from, sender, '↑'));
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
            await sock.sendMessage(from, { react: { text: '⌛', key: msg.key } }).catch(() => {});
        }

        const cmdRaw = (text || '').trim().split(/\s+/)[0];
        const isEmoji = cmdRaw.includes('⬆️') || cmdRaw.includes('⬆');
        const arrowCount = (cmdRaw.match(/↑/g) || []).length;

        const contextInfo = findContextInfo(msg.message);
        if (!contextInfo?.stanzaId) {
            if (isEmoji) return;
            if (!isSilent) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            }
            await sock.sendMessage(targetJid, { text: 'Reply pesan lalu ketik ↑ untuk compile dengan additionalNodes' });
            return;
        }

        try {
            let fullMessage = null;
            let rawStanza = null;
            const stanzaId = contextInfo.stanzaId;

            if (global.rawStanzaCache) {
                rawStanza = global.rawStanzaCache.get(stanzaId);
            }

            if (global.messageCache) {
                const cached = await global.getMessageFromCacheAsync(stanzaId);
                if (cached) {
                    if (!rawStanza && cached._rawStanza) {
                        rawStanza = cached._rawStanza;
                    }
                    if (cached.message) {
                        fullMessage = cached.message;
                    }
                }
            }

            if (!fullMessage && contextInfo.quotedMessage) {
                fullMessage = contextInfo.quotedMessage;
            }

            if (!fullMessage) {
                if (!isSilent) {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                }
                await sock.sendMessage(targetJid, { text: 'Gagal membaca pesan. Pesan mungkin sudah expired dari cache.' });
                return;
            }

            let rawNodes = [];
            if (rawStanza && Array.isArray(rawStanza.content)) {
                rawNodes = rawStanza.content.filter(node => 
                    node && typeof node === 'object' && node.tag &&
                    node.tag !== 'enc' && node.tag !== 'plaintext'
                );
            }

            if (rawNodes.length === 0) {
                try {
                    const botId = String(global.botNumber || '1');
                    let filePath = path.join(__dirname, '..', 'data', 'rawstanza', `bot_${botId}`, stanzaId + '.json');
                    if (!fs.existsSync(filePath)) {
                        filePath = path.join(__dirname, '..', 'data', 'rawstanza', stanzaId + '.json');
                    }
                    if (fs.existsSync(filePath)) {
                        const fileData = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                        const restoreNode = (obj) => {
                            if (!obj || typeof obj !== 'object') return obj;
                            if (obj.__buf !== undefined) return `[Buffer: ${obj.__buf.slice(0, 30)}...]`;
                            if (Array.isArray(obj)) return obj.map(restoreNode);
                            const out = {};
                            for (const k of Object.keys(obj)) out[k] = restoreNode(obj[k]);
                            return out;
                        };
                        rawNodes = Array.isArray(fileData) ? fileData.map(restoreNode) : [];
                    }
                } catch (_) {}
            }

            // Sanitasi node untuk memberikan output siap pakai yang aman
            const cleanNodes = sanitizeAdditionalNodes(rawNodes);

            const resultObj = {
                stanzaId,
                rawNodes: rawNodes.length > 0 ? rawNodes : null,
                sanitizedNodes: cleanNodes.length > 0 ? cleanNodes : null
            };

            const fileBody = JSON.stringify(resultObj, replacer, 2);
            const id = stanzaId.toString().slice(-8);

            // Resolusi quoteTarget yang konsisten & tersanitasi (mencegah kebocoran raw via quotedMessage)
            const { sanitizeQuotedMessage } = require('../../lib/antiCrm');
            const safeQuotedMessage = sanitizeQuotedMessage(fullMessage);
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
                document: Buffer.from(fileBody, 'utf8'),
                fileName: 'addnode_' + id + '.json',
                mimetype: 'application/json',
                caption: '↑ Transport AdditionalNodes (JSON)'
            }, { quoted: quoteTarget }).catch(() => {
                return sock.sendMessage(targetJid, {
                    document: Buffer.from(fileBody, 'utf8'),
                    fileName: 'addnode_' + id + '.json',
                    mimetype: 'application/json',
                    caption: '↑ Transport AdditionalNodes (JSON)'
                });
            });

            // 2. Kirim Code Block seperti di .demo6 (AIRich MessageBuilder V4.7 dengan auto edit/unduh)
            try {
                if (arrowCount === 2) {
                    await sock.sendMessage(targetJid, { text: fileBody }, { quoted: quoteTarget });
                } else if (fileBody.length > 10000) {
                    await sock.sendMessage(targetJid, { text: '⚠️ Pesan melebihi batas karakter (JSON lebih dari 10.000 karakter, silakan buka file dokumen di atas).' }, { quoted: quoteTarget });
                } else {
                    const { AIRich } = require('../../lib/MessageBuilder');
                    const rich = new AIRich(sock)
                        .setTitle('AdditionalNodes')
                        .addCode('json', fileBody);

                    await rich.send(targetJid, { quoted: quoteTarget, bypassDownload: true });
                }
            } catch (err) {
                console.error('[ADDNODE] Gagal kirim code block via AIRich, fallback text:', err?.message);
                const fallbackText = `\`\`\`json\n${fileBody.length > 10000 ? fileBody.substring(0, 10000) + '...' : fileBody}\n\`\`\``;
                await sock.sendMessage(targetJid, { text: fallbackText }, { quoted: quoteTarget }).catch(() => {});
            }

            if (!isSilent) {
                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            }
        } catch (e) {
            if (!isSilent) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            }
            await sock.sendMessage(targetJid, { text: 'Gagal compile addnode: ' + (e?.message || e) });
        }
    }
};

