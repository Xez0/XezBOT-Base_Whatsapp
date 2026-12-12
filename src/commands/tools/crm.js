/**
 * → (Compile Relay Message — Next Gen Engine)
 * 
 * Mengompilasi pesan WhatsApp apapun menjadi kode relay JavaScript yang 100% akurat, lengkap, dan runnable.
 * Mendukung: AI Rich (Meta AI), Interactive (Buttons/List/Carousel), Media, Poll, Ephemeral, Edited, PTT, Group & PC.
 */

'use strict';

const { initBaileys } = require('../../lib/baileys');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
// Fase C3: pengganti `global.compiledCodeCache.set()` — cache dibatasi 1.000 entri / 20 MB.
const { setCompiledCode } = require('../../lib/compiledCache');

/**
 * CATATAN JALUR DATA (fix 16 Sep 2026):
 * File ini ada di `src/commands/`, sehingga root data repo adalah `../../data`.
 * Sebelumnya dipakai `../data` (= `src/data`) → SEMUA fallback disk (associations
 * & rawstanza) selalu kosong, karena index.js menulis ke `<root>/data/...`.
 */
const ROOT_DATA_DIR = path.join(__dirname, '..', '..', '..', 'data');
const LEGACY_DATA_DIR = path.join(__dirname, '..', 'data');

/** Direktori data untuk sub-folder tertentu (kanonik dulu, lalu legacy). */
function dataDirsFor(sub) {
    return [path.join(ROOT_DATA_DIR, sub), path.join(LEGACY_DATA_DIR, sub)];
}

/** Baca file data dari direktori kanonik, fallback ke direktori legacy. */
function readDataFile(sub, fileName) {
    for (const dir of dataDirsFor(sub)) {
        try {
            const full = path.join(dir, fileName);
            if (fs.existsSync(full)) return fs.readFileSync(full, 'utf8');
        } catch (_) {}
    }
    return null;
}

/** Tulis file data ke direktori kanonik (`<root>/data/<sub>`). */
function writeDataFile(sub, fileName, content) {
    try {
        const dir = path.join(ROOT_DATA_DIR, sub);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, fileName), content, 'utf8');
        return true;
    } catch (_) {
        return false;
    }
}

/**
 * C1 (20 Sep 2026) — `sock.groupMetadata()` di caption doc `.crm`.
 *
 * Sebelumnya dipanggil langsung tanpa batas waktu: satu panggilan jaringan yang menggantung
 * menahan seluruh pipeline compile (caption hanya butuh NAMA grup). Dibungkus timeout 8 s
 * + cache TTL 30 s, mengikuti pola yang sudah terbukti di `src/lib/antiCrm.js`.
 * Fallback `null` = caption memakai JID saja (perilaku lama saat metadata gagal).
 */
const GROUP_META_TTL_MS = 30000;
const GROUP_META_TIMEOUT_MS = 8000;
const _groupMetaCache = new Map();

function withTimeout(promise, ms, fallbackValue) {
    let timer;
    const timeout = new Promise(resolve => {
        timer = setTimeout(() => resolve(fallbackValue), ms);
    });
    return Promise.race([
        Promise.resolve(promise).catch(() => fallbackValue),
        timeout
    ]).finally(() => clearTimeout(timer));
}

async function getCachedGroupSubject(sock, jid) {
    const hit = _groupMetaCache.get(jid);
    if (hit && Date.now() - hit.ts < GROUP_META_TTL_MS) return hit.subject;

    let meta = null;
    try {
        meta = await withTimeout(sock.groupMetadata(jid), GROUP_META_TIMEOUT_MS, null);
    } catch (_) {
        meta = null;
    }

    if (meta?.subject) {
        _groupMetaCache.set(jid, { subject: meta.subject, ts: Date.now() });
        return meta.subject;
    }
    return null;
}

// Sertifikat Resmi Meta AI 2025/2026 untuk Auto-Repair jika pesan diambil dari quotedMessage
const META_SECRET = 'DsOVjBvTEvFxE2IIzXAuIM2u0NJd7SqQZkFvWXAt8YQ=';
const META_SIG = 'FMs/rwLtFApQw0RoBuyDCID8GORlWd0Y+XBK2o1rB0mKyTDRsPChkpFB/ajTYB28hPOGigCCuITJNA0KmnXfAw==';
const META_C1 = 'MIICpzCCAk6gAwIBAgIUXiXBkuEC+IqpWj1mjO+lTczrgIQwCgYIKoZIzj0EAwIweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wHhcNMjYwODE1MTgzMTQ0WhcNMjcwMzAzMTgzMTU0WjAeMRwwGgYDVQQDDBNzdmM6d2EtYm90LW1zZy1sZWFmMCowBQYDK2VwAyEAUhf1aXWeYAta5f0TsRIWH53XgcvbGYZtg81I+TEqspmjggE8MIIBODALBgNVHQ8EBAMCB4AwHQYDVR0OBBYEFEKKGZm1zCinzSwAt/anvLzP4WX3MIG0BgNVHSMEgawwgamAFO81YRGUWbuc0xuufO+lFiYAOjGOoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFEZvL5Zv8AJ8duOmVC+Foy7F4yg7MFMGCysGAQQBgsAVAgIQBEQMQlVSSTptcmw6Ly9jZXJ0aWZpY2F0ZV9zZXJ2aWNlLndoYXRzYXBwX3NpbXBsZV9zaWduYWwvU2VyaWFsTnVtYmVyczAKBggqhkjOPQQDAgNHADBEAiAfNFMjzPqxjKgjkEkFl+A/vE+nVR/wW+wKcJbVhJu9dwIgHVDG5xL3YBA/6jMeXQUUt2tJih9SAYg4RgWp5oHm7LA=';
const META_C2 = 'MIIDeDCCAx2gAwIBAgIURm8vlm/wAnx246ZUL4WjLsXjKDswCgYIKoZIzj0EAwIwdzEgMB4GA1UEAwwXTWV0YSBXQSBGZWF0dXJlIFJvb3QgQ0ExCzAJBgNVBAYTAlVTMRMwEQYDVQQIDApDYWxpZm9ybmlhMRMwEQYDVQQHDApNZW5sbyBQYXJrMRwwGgYDVQQKDBNNZXRhIFBsYXRmb3JtcyBJbmMuMB4XDTI1MDkwNDE4MDU0OVoXDTI3MDkwNDE4MDU0OVoweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAATs+c+UVhvMBZzu4AHndKKTZASPLp2vUt1g84aUpdOFqmqCs5KEJ8Sxhi8F9GX4P7rPLjfOwfFJRA6yrp+2cX0zo4IBgzCCAX8wHQYDVR0OBBYEFO81YRGUWbuc0xuufO+lFiYAOjGOMIG0BgNVHSMEgawwgamAFNO7KMTVSYUxkL6VS3LyWJw7m76zoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFALbuULsZlYXxk/Cz5I35uNJkpdAMA4GA1UdDwEB/wQEAwIBhjASBgNVHRMBAf8ECDAGAQH/AgEAMEUGA1UdHwQ+MDwwOqA4oDaGNGh0dHBzOi8vbWV0YS5wdWJsaWNrZXlpbmZyYS5jb20vYXJsL3doYXRzYXBwX2ZlYXR1cmUwIAYIKwYBBQUHAQEEFDASMBAGCCsGAQUFBzABhgROb25lMBoGCWCGSAGG+EIBDQQNFgtPbmNhbGw6IHBraTAKBggqhkjOPQQDAgNJADBGAiEAq7Ycf2W/cSA2Ni3L0sgYmPmlRxkPcMgOm+ZRgkiQsdwCIQD2XRUvySFSRYJSfyQW2m4ka8N9gJ8KRMD1KTwyXghXHQ==';

const PURE_STRUCT_KEYS = [
    'ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2',
    'viewOnceMessageV2Extension', 'documentWithCaptionMessage',
    'deviceSentMessage', 'futureProofMessage', 'associatedChildMessage',
    'pollCreationMessageV4', 'pollCreationOptionImageMessage'
    // CATATAN: groupStatusMessage & groupStatusMessageV2 SENGAJA tidak di-unwrap.
    // Field khusus v2 (border ungu, custom emoji/text) hidup di level wrapper
    // (__fpUnknownFields) dan hilang jika wrapper dibongkar.
];

/**
 * Universal Container Unwrapper.
 * Membuka wrapper pesan (ephemeral, viewOnce, editedMessage, dll.) secara akurat tanpa merusak payload utama.
 */
const smartUnwrap = (msg) => {
    if (!msg || typeof msg !== 'object') return msg;
    let cur = msg;
    let guard = 0;

    while (cur && guard < 25) {
        // 1. Tangani Pesan Hasil Edit (editedMessage / protocolMessage.editedMessage)
        if (cur.editedMessage?.message?.protocolMessage?.editedMessage) {
            cur = cur.editedMessage.message.protocolMessage.editedMessage;
            guard++;
            continue;
        }
        if (cur.protocolMessage?.editedMessage) {
            cur = cur.protocolMessage.editedMessage;
            guard++;
            continue;
        }

        // 2. Tangani Kontainer Struktural Biasa
        const k = PURE_STRUCT_KEYS.find((key) => cur[key]);
        if (!k) break;
        cur = cur[k].message || cur[k];
        guard++;
    }
    return cur;
};

// ── DEKRIPSI SECRET ENCRYPTED MESSAGE (HKDF SHA-256 + AES-256-GCM) ───────────
const SECRET_CONTEXT = {
    EVENT_EDIT: 'Event Edit',
    MESSAGE_EDIT: 'Message Edit',
    POLL_EDIT: 'Poll Edit',
    POLL_ADD_OPTION: 'Poll Edit',
    1: 'Event Edit',
    2: 'Message Edit'
};

function secretEncTypeName(value) {
    if (typeof value === 'string') return value;
    try {
        const { proto } = require('@whiskeysockets/baileys');
        return proto.Message.SecretEncryptedMessage.SecretEncType[value] ?? value;
    } catch {
        return value;
    }
}

function findMessageSecret(node, depth = 0, maxDepth = 12) {
    if (!node || typeof node !== 'object' || depth > maxDepth) return null;
    if (node.messageContextInfo?.messageSecret) {
        return node.messageContextInfo.messageSecret;
    }
    for (const value of Object.values(node)) {
        if (value && typeof value === 'object') {
            const found = findMessageSecret(value, depth + 1, maxDepth);
            if (found) return found;
        }
    }
    return null;
}

async function loadTargetSecret(targetKey, chatJid) {
    if (!targetKey?.id) return null;
    try {
        let targetMsg = null;
        if (global.getMessageFromCacheAsync) {
            targetMsg = await global.getMessageFromCacheAsync(targetKey.id);
        }
        if (!targetMsg) {
            const db = require('../../lib/db');
            targetMsg = await db.getMessage(targetKey.id);
        }
        if (!targetMsg) return null;

        const secretRaw = findMessageSecret(targetMsg.message || targetMsg);
        if (!secretRaw) return null;

        const messageSecret = Buffer.isBuffer(secretRaw)
            ? secretRaw
            : Buffer.from(secretRaw, typeof secretRaw === 'string' ? 'base64' : undefined);

        if (messageSecret.length !== 32) return null;

        const senderJid = targetMsg.key?.participant || targetKey.participant || targetMsg.key?.remoteJid || targetKey.remoteJid || chatJid;
        if (!senderJid) return null;

        return {
            messageSecret,
            senderJid
        };
    } catch (_) {
        return null;
    }
}

function decryptSecretMessage(secretMsg, target, type) {
    try {
        const targetId = secretMsg?.targetMessageKey?.id;
        if (!targetId || !secretMsg?.encPayload || !secretMsg?.encIv || !target?.messageSecret) {
            return null;
        }

        const typeName = secretEncTypeName(type);
        const context = SECRET_CONTEXT[typeName] || SECRET_CONTEXT[type] || 'Message Edit';

        const messageSecret = target.messageSecret;
        const senderJid = target.senderJid;

        const info = Buffer.concat([
            Buffer.from(targetId, 'utf8'),
            Buffer.from(senderJid, 'utf8'),
            Buffer.from(senderJid, 'utf8'),
            Buffer.from(context, 'utf8')
        ]);

        const key = crypto.hkdfSync('sha256', messageSecret, Buffer.alloc(0), info, 32);

        const encPayload = Buffer.isBuffer(secretMsg.encPayload)
            ? secretMsg.encPayload
            : Buffer.from(secretMsg.encPayload, 'base64');
        const encIv = Buffer.isBuffer(secretMsg.encIv)
            ? secretMsg.encIv
            : Buffer.from(secretMsg.encIv, 'base64');

        if (encIv.length !== 12 || encPayload.length < 16) return null;

        const authTag = encPayload.subarray(-16);
        const ciphertext = encPayload.subarray(0, -16);

        const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key), encIv);
        decipher.setAuthTag(authTag);

        const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        const { proto } = require('@whiskeysockets/baileys');
        const decoded = proto.Message.decode(plaintext);

        return proto.Message.toObject(decoded, {
            enums: Number,
            longs: Number,
            bytes: String,
            defaults: false
        });
    } catch (e) {
        return null;
    }
}

async function decryptSecretEnvelope(msgObj, chatJid) {
    if (!msgObj || typeof msgObj !== 'object') return msgObj;

    const findSecrets = (node, depth = 0, out = []) => {
        if (!node || typeof node !== 'object' || depth > 10) return out;
        if (node.secretEncryptedMessage) out.push(node.secretEncryptedMessage);
        for (const val of Object.values(node)) {
            if (val && typeof val === 'object') findSecrets(val, depth + 1, out);
        }
        return out;
    };

    const secrets = findSecrets(msgObj);
    if (!secrets.length) return msgObj;

    let current = msgObj;
    for (const secret of secrets) {
        const targetKey = secret.targetMessageKey;
        if (!targetKey?.id) continue;

        const target = await loadTargetSecret(targetKey, chatJid);
        if (!target) continue;

        const decrypted = decryptSecretMessage(secret, target, secret.secretEncType);
        if (!decrypted) continue;

        const replaceEnvelope = (node) => {
            if (!node || typeof node !== 'object') return node;
            if (node.secretEncryptedMessage === secret) return decrypted;
            if (Array.isArray(node)) return node.map(replaceEnvelope);
            const copy = { ...node };
            for (const [k, v] of Object.entries(copy)) {
                if (v && typeof v === 'object') copy[k] = replaceEnvelope(v);
            }
            return copy;
        };
        current = replaceEnvelope(current);
    }
    return current;
}

/**
 * Deep Clone objek dengan dukungan penuh Buffer dan Uint8Array.
 */
const deepClone = (item) => {
    if (item === null || typeof item !== 'object') return item;
    if (Buffer.isBuffer(item)) return Buffer.from(item);
    if (item instanceof Uint8Array) return Buffer.from(item);
    if (Array.isArray(item)) return item.map(deepClone);
    if (item.type === 'Buffer' && Array.isArray(item.data)) return Buffer.from(item.data);
    
    const copy = {};
    for (const key of Object.keys(item)) {
        copy[key] = deepClone(item[key]);
    }
    return copy;
};

/**
 * Pembersih artefak dan noise internal Baileys.
 */
const cleanPayload = (obj) => {
    if (!obj || typeof obj !== 'object') return obj;

    const deepClean = (o) => {
        // Normalisasi Buffer media hash & key menjadi base64 string ringkas (sesuai standar protobuf)
        const mediaByteKeys = ['fileSha256', 'fileEncSha256', 'mediaKey', 'jpegThumbnail', 'messageSecret'];
        for (const mk of mediaByteKeys) {
            if (o[mk]) {
                if (Buffer.isBuffer(o[mk])) {
                    o[mk] = o[mk].toString('base64');
                } else if (o[mk] && typeof o[mk] === 'object' && o[mk].type === 'Buffer' && Array.isArray(o[mk].data)) {
                    o[mk] = Buffer.from(o[mk].data).toString('base64');
                }
            }
        }

        if (o.contextInfo) {
            const ctx = o.contextInfo;
            delete ctx.disappearingMode;
            delete ctx.ephemeralSettingTimestamp;
            if (ctx.pairedMediaType === 'NOT_PAIRED_MEDIA' || ctx.pairedMediaType === 0) {
                delete ctx.pairedMediaType;
            }
            if (ctx.deviceListMetadata && typeof ctx.deviceListMetadata === 'object' && Object.keys(ctx.deviceListMetadata).length === 0) {
                delete ctx.deviceListMetadata;
                delete ctx.deviceListMetadataVersion;
            }
            // Bersihkan field array kosong bawaan parser
            ['mentionedJid', 'groupMentions', 'statusAttributions'].forEach(key => {
                if (Array.isArray(ctx[key]) && ctx[key].length === 0) {
                    delete ctx[key];
                }
            });
            if (ctx.remoteJid === '') delete ctx.remoteJid;
            if (ctx.participant === '') delete ctx.participant;
            if (ctx.stanzaId === '') delete ctx.stanzaId;
            if (ctx.quotedMessage && typeof ctx.quotedMessage === 'object' && Object.keys(ctx.quotedMessage).length === 0) {
                delete ctx.quotedMessage;
            }
            if (Object.keys(ctx).length === 0) delete o.contextInfo;
        }

        for (const key of Object.keys(o)) {
            if (o[key] === undefined) {
                delete o[key];
                continue;
            }
            // Hapus array kosong yang tidak berpengaruh pada render pesan
            if (Array.isArray(o[key]) && o[key].length === 0 && (
                key === 'threadId' || 
                key === 'interactiveAnnotations' || 
                key === 'annotations' || 
                key === 'processedVideos' ||
                key === 'labels' ||
                key === 'scanLengths'
            )) {
                delete o[key];
                continue;
            }
            if (key === 'externalShareFullVideoDurationInSeconds' && o[key] === 0) {
                delete o[key];
                continue;
            }
            if (typeof o[key] === 'object' && o[key] !== null) deepClean(o[key]);
        }
    };
    deepClean(obj);
    return obj;
};

/**
 * Auto-Repair & Synthesis Engine.
 * Melengkapi metadata yang hilang jika pesan diambil dari fallback quotedMessage.
 */
function autoRepairMessage(capture, from, isGroup) {
    if (!capture || typeof capture !== 'object') return capture;

    // 0. Auto-Wrap root richResponseMessage into botForwardedMessage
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

    const isAiRich = !!(capture.botForwardedMessage || capture.richResponseMessage);

    // 1. Auto-Repair AI Rich Message (Meta AI)
    if (isAiRich) {
        // Cari messageContextInfo yang sudah ada (bisa di root atau di dalam botForwardedMessage.message)
        let ctx = capture.messageContextInfo || capture.botForwardedMessage?.message?.messageContextInfo;
        if (!ctx) {
            ctx = {};
            if (capture.botForwardedMessage?.message) {
                capture.botForwardedMessage.message.messageContextInfo = ctx;
            } else {
                capture.messageContextInfo = ctx;
            }
        }

        // deviceListMetadata bersih
        ctx.deviceListMetadata = {};
        ctx.deviceListMetadataVersion = 2;


        if (!ctx.botMetadata) ctx.botMetadata = {};
        // Jaga imagineMetadata hanya jika memang ada di pesan aslinya


        if (!ctx.botMetadata.verificationMetadata?.proofs?.length) {
            ctx.botMetadata.verificationMetadata = {
                proofs: [{
                    version: 1,
                    useCase: 1,
                    signature: META_SIG,
                    certificateChain: [META_C1, META_C2]
                }]
            };
        } else {
            // Jaga signature & certificateChain tetap sebagai string base64 yang bersih
            ctx.botMetadata.verificationMetadata.proofs = ctx.botMetadata.verificationMetadata.proofs.map(p => ({
                version: p.version || 1,
                useCase: (p.useCase === 'WA_BOT_MSG' || p.useCase === 1) ? 1 : Number(p.useCase || 1),
                signature: Buffer.isBuffer(p.signature) ? p.signature.toString('base64') : String(p.signature),
                certificateChain: Array.isArray(p.certificateChain) 
                    ? p.certificateChain.map(c => Buffer.isBuffer(c) ? c.toString('base64') : String(c))
                    : [META_C1, META_C2]
            }));
        }

        // Normalisasi enum integer pada richResponseMessage
        const rich = capture.botForwardedMessage?.message?.richResponseMessage || capture.richResponseMessage;
        if (rich) {
            // Enum mapping: string → integer
            const typeMap = {
                'AI_RICH_RESPONSE_TYPE_STANDARD': 1,
                'AI_RICH_RESPONSE_TEXT': 2,
                'AI_RICH_RESPONSE_CODE': 3,
                'AI_RICH_RESPONSE_IMAGE': 4,
                'AI_RICH_RESPONSE_TABLE': 5,
            };
            if (typeof rich.messageType === 'string') {
                rich.messageType = typeMap[rich.messageType] || 1;
            }
            if (!rich.messageType) rich.messageType = 1;

            if (Array.isArray(rich.submessages)) {
                rich.submessages.forEach(sub => {
                    if (typeof sub.messageType === 'string') {
                        sub.messageType = typeMap[sub.messageType] || 2;
                    }
                });
            }

            // Fix unifiedResponse.data: harus Buffer untuk protobuf bytes field
            // DB menyimpan sebagai base64 string, au10.js membuat sebagai Buffer
            if (rich.unifiedResponse && rich.unifiedResponse.data) {
                if (typeof rich.unifiedResponse.data === 'string') {
                    // Data dari DB adalah base64 encoded, konversi ke Buffer
                    rich.unifiedResponse.data = Buffer.from(rich.unifiedResponse.data, 'base64');
                }
            }

            // Pertahankan contextInfo di dalam richResponseMessage jika ada
            if (rich.contextInfo) {
                if (rich.contextInfo.forwardOrigin === 'META_AI') {
                    rich.contextInfo.forwardOrigin = 4;
                }
            }
        }

        // Pastikan messageContextInfo ada di ROOT, bukan di dalam botForwardedMessage.message
        // au10.js menempatkan messageContextInfo di root level, bukan di dalam botForwardedMessage
        if (capture.botForwardedMessage?.message?.messageContextInfo && !capture.messageContextInfo) {
            capture.messageContextInfo = capture.botForwardedMessage.message.messageContextInfo;
            delete capture.botForwardedMessage.message.messageContextInfo;
        }

        // GenAIFilePrimitive: lengkapi previewMedia/highResMedia pada unifiedResponseMutation
        try { require('../../lib/aiRichGuard').normalizeMutation(capture); } catch (_) {}
    }

    // 2. Auto-Inject Fresh Secret untuk Pesan Interaktif
    const needsSecret = !!(
        capture.buttonsMessage || 
        capture.templateMessage || 
        capture.listMessage || 
        capture.interactiveMessage
    );
    if (needsSecret) {
        if (!capture.messageContextInfo) capture.messageContextInfo = {};
        if (!capture.messageContextInfo.messageSecret) {
            capture.messageContextInfo.messageSecret = "___CRYPTO_RANDOM_BYTES___";
        }
    }

    // 3. Auto-Repair & Normalisasi Pesan Polling (Poll)
    const pollKey = ['pollCreationMessageV2', 'pollCreationMessageV5', 'pollCreationMessageV3', 'pollCreationMessage', 'pollCreationOptionImageMessage'].find(k => capture[k]);
    if (pollKey) {
        if (!capture.messageContextInfo) capture.messageContextInfo = {};
        if (!capture.messageContextInfo.messageSecret) {
            capture.messageContextInfo.messageSecret = "___CRYPTO_RANDOM_BYTES___";
        } else if (typeof capture.messageContextInfo.messageSecret === 'string' && capture.messageContextInfo.messageSecret !== "___CRYPTO_RANDOM_BYTES___") {
            capture.messageContextInfo.messageSecret = Buffer.from(capture.messageContextInfo.messageSecret, 'base64');
        }
    }

    // 4. Pastikan semua messageSecret string terkonversi ke Buffer jika base64
    if (capture.messageContextInfo?.messageSecret && typeof capture.messageContextInfo.messageSecret === 'string' && capture.messageContextInfo.messageSecret !== "___CRYPTO_RANDOM_BYTES___") {
        capture.messageContextInfo.messageSecret = Buffer.from(capture.messageContextInfo.messageSecret, 'base64');
    }

    // 5. SENDER KEY HANDLING:
    // Pertahankan senderKeyDistributionMessage asli dari pesan jika ada (format string base64)
    if (capture.senderKeyDistributionMessage?.axolotlSenderKeyDistributionMessage) {
        if (Buffer.isBuffer(capture.senderKeyDistributionMessage.axolotlSenderKeyDistributionMessage)) {
            capture.senderKeyDistributionMessage.axolotlSenderKeyDistributionMessage = capture.senderKeyDistributionMessage.axolotlSenderKeyDistributionMessage.toString('base64');
        }
    }

    return capture;
}

/**
 * Universal JS Serializer.
 * Mengonversi objek JavaScript/Protobuf menjadi kode JS string yang valid, rapi, dan mudah dibaca.
 */
const stringifyToJS = (obj, indent = '', seen = new WeakSet()) => {
    if (obj === null) return 'null';
    if (obj === undefined) return 'undefined';

    if (typeof obj === 'string') {
        // Deteksi Base64 JSON (misal unifiedResponse data)
        if (obj.startsWith('ey') && obj.length > 40) {
            try {
                const decoded = Buffer.from(obj, 'base64').toString('utf8');
                if (decoded.startsWith('{') && (decoded.includes('response_id') || decoded.includes('sections'))) {
                    const parsed = JSON.parse(decoded);
                    return `Buffer.from(JSON.stringify(${stringifyToJS(parsed, indent, seen)})).toString('base64')`;
                }
            } catch (e) {}
        }
        return JSON.stringify(obj);
    }

    if (typeof obj === 'number' || typeof obj === 'boolean') return String(obj);

    if (Buffer.isBuffer(obj)) {
        try {
            const decoded = obj.toString('utf8');
            if (decoded.startsWith('{') && (decoded.includes('response_id') || decoded.includes('sections'))) {
                const parsed = JSON.parse(decoded);
                return `Buffer.from(JSON.stringify(${stringifyToJS(parsed, indent, seen)})).toString('base64')`;
            }
        } catch (e) {}
        return `Buffer.from('${obj.toString('base64')}', 'base64')`;
    }

    if (obj instanceof Uint8Array) {
        try {
            const decoded = Buffer.from(obj).toString('utf8');
            if (decoded.startsWith('{') && (decoded.includes('response_id') || decoded.includes('sections'))) {
                const parsed = JSON.parse(decoded);
                return `Buffer.from(JSON.stringify(${stringifyToJS(parsed, indent, seen)})).toString('base64')`;
            }
        } catch (e) {}
        return `Buffer.from('${Buffer.from(obj).toString('base64')}', 'base64')`;
    }

    if (Array.isArray(obj)) {
        if (obj.length === 0) return '[]';
        const innerIndent = indent + '  ';
        const items = obj.map(item => innerIndent + stringifyToJS(item, innerIndent, seen));
        return `[\n${items.join(',\n')}\n${indent}]`;
    }

    if (typeof obj === 'object') {
        if (seen.has(obj)) return '"[Circular]"';
        seen.add(obj);

        // Penanganan objek Buffer format JSON { type: 'Buffer', data: [...] }
        if (obj.type === 'Buffer' && Array.isArray(obj.data)) {
            return `Buffer.from('${Buffer.from(obj.data).toString('base64')}', 'base64')`;
        }

        // Penanganan Long / 64-bit integer
        if (obj.constructor?.name === 'Long' || ('low' in obj && 'high' in obj)) {
            const num = typeof obj.toNumber === 'function' ? obj.toNumber() : (obj.high ? (obj.low + obj.high * 0x100000000) : obj.low);
            return String(num ?? 0);
        }

        const keys = Object.keys(obj);
        const validKeys = keys.filter(k => obj[k] !== undefined);
        if (validKeys.length === 0) return '{}';

        const innerIndent = indent + '  ';
        const props = validKeys.map(k => {
            const keyStr = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
            return innerIndent + keyStr + ': ' + stringifyToJS(obj[k], innerIndent, seen);
        });
        return `{\n${props.join(',\n')}\n${indent}}`;
    }

    return 'null';
};

/**
 * Universal XML Transport Node Generator.
 * Menghasilkan additionalNodes untuk Interactive Messages, Buttons, List, Cards, Meta AI, dan Polling.
 */
function generateAdditionalNodes(msg) {
    if (!msg) return [];
    
    // 1. Native Flow Buttons & Interactive Buttons
    if (msg.interactiveMessage?.nativeFlowMessage) {
        const buttons = msg.interactiveMessage.nativeFlowMessage.buttons || [];
        const buttonNames = buttons.map(b => b.name).filter(Boolean);
        const mainName = buttonNames.length === 1 ? buttonNames[0] : 'mixed';
        return [{
            tag: "biz",
            attrs: {},
            content: [{
                tag: "interactive",
                attrs: { type: "native_flow", v: "1" },
                content: [{
                    tag: "native_flow",
                    attrs: { name: mainName }
                }]
            }]
        }];
    }

    // 2. Carousel / Multi-Card Messages
    if (msg.interactiveMessage?.carouselMessage || msg.cardsMessage) {
        return [{
            tag: "biz",
            attrs: {},
            content: [{
                tag: "interactive",
                attrs: { type: "carousel", v: "1" },
                content: [{
                    tag: "carousel",
                    attrs: {}
                }]
            }]
        }];
    }

    // 3. Meta AI Rich Response (richResponseMessage): tidak memerlukan additionalNodes jika sudah ada botForwardedMessage & messageContextInfo (cukup {})
    if (msg.botInvokeMessage) {
        return [{
            tag: "bot",
            attrs: { biz_bot: "1" }
        }];
    }

    if (msg.botForwardedMessage || msg.botInvokeMessage) {
        return [{
            tag: "bot",
            attrs: { biz_bot: "1" }
        }];
    }

    // 4. Poll Creation Message (Wajib meta node agar server WA mendispatch ke HP)
    if (msg.pollCreationMessage || msg.pollCreationMessageV2 || msg.pollCreationMessageV3 || msg.pollCreationMessageV5 || msg.pollCreationOptionImageMessage) {
        return [{
            tag: "meta",
            attrs: { polltype: "creation" }
        }];
    }

    // 5. Event Message
    if (msg.eventMessage) {
        return [{
            tag: "meta",
            attrs: { event_type: "creation" }
        }];
    }

    // 6. Group Status (Status Grup V1/V2 & Audio Status Mention)
    const isGroupStatus = !!(
        msg.groupStatusMessage ||
        msg.groupStatusMessageV2 ||
        msg.imageMessage?.contextInfo?.isGroupStatus ||
        msg.videoMessage?.contextInfo?.isGroupStatus ||
        msg.extendedTextMessage?.contextInfo?.isGroupStatus ||
        msg.audioMessage?.contextInfo?.isGroupStatus ||
        msg.documentMessage?.contextInfo?.isGroupStatus
    );
    if (isGroupStatus) {
        return [{
            tag: "meta",
            attrs: { is_group_status: "true" }
        }];
    }
    if (msg.groupStatusMentionMessage) {
        return [{
            tag: "meta",
            attrs: { is_group_status_mention: "true" }
        }];
    }

    return [];
}

/**
 * Sanitasi additionalNodes dari atribut berbahaya yang hanya valid untuk pengiriman pertama.
 */
function sanitizeAdditionalNodes(nodes) {
    if (!Array.isArray(nodes)) return [];
    return nodes
        .filter(n => n && n.tag)
        .map(n => {
            if (n.tag === 'bot') {
                const attrs = n.attrs || {};
                if (attrs.edit === 'first') {
                    return {
                        tag: 'bot',
                        attrs: {
                            edit: 'first',
                            edit_target_id: attrs.edit_target_id || '',
                            sender_timestamp_ms: attrs.sender_timestamp_ms || '0'
                        }
                    };
                }
                const cleanAttrs = {};
                for (const [k, v] of Object.entries(attrs)) {
                    if (!['edit', 'read', 'target_id', 'edit_target_id', 'sender_timestamp_ms'].includes(k)) {
                        cleanAttrs[k] = v;
                    }
                }
                if (Object.keys(cleanAttrs).length === 0) cleanAttrs.biz_bot = '1';
                return { tag: 'bot', attrs: cleanAttrs };
            }
            if (n.tag === 'meta') {
                const attrs = n.attrs || {};
                if (attrs.read === 'true' && attrs.target_id) {
                    return { tag: 'meta', attrs: { read: 'true', target_id: attrs.target_id } };
                }
                if (attrs.polltype || attrs.event_type || attrs.is_group_status || attrs.is_group_status_mention) return n;
                return null;
            }
            return n;
        })
        .filter(Boolean);
}

/**
 * Deteksi nama tipe pesan utama dari objek payload.
 * @param {object} msg
 * @param {{included?:number, expected?:number, role?:string}|null} [albumInfo] info child album
 */
function detectMessageType(msg, albumInfo = null) {
    if (!msg || typeof msg !== 'object') return 'unknown';
    if (msg.botForwardedMessage) return 'botForwardedMessage (AI Rich)';
    if (msg.botInvokeMessage) return 'botInvokeMessage (Meta AI)';
    if (msg.interactiveMessage) return 'interactiveMessage';
    if (msg.groupStatusMessageV2) return 'groupStatusMessageV2 (Group Status V2 / Border Ungu)';
    if (msg.groupStatusMessage) return 'groupStatusMessage (Group Status)';
    if (msg.groupStatusMentionMessage) return 'groupStatusMentionMessage (Audio Group Status)';
    if (msg.imageMessage) return msg.imageMessage.contextInfo?.isGroupStatus ? 'imageMessage (Group Status V2)' : 'imageMessage';
    if (msg.videoMessage) return msg.videoMessage.contextInfo?.isGroupStatus ? 'videoMessage (Group Status V2)' : 'videoMessage';
    if (msg.audioMessage) return msg.audioMessage.contextInfo?.isGroupStatus ? (msg.audioMessage.ptt ? 'audioMessage (Voice Note Status)' : 'audioMessage (Audio Status)') : (msg.audioMessage.ptt ? 'audioMessage (Voice Note/PTT)' : 'audioMessage');
    if (msg.documentMessage || msg.documentWithCaptionMessage) return 'documentMessage';
    if (msg.stickerMessage) return 'stickerMessage';
    if (msg.pollCreationMessageV2) return 'pollCreationMessageV2 (Anonymous Poll)';
    if (msg.pollCreationMessageV5) return 'pollCreationMessageV5 (Secret Poll)';
    if (msg.pollCreationMessageV3) return 'pollCreationMessageV3 (Single Choice)';
    if (msg.pollCreationMessage) return 'pollCreationMessage (Multiple Choice)';
    if (msg.pollCreationOptionImageMessage) return 'pollCreationOptionImageMessage (Image Poll)';
    if (msg.extendedTextMessage) return msg.extendedTextMessage.contextInfo?.isGroupStatus ? 'extendedTextMessage (Group Status V2)' : 'extendedTextMessage';
    if (msg.conversation) return 'conversation';
    if (msg.reactionMessage) return 'reactionMessage';
    if (msg.albumMessage) {
        const exp = msg.albumMessage.expectedImageCount || 0;
        const expV = msg.albumMessage.expectedVideoCount || 0;
        if (albumInfo?.included) {
            const tag = albumInfo.role === 'child' ? 'child→album' : 'parent';
            const kurang = albumInfo.included < albumInfo.expected ? ` ⚠️${albumInfo.included}/${albumInfo.expected}` : '';
            return `albumMessage (Grouped Media ${albumInfo.included}× [${tag}]${kurang})`;
        }
        return `albumMessage (Grouped Media ${exp} img + ${expV} vid — TANPA CHILD)`;
    }
    if (msg.commentMessage) return 'commentMessage';
    if (msg.encCommentMessage) return 'encCommentMessage (Encrypted Comment)';
    if (msg.secretEncryptedMessage) return 'secretEncryptedMessage (Newsletter/Encrypted)';
    if (msg.stickerPackMessage) return 'stickerPackMessage';
    if (msg.lottieStickerMessage) return 'lottieStickerMessage';
    if (msg.placeholderMessage) return 'placeholderMessage';
    if (msg.pinInChatMessage) return 'pinInChatMessage';
    if (msg.keepInChatMessage) return 'keepInChatMessage';
    if (msg.questionResponseMessage) return 'questionResponseMessage';
    if (msg.statusQuestionAnswerMessage) return 'statusQuestionAnswerMessage';
    if (msg.scheduledCallCreationMessage) return 'scheduledCallCreationMessage';
    if (msg.newsletterAdminInviteMessage) return 'newsletterAdminInviteMessage';
    if (msg.interactiveResponseMessage) return 'interactiveResponseMessage';
    if (msg.listResponseMessage) return 'listResponseMessage';
    if (msg.buttonsResponseMessage) return 'buttonsResponseMessage';
    if (msg.templateButtonReplyMessage) return 'templateButtonReplyMessage';
    if (msg.pollUpdateMessage) return 'pollUpdateMessage';
    if (msg.pollVoteMessage) return 'pollVoteMessage';
    if (msg.pollResultSnapshotMessage) return 'pollResultSnapshotMessage';
    if (msg.productMessage) return 'productMessage';
    if (msg.orderMessage) return 'orderMessage';
    if (msg.invoiceMessage) return 'invoiceMessage';
    if (msg.locationMessage || msg.liveLocationMessage) return 'locationMessage';
    if (msg.contactMessage || msg.contactsArrayMessage) return 'contactMessage';
    if (msg.groupInviteMessage) return 'groupInviteMessage';
    const keys = Object.keys(msg).filter(k => k !== 'senderKeyDistributionMessage' && k !== 'messageContextInfo');
    return keys[0] || 'unknown';
}

function getRealMessage(message) {
    if (!message) return null;
    if (message.ephemeralMessage) return getRealMessage(message.ephemeralMessage.message);
    if (message.viewOnceMessage) return getRealMessage(message.viewOnceMessage.message);
    if (message.viewOnceMessageV2) return getRealMessage(message.viewOnceMessageV2.message);
    if (message.viewOnceMessageV2Extension) return getRealMessage(message.viewOnceMessageV2Extension.message);
    if (message.documentWithCaptionMessage) return getRealMessage(message.documentWithCaptionMessage.message);
    if (message.groupStatusMessage) return getRealMessage(message.groupStatusMessage.message);
    if (message.groupStatusMessageV2) return getRealMessage(message.groupStatusMessageV2.message);
    if (message.pollCreationMessageV4) return getRealMessage(message.pollCreationMessageV4.message);
    if (message.deviceSentMessage) return getRealMessage(message.deviceSentMessage.message);
    if (message.futureProofMessage) return getRealMessage(message.futureProofMessage.message);
    if (message.associatedChildMessage) return getRealMessage(message.associatedChildMessage.message);
    if (message.editedMessage?.message?.protocolMessage?.editedMessage) return getRealMessage(message.editedMessage.message.protocolMessage.editedMessage);
    if (message.protocolMessage?.editedMessage) return getRealMessage(message.protocolMessage.editedMessage);
    return message;
}

function findContextInfo(message) {
    if (!message) return null;
    const real = getRealMessage(message);
    if (!real) return null;
    for (const key of Object.keys(real)) {
        if (real[key] && typeof real[key] === 'object' && real[key].contextInfo) {
            return real[key].contextInfo;
        }
    }
    return null;
}

/* ══════════════════════════════════════════════════════════════════════════════
 * ALBUM MESSAGE (MEDIA_ALBUM) — pencarian child & pembangun kode relay
 * ──────────────────────────────────────────────────────────────────────────────
 * Struktur nyata di store (terverifikasi 16 Sep 2026, bot1):
 *   PARENT : { albumMessage: { expectedImageCount: N, expectedVideoCount: M },
 *              messageContextInfo: { messageSecret } }
 *            → TIDAK punya imageMessage sama sekali.
 *   CHILD  : { imageMessage|videoMessage: {...},
 *              messageContextInfo: { messageSecret,
 *                messageAssociation: { associationType: 'MEDIA_ALBUM' | 1,
 *                  parentMessageKey: { remoteJid, fromMe, id: <id parent> } } } }
 *            → root-level media (Baileys sudah membuka associatedChildMessage).
 *
 * `messageIndex` TIDAK diisi WhatsApp (undefined di 119/119 child) → urutan album
 * direkonstruksi dari timestamp child (naik = urutan kirim).
 * ══════════════════════════════════════════════════════════════════════════════ */

// Nama enum MessageAssociation (WAProto) ↔ nilai numerik
const ASSOCIATION_TYPES = {
    UNKNOWN: 0, MEDIA_ALBUM: 1, BOT_PLUGIN: 2, EVENT_COVER_IMAGE: 3, STATUS_POLL: 4,
    HD_VIDEO_DUAL_UPLOAD: 5, STATUS_EXTERNAL_RESHARE: 6, MEDIA_POLL: 7, STATUS_ADD_YOURS: 8,
    STATUS_NOTIFICATION: 9, HD_IMAGE_DUAL_UPLOAD: 10, STICKER_ANNOTATION: 11, MOTION_PHOTO: 12,
    STATUS_LINK_ACTION: 13, VIEW_ALL_REPLIES: 14, STATUS_ADD_YOURS_AI_IMAGINE: 15,
    STATUS_QUESTION: 16, STATUS_ADD_YOURS_DIWALI: 17, STATUS_REACTION: 18,
    HEVC_VIDEO_DUAL_UPLOAD: 19, POLL_ADD_OPTION: 20
};
const MEDIA_ALBUM_TYPE = ASSOCIATION_TYPES.MEDIA_ALBUM;

/** Kunci media yang mungkin jadi isi child album / media poll. */
const MEDIA_PAYLOAD_KEYS = [
    'imageMessage', 'videoMessage', 'ptvMessage', 'audioMessage',
    'documentMessage', 'documentWithCaptionMessage', 'stickerMessage'
];

/**
 * Normalisasi associationType: store bisa berisi NAMA enum (hasil decode WhatsApp,
 * mis. 'MEDIA_ALBUM') ATAU angka (hasil relay bot kita, mis. 1).
 */
function normalizeAssociationType(value) {
    if (value === undefined || value === null) return null;
    if (typeof value === 'number') return value;
    const s = String(value);
    if (/^\d+$/.test(s)) return Number(s);
    return Object.prototype.hasOwnProperty.call(ASSOCIATION_TYPES, s) ? ASSOCIATION_TYPES[s] : s;
}

/** Ambil messageAssociation dari pesan (root atau di dalam associatedChildMessage). */
function getMessageAssociation(message) {
    if (!message || typeof message !== 'object') return null;
    const real = getRealMessage(message);
    return message.messageContextInfo?.messageAssociation
        || real?.messageContextInfo?.messageAssociation
        || message.associatedChildMessage?.message?.messageContextInfo?.messageAssociation
        || null;
}

/** ID parent dari messageAssociation pesan apa pun. */
function getAssociationParentId(message) {
    return getMessageAssociation(message)?.parentMessageKey?.id || null;
}

/** True jika pesan adalah child album (associationType MEDIA_ALBUM). */
function isMediaAlbumChild(message) {
    const assoc = getMessageAssociation(message);
    if (!assoc?.parentMessageKey?.id) return false;
    return normalizeAssociationType(assoc.associationType) === MEDIA_ALBUM_TYPE;
}

/** Ambil kunci media + payload-nya dari sebuah pesan (child album / media tunggal). */
function extractMediaPayload(message) {
    if (!message || typeof message !== 'object') return null;
    for (const key of MEDIA_PAYLOAD_KEYS) {
        if (message[key]) return { key, payload: message[key] };
    }
    return null;
}

/**
 * Buang artefak decoy antiCRM dari payload yang akan dikompilasi.
 * Decoy skmsg di-MERGE oleh Object.assign ke pesan asli, sehingga pesan asli
 * (mis. album parent) bisa membawa `reactionMessage` hantu ber-id 'XEZBOT0…'.
 * Kalau ikut dikompilasi, relay akan mengirim reaksi nyasar ke chat tujuan.
 */
function stripDecoyArtifacts(capture) {
    if (!capture || typeof capture !== 'object') return { capture, stripped: [] };
    const stripped = [];
    let isDecoyGhost = false;
    try {
        const { isDecoyGhostId } = require('../../lib/antiCrm');
        isDecoyGhost = typeof isDecoyGhostId === 'function' && isDecoyGhostId(capture.reactionMessage?.key?.id);
    } catch (_) {
        isDecoyGhost = typeof capture.reactionMessage?.key?.id === 'string'
            && capture.reactionMessage.key.id.startsWith('XEZBOT0');
    }
    if (isDecoyGhost) {
        const substantive = Object.keys(capture).filter(k => ![
            'reactionMessage', 'messageContextInfo', 'senderKeyDistributionMessage'
        ].includes(k));
        if (substantive.length > 0) {
            delete capture.reactionMessage;
            stripped.push('reactionMessage(decoy)');
        }
    }
    return { capture, stripped };
}

/**
 * Normalisasi timestamp ke MILIDETIK.
 * Sumber campur: `msg.messageTimestamp` Baileys = DETIK, sedangkan SQLite/disk = ms.
 * Tanpa normalisasi, urutan child album jadi salah (cover album bisa tertukar).
 */
function toMs(ts) {
    const n = Number(ts) || 0;
    if (n <= 0) return 0;
    return n < 1e12 ? Math.round(n * 1000) : Math.round(n);
}

/**
 * Kumpulkan SEMUA child yang ter-asosiasi ke parentId (bukan hanya yang pertama).
 * Sumber: cache memori bot → messageCache → disk data/associations → SQLite.
 *
 * @param {string} parentId
 * @param {{aroundTs?: number}} [opts] aroundTs (ms) = perkiraan waktu pesan,
 *        dipakai untuk mempersempit jendela query SQLite.
 * @returns {Promise<Array<{id: string, timestamp: number, message: object}>>}
 */
async function findAssociatedChildMessages(parentId, opts = {}) {
    if (!parentId) return [];
    const found = new Map();

    const push = (id, message, timestamp) => {
        if (!message || typeof message !== 'object') return;
        if (getAssociationParentId(message) !== parentId) return;
        const key = String(id || message?.key?.id || `anon-${found.size}`);
        if (found.has(key)) return;
        found.set(key, { id: key, timestamp: toMs(timestamp), message });
    };

    // 1. Cache asosiasi memori (bentuk BARU: array; bentuk LAMA: objek tunggal)
    try {
        const cached = global.associationCache?.get?.(parentId);
        if (Array.isArray(cached)) {
            for (const entry of cached) {
                push(entry?.id || entry?.key?.id, entry?.message || entry, entry?.timestamp || entry?.messageTimestamp);
            }
        } else if (cached) {
            push(cached?.key?.id, cached?.message || cached, cached?.messageTimestamp);
        }
    } catch (_) {}

    // 2. messageCache memori (semua pesan yang masih tersimpan)
    try {
        if (global.messageCache) {
            for (const [id, entry] of global.messageCache) {
                push(id, entry?.message || entry, entry?.messageTimestamp || entry?.timestamp);
            }
        }
    } catch (_) {}

    // 3. Disk: data/associations/<parentId>.json (array baru / objek tunggal lama)
    try {
        const raw = readDataFile('associations', `${parentId}.json`);
        if (raw) {
            const parsed = JSON.parse(raw);
            const list = Array.isArray(parsed) ? parsed : [parsed];
            for (const entry of list) {
                push(entry?.key?.id || entry?.id, entry?.message || entry, entry?.messageTimestamp || entry?.timestamp);
            }
        }
    } catch (_) {}

    // 4. SQLite (semua child, diurutkan timestamp naik)
    try {
        const db = require('../../lib/db');
        if (typeof db?.findAssociatedChildMessages === 'function') {
            const rows = await db.findAssociatedChildMessages(parentId, global.botNumber, {
                aroundTs: opts.aroundTs
            });
            for (const row of rows || []) {
                push(row.id, row.message, row.timestamp);
            }
        }
    } catch (_) {}

    return [...found.values()].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
}

/**
 * Cari pesan PARENT album dari store (untuk kasus user me-reply salah satu child).
 * Mendukung pesan sementara (ephemeralMessage) & viewOnceMessage.
 */
async function findAlbumParentMessage(parentId) {
    if (!parentId) return null;
    try {
        if (global.messageCache?.has?.(parentId)) {
            const hit = global.messageCache.get(parentId);
            const real = getRealMessage(hit?.message) || hit?.message;
            if (real?.albumMessage) {
                const ts = hit?.messageTimestamp || hit?.timestamp || 0;
                return { ...real, _timestamp: ts, messageTimestamp: ts };
            }
        }
    } catch (_) {}
    try {
        if (typeof global.getMessageFromCacheAsync === 'function') {
            const cached = await global.getMessageFromCacheAsync(parentId);
            const real = getRealMessage(cached?.message) || cached?.message;
            if (real?.albumMessage) {
                const ts = cached?.messageTimestamp || cached?.timestamp || 0;
                return { ...real, _timestamp: ts, messageTimestamp: ts };
            }
        }
    } catch (_) {}
    return null;
}

/**
 * Resolusi konteks album untuk pesan yang di-compile.
 * - Pesan = parent album  → ambil seluruh child-nya.
 * - Pesan = child album   → ambil parent + seluruh child (album direkonstruksi utuh).
 *
 * @returns {Promise<null|{role:'parent'|'child', parentId:string,
 *   parentMessage:object, children:Array, messageId:string}>}
 */
async function resolveAlbumContext(stanzaId, currentMessage, opts = {}) {
    if (!currentMessage) return null;
    const realCurrent = getRealMessage(currentMessage) || currentMessage;
    const isParent = !!realCurrent.albumMessage;
    const assoc = getMessageAssociation(realCurrent) || getMessageAssociation(currentMessage);
    const isChild = !isParent && isMediaAlbumChild(realCurrent);
    if (!isParent && !isChild) return null;

    const parentId = isParent ? stanzaId : assoc.parentMessageKey.id;
    const parentMessage = isParent ? realCurrent : await findAlbumParentMessage(parentId);
    if (!parentMessage?.albumMessage) {
        // Child album tanpa parent di store → tidak bisa direkonstruksi.
        return { role: 'child', parentId, parentMessage: null, children: [], messageId: stanzaId };
    }

    const aroundTs = toMs(opts.aroundTs)
        || toMs(parentMessage.messageTimestamp)
        || toMs(parentMessage._timestamp)
        || toMs(currentMessage?.messageTimestamp)
        || 0;
    const children = await findAssociatedChildMessages(parentId, { aroundTs: aroundTs || undefined });
    return {
        role: isParent ? 'parent' : 'child',
        parentId,
        parentMessage,
        children,
        messageId: stanzaId
    };
}

/**
 * Bangun kode relay untuk ALBUM LENGKAP (parent + seluruh child).
 * Mengikuti pola resmi `handleAlbum()` milik miuujs-baileys:
 *   1. relay parent  → simpan message id barunya
 *   2. relay tiap child dengan messageAssociation MEDIA_ALBUM menunjuk parent baru
 * Stanza album nyata dari WhatsApp TIDAK memakai node <meta>, jadi additionalNodes
 * tidak diperlukan (terverifikasi dari _rawStanza child: hanya reporting + enc).
 *
 * @param {object} parentMessage pesan parent album (dari store)
 * @param {Array<{id:string,timestamp:number,message:object}>} children
 * @param {{chatExpr?:string, delayAfterParent?:number, delayBetween?:number}} [opts]
 * @returns {{code:string, included:number, skipped:number}}
 */
function buildAlbumRelayCode(parentMessage, children, opts = {}) {
    const chatExpr = opts.chatExpr || 'm.chat';
    const delayAfterParent = Number.isFinite(opts.delayAfterParent) ? opts.delayAfterParent : 300;
    const delayBetween = Number.isFinite(opts.delayBetween) ? opts.delayBetween : 150;

    const parentPayload = cleanPayload(deepClone(parentMessage));
    delete parentPayload._timestamp;
    delete parentPayload.messageTimestamp;
    // SKDM lama tidak relevan untuk penerima baru — Baileys membuat SKDM baru saat relay.
    delete parentPayload.senderKeyDistributionMessage;
    if (parentPayload.messageContextInfo) {
        const { messageAssociation, ...restCtx } = parentPayload.messageContextInfo;
        parentPayload.messageContextInfo = restCtx;
    }
    if (!parentPayload.messageContextInfo?.messageSecret) {
        parentPayload.messageContextInfo = {
            ...(parentPayload.messageContextInfo || {}),
            messageSecret: '___CRYPTO_RANDOM_BYTES___'
        };
    }

    // Urutkan ulang seperti jalur normal `crm.execute`: PAYLOAD DULU, messageContextInfo TERAKHIR.
    // Store menyimpan parent dengan urutan [messageContextInfo, albumMessage]; tanpa reorder ini
    // hasil compile jadi [messageContextInfo, albumMessage] — menyimpang dari konvensi
    // "payload selalu di atas" yang dipakai seluruh output CRM lainnya.
    const orderedParent = {};
    const parentCtx = parentPayload.messageContextInfo;
    delete parentPayload.messageContextInfo;
    Object.assign(orderedParent, parentPayload);
    if (parentCtx) orderedParent.messageContextInfo = parentCtx;

    let parentCode = stringifyToJS(orderedParent);
    parentCode = parentCode.replace(/"___CRYPTO_RANDOM_BYTES___"/g, "require('crypto').randomBytes(32)");

    let code = `const albumKey = await client.relayMessage(${chatExpr}, ${parentCode}, {});\n`;
    code += `await new Promise(r => setTimeout(r, ${delayAfterParent}));\n`;

    let included = 0;
    let skipped = 0;
    for (const child of children || []) {
        const childMsg = child.message || child;
        const unwrapped = getRealMessage(childMsg) || childMsg;
        const inner = cleanPayload(deepClone(unwrapped));
        const media = extractMediaPayload(inner);
        if (!media) {
            skipped++;
            continue;
        }
        const secret = childMsg.messageContextInfo?.messageSecret
            || inner.messageContextInfo?.messageSecret
            || '___CRYPTO_RANDOM_BYTES___';
        const mediaCode = stringifyToJS(cleanPayload(media.payload), '  ');
        const secretCode = secret === '___CRYPTO_RANDOM_BYTES___'
            ? "require('crypto').randomBytes(32)"
            : stringifyToJS(secret);
        code += `await client.relayMessage(${chatExpr}, {\n`;
        code += `  ${media.key}: ${mediaCode},\n`;
        code += `  messageContextInfo: {\n`;
        code += `    messageSecret: ${secretCode},\n`;
        code += `    messageAssociation: {\n`;
        code += `      associationType: ${MEDIA_ALBUM_TYPE},\n`;
        code += `      parentMessageKey: { remoteJid: ${chatExpr}, fromMe: true, id: albumKey }\n`;
        code += `    }\n`;
        code += `  }\n`;
        code += `}, {});\n`;
        if (delayBetween > 0) {
            code += `await new Promise(r => setTimeout(r, ${delayBetween}));\n`;
        }
        included++;
    }
    return { code, included, skipped };
}

/**
 * Konversi nilai bytes (Buffer / Uint8Array / base64 / {type:'Buffer'}) menjadi Buffer.
 */
function toBytes(value) {
    if (value === undefined || value === null) return value;
    if (Buffer.isBuffer(value)) return value;
    if (value instanceof Uint8Array) return Buffer.from(value);
    if (typeof value === 'string') return Buffer.from(value, 'base64');
    if (value.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data);
    return value;
}

/**
 * Relay ALBUM LENGKAP langsung lewat socket (dipakai jalur `$` / auto-relay).
 * Urutan: parent dulu → lalu tiap child dengan messageAssociation MEDIA_ALBUM
 * menunjuk ke ID parent yang baru.
 *
 * @param {object} sock socket Baileys
 * @param {string} chatJid tujuan
 * @param {object} parentMessage pesan parent album dari store
 * @param {Array<{id:string,timestamp:number,message:object}>} children
 * @param {{delayAfterParent?:number, delayBetween?:number}} [opts]
 * @returns {Promise<{parentId:string|null, included:number, skipped:number}>}
 */
async function relayAlbumMessages(sock, chatJid, parentMessage, children, opts = {}) {
    const delayAfterParent = Number.isFinite(opts.delayAfterParent) ? opts.delayAfterParent : 300;
    const delayBetween = Number.isFinite(opts.delayBetween) ? opts.delayBetween : 150;

    const parentPayload = cleanPayload(deepClone(parentMessage));
    delete parentPayload._timestamp;
    delete parentPayload.messageTimestamp;
    delete parentPayload.senderKeyDistributionMessage;
    if (parentPayload.messageContextInfo?.messageAssociation) {
        const { messageAssociation, ...restCtx } = parentPayload.messageContextInfo;
        parentPayload.messageContextInfo = restCtx;
    }
    if (!parentPayload.messageContextInfo) parentPayload.messageContextInfo = {};
    parentPayload.messageContextInfo.messageSecret = parentPayload.messageContextInfo.messageSecret
        ? toBytes(parentPayload.messageContextInfo.messageSecret)
        : crypto.randomBytes(32);

    const parentId = await sock.relayMessage(chatJid, parentPayload, {});
    if (delayAfterParent > 0) await new Promise(r => setTimeout(r, delayAfterParent));

    let included = 0;
    let skipped = 0;
    for (const child of children || []) {
        const childMsg = child.message || child;
        const unwrapped = getRealMessage(childMsg) || childMsg;
        const inner = cleanPayload(deepClone(unwrapped));
        const media = extractMediaPayload(inner);
        if (!media) {
            skipped++;
            continue;
        }
        const origSecret = childMsg.messageContextInfo?.messageSecret
            || inner.messageContextInfo?.messageSecret;
        const childCtx = {
            messageSecret: origSecret ? toBytes(origSecret) : crypto.randomBytes(32),
            messageAssociation: {
                associationType: MEDIA_ALBUM_TYPE,
                parentMessageKey: { remoteJid: chatJid, fromMe: true, id: parentId }
            }
        };
        await sock.relayMessage(chatJid, {
            [media.key]: cleanPayload(media.payload),
            messageContextInfo: childCtx
        }, {});
        if (delayBetween > 0) await new Promise(r => setTimeout(r, delayBetween));
        included++;
    }
    return { parentId, included, skipped };
}

/**
 * Cari pesan child yang ter-asosiasi ke parent (Live Photo / MOTION_PHOTO / Album).
 * Dipertahankan untuk kompatibilitas: mengembalikan child PERTAMA.
 * Untuk album (banyak child) gunakan `findAssociatedChildMessages()`.
 */
async function findAssociatedChildMessage(parentId, opts = {}) {
    const all = await findAssociatedChildMessages(parentId, opts);
    if (all.length > 0) {
        const first = all[0];
        if (!global.associationCache) global.associationCache = new Map();
        if (!Array.isArray(global.associationCache.get(parentId))) {
            global.associationCache.set(parentId, all);
        }
        return first.message;
    }
    return null;
}

/**
 * Resolusi pesan target dari berbagai input:
 * 1. Via Tag / Mention / Target User (@user, -t <nomor>)
 * 2. Via RowID atau Index urutan (.lm) (-1, -2, -1318295, 1, 2, #1, dll)
 * 3. Via StanzaID / Message ID (hex / alphanumeric WA ID)
 * 4. Via Reply (quotedMessage)
 */
async function resolveTargetMessage({ from, msg, text, contextInfo }) {
    const db = require('../../lib/db');
    const rawText = (text || '').trim();

    // ── 1. VIA TAG / MENTION / TARGET USER ──
    let targetParticipant = null;
    if (contextInfo?.mentionedJid && contextInfo.mentionedJid.length > 0) {
        targetParticipant = contextInfo.mentionedJid[0];
    }
    if (!targetParticipant) {
        const tagMatch = rawText.match(/@(\d{9,16})/);
        if (tagMatch) targetParticipant = tagMatch[1] + '@s.whatsapp.net';
    }
    if (!targetParticipant) {
        const tMatch = rawText.match(/-t\s+(\d{9,16})/i);
        if (tMatch) targetParticipant = tMatch[1] + '@s.whatsapp.net';
    }

    if (targetParticipant) {
        const found = await db.findLatestMessageByParticipant(from, [targetParticipant]);
        if (found) {
            const fullMessage = found.message || found;
            const stanzaId = found.key?.id || found.id || `user_${Date.now()}`;
            const cachedMsgContextInfo = fullMessage.messageContextInfo || null;
            const sourceLabel = `tag @${targetParticipant.split('@')[0]}`;
            return {
                fullMessage,
                cachedMsgEntry: found,
                cachedMsgContextInfo,
                stanzaId,
                sourceLabel,
                targetRowId: found._rowid || null
            };
        } else {
            throw new Error(`Tidak ditemukan pesan terbaru dari @${targetParticipant.split('@')[0]} di chat ini.`);
        }
    }

    // ── 2. VIA ROWID ATAU INDEX URUTAN (-1, -2, -1318295, 1, 2, dll) ──
    const rowMatch = rawText.match(/(?:^|\s|[→➡️➡$]|-->|->)\s*(-?\d+)\s*$/i)
        || rawText.match(/(?:^|\s|[→➡️➡$]|-->|->)\s*#\s*(\d+)\s*$/i)
        || rawText.match(/#(\d+)/)
        || rawText.match(/^(?:→|-->|->|➡️|➡|\$|\$\$|runcrm|\.runcrm|\.-->|\.->|\.→)\s+(-?\d+)$/i);

    if (rowMatch) {
        const rawNum = Number(rowMatch[1]);
        const absNum = Math.abs(rawNum);
        let cachedMsgEntry = null;
        let actualRowId = absNum;

        // 2a. Jika angkanya besar (> 500), coba cari langsung berdasarkan rowid asli SQLite
        if (absNum > 500) {
            cachedMsgEntry = await db.getMessageByRowId(absNum);
        }

        // 2b. Jika angkanya kecil (<= 500), user mengacu ke nomor urut pesan di .lm!
        // Di mana nomor 1 adalah terlama di paling bawah, nomor x adalah terbaru di paling atas
        if (!cachedMsgEntry && absNum >= 1 && absNum <= 500) {
            let targetRow = null;
            const cachedLm = global.lastLmCache?.get(from);
            if (cachedLm && cachedLm.length >= absNum) {
                // Dalam list: index 0 adalah pesan terbaru (nomor total), index total-1 adalah pesan terlama (nomor 1)
                const targetIndex = cachedLm.length - absNum;
                targetRow = cachedLm[targetIndex];
            }
            if (!targetRow) {
                const recentRows = await db.getRecentMessages(from, Math.max(absNum, 10));
                if (recentRows && recentRows.length > 0) {
                    const targetIndex = recentRows.length - absNum;
                    targetRow = recentRows[targetIndex >= 0 ? targetIndex : 0];
                }
            }
            if (targetRow) {
                cachedMsgEntry = targetRow.data || await db.getMessageByRowId(targetRow.rowid);
                if (cachedMsgEntry) {
                    actualRowId = targetRow.rowid;
                    cachedMsgEntry._rowid = targetRow.rowid;
                }
            }
        }

        // 2c. Fallback jika angka <= 500 tapi ternyata ada rowid SQLite dengan nomor tersebut
        if (!cachedMsgEntry) {
            cachedMsgEntry = await db.getMessageByRowId(absNum);
        }

        if (cachedMsgEntry) {
            const fullMessage = cachedMsgEntry.message || cachedMsgEntry;
            const cachedMsgContextInfo = fullMessage.messageContextInfo || null;
            const stanzaId = cachedMsgEntry.key?.id || cachedMsgEntry.id || `rowid_${actualRowId}`;
            const sourceLabel = absNum <= 500 ? `urutan -${absNum} (rowid ${actualRowId})` : `db -${actualRowId}`;
            return {
                fullMessage,
                cachedMsgEntry,
                cachedMsgContextInfo,
                stanzaId,
                sourceLabel,
                targetRowId: actualRowId
            };
        } else {
            throw new Error(`Pesan dengan ID/urutan -${absNum} tidak ditemukan di database SQLite.`);
        }
    }

    // ── 2x. VIA KEYWORD "last" ATAU "terbaru" ──
    if (/(?:^|\s|[→➡️➡$])\s*(?:last|terbaru)\s*$/i.test(rawText)) {
        let targetRow = null;
        const cachedLm = global.lastLmCache?.get(from);
        if (cachedLm && cachedLm.length > 0) {
            targetRow = cachedLm[0]; // index 0 adalah pesan terbaru di paling atas
        }
        if (!targetRow) {
            const recentRows = await db.getRecentMessages(from, 10);
            if (recentRows && recentRows.length > 0) {
                targetRow = recentRows[0];
            }
        }
        if (targetRow) {
            const cachedMsgEntry = targetRow.data || await db.getMessageByRowId(targetRow.rowid);
            if (cachedMsgEntry) {
                const fullMessage = cachedMsgEntry.message || cachedMsgEntry;
                const cachedMsgContextInfo = fullMessage.messageContextInfo || null;
                const stanzaId = cachedMsgEntry.key?.id || cachedMsgEntry.id || `rowid_${targetRow.rowid}`;
                return {
                    fullMessage,
                    cachedMsgEntry,
                    cachedMsgContextInfo,
                    stanzaId,
                    sourceLabel: `terbaru (rowid ${targetRow.rowid})`,
                    targetRowId: targetRow.rowid
                };
            }
        }
    }

    // ── 3. VIA MESSAGE ID (STANZAID / HEX ID DARI .LM ATAU WA) ──
    const idMatch = rawText.match(/(?:^|\s|[→➡️➡$])\s*([A-Za-z0-9_-]{8,64})\s*$/i);
    let potentialId = idMatch ? idMatch[1] : null;
    if (potentialId && ['runcrm', 'crm', 'true', 'false', 'null', 'all', 'lastchat'].includes(potentialId.toLowerCase())) {
        potentialId = null;
    }
    if (potentialId) {
        let cachedMsgEntry = null;
        if (global.getMessageFromCacheAsync) {
            cachedMsgEntry = await global.getMessageFromCacheAsync(potentialId);
        }
        if (!cachedMsgEntry) {
            cachedMsgEntry = await db.findMessageById(potentialId);
        }
        if (cachedMsgEntry) {
            const fullMessage = cachedMsgEntry.message || cachedMsgEntry;
            const cachedMsgContextInfo = fullMessage.messageContextInfo || null;
            const stanzaId = cachedMsgEntry.key?.id || cachedMsgEntry.id || potentialId;
            const sourceLabel = `id ${stanzaId.slice(0, 8)}`;
            return {
                fullMessage,
                cachedMsgEntry,
                cachedMsgContextInfo,
                stanzaId,
                sourceLabel,
                targetRowId: cachedMsgEntry._rowid || null
            };
        } else {
            throw new Error(`Pesan dengan ID "${potentialId}" tidak ditemukan di cache atau database.`);
        }
    }

    // ── 4. VIA REPLY / QUOTED MESSAGE ──
    if (contextInfo?.stanzaId) {
        const stanzaId = contextInfo.stanzaId;
        let cachedMsgEntry = null;
        let fullMessage = null;
        let cachedMsgContextInfo = null;
        let sourceLabel = 'store';

        if (global.messageCache) {
            const cached = await global.getMessageFromCacheAsync(stanzaId);
            if (cached) {
                cachedMsgEntry = cached;
                if (cached.message) {
                    fullMessage = cached.message;
                    if (cached.message.messageContextInfo) {
                        cachedMsgContextInfo = cached.message.messageContextInfo;
                    }
                }
            }
        }
        if (!fullMessage && contextInfo.quotedMessage) {
            fullMessage = contextInfo.quotedMessage;
            sourceLabel = 'quoted';
        }
        if (fullMessage) {
            return {
                fullMessage,
                cachedMsgEntry,
                cachedMsgContextInfo,
                stanzaId,
                sourceLabel,
                targetRowId: null
            };
        }
    }

    return null;
}

module.exports = {
    name: '→',
    aliases: ['crm', '-->', '->', '➡️', '➡'],
    ownerOnly: false,
    description: 'Compile a replied message into runnable JS code',
    async execute({ sock, from, msg, text, isOwner, sender }) {
        // CRM hanya diizinkan via tanda panah (→, -->, ->, ➡️, ➡) atau via reaksi emoji
        const rawTrim = (text || '').trim();
        const isArrowTrigger = rawTrim.startsWith('→') || rawTrim.startsWith('-->') || rawTrim.startsWith('->') || rawTrim.startsWith('➡️') || rawTrim.startsWith('➡');
        const isReaction = !!msg?._isReactionTrigger;
        if (!isArrowTrigger && !isReaction) return;

        if (!isOwner) {
            const { isGroupTrustAllowed } = require('../../lib/groupTrust');
            const isTrusted = from && sender && from.endsWith('@g.us') && (isGroupTrustAllowed(from, sender, 'crm') || isGroupTrustAllowed(from, sender, '→') || isGroupTrustAllowed(from, sender, '-->') || isGroupTrustAllowed(from, sender, '->'));
            if (!isTrusted) return;
        }

        const isSilent = !!(msg?._isReactionTrigger || (msg?.key?.remoteJid && msg.key.remoteJid !== from));
        if (!isSilent) {
            await sock.sendMessage(from, { react: { text: '⌛', key: msg.key } }).catch(() => {});
        }

        const cmdRaw = (text || '').trim().split(/\s+/)[0];
        const isEmoji = cmdRaw.includes('➡️') || cmdRaw.includes('➡');
        const arrowCount = (cmdRaw.match(/→/g) || []).length || (cmdRaw.match(/-->/g) || []).length || (cmdRaw.match(/->/g) || []).length;

        const contextInfo = findContextInfo(msg.message);
        let resolved = null;
        try {
            resolved = await resolveTargetMessage({ from, msg, text, contextInfo });
        } catch (targetErr) {
            if (!isSilent) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            }
            await sock.sendMessage(from, { text: `❌ ${targetErr.message || targetErr}` }, { quoted: msg });
            return;
        }

        if (!resolved) {
            if (isEmoji) return;
            if (!isSilent) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            }
            await sock.sendMessage(from, { text: 'Reply pesan lalu ketik → (atau -->), tag orang (→ @user), atau ketik urutan/ID (→ -1, --> -1, → <id>)' }, { quoted: msg });
            return;
        }

        try {
            const { fullMessage: rawTargetMessage, cachedMsgEntry, cachedMsgContextInfo, stanzaId, sourceLabel, targetRowId } = resolved;
            let fullMessage = rawTargetMessage;

            // Dekripsi secretEncryptedMessage jika ada (HKDF SHA-256 + AES-256-GCM)
            if (decryptSecretEnvelope) {
                fullMessage = await decryptSecretEnvelope(fullMessage, from);
            }

            // Resolusi Target Chat Asli (bisa grup tempat reaksi emoji diberikan atau chat 1-on-1)
            const targetChatJid = cachedMsgEntry?.key?.remoteJid || cachedMsgEntry?.remoteJid || contextInfo?.remoteJid || (from.endsWith('@g.us') ? from : null) || msg?.key?.remoteJid || from;
            const isGroup = targetChatJid.endsWith('@g.us');

            // ── DEKRIPSI SECRET ENVELOPE (secretEncryptedMessage: MESSAGE_EDIT, EVENT_EDIT, POLL_EDIT) ──
            fullMessage = await decryptSecretEnvelope(fullMessage, targetChatJid);

            const unwrapped = smartUnwrap(fullMessage) || fullMessage;
            let capture = cleanPayload(deepClone(unwrapped));

            // Buang artefak decoy antiCRM (reactionMessage hantu 'XEZBOT0…') yang
            // ter-MERGE ke pesan asli oleh Object.assign saat server mengirim skmsg decoy.
            const decoyClean = stripDecoyArtifacts(capture);
            capture = decoyClean.capture;
            if (decoyClean.stripped.length > 0) {
                console.log(`[CRM] ${stanzaId.slice(-8)}: artefak decoy dibuang → ${decoyClean.stripped.join(', ')}`);
            }

            if (cachedMsgContextInfo && !capture.messageContextInfo) {
                capture.messageContextInfo = deepClone(cachedMsgContextInfo);
            }

            // Auto-Repair Engine
            capture = autoRepairMessage(capture, targetChatJid, isGroup);

            // Re-order root properties: senderKey -> payload -> messageContextInfo (payload selalu di atas)
            const orderedCapture = {};
            if (capture.senderKeyDistributionMessage) {
                orderedCapture.senderKeyDistributionMessage = capture.senderKeyDistributionMessage;
                delete capture.senderKeyDistributionMessage;
            }
            const rootCtx = capture.messageContextInfo;
            delete capture.messageContextInfo;
            Object.assign(orderedCapture, capture);
            if (rootCtx) {
                orderedCapture.messageContextInfo = rootCtx;
            }

            // Normalisasi ulang final object agar messageSecret & bytes field terkonversi sempurna ke string
            cleanPayload(orderedCapture);

            // ── RESOLUSI ALBUM (parent maupun child) ─────────────────────────────
            // Parent album tidak membawa media apa pun; media hidup di child-child-nya.
            // Tanpa rekonstruksi, kode hasil compile hanya berisi kerangka album kosong
            // (expectedImageCount N, 0 gambar) → tampil TIDAK LENGKAP di chat tujuan.
            const albumCtx = await resolveAlbumContext(stanzaId, orderedCapture, {
                aroundTs: toMs(cachedMsgEntry?.messageTimestamp) || undefined
            });
            if (albumCtx && !albumCtx.parentMessage && orderedCapture.messageContextInfo?.messageAssociation) {
                // Child album tapi parent-nya tidak ada di store → buang asosiasi agar
                // media tetap terkirim sebagai pesan biasa (bukan referensi hantu).
                delete orderedCapture.messageContextInfo.messageAssociation;
                console.log(`[CRM] ${stanzaId.slice(-8)}: parent album tidak ada di store → asosiasi dibuang`);
            }

            let payloadCode = stringifyToJS(orderedCapture);
            payloadCode = payloadCode.replace(/"___CRYPTO_RANDOM_BYTES___"/g, "require('crypto').randomBytes(32)");
            
            // Build additionalNodes (saring biz, bot, meta)
            let addNodesCode = '{}';
            let cachedRawNodes = null;
            if (global.messageCache) {
                const cachedEntry = global.messageCache.get(stanzaId);
                if (cachedEntry?._rawStanza?.content?.length > 0) {
                    cachedRawNodes = cachedEntry._rawStanza.content.filter(n => n && n.tag && (n.tag === 'biz' || n.tag === 'bot' || n.tag === 'meta'));
                }
            }
            if (!cachedRawNodes && global.rawStanzaCache) {
                const rawSt = global.rawStanzaCache.get(stanzaId);
                if (rawSt?.content) {
                    cachedRawNodes = rawSt.content.filter(n => n && n.tag && (n.tag === 'biz' || n.tag === 'bot' || n.tag === 'meta'));
                }
            }
            if (!cachedRawNodes) {
                // Fallback ke penyimpanan rawstanza di disk (<root>/data/rawstanza)
                try {
                    const stanzaFile = readDataFile('rawstanza', `${stanzaId}.json`);
                    if (stanzaFile) {
                        const fileData = JSON.parse(stanzaFile);
                        if (Array.isArray(fileData)) {
                            cachedRawNodes = fileData.filter(n => n && n.tag && (n.tag === 'biz' || n.tag === 'bot' || n.tag === 'meta'));
                        }
                    }
                } catch (_) {}
            }

            const isAiRich = !!(orderedCapture.botForwardedMessage?.message?.richResponseMessage || orderedCapture.richResponseMessage);
            if (isAiRich) {
                addNodesCode = '{}';
            } else if (cachedRawNodes && cachedRawNodes.length > 0) {
                const cleanRawNodes = sanitizeAdditionalNodes(cachedRawNodes);
                if (cleanRawNodes.length > 0) {
                    addNodesCode = `{ additionalNodes: ${stringifyToJS(cleanRawNodes)} }`;
                }
            } else {
                const autoNodes = generateAdditionalNodes(orderedCapture);
                if (autoNodes.length > 0) {
                    addNodesCode = `{ additionalNodes: ${stringifyToJS(autoNodes)} }`;
                }
            }

            let fileBody = '';
            let albumInfo = null;

            if (albumCtx?.parentMessage) {
                const { code, included, skipped } = buildAlbumRelayCode(
                    albumCtx.parentMessage, albumCtx.children
                );
                if (included > 0) {
                    fileBody = code;
                    albumInfo = {
                        role: albumCtx.role,
                        parentId: albumCtx.parentId,
                        included,
                        skipped,
                        total: albumCtx.children.length,
                        expected: albumCtx.parentMessage.albumMessage?.expectedImageCount || 0
                    };
                } else {
                    console.warn(`[CRM] Album ${stanzaId.slice(-8)}: 0 child ditemukan di store — fallback relay parent saja`);
                }
            }

            if (!fileBody) {
                // ── FASE A (perbaikan performa) ──────────────────────────────────────────
                // Live Photo = parent imageMessage + child videoMessage ber-asosiasi.
                // `childVideo` HANYA dipakai di dalam `if (childVideo && parentImg)`, jadi bila
                // `parentImg` tidak ada, hasil lookup pasti dibuang. Tanpa guard ini, setiap
                // compile pesan teks/poll/tombol/audio/dokumen memicu query `data LIKE '%id%'`
                // ke SQLite yang memindai seluruh partisi bot (terukur 93 detik di bot2) untuk
                // hasil yang tidak pernah dipakai.
                // `aroundTs` juga diteruskan supaya window query memakai timestamp pesan asli
                // (bukan Date.now()) -> reply ke gambar lama tidak jatuh ke jalur fallback.
                const parentImg = orderedCapture.imageMessage || orderedCapture.ephemeralMessage?.message?.imageMessage;
                const childRaw = parentImg
                    ? await findAssociatedChildMessage(stanzaId, {
                        aroundTs: toMs(cachedMsgEntry?.messageTimestamp) || undefined
                    })
                    : null;
                const childVideo = childRaw?.associatedChildMessage?.message?.videoMessage || childRaw?.videoMessage;

                if (childVideo && parentImg) {
                    parentImg.contextInfo = { pairedMediaType: 5, statusSourceType: 0, ...(parentImg.contextInfo || {}) };
                    const parentCodeLp = stringifyToJS(orderedCapture);
                    const childClone = cleanPayload(deepClone(childVideo));
                    childClone.contextInfo = { pairedMediaType: 6, statusSourceType: 0, ...(childClone.contextInfo || {}) };
                    if (childClone.contextInfo) {
                        ['mentionedJid', 'groupMentions', 'statusAttributions'].forEach(k => {
                            if (Array.isArray(childClone.contextInfo[k]) && childClone.contextInfo[k].length === 0) {
                                delete childClone.contextInfo[k];
                            }
                        });
                    }
                    const childCode = stringifyToJS(childClone);
                    fileBody = `const newParentId = await client.relayMessage(m.chat, ${parentCodeLp}, {});
await new Promise(r => setTimeout(r, 250));
await client.relayMessage(m.chat, {
  videoMessage: ${childCode},
  messageContextInfo: {
    messageAssociation: {
      associationType: 12,
      parentMessageKey: { remoteJid: m.chat, fromMe: true, id: newParentId }
    }
  }
}, {
  additionalNodes: [
    {
      tag: "meta",
      attrs: {
        message_association_type: "motion_photo"
      }
    }
  ]
});
`;
                } else {
                    fileBody = `await client.relayMessage(m.chat, ${payloadCode}, ${addNodesCode});\n`;
                }
            }
            const id = stanzaId.toString().slice(-8);
            const msgType = detectMessageType(orderedCapture, albumInfo);
            const senderJid = contextInfo?.participant || cachedMsgEntry?.key?.participant || cachedMsgEntry?.participant || (cachedMsgEntry?.key?.fromMe ? sock.user?.id : (isGroup ? null : targetChatJid)) || from;
            
            let phoneNum = '';
            let lidNum = '';

            if (senderJid) {
                if (senderJid.includes('@lid')) {
                    lidNum = senderJid.split('@')[0].split(':')[0];
                } else if (senderJid.includes('@s.whatsapp.net')) {
                    phoneNum = senderJid.split('@')[0].split(':')[0];
                }
            }

            const altParticipant = cachedMsgEntry?.key?.participantAlt || cachedMsgEntry?.participantAlt || fullMessage?.key?.participantAlt;
            if (altParticipant) {
                if (altParticipant.includes('@s.whatsapp.net')) {
                    phoneNum = altParticipant.split('@')[0].split(':')[0];
                } else if (altParticipant.includes('@lid')) {
                    lidNum = altParticipant.split('@')[0].split(':')[0];
                }
            }

            if (!phoneNum && lidNum) {
                try {
                    const { getPnForLid } = require('../../lib/lidCache');
                    const mapped = getPnForLid(lidNum + '@lid');
                    if (mapped) {
                        phoneNum = mapped.split('@')[0].split(':')[0];
                    }
                } catch (_) {}
                if (!phoneNum && sock?.signalRepository?.lidMapping?.getPNForLID) {
                    try {
                        const resolved = await sock.signalRepository.lidMapping.getPNForLID(lidNum + '@lid');
                        if (resolved) {
                            phoneNum = resolved.split('@')[0].split(':')[0];
                        }
                    } catch (_) {}
                }
            }

            if (!lidNum && phoneNum) {
                try {
                    const { getLidForPn } = require('../../lib/lidCache');
                    const mappedLid = getLidForPn(phoneNum + '@s.whatsapp.net');
                    if (mappedLid) {
                        lidNum = mappedLid.split('@')[0].split(':')[0];
                    }
                } catch (_) {}
                if (!lidNum && sock?.signalRepository?.lidMapping?.getLIDForPN) {
                    try {
                        const resolvedLid = await sock.signalRepository.lidMapping.getLIDForPN(phoneNum + '@s.whatsapp.net');
                        if (resolvedLid) {
                            lidNum = resolvedLid.split('@')[0].split(':')[0];
                        }
                    } catch (_) {}
                }
            }

            let senderDisplay = '';
            if (phoneNum && lidNum) {
                senderDisplay = `${phoneNum} (${lidNum})`;
            } else if (phoneNum) {
                senderDisplay = phoneNum;
            } else if (lidNum) {
                senderDisplay = lidNum;
            } else {
                senderDisplay = (senderJid || '').split('@')[0].split(':')[0];
            }

            let targetLabel = targetChatJid;
            if (targetChatJid.endsWith('@g.us')) {
                // C1: timeout + cache (lihat getCachedGroupSubject di atas).
                const subject = await getCachedGroupSubject(sock, targetChatJid);
                if (subject) targetLabel += ` (${subject})`;
            }

            // Metadata caption ringkas, bersih, dengan nama grup pada Target
            const captionLines = [
                `Target   : ${targetLabel}`,
                `Protocol : ${msgType}`,
                `StanzaID : ${stanzaId}`,
                `Sender   : ${senderDisplay}`
            ];
            if (targetRowId !== null) {
                captionLines.push(`RowID    : -${targetRowId}`);
            }
            if (albumInfo) {
                const kurang = albumInfo.included < albumInfo.expected
                    ? ` (⚠️ ${albumInfo.included}/${albumInfo.expected} — sebagian child tidak ada di store)`
                    : ' (lengkap)';
                captionLines.push(`Album    : ${albumInfo.included} media${kurang}`);
            }
            const docCaption = captionLines.join('\n');

            // Simpan kode compiled ke memori & disk agar $$ 100% selalu bisa mengekstraknya
            setCompiledCode(stanzaId, fileBody);
            setCompiledCode(id, fileBody);
            if (targetRowId !== null) {
                setCompiledCode(`rowid_${targetRowId}`, fileBody);
                setCompiledCode(`-${targetRowId}`, fileBody);
                setCompiledCode(`${targetRowId}`, fileBody);
            }

            writeDataFile('compiled_crm', `${id}.js`, fileBody);
            writeDataFile('compiled_crm', `${stanzaId}.js`, fileBody);
            if (targetRowId !== null) {
                writeDataFile('compiled_crm', `rowid_${targetRowId}.js`, fileBody);
            }

            // 1. Resolusi quoteTarget yang konsisten & tersanitasi (mencegah kebocoran raw via quotedMessage)
            const { sanitizeQuotedMessage } = require('../../lib/antiCrm');
            const safeQuotedMessage = sanitizeQuotedMessage(fullMessage);
            const quoteTarget = (msg?._isReactionTrigger || (msg?.key?.remoteJid && msg.key.remoteJid !== from))
                ? {
                    key: {
                        remoteJid: contextInfo?.remoteJid || targetChatJid || (msg?.key?.remoteJid) || from,
                        id: stanzaId,
                        participant: contextInfo?.participant || (msg?.key?.participant) || undefined,
                        fromMe: contextInfo?.participant ? (contextInfo.participant === sock.user?.id) : false
                    },
                    message: safeQuotedMessage
                }
                : msg;

            // 1. Kirim sebagai file document (Badan file murni kode JS tanpa komentar)
            console.log(`[CRM] Sending doc file crm_${id}.js (${fileBody.length} chars) to ${from}`);
            const sentDoc = await sock.sendMessage(from, {
                document: Buffer.from(fileBody, 'utf8'),
                fileName: 'crm_' + id + '.js',
                mimetype: 'application/javascript',
                caption: docCaption
            }, { quoted: quoteTarget }).catch(err => {
                console.error('[CRM] Fallback kirim doc tanpa quote:', err?.message);
                return sock.sendMessage(from, {
                    document: Buffer.from(fileBody, 'utf8'),
                    fileName: 'crm_' + id + '.js',
                    mimetype: 'application/javascript',
                    caption: docCaption
                });
            });
            console.log(`[CRM] Doc sent: ${sentDoc?.key?.id || 'no-key'}`);

            if (sentDoc?.key?.id) {
                setCompiledCode(sentDoc.key.id, fileBody);
                setCompiledCode(sentDoc.key.id.slice(-8), fileBody);
                writeDataFile('compiled_crm', `${sentDoc.key.id}.js`, fileBody);
            }

            // 2. Kirim Code Block seperti di .demo6 (AIRich MessageBuilder V4.7 dengan auto edit/unduh)
            try {
                if (arrowCount === 2) {
                    await sock.sendMessage(from, { text: fileBody }, { quoted: quoteTarget });
                } else if (fileBody.length > 10000) {
                    await sock.sendMessage(from, { text: '⚠️ Pesan melebihi batas karakter (kode lebih dari 10.000 karakter, silakan buka file dokumen di atas).' }, { quoted: quoteTarget });
                } else {
                    const { AIRich } = require('../../lib/MessageBuilder');
                    const rich = new AIRich(sock)
                        .setTitle('CRM')
                        .addCode('javascript', fileBody);

                    const sentCodeMsg = await rich.send(from, { quoted: quoteTarget, bypassDownload: true });
                    const messageId = sentCodeMsg?.key?.id;

                    if (messageId) {
                        setCompiledCode(messageId, fileBody);
                        setCompiledCode(messageId.slice(-8), fileBody);
                        writeDataFile('compiled_crm', `${messageId}.js`, fileBody);
                    }
                }
            } catch (err) {
                console.error('[CRM] Gagal kirim code block via AIRich, fallback text:', err?.message);
                const fallbackText = `\`\`\`javascript\n${fileBody.length > 10000 ? fileBody.substring(0, 10000) + '...' : fileBody}\n\`\`\``;
                await sock.sendMessage(from, { text: fallbackText }, { quoted: quoteTarget }).catch(() => {});
            }

            if (!isSilent) {
                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            }
        } catch (e) {
            if (!isSilent) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            }
            await sock.sendMessage(from, { text: 'Gagal compile: ' + (e?.message || e) }, { quoted: msg });
        }
    }
};

module.exports.smartUnwrap = smartUnwrap;
module.exports.cleanPayload = cleanPayload;
module.exports.stringifyToJS = stringifyToJS;
module.exports.generateAdditionalNodes = generateAdditionalNodes;
module.exports.sanitizeAdditionalNodes = sanitizeAdditionalNodes;
module.exports.autoRepairMessage = autoRepairMessage;
module.exports.detectMessageType = detectMessageType;
module.exports.findContextInfo = findContextInfo;
module.exports.findAssociatedChildMessage = findAssociatedChildMessage;
module.exports.getRealMessage = getRealMessage;
module.exports.deepClone = deepClone;
module.exports.decryptSecretMessage = decryptSecretMessage;
module.exports.decryptSecretEnvelope = decryptSecretEnvelope;
module.exports.findMessageSecret = findMessageSecret;

// ── ALBUM MESSAGE (MEDIA_ALBUM) ──────────────────────────────────────────────
module.exports.findAssociatedChildMessages = findAssociatedChildMessages;
module.exports.resolveAlbumContext = resolveAlbumContext;
module.exports.buildAlbumRelayCode = buildAlbumRelayCode;
module.exports.relayAlbumMessages = relayAlbumMessages;
module.exports.toBytes = toBytes;
module.exports.toMs = toMs;
module.exports.findAlbumParentMessage = findAlbumParentMessage;
module.exports.stripDecoyArtifacts = stripDecoyArtifacts;
module.exports.normalizeAssociationType = normalizeAssociationType;
module.exports.getMessageAssociation = getMessageAssociation;
module.exports.getAssociationParentId = getAssociationParentId;
module.exports.isMediaAlbumChild = isMediaAlbumChild;
module.exports.extractMediaPayload = extractMediaPayload;
module.exports.ASSOCIATION_TYPES = ASSOCIATION_TYPES;
module.exports.MEDIA_ALBUM_TYPE = MEDIA_ALBUM_TYPE;
module.exports.ROOT_DATA_DIR = ROOT_DATA_DIR;
module.exports.dataDirsFor = dataDirsFor;
module.exports.readDataFile = readDataFile;
module.exports.writeDataFile = writeDataFile;
module.exports.resolveTargetMessage = resolveTargetMessage;

