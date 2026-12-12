/**
 * $ & $$ (Run & Relay Engine — 100% Infallible)
 * 
 * $  : Instant Auto-Relay directly from the replied message using the Next-Gen compiler pipeline.
 * $$ : Execute compiled JS code from replied document, code block, memory cache, or disk storage.
 */

'use strict';

const { downloadMediaMessage, downloadContentFromMessage, generateMessageIDV2 } = require('@whiskeysockets/baileys');
const util = require('util');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const crm = require('./crm');
const aiRichGuard = require('../../lib/aiRichGuard');
const {
    smartUnwrap,
    cleanPayload,
    autoRepairMessage,
    generateAdditionalNodes,
    sanitizeAdditionalNodes,
    stringifyToJS,
    findContextInfo,
    findAssociatedChildMessage,
    findAssociatedChildMessages,
    resolveAlbumContext,
    buildAlbumRelayCode,
    relayAlbumMessages,
    stripDecoyArtifacts,
    toMs,
    getRealMessage,
    deepClone
} = crm;

/**
 * Ekstraksi teks dari struktur pesan apapun secara mendalam.
 */
function deepExtractText(obj, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 8) return '';
    if (Array.isArray(obj.codeBlocks)) {
        return obj.codeBlocks.map(c => c.codeContent || '').join('');
    }
    if (typeof obj.text === 'string' && obj.text.length > 0) return obj.text;
    if (typeof obj.conversation === 'string' && obj.conversation.length > 0) return obj.conversation;
    if (typeof obj.caption === 'string' && obj.caption.length > 0) return obj.caption;
    
    for (const k of Object.keys(obj)) {
        if (k === 'contextInfo' || k === 'quotedMessage') continue;
        const r = deepExtractText(obj[k], depth + 1);
        if (r) return r;
    }
    return '';
}

/**
 * Ekstraksi kode JavaScript dari pesan yang di-reply ($$).
 * Menggunakan sistem 5-tier fallback (Memori Cache -> Disk File -> Quoted Message Media -> Code Block -> Text).
 */
async function extractCode(contextInfo, sock, from, msg, targetRowId = null) {
    const stanzaId = contextInfo.stanzaId || '';
    const shortId = stanzaId.slice(-8);
    const rowIdKeys = targetRowId !== null ? [`rowid_${targetRowId}`, `-${targetRowId}`, `${targetRowId}`] : [];

    // ── TIER 1: Memory Map Cache ──
    if (global.compiledCodeCache) {
        for (const k of rowIdKeys) {
            if (global.compiledCodeCache.has(k)) return global.compiledCodeCache.get(k);
        }
        if (stanzaId && global.compiledCodeCache.has(stanzaId)) {
            return global.compiledCodeCache.get(stanzaId);
        }
        if (shortId && global.compiledCodeCache.has(shortId)) {
            return global.compiledCodeCache.get(shortId);
        }
    }

    // ── TIER 2: Persistent Disk Cache ──
    // crm.js (penulis) ada di src/commands/ → root data = ../../data.
    // Dibaca dari dua lokasi agar file lama di src/data tetap terbaca.
    try {
        const candidates = [
            path.join(__dirname, '..', '..', 'data', 'compiled_crm'),
            path.join(__dirname, '..', 'data', 'compiled_crm')
        ];
        const searchKeys = [...rowIdKeys, stanzaId, shortId].filter(Boolean);
        for (const crmDir of candidates) {
            for (const key of searchKeys) {
                const file = path.join(crmDir, `${key}.js`);
                if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
            }
        }
    } catch (_) {}

    // ── TIER 3: Ambil dari Quoted Message ──
    let fullQuotedMsg = null;
    if (stanzaId && global.messageCache) {
        const cached = await global.getMessageFromCacheAsync(stanzaId);
        if (cached && cached.message) fullQuotedMsg = cached.message;
    }
    if (!fullQuotedMsg) fullQuotedMsg = contextInfo.quotedMessage;
    if (!fullQuotedMsg) throw new Error('Tidak ada pesan yang di-reply.');

    const realQuoted = getRealMessage(fullQuotedMsg);

    // ── TIER 4: Download Media Document jika ada ──
    const docMsg = realQuoted?.documentMessage || realQuoted?.documentWithCaptionMessage?.message?.documentMessage;
    if (docMsg) {
        const fakeMsg = {
            key: {
                remoteJid: from,
                fromMe: contextInfo.participant === sock.user?.id,
                id: stanzaId,
                participant: contextInfo.participant
            },
            message: fullQuotedMsg,
            messageTimestamp: msg.messageTimestamp
        };

        let buffer = null;
        try {
            buffer = await downloadMediaMessage(fakeMsg, 'buffer', {});
        } catch (_) {
            try {
                const stream = await downloadContentFromMessage(docMsg, 'document');
                const chunks = [];
                for await (const chunk of stream) chunks.push(chunk);
                buffer = Buffer.concat(chunks);
            } catch (_) {}
        }

        if (buffer && buffer.length > 0) {
            const codeStr = buffer.toString('utf8').trim();
            if (codeStr.includes('relayMessage') || codeStr.includes('client.') || codeStr.includes('sock.')) {
                return codeStr;
            }
        }
    }

    // ── TIER 5: Parse Text / Code Block ──
    let textContent = deepExtractText(realQuoted);
    if (textContent) {
        const codeBlockMatch = textContent.match(/```(?:javascript|js)?\r?\n([\s\S]*?)\r?\n```/);
        if (codeBlockMatch) {
            return codeBlockMatch[1].trim();
        }
        if (textContent.includes('relayMessage') || textContent.includes('client.') || textContent.includes('sock.')) {
            return textContent.trim();
        }
    }

    throw new Error('Kode JavaScript tidak ditemukan pada pesan yang di-reply. Silakan compile ulang dengan → lalu reply dengan $$.');
}

module.exports = {
    name: '$',
    aliases: ['runcrm', '$$'],
    ownerOnly: false,
    description: 'Run compiled JS code ($$) or instantly auto-relay replied message ($)',
    async execute({ sock, from, msg, sender, isOwner, isUserVip, text }) {
        if (!isOwner) {
            const { isGroupTrustAllowed } = require('../../lib/groupTrust');
            const isTrusted = from && sender && from.endsWith('@g.us') && (isGroupTrustAllowed(from, sender, 'runcrm') || isGroupTrustAllowed(from, sender, '$'));
            if (!isTrusted) return;
        }

        const commandText = (text || '').trim();
        const isStrictEval = commandText.startsWith('$$');

        // $$ adalah eksekusi raw JavaScript (setara eval) -> MUTLAK HANYA OWNER!
        if (isStrictEval && !isOwner) {
            console.log(`[SECURITY] Command "$$" DITOLAK karena khusus mutlak Owner (pengirim: ${sender}).`);
            return;
        }

        let contextInfo = findContextInfo(msg.message);
        let resolved = null;
        try {
            resolved = await crm.resolveTargetMessage({ from, msg, text, contextInfo });
        } catch (targetErr) {
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            await sock.sendMessage(from, { text: `❌ ${targetErr.message || targetErr}` }, { quoted: msg });
            return;
        }

        if (!resolved) {
            await sock.sendMessage(from, { text: isStrictEval ? 'Reply file crm_<id>.js lalu ketik $$ untuk run, atau tag/urutan/ID ($$ @user, $$ -1, $$ <id>).' : 'Reply pesan lalu ketik $ untuk instant auto-relay, atau tag/urutan/ID ($ @user, $ -1, $ <id>).' }, { quoted: msg });
            return;
        }

        let { fullMessage, cachedMsgEntry, cachedMsgContextInfo, stanzaId, targetRowId } = resolved;
        let isGroup = from.endsWith('@g.us');

        // ══════════════════════════════════════════════════════════════════
        // MODE 1: STRICT JS EVALUATION ($$)
        // ══════════════════════════════════════════════════════════════════
        if (isStrictEval) {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

            if (!contextInfo?.stanzaId) {
                contextInfo = {
                    stanzaId,
                    participant: cachedMsgEntry?.key?.participant || cachedMsgEntry?.participant || sender,
                    quotedMessage: fullMessage
                };
            }

            let codeToEval = '';
            try {
                codeToEval = await extractCode(contextInfo, sock, from, msg, targetRowId);
            } catch (e) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                const errMsg = targetRowId !== null
                    ? `Kode JavaScript untuk rowid -${targetRowId} (${stanzaId.slice(0, 8)}) belum ditemukan di cache/disk. Silakan compile dulu dengan '→ -${targetRowId}' lalu jalankan dengan '$$ -${targetRowId}'.`
                    : 'Gagal mengekstrak kode: ' + (e?.message || e);
                await sock.sendMessage(from, { text: errMsg }, { quoted: msg });
                return;
            }

            if (!codeToEval) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                await sock.sendMessage(from, { text: 'Tidak ada kode JavaScript yang ditemukan untuk dieksekusi.' }, { quoted: msg });
                return;
            }

            // Siapkan environment runtime dengan client.relayMessage yang auto-sanitasi dan auto-poke
            const client = Object.create(sock);
            client.relayMessage = async function(jid, content, options = {}) {
                let isAi = false;
                let plainRelay = false;
                if (content && typeof content === 'object') {
                    // 0. Auto-Wrap bare richResponseMessage to botForwardedMessage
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

                    isAi = !!(content.botForwardedMessage || content.richResponseMessage);

                    // 1. Sanitize messageSecret if passed as base64 string
                    if (content.messageContextInfo?.messageSecret && typeof content.messageContextInfo.messageSecret === 'string') {
                        content.messageContextInfo.messageSecret = Buffer.from(content.messageContextInfo.messageSecret, 'base64');
                    }
                    if (content.botForwardedMessage?.message?.messageContextInfo?.messageSecret && typeof content.botForwardedMessage.message.messageContextInfo.messageSecret === 'string') {
                        content.botForwardedMessage.message.messageContextInfo.messageSecret = Buffer.from(content.botForwardedMessage.message.messageContextInfo.messageSecret, 'base64');
                    }

                    // 2. Sanitize Poll message type
                    const poll = content.pollCreationMessage || content.pollCreationMessageV2 || content.pollCreationMessageV3 || content.pollCreationMessageV5 || content.pollCreationOptionImageMessage;
                    if (poll) {
                        if (!content.messageContextInfo) content.messageContextInfo = {};
                        if (!content.messageContextInfo.messageSecret || !(content.messageContextInfo.messageSecret instanceof Uint8Array)) {
                            content.messageContextInfo.messageSecret = crypto.randomBytes(32);
                        }
                        delete content.senderKeyDistributionMessage;

                        if (!options.additionalNodes) options.additionalNodes = [];
                        const hasPollMeta = options.additionalNodes.some(n => n?.tag === 'meta' && n?.attrs?.polltype === 'creation');
                        if (!hasPollMeta) {
                            options.additionalNodes.push({
                                tag: 'meta',
                                attrs: { polltype: 'creation' }
                            });
                        }
                    }

                    // 3. Sanitize Event message type
                    if (content.eventMessage) {
                        if (!options.additionalNodes) options.additionalNodes = [];
                        const hasEventMeta = options.additionalNodes.some(n => n?.tag === 'meta' && n?.attrs?.event_type === 'creation');
                        if (!hasEventMeta) {
                            options.additionalNodes.push({
                                tag: 'meta',
                                attrs: { event_type: 'creation' }
                            });
                        }
                    }

                    // 3b. Sanitize & Auto-Inject Group Status meta node
                    const isGroupStatus = !!(
                        content.groupStatusMessage ||
                        content.groupStatusMessageV2 ||
                        content.imageMessage?.contextInfo?.isGroupStatus ||
                        content.videoMessage?.contextInfo?.isGroupStatus ||
                        content.extendedTextMessage?.contextInfo?.isGroupStatus ||
                        content.audioMessage?.contextInfo?.isGroupStatus ||
                        content.documentMessage?.contextInfo?.isGroupStatus
                    );
                    if (isGroupStatus) {
                        if (!options.additionalNodes) options.additionalNodes = [];
                        const hasStatusMeta = options.additionalNodes.some(n => n?.tag === 'meta' && n?.attrs?.is_group_status === 'true');
                        if (!hasStatusMeta) {
                            options.additionalNodes.push({
                                tag: 'meta',
                                attrs: { is_group_status: 'true' }
                            });
                        }
                    }
                    if (content.groupStatusMentionMessage) {
                        if (!options.additionalNodes) options.additionalNodes = [];
                        const hasMentionMeta = options.additionalNodes.some(n => n?.tag === 'meta' && n?.attrs?.is_group_status_mention === 'true');
                        if (!hasMentionMeta) {
                            options.additionalNodes.push({
                                tag: 'meta',
                                attrs: { is_group_status_mention: 'true' }
                            });
                        }
                    }

                    // 4. Sanitize proofs in botMetadata if string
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
                    // SKDM Group Status v1/v2 wajib dipertahankan agar penerima bisa dekripsi
                    if (!content.groupStatusMessage && !content.groupStatusMessageV2) {
                        delete content.senderKeyDistributionMessage;
                    }

                    // 5. Normalize unifiedResponse data (+ previewMedia/highResMedia GenAIFilePrimitive)
                    aiRichGuard.normalize(content);
                    if (aiRichGuard.shouldRelayPlain(content)) {
                        plainRelay = true;
                        if (!Array.isArray(options.additionalNodes)) options.additionalNodes = [];
                    }

                    // 6. Clean dangerous attrs in additionalNodes
                    if (options.additionalNodes && Array.isArray(options.additionalNodes)) {
                        options.additionalNodes = sanitizeAdditionalNodes(options.additionalNodes);
                    }
                }

                const assignedMsgId = options.messageId || generateMessageIDV2(sock.user?.id || 'bot');
                const finalOptions = { ...options, messageId: assignedMsgId };

                // Timeout 30s agar tidak hang jika payload AI/interaktif
                let relayTimer;
                const relayTimeout = new Promise((_, reject) => {
                    relayTimer = setTimeout(() => reject(new Error('relayMessage timeout (30s) — payload mungkin AI/interactive yang memerlukan sesi Signal khusus')), 30000);
                });
                let result;
                try {
                    result = await Promise.race([sock.relayMessage(jid, content, finalOptions), relayTimeout]);
                } finally {
                    clearTimeout(relayTimer);
                }
                // GenAIFilePrimitive / unifiedResponseMutation: relay tunggal, tanpa edit-poke
                if (isAi && !plainRelay && content?.botForwardedMessage?.message) {
                    setTimeout(async () => {
                        try {
                            await sock.relayMessage(jid, {
                                botForwardedMessage: {
                                    message: {
                                        protocolMessage: {
                                            key: { remoteJid: jid, fromMe: true, id: assignedMsgId },
                                            type: 14,
                                            timestampMs: Date.now(),
                                            editedMessage: content.botForwardedMessage.message
                                        }
                                    }
                                }
                            }, {});
                        } catch (_) {}
                    }, 150);
                }
                return result || assignedMsgId;
            };

            const conn = client;
            const m = msg;
            const chat = from;
            if (msg) {
                msg.chat = from;
                msg.sender = sender;
                msg.reply = (t, opt = {}) => sock.sendMessage(from, { text: String(t) }, { quoted: msg, ...opt });
            }

            const logs = [];
            const customConsole = {
                log: (...args) => logs.push(args.map(arg => typeof arg === 'string' ? arg : util.inspect(arg, { depth: 2 })).join(' ')),
                error: (...args) => logs.push('[ERROR] ' + args.map(arg => typeof arg === 'string' ? arg : util.inspect(arg, { depth: 2 })).join(' ')),
                info: (...args) => logs.push('[INFO] ' + args.map(arg => typeof arg === 'string' ? arg : util.inspect(arg, { depth: 2 })).join(' ')),
                warn: (...args) => logs.push('[WARN] ' + args.map(arg => typeof arg === 'string' ? arg : util.inspect(arg, { depth: 2 })).join(' '))
            };

            const TIMEOUT = 120000;
            let execTimer;
            const timeoutPromise = new Promise((_, reject) => {
                execTimer = setTimeout(() => reject(new Error('Timeout eksekusi (2 menit)')), TIMEOUT);
            });

            try {
                await Promise.race([
                    (async () => {
                        const quotedMsg = contextInfo.quotedMessage || null;
                        const scopeVars = {
                            client, conn, sock,
                            m: msg, msg, mek: msg,
                            chat: from, from, sender,
                            console: customConsole,
                            Buffer, crypto, require,
                            generateMessageIDV2,
                            contextInfo,
                            quotedMsg,
                            stanzaId,
                            isOwner,
                            isUserVip,
                            Gifted: client,
                            nath: client,
                            print: customConsole.log
                        };
                        const varNames = Object.keys(scopeVars);
                        const varValues = Object.values(scopeVars);
                        const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
                        const fn = new AsyncFunction(...varNames, codeToEval);
                        return await fn(...varValues);
                    })(),
                    timeoutPromise
                ]);

                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});

                if (logs.length > 0) {
                    const logOutput = logs.join('\n').trim();
                    if (logOutput.length > 0) {
                        await sock.sendMessage(from, { text: 'Console Output:\n' + logOutput }, { quoted: msg }).catch(() => {});
                    }
                }
            } catch (e) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                await sock.sendMessage(from, { text: 'Error Eksekusi Code:\n' + (e?.message || e) }, { quoted: msg });
            } finally {
                clearTimeout(execTimer);
            }
            return;
        }

        // ══════════════════════════════════════════════════════════════════
        // MODE 2: INSTANT AUTO-RELAY ($)
        // ══════════════════════════════════════════════════════════════════
        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

            const cachedTs = toMs(cachedMsgEntry?.messageTimestamp) || toMs(cachedMsgEntry?.timestamp) || 0;

            // Dekripsi secret envelope jika ada (HKDF + AES-256-GCM)
            if (crm.decryptSecretEnvelope) {
                fullMessage = await crm.decryptSecretEnvelope(fullMessage, from);
            }

            // Jika target adalah reaksi emoji, telusuri ke pesan aslinya (maks 5 level)
            for (let hop = 0; hop < 5; hop++) {
                const real = getRealMessage(fullMessage) || fullMessage;
                const reactTargetId = real?.reactionMessage?.key?.id;
                if (!reactTargetId) break;
                const resolved = global.messageCache
                    ? await global.getMessageFromCacheAsync(reactTargetId).catch(() => null)
                    : null;
                if (!resolved?.message) {
                    await sock.sendMessage(from, { text: '⚠️ Target adalah reaksi emoji dan pesan aslinya tidak ditemukan di cache.' }, { quoted: msg }).catch(() => {});
                    return;
                }
                fullMessage = resolved.message;
            }

            const unwrapped = smartUnwrap(fullMessage) || fullMessage;
            let capture = cleanPayload(deepClone(unwrapped));

            // Buang artefak decoy antiCRM (reactionMessage hantu 'XEZBOT0…') yang
            // ter-MERGE ke pesan asli oleh Object.assign saat server mengirim skmsg decoy.
            const decoyClean = stripDecoyArtifacts(capture);
            capture = decoyClean.capture;
            if (decoyClean.stripped.length > 0) {
                console.log(`[RUNCRM-$] ${stanzaId.slice(-8)}: artefak decoy dibuang → ${decoyClean.stripped.join(', ')}`);
            }

            const isAi = !!(capture.botForwardedMessage || capture.richResponseMessage);

            if (isAi) {
                // Transport ala GenAIBuilder (pipeline yang terbukti render AI Rich):
                // base64 string untuk unifiedResponse.data, contextInfo forward dipertahankan,
                // deviceListMetadata eksplisit, plain relay TANPA additionalNodes & TANPA edit-poke.
                if (capture.richResponseMessage && !capture.botForwardedMessage) {
                    const rich = capture.richResponseMessage;
                    const msgCtx = capture.messageContextInfo;
                    delete capture.richResponseMessage;
                    delete capture.messageContextInfo;
                    capture.botForwardedMessage = {
                        message: {
                            richResponseMessage: rich,
                            ...(msgCtx ? { messageContextInfo: msgCtx } : {})
                        }
                    };
                }
                const rich = capture.botForwardedMessage?.message?.richResponseMessage;
                if (rich) {
                    if (rich.unifiedResponse?.data && Buffer.isBuffer(rich.unifiedResponse.data)) {
                        rich.unifiedResponse.data = rich.unifiedResponse.data.toString('base64');
                    }
                    const fwd = {
                        forwardingScore: 1,
                        isForwarded: true,
                        forwardedAiBotMessageInfo: { botJid: '0@bot' },
                        forwardOrigin: 4
                    };
                    rich.contextInfo = { ...fwd, ...(rich.contextInfo || {}) };
                    if (capture.botForwardedMessage.message.messageContextInfo && !capture.messageContextInfo) {
                        capture.messageContextInfo = capture.botForwardedMessage.message.messageContextInfo;
                        delete capture.botForwardedMessage.message.messageContextInfo;
                    }
                }
                const ctx = capture.messageContextInfo || (capture.messageContextInfo = {});
                ctx.deviceListMetadata ??= {};
                ctx.deviceListMetadataVersion ??= 2;
                if (!ctx.botMetadata) ctx.botMetadata = {};
                delete capture.senderKeyDistributionMessage;
            } else {
                // Jalur non-AI: auto-repair seperti biasa
                capture = autoRepairMessage(capture, from, isGroup);
                // SKDM hanya dibuang untuk tipe biasa; Group Status v1/v2 butuh SKDM
                // aslinya agar perangkat penerima bisa dekripsi sender key status.
                if (!capture.groupStatusMessage && !capture.groupStatusMessageV2) {
                    delete capture.senderKeyDistributionMessage;
                }
            }

            // Fallback cachedMsgContextInfo hanya jika autoRepairMessage TIDAK menghasilkan ctx
            // DAN cached punya messageSecret yang valid (bukan kosong)
            if (cachedMsgContextInfo && !capture.messageContextInfo && cachedMsgContextInfo.messageSecret) {
                capture.messageContextInfo = deepClone(cachedMsgContextInfo);
            }

            // Fresh messageSecret jika interaktif atau poll
            const needsSecret = !!(
                capture.buttonsMessage || 
                capture.templateMessage || 
                capture.listMessage || 
                capture.interactiveMessage || 
                capture.pollCreationMessage || 
                capture.pollCreationMessageV2 ||
                capture.pollCreationMessageV3 ||
                capture.pollCreationMessageV5 ||
                capture.pollCreationOptionImageMessage
            );
            if (needsSecret) {
                if (!capture.messageContextInfo) capture.messageContextInfo = {};
                capture.messageContextInfo.messageSecret = crypto.randomBytes(32);
            }

            // Re-order root properties: senderKey -> payload -> messageContextInfo (payload selalu di atas)
            const orderedCapture = {};
            if (capture.senderKeyDistributionMessage) {
                orderedCapture.senderKeyDistributionMessage = capture.senderKeyDistributionMessage;
                delete capture.senderKeyDistributionMessage;
            }
            const rootCtxCapture = capture.messageContextInfo;
            delete capture.messageContextInfo;
            Object.assign(orderedCapture, capture);
            if (rootCtxCapture) {
                orderedCapture.messageContextInfo = rootCtxCapture;
            }

            // ── ALBUM MESSAGE (MEDIA_ALBUM): relay parent + SELURUH child ──────────
            // Parent album tidak membawa media; tanpa child, relay hanya menghasilkan
            // kerangka album kosong (tampil tidak lengkap di chat tujuan).
            const albumCtx = await resolveAlbumContext(stanzaId, orderedCapture, {
                aroundTs: cachedTs || undefined
            });
            if (albumCtx?.parentMessage && albumCtx.children.length > 0) {
                const res = await relayAlbumMessages(sock, from, albumCtx.parentMessage, albumCtx.children);
                // Tanpa pesan teks ke grup: status album cukup ke LOG saja (permintaan owner).
                console.log(`[RUNCRM-$] 🖼️ Album relayed: role=${albumCtx.role} parent=${res.parentId} child=${res.included}/${albumCtx.children.length} skipped=${res.skipped}`);
                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
                return;
            }
            if (albumCtx && !albumCtx.parentMessage && orderedCapture.messageContextInfo?.messageAssociation) {
                // Child album tanpa parent di store → kirim media tunggal (buang asosiasi hantu)
                delete orderedCapture.messageContextInfo.messageAssociation;
                console.log(`[RUNCRM-$] ⚠️ Parent album tidak ada di store → asosiasi dibuang, media dikirim tunggal`);
            }

            // Dapatkan additionalNodes (hanya jalur non-AI; AI Rich pakai plain relay ala GenAIBuilder v4.7)
            let additionalNodes = [];
            if (!isAi) {
                if (global.messageCache) {
                    const cachedEntry = global.messageCache.get(stanzaId);
                    if (cachedEntry?._rawStanza?.content?.length > 0) {
                        additionalNodes = cachedEntry._rawStanza.content.filter(n => n && n.tag && (n.tag === 'biz' || n.tag === 'bot' || n.tag === 'meta'));
                    }
                }
                if (additionalNodes.length === 0 && global.rawStanzaCache) {
                    const rawSt = global.rawStanzaCache.get(stanzaId);
                    if (rawSt?.content) {
                        additionalNodes = rawSt.content.filter(n => n && n.tag && (n.tag === 'biz' || n.tag === 'bot' || n.tag === 'meta'));
                    }
                }
                if (additionalNodes.length === 0) {
                    additionalNodes = generateAdditionalNodes(orderedCapture);
                } else {
                    additionalNodes = sanitizeAdditionalNodes(additionalNodes);
                }

                // Jamin meta node polltype: creation untuk semua jenis polling
                const isPoll = !!(orderedCapture.pollCreationMessage || orderedCapture.pollCreationMessageV2 || orderedCapture.pollCreationMessageV3 || orderedCapture.pollCreationMessageV5 || orderedCapture.pollCreationOptionImageMessage);
                if (isPoll) {
                    const hasPollMeta = additionalNodes.some(n => n?.tag === 'meta' && n?.attrs?.polltype === 'creation');
                    if (!hasPollMeta) {
                        additionalNodes.push({ tag: 'meta', attrs: { polltype: 'creation' } });
                    }
                }

                // Jamin meta node is_group_status untuk semua jenis group status
                const isGroupStatusCapture = !!(
                    orderedCapture.groupStatusMessage ||
                    orderedCapture.groupStatusMessageV2 ||
                    orderedCapture.imageMessage?.contextInfo?.isGroupStatus ||
                    orderedCapture.videoMessage?.contextInfo?.isGroupStatus ||
                    orderedCapture.extendedTextMessage?.contextInfo?.isGroupStatus ||
                    orderedCapture.audioMessage?.contextInfo?.isGroupStatus ||
                    orderedCapture.documentMessage?.contextInfo?.isGroupStatus
                );
                if (isGroupStatusCapture) {
                    const hasStatusMeta = additionalNodes.some(n => n?.tag === 'meta' && n?.attrs?.is_group_status === 'true');
                    if (!hasStatusMeta) {
                        additionalNodes.push({ tag: 'meta', attrs: { is_group_status: 'true' } });
                    }
                }
                if (orderedCapture.groupStatusMentionMessage) {
                    const hasMentionMeta = additionalNodes.some(n => n?.tag === 'meta' && n?.attrs?.is_group_status_mention === 'true');
                    if (!hasMentionMeta) {
                        additionalNodes.push({ tag: 'meta', attrs: { is_group_status_mention: 'true' } });
                    }
                }
            }

            const msgTypeName = Object.keys(orderedCapture).filter(k => !['senderKeyDistributionMessage','messageContextInfo'].includes(k))[0] || 'unknown';

            // Live Photo (MOTION_PHOTO) — pola .pl: tandai parent & siapkan child video root
            // ── FASE A (perbaikan performa) ──────────────────────────────────────────────
            // Sama seperti crm.js: lookup child HANYA berguna bila parent berupa imageMessage.
            // Tanpa guard ini setiap `$` memicu query `data LIKE '%id%'` yang memindai seluruh
            // partisi bot (terukur 123 detik di bot2) walau hasilnya langsung dibuang.
            const parentImgLp = orderedCapture.imageMessage || orderedCapture.ephemeralMessage?.message?.imageMessage;
            const childRawLp = parentImgLp
                ? await findAssociatedChildMessage(stanzaId, { aroundTs: cachedTs || undefined })
                : null;
            const childVideoLp = childRawLp?.associatedChildMessage?.message?.videoMessage || childRawLp?.videoMessage;
            if (childVideoLp && parentImgLp) {
                parentImgLp.contextInfo = { pairedMediaType: 5, statusSourceType: 0, ...(parentImgLp.contextInfo || {}) };
            }

            console.log(`[RUNCRM-$] Relaying type=${msgTypeName} stanzaId=${stanzaId} to ${from}`);

            const newMsgId = generateMessageIDV2(sock.user?.id || 'bot');
            const key = { remoteJid: from, fromMe: true, id: newMsgId };

            // Timeout 15s untuk mencegah hang pada payload AI/interaktif
            let relayPTimeout;
            const relayTimeoutP = new Promise((_, reject) => {
                relayPTimeout = setTimeout(() => reject(new Error('relayMessage timeout (15s) — coba compile ulang dengan → lalu run via $$')), 15000);
            });
            try {
                await Promise.race([
                    sock.relayMessage(from, orderedCapture, {
                        messageId: newMsgId,
                        additionalNodes: additionalNodes.length > 0 ? additionalNodes : undefined
                    }),
                    relayTimeoutP
                ]);
            } finally {
                clearTimeout(relayPTimeout);
            }

            // Auto-Edit / bypassDownload (MessageBuilder v4.7 Engine)
            // Dilewati untuk GenAIFilePrimitive / unifiedResponseMutation (edit menimpa root messageContextInfo)
            if (isAi && !aiRichGuard.shouldRelayPlain(orderedCapture)) {
                await sock.relayMessage(from, {
                    botForwardedMessage: {
                        message: {
                            protocolMessage: {
                                key,
                                type: 14,
                                editedMessage: orderedCapture
                            }
                        }
                    }
                }, {}).catch(() => {});
            }

            // Live Photo (MOTION_PHOTO): relay child videoMessage root ala .pl
            // dengan messageAssociation type 12 menunjuk ke ID parent baru.
            if (childVideoLp && parentImgLp) {
                const childCloneLp = deepClone(childVideoLp);
                childCloneLp.contextInfo = { pairedMediaType: 6, statusSourceType: 0, ...(childCloneLp.contextInfo || {}) };
                await new Promise(r => setTimeout(r, 250));
                await sock.relayMessage(from, {
                    videoMessage: childCloneLp,
                    messageContextInfo: {
                        messageAssociation: {
                            associationType: 12,
                            parentMessageKey: { remoteJid: from, fromMe: true, id: newMsgId }
                        }
                    }
                }, {}).catch(err => console.log('[RUNCRM-$] Live photo child relay gagal:', err?.message || err));
                console.log(`[RUNCRM-$] 📸 Live Photo child relayed (parent=${newMsgId})`);
            }

            // AI Rich: plain relay tunggal ala GenAIBuilder — tanpa protocol edit-poke.

            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            console.log(`[RUNCRM-$] ✅ Relay done type=${msgTypeName}`);
        } catch (err) {
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            await sock.sendMessage(from, { text: '❌ Gagal relay: ' + (err?.message || err) }, { quoted: msg });
        }
    }
};

