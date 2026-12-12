/**
 * eval2.js - Enhanced Eval command with gifted-baileys-style WAProto patching
 * Prefix: =>
 * 
 * This eval provides additional scope variables and WAProto patches
 * that mirror the gifted-baileys bot ecosystem (like bot ali),
 * enabling group status posting and advanced protobuf manipulation
 * directly from eval commands.
 */
const util = require('util');
const fs = require('fs');
const path = require('path');
const { wrapAsync } = require('./eval');

function safeInspect(val, isRaw) {
    if (val === global || val === process || val === globalThis) {
        return '[Global/Process Object]';
    }
    if (val && typeof val === 'object') {
        if (val.ws || val.ev || val.logger || (val.constructor && val.constructor.name === 'Socket')) {
            return `[Baileys Socket Connection: ${val.user?.id || 'unknown'}]`;
        }
        if (val === require.cache) {
            return '[Require Cache]';
        }
    }
    try {
        return util.inspect(val, { depth: isRaw ? 3 : 2, showHidden: false });
    } catch (e) {
        return `[Inspection Error: ${e.message}]`;
    }
}

/**
 * Apply WAProto patches for group status posting.
 * 
 * IMPORTANT: Stock @whiskeysockets/baileys already natively encodes:
 *   - statusAttributions (field 65 / tag 522) in ContextInfo.encode
 *   - isGroupStatus (field 66 / tag 528) in ContextInfo.encode
 *   - statusAudienceMetadata (field 69 / tag 554) in ContextInfo.encode
 * 
 * We ONLY need to patch StatusAudienceMetadata.encode to add:
 *   - customName (field 2 / tag 18)
 *   - customEmoji (field 3 / tag 26)
 * These fields are NOT in stock baileys' StatusAudienceMetadata encoder.
 */
function applyWAProtoPatch(baileys) {
    const WAProto = baileys.proto || baileys.WAProto;
    if (!WAProto || !WAProto.ContextInfo) return WAProto;

    // Only patch StatusAudienceMetadata.encode for customName/customEmoji
    if (WAProto.ContextInfo.StatusAudienceMetadata) {
        if (!WAProto.ContextInfo.StatusAudienceMetadata.encode.isPatched) {
            const originalEncode = WAProto.ContextInfo.StatusAudienceMetadata.encode;
            WAProto.ContextInfo.StatusAudienceMetadata.encode = function (m, w) {
                w = originalEncode(m, w);
                if (m.customName) w.uint32(18).string(m.customName);
                if (m.customEmoji) w.uint32(26).string(m.customEmoji);
                return w;
            };
            WAProto.ContextInfo.StatusAudienceMetadata.encode.isPatched = true;
        }
    }

    return WAProto;
}

module.exports = {
    name: 'eval2',
    description: 'Enhanced eval with gifted-baileys-style WAProto patching (Owner Only, prefix: =>)',
    ownerOnly: true,
    async execute(_ctx) {
        const { sock, from, msg, text: _rawText, isOwner, sender } = _ctx;
        
        // ── Full eval access for Owner and ALL members of the trusted groups only ──
        const TRUSTED_EVAL_GROUPS = ['120363425876273923@g.us', '120363426267721363@g.us'];
        const isTrustedGroup = TRUSTED_EVAL_GROUPS.includes(from);

        if (!isOwner && !isTrustedGroup) return;

        // Extract code — strip the '=>' prefix
        let _evalCode = _rawText || '';
        if (_evalCode.startsWith('=>')) {
            _evalCode = _evalCode.slice(2).trim();
        } else {
            // Fallback: triggered via prefix command like ".eval2 code"
            const prefix = _ctx.usedPrefix || '';
            const cmdName = _evalCode.slice(prefix.length).trim().split(/\s+/)[0];
            _evalCode = _evalCode.slice(prefix.length + cmdName.length).trim();
        }

        if (!_evalCode) return;

        console.log(`[EVAL2] Code content to run: "${_evalCode.substring(0, 100)}${_evalCode.length > 100 ? '...' : ''}"`)

        // Apply WAProto patch before execution
        const baileys = require('@whiskeysockets/baileys');
        const WAProto = applyWAProtoPatch(baileys);
        const { generateWAMessageContent, generateMessageID } = baileys;

        // Capture console logs during execution
        let logs = [];
        const customConsole = {
            log: (...args) => {
                logs.push(args.map(arg => typeof arg === 'string' ? arg : safeInspect(arg, false)).join(' '));
            },
            error: (...args) => {
                logs.push('[ERROR] ' + args.map(arg => typeof arg === 'string' ? arg : safeInspect(arg, false)).join(' '));
            },
            info: (...args) => {
                logs.push('[INFO] ' + args.map(arg => typeof arg === 'string' ? arg : safeInspect(arg, false)).join(' '));
            },
            warn: (...args) => {
                logs.push('[WARN] ' + args.map(arg => typeof arg === 'string' ? arg : safeInspect(arg, false)).join(' '));
            }
        };

        // Define upswgc helper function for eval scope
        const upswgc = async (targetJid, media, caption = '', opts = {}) => {
            const { groupStatusV2 } = await import('castleys-community');

            const audience = opts.audience || {
                type: 'custom',
                name: opts.customName || opts.listName || 'Geng',
                emoji: opts.customEmoji || opts.listEmoji || '🔥'
            };

            const statusOpts = {
                audience: {
                    type: audience.type === 'close_friends' || audience.type === 1 ? 'close_friends' : 'custom',
                    name: audience.name || opts.customName || opts.listName || 'Geng',
                    emoji: audience.emoji || opts.customEmoji || opts.listEmoji || '🔥'
                }
            };

            let msgKey = 'extendedTextMessage';

            if (Buffer.isBuffer(media) || media instanceof Uint8Array) {
                const buf = Buffer.from(media);
                const bufStartsWith = (b, magic) => {
                    const m = Buffer.from(magic);
                    return b.length >= m.length && b.slice(0, m.length).equals(m);
                };
                let type = 'img';
                if (bufStartsWith(buf, [0xFF, 0xD8, 0xFF]) || bufStartsWith(buf, [0x89, 0x50, 0x4E, 0x47])) {
                    type = 'img';
                } else if (buf.includes(Buffer.from('ftypmp42')) || buf.includes(Buffer.from('ftypisom')) || bufStartsWith(buf, [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]) || bufStartsWith(buf, [0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70])) {
                    type = 'vid';
                } else if (bufStartsWith(buf, [0x4F, 0x67, 0x67, 0x53]) || bufStartsWith(buf, [0x49, 0x44, 0x33]) || bufStartsWith(buf, [0xFF, 0xFB])) {
                    type = 'vn';
                }

                if (type === 'img') {
                    statusOpts.image = buf;
                    statusOpts.caption = caption;
                    msgKey = 'imageMessage';
                } else if (type === 'vid') {
                    statusOpts.video = buf;
                    statusOpts.caption = caption;
                    msgKey = 'videoMessage';
                } else if (type === 'vn') {
                    statusOpts.audio = buf;
                    statusOpts.ptt = true;
                    msgKey = 'audioMessage';
                }
            } else if (typeof media === 'string' && (media.startsWith('http://') || media.startsWith('https://'))) {
                const axios = require('axios');
                const res = await axios.get(media, { responseType: 'arraybuffer' });
                const buf = Buffer.from(res.data);
                return upswgc(targetJid, buf, caption, opts);
            } else {
                statusOpts.text = String(media || caption || '');
                if (opts.backgroundColor || opts.bg) statusOpts.background = opts.backgroundColor || opts.bg;
                if (opts.color) statusOpts.color = opts.color;
                if (opts.font) statusOpts.font = opts.font;
            }

            const payload = await groupStatusV2(sock, targetJid, statusOpts);
            return { status: true, type: msgKey, messageId: payload.key.id };
        };

        // Populate msg.quoted / msg.q first (unwrapping ephemeralMessage / viewOnceMessage)
        if (msg) {
            msg.chat = from;
            msg.sender = sender;

            if (!msg.quoted && msg.message) {
                const findCtx = (obj) => {
                    if (!obj || typeof obj !== 'object') return null;
                    if (obj.contextInfo && obj.contextInfo.quotedMessage) return obj.contextInfo;
                    for (const k of Object.keys(obj)) {
                        const found = findCtx(obj[k]);
                        if (found) return found;
                    }
                    return null;
                };
                const ctx = findCtx(msg.message);
                if (ctx && ctx.quotedMessage) {
                    const qKey = {
                        remoteJid: from,
                        fromMe: ctx.participant === (sock.user?.id?.split(':')[0] + '@s.whatsapp.net'),
                        id: ctx.stanzaId,
                        participant: ctx.participant
                    };
                    const qType = Object.keys(ctx.quotedMessage)[0];
                    msg.quoted = {
                        key: qKey,
                        message: ctx.quotedMessage,
                        mtype: qType,
                        msg: ctx.quotedMessage[qType],
                        sender: ctx.participant,
                        text: ctx.quotedMessage.conversation || ctx.quotedMessage[qType]?.text || ctx.quotedMessage[qType]?.caption || '',
                        fakeObj: { key: qKey, message: ctx.quotedMessage }
                    };
                    msg.q = msg.quoted;
                }
            }
        }

        // Extract thumBuff from quoted message if available
        let thumBuff = null;
        if (msg && msg.quoted) {
            let quotedMessage = msg.quoted.message || msg.quoted;
            while (quotedMessage && (
                quotedMessage.viewOnceMessage || 
                quotedMessage.viewOnceMessageV2 || 
                quotedMessage.ephemeralMessage || 
                quotedMessage.documentWithCaptionMessage || 
                quotedMessage.viewOnceMessageV2Extension ||
                quotedMessage.groupStatusMessageV2 ||
                quotedMessage.message
            )) {
                if (quotedMessage.viewOnceMessage) quotedMessage = quotedMessage.viewOnceMessage.message;
                else if (quotedMessage.viewOnceMessageV2) quotedMessage = quotedMessage.viewOnceMessageV2.message;
                else if (quotedMessage.ephemeralMessage) quotedMessage = quotedMessage.ephemeralMessage.message;
                else if (quotedMessage.documentWithCaptionMessage) quotedMessage = quotedMessage.documentWithCaptionMessage.message;
                else if (quotedMessage.viewOnceMessageV2Extension) quotedMessage = quotedMessage.viewOnceMessageV2Extension.message;
                else if (quotedMessage.groupStatusMessageV2) quotedMessage = quotedMessage.groupStatusMessageV2.message;
                else if (quotedMessage.message) quotedMessage = quotedMessage.message;
            }
            const mkey = Object.keys(quotedMessage || {}).find(k => quotedMessage[k] && typeof quotedMessage[k] === 'object');
            if (mkey && quotedMessage[mkey] && quotedMessage[mkey].jpegThumbnail) {
                const thumb = quotedMessage[mkey].jpegThumbnail;
                if (Buffer.isBuffer(thumb)) {
                    thumBuff = thumb;
                } else if (typeof thumb === 'string') {
                    thumBuff = Buffer.from(thumb, 'base64');
                } else if (thumb && thumb.type === 'Buffer' && Array.isArray(thumb.data)) {
                    thumBuff = Buffer.from(thumb.data);
                }
            }
        }
        const thum = thumBuff; // Alias
        const th = thumBuff; // Shorthand
        const client = Object.create(sock);
        client.relayMessage = async function (jid, content, options = {}) {
            const antiCrm = require('../../lib/antiCrm');
            const cleanupScope = antiCrm.beginCommandScope(jid);
            try {
                try {
                    const aiRichGuard = require('../../lib/aiRichGuard');
                    aiRichGuard.normalize(content);
                    if (aiRichGuard.shouldRelayPlain(content) && !Array.isArray(options.additionalNodes)) {
                        options = { ...options, additionalNodes: [] };
                    }
                } catch (_) {}
                return await sock.relayMessage(jid, content, options);
            } finally {
                cleanupScope();
            }
        };
        client.sendMessage = async function (jid, content, options = {}) {
            const antiCrm = require('../../lib/antiCrm');
            const cleanupScope = antiCrm.beginCommandScope(jid);
            try {
                return await sock.sendMessage(jid, content, options);
            } finally {
                cleanupScope();
            }
        };
        const conn = client;
        const jid = from;
        const nath = client;
        const xez = client;
        const m = msg;
        const mek = msg;
        const chat = from;
        const print = customConsole.log;
        const axios = require('axios');

        let result;
        const EVAL_TIMEOUT = 120000; // 2 minutes max
        let timeoutId = null;
        try {
            // Shadow global console with customConsole inside execute scope
            const console = customConsole;
            
            let evaled;
            const wrappedCode = wrapAsync(_evalCode);
            const timeoutPromise = new Promise((_, reject) => {
                timeoutId = setTimeout(() => reject(new Error('⏱️ Eval timed out after 2 minutes')), EVAL_TIMEOUT);
                if (timeoutId && typeof timeoutId.unref === 'function') timeoutId.unref();
            });
            evaled = await Promise.race([
                eval(`(async () => {
                    ${wrappedCode}
                })()`),
                timeoutPromise
            ]);
            
            if (typeof evaled !== 'string') {
                evaled = safeInspect(evaled, false);
            }

            if (logs.length > 0) {
                result = `${logs.join('\n')}\n\n${evaled}`;
            } else {
                result = evaled;
            }
        } catch (err) {
            if (logs.length > 0) {
                result = `${logs.join('\n')}\n\n❌ Error: ${err.stack || err.message || err}`;
            } else {
                result = `❌ Error: ${err.stack || err.message || err}`;
            }
        } finally {
            if (timeoutId) clearTimeout(timeoutId);
        }

        // Safely limit text response length
        result = String(result ?? '');
        if (/^\s*([>=$→↑←➡️➡⬆️⬆⬅️⬅.!/]|-->|->|=>|wow\b)/i.test(result)) {
            result = '\u200B' + result;
        }
        if (result.length > 4000) {
            result = result.substring(0, 4000) + '\n\n... (output terlalu panjang, dipotong)';
        }

        await sock.sendMessage(from, { text: result }, { quoted: msg });
    }
};

