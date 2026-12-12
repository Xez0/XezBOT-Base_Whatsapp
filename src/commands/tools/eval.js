const util = require('util');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function canCompileAsync(body) {
    try {
        new vm.Script(`(async () => {\n${body}\n})()`);
        return true;
    } catch (_) {
        return false;
    }
}

function wrapAsync(code) {
    const trimmed = (code || '').trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('return ') || trimmed.startsWith('return(')) {
        return code;
    }

    let cleanCode = trimmed;
    while (/;\s*(\/\/[^\n]*)?$/.test(cleanCode)) {
        cleanCode = cleanCode.replace(/;\s*(\/\/[^\n]*)?$/, '').trim();
    }

    // 1. Jika seluruh kode valid sebagai satu ekspresi (termasuk multi-baris atau berakhiran komentar //),
    // bungkus dengan newline sebelum ')' agar komentar '//' di akhir tidak menelan tanda kurung tutup.
    const singleExprCandidate = `return (\n${cleanCode}\n);`;
    if (canCompileAsync(singleExprCandidate)) {
        return singleExprCandidate;
    }

    // 2. Jika multi-statement di satu baris (dipisahkan ';'), coba return ekspresi paling akhir
    const lastSemiIdx = cleanCode.lastIndexOf(';');
    if (lastSemiIdx !== -1) {
        const beforeSemi = cleanCode.slice(0, lastSemiIdx).trim();
        const afterSemi = cleanCode.slice(lastSemiIdx + 1).trim();
        if (beforeSemi && afterSemi && !afterSemi.startsWith('return ')) {
            const semiCandidate = `${beforeSemi};\nreturn (\n${afterSemi}\n);`;
            if (canCompileAsync(semiCandidate)) {
                return semiCandidate;
            }
        }
    }

    // 3. Jika multi-baris (mis. baris awal const/let/await lalu baris terakhir ekspresi), coba return baris terakhir
    const lines = cleanCode.split('\n');
    if (lines.length > 1) {
        let lastIdx = lines.length - 1;
        while (lastIdx >= 0 && (!lines[lastIdx].trim() || lines[lastIdx].trim().startsWith('//'))) {
            lastIdx--;
        }
        if (lastIdx > 0) {
            const prefixLines = lines.slice(0, lastIdx).join('\n');
            let lastLine = lines[lastIdx].trim();
            while (lastLine.endsWith(';')) {
                lastLine = lastLine.slice(0, -1).trim();
            }
            if (lastLine && !lastLine.startsWith('return ')) {
                const multiLineCandidate = `${prefixLines}\nreturn (\n${lastLine}\n);`;
                if (canCompileAsync(multiLineCandidate)) {
                    return multiLineCandidate;
                }
            }
        }
    }

    return code;
}

function getRealMessage(message) {
    if (!message) return null;
    if (message.ephemeralMessage) return getRealMessage(message.ephemeralMessage.message);
    if (message.viewOnceMessage) return getRealMessage(message.viewOnceMessage.message);
    if (message.viewOnceMessageV2) return getRealMessage(message.viewOnceMessageV2.message);
    if (message.viewOnceMessageV2Extension) return getRealMessage(message.viewOnceMessageV2Extension.message);
    if (message.documentWithCaptionMessage) return getRealMessage(message.documentWithCaptionMessage.message);
    if (message.groupStatusMessageV2) return getRealMessage(message.groupStatusMessageV2.message);
    return message;
}

function findContextInfo(obj) {
    if (!obj || typeof obj !== 'object') return null;
    if (obj.contextInfo) return obj.contextInfo;
    for (const key in obj) {
        if (Object.prototype.hasOwnProperty.call(obj, key)) {
            const found = findContextInfo(obj[key]);
            if (found) return found;
        }
    }
    return null;
}

function reconstructWebMessageInfo(sock, from, contextInfo, msg) {
    if (!contextInfo) return null;
    const quotedMsg = contextInfo.quotedMessage;
    if (!quotedMsg) return null;

    const botJid = sock.user.id ? sock.user.id.split(':')[0] + '@s.whatsapp.net' : '';
    const senderJid = contextInfo.participant ? contextInfo.participant.split(':')[0] + '@s.whatsapp.net' : '';
    const fromMe = botJid && senderJid ? botJid === senderJid : false;

    const pushName = global.pushNameCache?.get(senderJid) || global.pushNameCache?.get(contextInfo.participant) || (fromMe ? (sock.user.name || 'Bot') : (contextInfo.participant === msg.key.participant ? msg.pushName : 'User'));
    const messageId = contextInfo.stanzaId || '';
    const isGroup = from.endsWith('@g.us');
    const isBroadcast = from.endsWith('@broadcast');
    
    // Estimate message timestamp
    const msgTimestamp = msg.messageTimestamp ? Number(msg.messageTimestamp) - 5 : Math.floor(Date.now() / 1000) - 10;

    // Detect if there are urls
    let textVal = '';
    const realQuoted = getRealMessage(quotedMsg);
    const unwrappedType = realQuoted ? Object.keys(realQuoted)[0] : '';
    const content = realQuoted && unwrappedType ? realQuoted[unwrappedType] : null;
    if (typeof content === 'string') {
        textVal = content;
    } else if (content && typeof content === 'object') {
        textVal = content.text || content.caption || content.conversation || content.matchedText || '';
    }
    const hasUrls = /https?:\/\/[^\s]+/i.test(textVal);

    // Build the super detailed, complete WebMessageInfo object mapping all known/standard properties
    return {
        key: {
            remoteJid: from,
            fromMe: fromMe,
            id: messageId,
            ...((isGroup || isBroadcast) && contextInfo.participant ? { participant: contextInfo.participant } : {})
        },
        message: quotedMsg,
        messageTimestamp: msgTimestamp,
        status: 4, // READ
        participant: (isGroup || isBroadcast) ? (contextInfo.participant || undefined) : undefined,
        messageC2STimestamp: msgTimestamp,
        ignore: false,
        starred: false,
        broadcast: isBroadcast,
        pushName: pushName,
        mediaCiphertextSha256: (content && content.mediaKeyTimestamp) ? new Uint8Array() : undefined, // Placeholder if media
        multicast: false,
        urlText: hasUrls,
        urlNumber: false,
        messageStubType: undefined,
        clearMedia: false,
        messageStubParameters: [],
        duration: (content && typeof content.seconds === 'number') ? content.seconds : undefined,
        labels: [],
        paymentInfo: undefined,
        finalLiveLocation: undefined,
        quotedPaymentInfo: undefined,
        ephemeralStartTimestamp: undefined,
        ephemeralDuration: contextInfo.ephemeralExpiration || undefined,
        ephemeralOffToOn: false,
        ephemeralOutOfSync: false,
        bizPrivacyStatus: undefined,
        verifiedBizName: undefined,
        mediaData: undefined,
        photoChange: undefined,
        userReceipt: [],
        reactions: [],
        quotedStickerData: undefined,
        futureproofData: undefined,
        statusPsa: undefined,
        pollUpdates: [],
        pollAdditionalMetadata: undefined,
        agentId: undefined,
        statusAlreadyViewed: false,
        messageSecret: undefined,
        keepInChat: undefined,
        originalSelfAuthorUserJidString: undefined,
        revokeMessageTimestamp: undefined,
        pinInChat: undefined,
        premiumMessageInfo: undefined,
        is1PBizBotMessage: false,
        isGroupHistoryMessage: false,
        botMessageInvokerJid: undefined,
        commentMetadata: undefined,
        eventResponses: [],
        reportingTokenInfo: undefined,
        newsletterServerId: undefined,
        eventAdditionalMetadata: undefined,
        isMentionedInStatus: false,
        statusMentions: contextInfo.mentionedJid || [],
        targetMessageId: undefined,
        messageAddOns: [],
        statusMentionMessageInfo: undefined,
        isSupportAiMessage: false,
        statusMentionSources: [],
        supportAiCitations: [],
        botTargetId: undefined,
        groupHistoryIndividualMessageInfo: undefined,
        groupHistoryBundleInfo: undefined,
        interactiveMessageAdditionalMetadata: undefined,
        quarantinedMessage: undefined
    };
}

function truncateLargeData(obj, seen = new WeakSet()) {
    if (obj === null || typeof obj !== 'object') return obj;
    if (seen.has(obj)) return '[Circular Reference]';
    seen.add(obj);

    if (Buffer.isBuffer(obj) || obj instanceof Uint8Array || (obj.type === 'Buffer' && Array.isArray(obj.data))) {
        const len = obj.length || obj.data?.length || 0;
        if (len > 100) {
            return `[Buffer - ${len} bytes (Terlalu panjang, disembunyikan)]`;
        }
        return obj;
    }

    if (Array.isArray(obj)) {
        return obj.map(item => truncateLargeData(item, seen));
    }
    const newObj = {};
    for (const key in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;
        let value = obj[key];
        
        if (typeof value === 'string' && value.length > 200 && key.toLowerCase().includes('thumbnail')) {
            newObj[key] = value.substring(0, 50) + '... [String Terlalu Panjang, disembunyikan]';
        } else if (typeof value === 'object' && value !== null) {
            newObj[key] = truncateLargeData(value, seen);
        } else {
            newObj[key] = value;
        }
    }
    return newObj;
}

function generateForensics(msgObj) {
    if (!msgObj) return null;
    const analysis = {};
    const message = msgObj.message || {};
    
    let realMessage = message;
    let wrapperTypes = [];
    while (realMessage?.viewOnceMessage || realMessage?.viewOnceMessageV2 || realMessage?.ephemeralMessage || realMessage?.documentWithCaptionMessage) {
        if (realMessage.viewOnceMessage) { wrapperTypes.push('ViewOnce (V1)'); realMessage = realMessage.viewOnceMessage.message; }
        else if (realMessage.viewOnceMessageV2) { wrapperTypes.push('ViewOnce (V2)'); realMessage = realMessage.viewOnceMessageV2.message; }
        else if (realMessage.ephemeralMessage) { wrapperTypes.push('Ephemeral/Disappearing'); realMessage = realMessage.ephemeralMessage.message; }
        else if (realMessage.documentWithCaptionMessage) { wrapperTypes.push('DocumentWithCaption'); realMessage = realMessage.documentWithCaptionMessage.message; }
    }
    
    if (wrapperTypes.length > 0) {
        analysis.MessageWrappers = wrapperTypes.join(' -> ');
    }
    
    const msgType = Object.keys(realMessage || {})[0];
    analysis.RealMessageType = msgType || 'Unknown';
    if (!msgType) return analysis;
    
    const payload = realMessage[msgType];
    
    // 1. VCard Parsing
    if (msgType === 'contactMessage' && payload.vcard) {
        analysis.VCardExtracted = {};
        const lines = payload.vcard.split('\n');
        for (const line of lines) {
            if (line.startsWith('FN:')) analysis.VCardExtracted.FullName = line.substring(3).trim();
            if (line.startsWith('ORG:')) analysis.VCardExtracted.Organization = line.substring(4).trim();
            if (line.startsWith('TEL;')) {
                const match = line.match(/waid=([^:]+):(.*)$/);
                if (match) {
                    analysis.VCardExtracted.WhatsAppID = match[1];
                    analysis.VCardExtracted.PhoneNumber = match[2];
                }
            }
        }
    }
    
    // 2. Location
    if (msgType === 'locationMessage' || msgType === 'liveLocationMessage') {
        if (payload.degreesLatitude && payload.degreesLongitude) {
            analysis.GoogleMapsLink = `https://maps.google.com/?q=${payload.degreesLatitude},${payload.degreesLongitude}`;
        }
    }

    // 3. Media Metadata (Calculated sizes and dimensions)
    if (['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'].includes(msgType)) {
        analysis.MediaInfo = {};
        if (payload.mimetype) analysis.MediaInfo.MimeType = payload.mimetype;
        if (payload.fileLength) {
            const bytes = Number(payload.fileLength);
            const mb = (bytes / (1024 * 1024)).toFixed(2);
            const kb = (bytes / 1024).toFixed(2);
            analysis.MediaInfo.Size = bytes > 1024 * 1024 ? `${mb} MB` : `${kb} KB`;
        }
        if (payload.seconds) analysis.MediaInfo.Duration = `${payload.seconds} detik`;
        if (payload.width && payload.height) analysis.MediaInfo.Dimensions = `${payload.width} x ${payload.height} px`;
        if (payload.pageCount) analysis.MediaInfo.Pages = payload.pageCount;
        if (payload.isAnimated) analysis.MediaInfo.IsAnimated = true;
    }

    // 4. Poll Creation
    if (['pollCreationMessage', 'pollCreationMessageV2', 'pollCreationMessageV3'].includes(msgType)) {
        analysis.PollDetails = {
            Title: payload.name,
            MaxSelections: payload.selectableOptionsCount,
            Options: payload.options ? payload.options.map(opt => opt.optionName) : []
        };
    }

    // 5. Group Invites
    if (msgType === 'groupInviteMessage') {
        analysis.GroupInvite = {
            GroupName: payload.groupName,
            InviteCode: payload.inviteCode,
            DirectLink: `https://chat.whatsapp.com/${payload.inviteCode}`
        };
    }

    // 6. Reactions
    if (msgType === 'reactionMessage') {
        analysis.ReactionAction = `Merespons dengan: ${payload.text || '(Dihapus)'}`;
        if (payload.key?.id) analysis.ReactionTargetID = payload.key.id;
    }

    // 7. Protocol Message (Revoke, Edit, Sync)
    if (msgType === 'protocolMessage') {
        const pType = payload.type;
        const types = {
            0: 'REVOKE (Tarik Pesan/Delete for Everyone)',
            1: 'EPHEMERAL_SETTING (Ubah timer disappearing message)',
            14: 'MESSAGE_EDIT (Mengedit Pesan)'
        };
        analysis.ProtocolAction = types[pType] || `Tipe Protokol ${pType}`;
        if (payload.key?.id) analysis.ProtocolTargetID = payload.key.id;
    }
    
    // 8. Context Tracking (Forwarding, LID, Mentions)
    const context = payload.contextInfo;
    if (context) {
        if (context.isForwarded) {
            analysis.ForwardStatus = `Diteruskan (Skor: ${context.forwardingScore || 1})`;
        }
        if (context.participant && context.participant.includes('@lid')) {
            analysis.SenderIdentity = `Menggunakan LID (Lightweight ID): ${context.participant}`;
        }
        if (context.mentionedJid && context.mentionedJid.some(j => j.includes('@lid'))) {
            analysis.LIDMentions = context.mentionedJid.filter(j => j.includes('@lid'));
        }
    }
    return analysis;
}

function parseNestedJSON(obj, seen = new WeakSet()) {
    if (!obj || typeof obj !== 'object') return obj;
    if (seen.has(obj)) return '[Circular Reference]';
    seen.add(obj);

    if (Array.isArray(obj)) {
        return obj.map(item => parseNestedJSON(item, seen));
    }
    const newObj = {};
    for (const key in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;
        let value = obj[key];
        
        // Recursively parse stringified JSONs (e.g. buttonParamsJson)
        if (typeof value === 'string' && (value.trim().startsWith('{') || value.trim().startsWith('['))) {
            try {
                const parsed = JSON.parse(value);
                value = parsed;
            } catch (e) {
                // Ignore parsing error, keep as string
            }
        }
        
        if (value && typeof value === 'object') {
            newObj[key] = parseNestedJSON(value, seen);
        } else {
            newObj[key] = value;
        }
    }
    return newObj;
}

function safeJsonStringify(obj, space = 2) {
    const seen = new WeakSet();
    return JSON.stringify(obj, (key, value) => {
        if (typeof value === 'object' && value !== null) {
            if (seen.has(value)) {
                return '[Circular Reference]';
            }
            seen.add(value);
        }
        if (typeof value === 'bigint') {
            return value.toString();
        }
        if (value && value.type === 'Buffer' && Array.isArray(value.data)) {
            const buf = Buffer.from(value.data);
            return `Buffer(base64:${buf.toString('base64')}, hex:${buf.toString('hex')}, len:${buf.length})`;
        }
        if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
            const buf = Buffer.from(value);
            return `Buffer(base64:${buf.toString('base64')}, hex:${buf.toString('hex')}, len:${buf.length})`;
        }
        return value;
    }, space);
}

function safeInspect(val, isRaw) {
    if (val === global || val === process || val === globalThis) {
        return '[Global/Process Object]';
    }
    if (val && typeof val === 'object') {
        // Detect Baileys socket connection
        if (val.ws || val.ev || val.logger || (val.constructor && val.constructor.name === 'Socket')) {
            return `[Baileys Socket Connection: ${val.user?.id || 'unknown'}]`;
        }
        if (val === require.cache) {
            return '[Require Cache]';
        }
        if (isRaw) {
            try {
                return safeJsonStringify(val, 2);
            } catch (e) {
                // fall through to util.inspect if json stringify fails
            }
        }
    }
    try {
        return util.inspect(val, { depth: isRaw ? null : 2, showHidden: false });
    } catch (e) {
        return `[Inspection Error: ${e.message}]`;
    }
}

module.exports = {
    name: 'eval',
    description: 'Evaluate JavaScript code (Owner Only)',
    ownerOnly: true,
    wrapAsync,
    async execute(_ctx) {
        const { sock, from, msg, text: _rawText, isOwner, sender } = _ctx;
        
        if (!isOwner) return;

        // Extract code to evaluate and determine if raw mode is requested
        let _evalCode = _rawText || '';
        let isRaw = _evalCode.startsWith('-->');
        if (isRaw) {
            _evalCode = _evalCode.slice(3).trim();
        } else if (_evalCode.startsWith('>')) {
            _evalCode = _evalCode.slice(1).trim();
        } else {
            // Case where it was triggered via prefix command, e.g., ".eval 2+2"
            const prefix = _ctx.usedPrefix || '';
            const cmdName = _evalCode.slice(prefix.length).trim().split(/\s+/)[0] || '';
            _evalCode = _evalCode.slice(prefix.length + cmdName.length).trim();
            isRaw = cmdName.includes('-->') || cmdName.includes('raw-eval');
        }

        // Helper untuk mempermudah akses pesan yang di-reply (quoted message), termasuk di grup ephemeral
        const getQuotedContext = () => {
            const realM = getRealMessage(msg?.message) || msg?.message;
            return realM?.extendedTextMessage?.contextInfo ||
                   realM?.imageMessage?.contextInfo ||
                   realM?.videoMessage?.contextInfo ||
                   realM?.documentMessage?.contextInfo ||
                   realM?.audioMessage?.contextInfo ||
                   realM?.stickerMessage?.contextInfo ||
                   findContextInfo(msg?.message);
        };

        const getQuoted = () => {
            const ctx = getQuotedContext();
            if (!ctx) return null;
            if (ctx.stanzaId && global.messageCache) {
                const cached = global.messageCache.get(ctx.stanzaId);
                if (cached?.message) return cached.message;
            }
            return ctx.quotedMessage || null;
        };

        // Inisialisasi msg.quoted & msg.q LEBIH DULU sebelum ekstraksi thumBuff & forensic inspect
        if (msg) {
            msg.chat = from;
            msg.sender = sender;
            const quotedMsg = getQuoted();
            const qCtx = getQuotedContext();
            if (quotedMsg) {
                const realQ = getRealMessage(quotedMsg) || quotedMsg;
                const qType = Object.keys(realQ).find(k => k !== 'messageContextInfo' && typeof realQ[k] === 'object') || Object.keys(quotedMsg)[0];
                msg.quoted = quotedMsg;
                msg.q = quotedMsg;
                Object.defineProperty(msg.quoted, 'fullMessage', { value: quotedMsg, enumerable: false, configurable: true, writable: true });
                if (qType) {
                    Object.defineProperty(msg.quoted, 'mtype', { value: qType, enumerable: false, configurable: true, writable: true });
                    Object.defineProperty(msg.quoted, 'msg', { value: realQ[qType], enumerable: false, configurable: true, writable: true });
                    Object.defineProperty(msg.quoted, 'text', { value: realQ.conversation || realQ[qType]?.text || realQ[qType]?.caption || '', enumerable: false, configurable: true, writable: true });
                }
                if (qCtx) {
                    Object.defineProperty(msg.quoted, 'stanzaId', { value: qCtx.stanzaId, enumerable: false, configurable: true, writable: true });
                    Object.defineProperty(msg.quoted, 'participant', { value: qCtx.participant, enumerable: false, configurable: true, writable: true });
                    Object.defineProperty(msg.quoted, 'sender', { value: qCtx.participant, enumerable: false, configurable: true, writable: true });
                }
            } else if (!msg.quoted) {
                msg.quoted = {};
                msg.q = {};
            }
        }

        const sendResultSafe = async (outputStr, extHint = 'txt') => {
            let str = String(outputStr ?? '');
            // Anti-loop guard: jika output dimulai dengan karakter prefix/eval (>, =>, -->, ., !, /, $, panah, wow),
            // sisipkan zero-width space (\u200B) di awal agar pesan balasan bot tidak pernah dieksekusi ulang sebagai command!
            if (/^\s*([>=$→↑←➡️➡⬆️⬆⬅️⬅.!/]|-->|->|=>|wow\b)/i.test(str)) {
                str = '\u200B' + str;
            }
            if (str.length > 25000) {
                const fileName = `eval_output_${Date.now().toString(36)}.${extHint}`;
                await sock.sendMessage(from, {
                    document: Buffer.from(str, 'utf8'),
                    fileName,
                    mimetype: extHint === 'json' ? 'application/json' : 'text/plain',
                    caption: `📄 *Output Eval (${str.length.toLocaleString('id-ID')} karakter)*\n_Dikirim sebagai dokumen karena melebihi batas aman teks WhatsApp._`
                }, { quoted: msg });
                return;
            }
            try {
                await sock.sendMessage(from, { text: str }, { quoted: msg });
            } catch (sendErr) {
                try {
                    const fileName = `eval_output_${Date.now().toString(36)}.${extHint}`;
                    await sock.sendMessage(from, {
                        document: Buffer.from(str, 'utf8'),
                        fileName,
                        mimetype: extHint === 'json' ? 'application/json' : 'text/plain',
                        caption: `📄 *Output Eval (${str.length.toLocaleString('id-ID')} karakter)*`
                    }, { quoted: msg });
                } catch (_) {
                    await sock.sendMessage(from, { text: `❌ Gagal mengirim hasil (Panjang karakter: ${str.length}).\n\nError: ${sendErr.message}` }, { quoted: msg });
                }
            }
        };

        if (!_evalCode) {
            const contextInfo = getQuotedContext();
            if (contextInfo?.quotedMessage) {
                const fullQuotedMessage = reconstructWebMessageInfo(sock, from, contextInfo, msg);
                if (fullQuotedMessage) {
                    // Create a super-complete output structure parsing everything to its roots
                    const superCompleteOutput = truncateLargeData({
                        WebMessageInfo: fullQuotedMessage,
                        ParsedMessageContent: parseNestedJSON(fullQuotedMessage.message),
                        AdvancedForensics: generateForensics(fullQuotedMessage),
                        BaileysQuoted: msg.quoted || null
                    });

                    let result;
                    if (isRaw) {
                        result = safeJsonStringify(superCompleteOutput, 2);
                        result = '```json\n' + result + '\n```';
                    } else {
                        result = util.inspect(superCompleteOutput, { depth: null, showHidden: false });
                        result = '```javascript\n' + result + '\n```';
                    }
                    await sendResultSafe(result, isRaw ? 'json' : 'js');
                    return;
                }
            }
            return;
        }

        // Log the code evaluated for real-time visibility in VPS logs
        console.log(`[EVAL] Code content to run: "${_evalCode.substring(0, 100)}${_evalCode.length > 100 ? '...' : ''}" (isRaw: ${isRaw})`);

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

        // Extract thumBuff from quoted message if available (setelah msg.quoted terisi)
        let thumBuff = null;
        if (msg && msg.quoted && Object.keys(msg.quoted).length > 0) {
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
            const helperKeys = new Set(['fullMessage', 'mtype', 'msg', 'text', 'stanzaId', 'participant', 'sender', 'key', 'fakeObj']);
            const mkey = Object.keys(quotedMessage || {}).find(k => !helperKeys.has(k) && quotedMessage[k] && typeof quotedMessage[k] === 'object');
            if (mkey && quotedMessage[mkey] && quotedMessage[mkey].jpegThumbnail) {
                const thumb = quotedMessage[mkey].jpegThumbnail;
                if (Buffer.isBuffer(thumb)) {
                    thumBuff = thumb;
                } else if (thumb instanceof Uint8Array) {
                    thumBuff = Buffer.from(thumb);
                } else if (typeof thumb === 'string') {
                    thumBuff = Buffer.from(thumb, 'base64');
                } else if (thumb && thumb.type === 'Buffer' && Array.isArray(thumb.data)) {
                    thumBuff = Buffer.from(thumb.data);
                }
            }
        }
        const thum = thumBuff; // Alias
        const th = thumBuff; // Shorthand

        // Enhanced client with relayMessage auto-sanitizer & command scope
        const client = Object.create(sock);
        client.relayMessage = async function (jid, content, options = {}) {
            const antiCrm = require('../../lib/antiCrm');
            const cleanupScope = antiCrm.beginCommandScope(jid);
            try {
                if (content && typeof content === 'object') {
                    if (content.richResponseMessage && !content.botForwardedMessage) {
                        const rich = content.richResponseMessage;
                        const msgCtx = content.messageContextInfo;
                        delete content.richResponseMessage;
                        delete content.messageContextInfo;
                        content.botForwardedMessage = {
                            message: {
                                richResponseMessage: rich,
                                ...(msgCtx ? { messageContextInfo: msgCtx } : {})
                            }
                        };
                    }
                    if (content.messageContextInfo?.messageSecret && typeof content.messageContextInfo.messageSecret === 'string') {
                        content.messageContextInfo.messageSecret = Buffer.from(content.messageContextInfo.messageSecret, 'base64');
                    }
                    if (content.botForwardedMessage?.message?.messageContextInfo?.messageSecret && typeof content.botForwardedMessage.message.messageContextInfo.messageSecret === 'string') {
                        content.botForwardedMessage.message.messageContextInfo.messageSecret = Buffer.from(content.botForwardedMessage.message.messageContextInfo.messageSecret, 'base64');
                    }
                    const ctx = content.messageContextInfo || content.botForwardedMessage?.message?.messageContextInfo;
                    if (ctx?.botMetadata?.verificationMetadata?.proofs) {
                        ctx.botMetadata.verificationMetadata.proofs = ctx.botMetadata.verificationMetadata.proofs.map(p => ({
                            version: p.version || 1,
                            useCase: (p.useCase === 'WA_BOT_MSG' || p.useCase === 1) ? 1 : Number(p.useCase || 1),
                            signature: typeof p.signature === 'string' ? Buffer.from(p.signature, 'base64') : p.signature,
                            certificateChain: Array.isArray(p.certificateChain) 
                                ? p.certificateChain.map(c => typeof c === 'string' ? Buffer.from(c, 'base64') : c)
                                : p.certificateChain
                        }));
                    }
                    delete content.senderKeyDistributionMessage;
                    // GenAIFilePrimitive: normalisasi mutation + data, relay tunggal additionalNodes: []
                    try {
                        const aiRichGuard = require('../../lib/aiRichGuard');
                        aiRichGuard.normalize(content);
                        if (aiRichGuard.shouldRelayPlain(content) && !Array.isArray(options.additionalNodes)) {
                            options = { ...options, additionalNodes: [] };
                        }
                    } catch (_) {}
                    if (options.additionalNodes && Array.isArray(options.additionalNodes)) {
                        try {
                            const { sanitizeAdditionalNodes } = require('./crm');
                            options.additionalNodes = sanitizeAdditionalNodes(options.additionalNodes);
                        } catch (_) {}
                    }
                }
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
        const m = msg;
        if (!m.chat) m.chat = from;
        const mek = msg;
        const chat = from;
        const nath = client;
        const xez = client;
        const print = customConsole.log;
        const crypto = require('crypto');
        const fs = require('fs');
        const path = require('path');
        const axios = require('axios');
        const { delay } = require('@whiskeysockets/baileys');
        var { AIRich, Button, ButtonV2, Carousel, Toolkit } = require('../../lib/MessageBuilder');

        // Helper instan kirim file ke chat: > sf('fm.js') atau > sendFile('package.json')
        const sf = async (target, caption = '') => {
            const { findProjectFile } = require('../general/sf');
            const resolved = findProjectFile(target);
            if (!resolved || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
                throw new Error(`File '${target}' tidak ditemukan di project`);
            }
            const fileName = path.basename(resolved);
            const ext = path.extname(resolved).toLowerCase();
            const mimeMap = {
                '.js': 'text/javascript',
                '.mjs': 'text/javascript',
                '.cjs': 'text/javascript',
                '.ts': 'text/plain',
                '.py': 'text/x-python',
                '.sh': 'text/x-sh',
                '.md': 'text/markdown',
                '.html': 'text/html',
                '.css': 'text/css',
                '.json': 'application/json',
                '.txt': 'text/plain',
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.webp': 'image/webp',
                '.mp4': 'video/mp4',
                '.mp3': 'audio/mp4',
                '.ogg': 'audio/ogg',
                '.pdf': 'application/pdf',
                '.zip': 'application/zip'
            };
            const mimetype = mimeMap[ext] || 'application/octet-stream';
            const bytes = fs.statSync(resolved).size;
            const formatWaSize = (b) => {
                if (b < 1000) return `${b} B`;
                if (b < 1000 * 1000) return `${(b / 1000).toFixed(1).replace('.', ',')} kB`;
                if (b < 1000 * 1000 * 1000) return `${(b / (1000 * 1000)).toFixed(1).replace('.', ',')} MB`;
                return `${(b / (1000 * 1000 * 1000)).toFixed(1).replace('.', ',')} GB`;
            };
            const sizeFormatted = formatWaSize(bytes);
            const relPath = path.relative(process.cwd(), resolved).replace(/\\/g, '/');
            await sock.sendMessage(from, { react: { text: '📄', key: msg.key } }).catch(() => {});
            await sock.sendMessage(from, {
                document: fs.readFileSync(resolved),
                fileName,
                mimetype,
                caption: caption || `📄 *File:* \`${fileName}\` (${sizeFormatted})\n📁 *Path:* \`${relPath}\``
            }, { quoted: msg });
            return null;
        };
        const sendFile = sf;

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
            });
            try {
                evaled = await Promise.race([
                    eval(`(async () => {
                        ${wrappedCode}
                    })()`),
                    timeoutPromise
                ]);
            } finally {
                if (timeoutId) clearTimeout(timeoutId);
            }
            
            if (evaled === null && logs.length === 0) {
                return;
            }

            if (typeof evaled !== 'string') {
                evaled = safeInspect(evaled, isRaw);
            }

            if (logs.length > 0) {
                result = `${logs.join('\n')}\n\n${evaled}`;
            } else {
                result = evaled;
            }
        } catch (err) {
            if (timeoutId) clearTimeout(timeoutId);
            if (logs.length > 0) {
                result = `${logs.join('\n')}\n\n❌ Error: ${err.stack || err.message || err}`;
            } else {
                result = `❌ Error: ${err.stack || err.message || err}`;
            }
        }

        // Send full result, with automatic document fallback if output exceeds WhatsApp text limits
        await sendResultSafe(result, isRaw ? 'json' : 'txt');
    }
};

