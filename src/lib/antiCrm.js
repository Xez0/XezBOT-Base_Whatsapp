'use strict';

/**
 * antiCrm.js â€” Shield Anti-CRM
 *
 * Melindungi pesan grup yang dikirim bot dari tools inspect/CRM berbasis
 * store Baileys (seperti .crm/.insp yang membaca database pesan).
 *
 * Dua mode:
 *  - strict (default): replika teknik "blyat". Konten ASLI hanya dikirim
 *    pairwise ke device owner lewat <participants><to>. Jalur sender-key
 *    grup (skmsg) berisi decoy "XezBOT" sebagai penanda store bot lain.
 *    Bot CRM lain hanya mendapatkan decoy di store mereka.
 *  - normal: konten asli pairwise ke semua anggota (semua bisa baca),
 *    store bot lain tetap hanya decoy.
 *
 * Anti-deteksi: jitter acak, format node mengikuti pola multi-device resmi.
 */

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const crypto = require('crypto');
const {
    encodeWAMessage,
    generateMessageIDV2,
    jidNormalizedUser,
    encodeSignedDeviceIdentity,
    prepareWAMessageMedia,
    normalizeMessageContent
} = require('@whiskeysockets/baileys');

/**
 * Deteksi mediaType dari proto object (mirror Baileys getMediaType).
 * Return string kosong jika bukan media.
 */
function detectMediaType(msg) {
    if (!msg || typeof msg !== 'object') return '';
    // normalizeMessageContent membuka viewOnce/ephemeral wrapper
    const m = (typeof normalizeMessageContent === 'function' ? normalizeMessageContent(msg) : null) || msg;
    if (m.imageMessage) return 'image';
    if (m.videoMessage) return m.videoMessage.gifPlayback ? 'gif' : 'video';
    if (m.audioMessage) return m.audioMessage.ptt ? 'ptt' : 'audio';
    if (m.contactMessage) return 'vcard';
    if (m.documentMessage) return 'document';
    if (m.contactsArrayMessage) return 'contact_array';
    if (m.liveLocationMessage) return 'livelocation';
    if (m.stickerMessage) return 'sticker';
    if (m.listMessage) return 'list';
    if (m.listResponseMessage) return 'list_response';
    if (m.buttonsResponseMessage) return 'buttons_response';
    if (m.orderMessage) return 'order';
    if (m.productMessage) return 'product';
    if (m.interactiveResponseMessage) return 'native_flow_response';
    if (m.groupInviteMessage) return 'url';
    return '';
}

/**
 * Deteksi stanza type dari proto object (mirror Baileys getMessageType).
 * Return 'text' | 'media' | 'reaction' | 'poll' | 'event'
 */
function detectStanzaType(msg) {
    if (!msg || typeof msg !== 'object') return 'text';
    const m = (typeof normalizeMessageContent === 'function' ? normalizeMessageContent(msg) : null) || msg;
    if (m.reactionMessage || m.encReactionMessage) return 'reaction';
    if (m.pollCreationMessage || m.pollCreationMessageV2 || m.pollCreationMessageV3 || m.pollUpdateMessage) return 'poll';
    if (m.eventMessage) return 'event';
    if (detectMediaType(msg) !== '') return 'media';
    return 'text';
}

const CONFIG_PATH = path.join(__dirname, '..', '..', 'data', 'anticrm.json');

const DEFAULT_CONFIG = {
    enabled: false,
    mode: 'normal',
    scope: 'all',
    groups: [],
    exclude: [],
    ownerNumbers: ['6285748527258'],
    decoyText: 'XezBOT',
    decoyStyle: 'hidden',
    noForward: false,
    antiQuoteLeak: false,
    hideOnFail: true,
    shieldCompanionDevices: true,
    sanitizeQuotes: true,
    // false = device pendamping milik OWNER sendiri (sesi bot kita yang lain) menerima
    // pesan ASLI, bukan decoy. Decoy hanya untuk device pendamping MILIK ORANG LAIN
    // (lihat shieldCompanionDevices). Nilai true membuat sesi bot kita sendiri
    // menerima decoy-nya sendiri -> "kok ke diri sendiri".
    shieldOwnerCompanions: false,
    evasion: { jitterMinMs: 0, jitterMaxMs: 0 },
    perf: {
        chunkSize: 25,
        fastPathMembers: 80,
        forceUsync: false,
        usyncRetry: true,
        maxPairwise: 0
    }
};

let configCache = null;

function loadConfig() {
    if (configCache) return configCache;
    try {
        const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        configCache = Object.assign({}, DEFAULT_CONFIG, parsed, {
            antiQuoteLeak: parsed.antiQuoteLeak !== undefined ? !!parsed.antiQuoteLeak : DEFAULT_CONFIG.antiQuoteLeak,
            shieldCompanionDevices: parsed.shieldCompanionDevices !== undefined ? !!parsed.shieldCompanionDevices : DEFAULT_CONFIG.shieldCompanionDevices,
            sanitizeQuotes: parsed.sanitizeQuotes !== undefined ? !!parsed.sanitizeQuotes : DEFAULT_CONFIG.sanitizeQuotes,
            shieldOwnerCompanions: parsed.shieldOwnerCompanions !== undefined ? !!parsed.shieldOwnerCompanions : DEFAULT_CONFIG.shieldOwnerCompanions,
            evasion: Object.assign({}, DEFAULT_CONFIG.evasion, parsed.evasion || {}),
            perf: Object.assign({}, DEFAULT_CONFIG.perf, parsed.perf || {})
        });
    } catch (_) {
        configCache = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    }
    return configCache;
}

function saveConfig(cfg) {
    configCache = cfg;
    try {
        fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error('[ANTI-CRM] Gagal simpan config:', e.message);
        return false;
    }
}

// ── COMMAND SCOPE LIFECYCLE (Active Counter Per Group) ──
const activeCommandScopes = new Map();

/**
 * Membuka scope eksekusi command aktif untuk suatu grup.
 * Mengembalikan fungsi cleanup yang dipanggil di blok finally.
 * Termasuk safety timer 60 detik agar counter tidak pernah bocor.
 */
function beginCommandScope(jid) {
    if (!jid || !String(jid).endsWith('@g.us')) {
        return () => {};
    }
    const groupJid = String(jid).trim();
    let scope = activeCommandScopes.get(groupJid);
    if (!scope) {
        scope = { count: 0, timers: new Set() };
        activeCommandScopes.set(groupJid, scope);
    }
    scope.count++;

    let cleaned = false;
    let safetyTimer = null;

    const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        if (safetyTimer) {
            clearTimeout(safetyTimer);
            scope.timers.delete(safetyTimer);
        }
        endCommandScope(groupJid);
    };

    safetyTimer = setTimeout(() => {
        cleanup();
    }, 60000); // 60 detik batas keamanan
    scope.timers.add(safetyTimer);

    return cleanup;
}

/**
 * Menurunkan counter command aktif untuk grup tertentu.
 */
function endCommandScope(jid) {
    if (!jid) return;
    const groupJid = String(jid).trim();
    const scope = activeCommandScopes.get(groupJid);
    if (scope) {
        scope.count = Math.max(0, scope.count - 1);
        if (scope.count === 0) {
            for (const t of scope.timers) clearTimeout(t);
            activeCommandScopes.delete(groupJid);
        }
    }
}

/**
 * Cek apakah grup sedang memiliki command aktif yang berjalan.
 */
function isCommandActive(jid) {
    if (!jid) return false;
    const scope = activeCommandScopes.get(String(jid).trim());
    return !!(scope && scope.count > 0);
}

function shouldShield(jid, options = {}) {
    if (options && (options.skipAntiCrm || options._antiCrmBypass || options.isDelm)) return false;
    // JANGAN pernah mematikan shield per-instance bot. botwaxez-2 (--private) ikut
    // mengirim ke grup NIXCODE; bypass `botNumber === '2'` membuat seluruh pesan
    // bot 2 keluar tanpa shield = raw bocor ke semua bot di grup.
    if (!jid || !String(jid).endsWith('@g.us')) return false;
    const cfg = loadConfig();
    if (!cfg.enabled) return false;
    if (Array.isArray(cfg.exclude) && cfg.exclude.includes(jid)) return false;
    
    // Validasi konfigurasi switch .anticrm (all atau grup terdaftar)
    const isAllowedByConfig = (cfg.scope === 'all') || (Array.isArray(cfg.groups) && cfg.groups.includes(jid));
    if (!isAllowedByConfig) return false;

    // Jika cfg.onlyCommands aktif, cek command scope. Default: selalu shield jika enabled
    if (cfg.onlyCommands) {
        return isCommandActive(jid);
    }
    return true;
}

function canShieldContent(content) {
    if (typeof content === 'string') return true;
    if (!content || typeof content !== 'object') return false;
    // Kontrol pesan yang bukan konten dan butuh penanganan langsung, termasuk delm exploit
    if (content.react || content.delete || content.edit || content.isDelm || content.groupStatusMessageV2) return false;
    // Media attachment (video, audio, image, document, sticker, ptv) HARUS dikirim via native Baileys
    // dan SenderKey (skmsg) resmi WhatsApp, bukan pairwise sBPR.
    // Jika di-shield pairwise, WhatsApp mobile client tidak akan mengunduh atau menampilkan video/audio/file dari CDN.
    if (content.video || content.audio || content.image || content.document || content.sticker || content.ptv) {
        return false;
    }
    return true;
}

/**
 * Cek apakah objek proto Message aman untuk di-shield oleh Anti-CRM sBPR.
 * Mendukung seluruh tipe konten teks/kartu WhatsApp (interactive, buttons, list, raw text)
 * tetapi mengecualikan media agar video/audio/gambar/dokumen/stiker dapat dirender resmi oleh WhatsApp Mobile.
 */
function canShieldProto(message) {
    if (!message || typeof message !== 'object') return false;
    const m = (typeof normalizeMessageContent === 'function' ? normalizeMessageContent(message) : null) || message;
    
    // Interaksi WhatsApp internal/real-time yang membutuhkan routing server native khusus:
    if (m.reactionMessage || m.encReactionMessage) return false;
    if (m.pollUpdateMessage) return false;
    if (m.eventMessage || m.call || m.bcallMessage) return false;

    // groupStatusMessageV2 (eksploit delm / group status) JANGAN PERNAH di-shield
    if (m.groupStatusMessageV2 || message.groupStatusMessageV2) return false;

    // Media attachment HARUS dikirim via native Baileys sender-key (skmsg).
    // WhatsApp Mobile Client men-drop unduhan media jika dienkripsi secara pairwise di grup dengan decoy di skmsg.
    if (m.videoMessage || m.audioMessage || m.imageMessage || m.documentMessage || m.stickerMessage || m.ptvMessage) {
        return false;
    }

    // ProtocolMessage: hanya izinkan edit yang berisi konten rich/text (perlu sBPR)
    const pm = m.protocolMessage || m.botForwardedMessage?.message?.protocolMessage;
    if (pm) {
        if (pm.type === 14 && pm.editedMessage) {
            const ed = (typeof normalizeMessageContent === 'function' ? normalizeMessageContent(pm.editedMessage) : null) || pm.editedMessage;
            // Eksploit delm (text kosong, null char \0, atau isGroupStatus) JANGAN di-shield
            if (ed.extendedTextMessage?.text === '\0' || ed.extendedTextMessage?.text === '' || ed.extendedTextMessage?.contextInfo?.isGroupStatus !== undefined) {
                return false;
            }
            if (ed.videoMessage || ed.audioMessage || ed.imageMessage || ed.documentMessage || ed.stickerMessage || ed.ptvMessage) {
                return false;
            }
            if (ed.richResponseMessage || ed.conversation || ed.extendedTextMessage) {
                return true;
            }
        }
        return false;
    }

    // Semua tipe konten pesan teks lainnya (termasuk listMessage, interactiveMessage,
    // buttonsMessage, templateMessage, extendedTextMessage dengan nested quoted, dll.)
    // didukung penuh untuk di-shield via Signal pairwise.
    return true;
}

async function fetchBuffer(url) {
    const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 10000 });
    return Buffer.from(res.data);
}

// ── META AI ANTI-FORWARD CRYPTOGRAPHY (Resmi 2025/2026) ──
const META_BOT_JID = '867051314767696@bot';
const SECRET = 'DsOVjBvTEvFxE2IIzXAuIM2u0NJd7SqQZkFvWXAt8YQ=';
const SIG = 'FMs/rwLtFApQw0RoBuyDCID8GORlWd0Y+XBK2o1rB0mKyTDRsPChkpFB/ajTYB28hPOGigCCuITJNA0KmnXfAw==';
const C1 = 'MIICpzCCAk6gAwIBAgIUXiXBkuEC+IqpWj1mjO+lTczrgIQwCgYIKoZIzj0EAwIweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wHhcNMjYwODE1MTgzMTQ0WhcNMjcwMzAzMTgzMTU0WjAeMRwwGgYDVQQDDBNzdmM6d2EtYm90LW1zZy1sZWFmMCowBQYDK2VwAyEAUhf1aXWeYAta5f0TsRIWH53XgcvbGYZtg81I+TEqspmjggE8MIIBODALBgNVHQ8EBAMCB4AwHQYDVR0OBBYEFEKKGZm1zCinzSwAt/anvLzP4WX3MIG0BgNVHSMEgawwgamAFO81YRGUWbuc0xuufO+lFiYAOjGOoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFEZvL5Zv8AJ8duOmVC+Foy7F4yg7MFMGCysGAQQBgsAVAgIQBEQMQlVSSTptcmw6Ly9jZXJ0aWZpY2F0ZV9zZXJ2aWNlLndoYXRzYXBwX3NpbXBsZV9zaWduYWwvU2VyaWFsTnVtYmVyczAKBggqhkjOPQQDAgNHADBEAiAfNFMjzPqxjKgjkEkFl+A/vE+nVR/wW+wKcJbVhJu9dwIgHVDG5xL3YBA/6jMeXQUUt2tJih9SAYg4RgWp5oHm7LA=';
const C2 = 'MIIDeDCCAx2gAwIBAgIURm8vlm/wAnx246ZUL4WjLsXjKDswCgYIKoZIzj0EAwIwdzEgMB4GA1UEAwwXTWV0YSBXQSBGZWF0dXJlIFJvb3QgQ0ExCzAJBgNVBAYTAlVTMRMwEQYDVQQIDApDYWxpZm9ybmlhMRMwEQYDVQQHDApNZW5sbyBQYXJrMRwwGgYDVQQKDBNNZXRhIFBsYXRmb3JtcyBJbmMuMB4XDTI1MDkwNDE4MDU0OVoXDTI3MDkwNDE4MDU0OVoweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAATs+c+UVhvMBZzu4AHndKKTZASPLp2vUt1g84aUpdOFqmqCs5KEJ8Sxhi8F9GX4P7rPLjfOwfFJRA6yrp+2cX0zo4IBgzCCAX8wHQYDVR0OBBYEFO81YRGUWbuc0xuufO+lFiYAOjGOMIG0BgNVHSMEgawwgamAFNO7KMTVSYUxkL6VS3LyWJw7m76zoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFALbuULsZlYXxk/Cz5I35uNJkpdAMA4GA1UdDwEB/wQEAwIBhjASBgNVHRMBAf8ECDAGAQH/AgEAMEUGA1UdHwQ+MDwwOqA4oDaGNGh0dHBzOi8vbWV0YS5wdWJsaWNrZXlpbmZyYS5jb20vYXJsL3doYXRzYXBwX2ZlYXR1cmUwIAYIKwYBBQUHAQEEFDASMBAGCCsGAQUFBzABhgROb25lMBoGCWCGSAGG+EIBDQQNFgtPbmNhbGw6IHBraTAKBggqhkjOPQQDAgNJADBGAiEAq7Ycf2W/cSA2Ni3L0sgYmPmlRxkPcMgOm+ZRgkiQsdwCIQD2XRUvySFSRYJSfyQW2m4ka8N9gJ8KRMD1KTwyXghXHQ==';

function buildCertCtx() {
    return {
        deviceListMetadata: {},
        deviceListMetadataVersion: 2,
        messageSecret: Buffer.from(SECRET, 'base64'),
        botMetadata: {
            botResponseId: crypto.randomUUID(),
            verificationMetadata: {
                proofs: [{
                    version: 1,
                    useCase: 1,
                    signature: Buffer.from(SIG, 'base64'),
                    certificateChain: [
                        Buffer.from(C1, 'base64'),
                        Buffer.from(C2, 'base64')
                    ]
                }]
            }
        }
    };
}

/**
 * Sanitasi quotedMessage secara menyeluruh agar tidak membocorkan raw message
 * (botForwardedMessage, interactiveMessage, buttonsMessage, viewOnce, atau sertifikat Meta AI)
 * ke bot lawan yang menginspeksi atau membaca contextInfo.
 */
function sanitizeQuotedMessage(quoted) {
    // Quote TIDAK dikosongkan lagi, tapi diisi teks decoy ('XezBOT') — permintaan owner.
    // Tujuannya tetap sama: isi ASLI pesan yang di-quote tidak pernah ikut terkirim,
    // sehingga bot lawan yang meng-inspeksi reply hanya melihat teks decoy.
    // Teks diambil dari cfg.decoyText agar sejalan dengan decoy skmsg/pairwise
    // (tidak hardcode), fallback 'XezBOT'.
    return { conversation: loadConfig().decoyText || 'XezBOT' };
}

/**
 * Pembersih rekursif untuk contextInfo.quotedMessage pada objek proto sebelum dikirim.
 */
function cleanContextInfoQuotes(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    if (obj.contextInfo && obj.contextInfo.quotedMessage) {
        obj.contextInfo.quotedMessage = sanitizeQuotedMessage(obj.contextInfo.quotedMessage);
    }
    for (const key of Object.keys(obj)) {
        if (obj[key] && typeof obj[key] === 'object') {
            cleanContextInfoQuotes(obj[key]);
        }
    }
    return obj;
}

function wrapInAntiForward(text, originalContextInfo = {}) {
    const qObj = {};
    if (originalContextInfo?.stanzaId) {
        qObj.stanzaId = originalContextInfo.stanzaId;
        qObj.participant = originalContextInfo.participant;
        if (originalContextInfo.quotedMessage) {
            qObj.quotedMessage = sanitizeQuotedMessage(originalContextInfo.quotedMessage);
        }
    }

    const cardPayload = {
        response_id: crypto.randomUUID(),
        sections: [{
            view_model: {
                __typename: "GenAISingleLayoutViewModel",
                primitive: {
                    __typename: "GenAIMarkdownTextUXPrimitive",
                    text: String(text)
                }
            }
        }]
    };

    const rich = {
        messageType: 1,
        unifiedResponse: {
            data: Buffer.from(JSON.stringify(cardPayload)).toString('base64')
        },
        contextInfo: {
            ...(originalContextInfo || {}),
            ...qObj,
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: {
                botJid: META_BOT_JID
            },
            forwardOrigin: 4,
            featureEligibilities: {
                canBeReshared: false
            }
        }
    };
    return {
        protoObject: {
            messageContextInfo: {
                ...buildCertCtx(),
                limitSharingV2: {
                    sharingLimited: true,
                    trigger: 1,
                    limitSharingSettingTimestamp: Date.now(),
                    initiatedByMe: true
                }
            },
            botForwardedMessage: {
                message: {
                    richResponseMessage: rich
                }
            }
        },
        rich
    };
}

async function buildRealMessage(sock, content, opts = {}) {
    const cfg = loadConfig();
    const isNoForward = opts && opts.noForward !== undefined ? !!opts.noForward : !!cfg.noForward;

    if (content && typeof content === 'object') {
        if (cfg.sanitizeQuotes !== false) {
            cleanContextInfoQuotes(content);
        }
    }

    const antiForwardCtx = {
        featureEligibilities: { canBeReshared: false },
        limitSharingV2: {
            sharingLimited: true,
            trigger: 1,
            limitSharingSettingTimestamp: Date.now(),
            initiatedByMe: true
        },
        isForwarded: true,
        forwardingScore: 1,
        forwardOrigin: 4,
        forwardedAiBotMessageInfo: { botJid: META_BOT_JID }
    };

    if (typeof content === 'string') {
        if (isNoForward) {
            return wrapInAntiForward(content, opts?.contextInfo || {}).protoObject;
        }
        return { conversation: content };
    }

    if (content.text !== undefined && !content.image && !content.document) {
        const ctxInfo = (Array.isArray(content.mentions) && content.mentions.length > 0)
            ? { mentionedJid: content.mentions, ...(content.contextInfo || {}) }
            : { ...(content.contextInfo || {}) };
        if (isNoForward) {
            return wrapInAntiForward(String(content.text), ctxInfo).protoObject;
        }
        if (Array.isArray(content.mentions) && content.mentions.length > 0) {
            return {
                extendedTextMessage: {
                    text: String(content.text),
                    contextInfo: ctxInfo
                }
            };
        }
        if (content.contextInfo && Object.keys(content.contextInfo).length > 0) {
            return {
                extendedTextMessage: {
                    text: String(content.text),
                    contextInfo: content.contextInfo
                }
            };
        }
        return { conversation: String(content.text) };
    }

    if (content.image) {
        let buf = content.image;
        if (buf && typeof buf === 'object' && buf.url) buf = await fetchBuffer(buf.url);
        else if (typeof buf === 'string' && /^https?:\/\//i.test(buf)) buf = await fetchBuffer(buf);
        const media = await prepareWAMessageMedia(
            { image: buf },
            { upload: sock.waUploadToServer }
        );
        if (!media || !media.imageMessage) throw new Error('upload media gagal');
        const ctxInfo = { ...(content.contextInfo || {}) };
        if (isNoForward) {
            Object.assign(ctxInfo, antiForwardCtx, {
                featureEligibilities: {
                    ...(ctxInfo.featureEligibilities || {}),
                    canBeReshared: false
                }
            });
        }
        return {
            imageMessage: {
                ...media.imageMessage,
                caption: content.caption || '',
                contextInfo: ctxInfo
            }
        };
    }

    if (content.document) {
        const media = await prepareWAMessageMedia(
            { document: content.document, mimetype: content.mimetype || 'application/octet-stream' },
            { upload: sock.waUploadToServer, fileName: content.fileName || 'file' }
        );
        if (!media || !media.documentMessage) throw new Error('upload dokumen gagal');
        const ctxInfo = { ...(content.contextInfo || {}) };
        if (isNoForward) {
            Object.assign(ctxInfo, antiForwardCtx, {
                featureEligibilities: {
                    ...(ctxInfo.featureEligibilities || {}),
                    canBeReshared: false
                }
            });
        }
        return {
            documentMessage: {
                ...media.documentMessage,
                fileName: content.fileName || 'file',
                caption: content.caption || '',
                contextInfo: ctxInfo
            }
        };
    }

    if (content.extendedTextMessage) {
        const ext = { ...content.extendedTextMessage };
        if (isNoForward) {
            ext.contextInfo = { ...(ext.contextInfo || {}), ...antiForwardCtx };
            ext.contextInfo.featureEligibilities = {
                ...(ext.contextInfo.featureEligibilities || {}),
                canBeReshared: false
            };
        }
        return { extendedTextMessage: ext };
    }
    if (content.conversation !== undefined) {
        if (isNoForward) {
            return {
                extendedTextMessage: {
                    text: String(content.conversation),
                    contextInfo: { ...antiForwardCtx }
                }
            };
        }
    }
    if (content.location) {
        return { locationMessage: content.location };
    }
    if (content.locationMessage) {
        return { locationMessage: content.locationMessage };
    }
    if (content.liveLocation) {
        return { liveLocationMessage: content.liveLocation };
    }
    if (content.liveLocationMessage) {
        return { liveLocationMessage: content.liveLocationMessage };
    }
    if (content.listMessage) {
        return { listMessage: content.listMessage };
    }
    if (content.interactiveMessage) {
        return { interactiveMessage: content.interactiveMessage };
    }
    if (content.buttonsMessage) {
        return { buttonsMessage: content.buttonsMessage };
    }
    if (content.templateMessage) {
        return { templateMessage: content.templateMessage };
    }
    if (content.videoMessage) {
        return { videoMessage: content.videoMessage };
    }
    if (content.audioMessage) {
        return { audioMessage: content.audioMessage };
    }
    if (content.documentWithCaptionMessage) {
        return { documentWithCaptionMessage: content.documentWithCaptionMessage };
    }
    if (content.viewOnceMessage) {
        return { viewOnceMessage: content.viewOnceMessage };
    }
    if (content.viewOnceMessageV2) {
        return { viewOnceMessageV2: content.viewOnceMessageV2 };
    }
    if (content.ephemeralMessage) {
        return { ephemeralMessage: content.ephemeralMessage };
    }
    if (content.botForwardedMessage) {
        return { botForwardedMessage: content.botForwardedMessage };
    }

    try {
        const { generateWAMessageContent } = require('@whiskeysockets/baileys');
        const generated = await generateWAMessageContent(content, { upload: sock.waUploadToServer });
        if (generated && typeof generated === 'object' && Object.keys(generated).length > 0) {
            return generated;
        }
    } catch (_) {}

    throw new Error('tipe konten tidak didukung shield');
}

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

// Cache agar pipeline multi-stanza (initial + edit + poke) tidak mengulang
// panggilan jaringan berat -> timing edit tetap cepat seperti .au5.
const META_CACHE_TTL = 30000;
const DEV_CACHE_TTL = 120000;
const _metaCache = new Map();
const _devCache = new Map();

async function getCachedMeta(sock, jid) {
    const hit = _metaCache.get(jid);
    if (hit && Date.now() - hit.ts < META_CACHE_TTL) return hit.meta;
    const meta = await withTimeout(sock.groupMetadata(jid), 8000, null);
    if (meta) _metaCache.set(jid, { meta, ts: Date.now() });
    return meta;
}

async function getCachedOwnerDevices(sock, ownerJids, isLidGroup) {
    const cacheKey = ownerJids.join('|') + '|' + (isLidGroup ? 'lid' : 'pn');
    const hit = _devCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < DEV_CACHE_TTL) return hit.devices;

    let devices = [];
    try {
        devices = await withTimeout(
            sock.getUSyncDevices(ownerJids, true, false), 10000, []
        ) || [];
    } catch (_) {}
    if (!devices.length) ownerJids.forEach(t => devices.push({ jid: t }));
    devices = devices.filter(d => {
        const tj = d.jid || d;
        return tj && !String(tj).includes(':99') && !String(tj).endsWith('@hosted.lid');
    });

    async function toLidDevice(tj) {
        const s = String(tj);
        if (!s.includes('@') || s.endsWith('@lid')) return s;
        const [userPart] = s.split('@');
        const [num, dev] = userPart.split(':');
        try {
            const lid = await sock.signalRepository?.lidMapping?.getLIDForPN?.(num);
            if (lid) {
                const lidNum = String(lid).split('@')[0];
                return dev ? `${lidNum}:${dev}@lid` : `${lidNum}@lid`;
            }
        } catch (_) {}
        return s;
    }

    if (isLidGroup) {
        devices = await Promise.all(devices.map(async d => ({
            jid: await toLidDevice(d.jid || d)
        })));
    }
    _devCache.set(cacheKey, { devices, ts: Date.now() });
    return devices;
}

async function applyJitter(cfg) {
    const ev = cfg.evasion || {};
    const jMin = Number(ev.jitterMinMs) || 0;
    const jMax = Number(ev.jitterMaxMs) || 0;
    if (jMax > jMin) {
        const jitter = jMin + Math.floor(Math.random() * (jMax - jMin));
        await new Promise(r => setTimeout(r, jitter));
    }
}

/**
 * Penanda id "pesan hantu" yang dipakai decoy antiCRM.
 *
 * Decoy di-broadcast lewat skmsg ke SELURUH grup — termasuk ke sesi bot kita
 * sendiri (bot1 <-> bot2 satu nomor). Karena decoy dikirim sebagai reaksi
 * ber-participant LID Owner, sesi kita sendiri menerimanya seolah-olah itu
 * reaksi dari Owner dan memprosesnya (log: `[REACT-DEBUG] Owner reaction
 * received: "XezBOT"`). Prefix ini dipakai index.js untuk mengenali dan
 * mengabaikan decoy kita sendiri, tanpa bergantung pada teks decoy yang bisa
 * diubah lewat konfigurasi.
 */
const DECOY_ID_PREFIX = 'XEZBOT0';

/** Cek apakah sebuah message id adalah pesan hantu milik decoy antiCRM. */
function isDecoyGhostId(id) {
    return typeof id === 'string' && id.startsWith(DECOY_ID_PREFIX);
}

/**
 * Resolve Phone Number dari user-part LID (mis. '245612486389970' -> '6285748527258@s.whatsapp.net').
 *
 * PENTING: `lidCache.getPnForLid()` mencocokkan kunci berbentuk '<nomor>@lid', sehingga
 * angka polos TIDAK PERNAH ketemu dan selalu mengembalikan null. Akibatnya
 * `isOwnerDevice()` gagal mengenali device milik nomor Owner di grup ber-addressing LID:
 * device pendamping Owner (sesi bot kita yang lain) ikut dianggap "device pendamping
 * MILIK ORANG LAIN" lalu dialihkan ke decoy — padahal owner ingin sesi bot sendiri
 * menerima pesan ASLI. Helper ini menormalkan ke '<nomor>@lid' sebelum lookup.
 */
function resolvePnFromLidUser(userPart) {
    if (!userPart) return null;
    const num = String(userPart).replace(/[^0-9]/g, '');
    if (!num) return null;
    try {
        const { getPnForLid } = require('./lidCache');
        if (!getPnForLid) return null;
        return getPnForLid(`${num}@lid`) || getPnForLid(num) || null;
    } catch (_) {
        return null;
    }
}

/**
 * Membangun buffer protobuf decoy sBPR.
 * Default ('hidden'): reactionMessage 'XezBOT' agar tidak memunculkan bubble palsu di HP manusia,
 * namun bot lawan yang menggunakan CRM/insp/adn hanya menangkap reactionMessage 'XezBOT'.
 */
function buildDecoyPayloadBytes(jid, decoyText, decoyStyle, senderIdentity) {
    if (decoyStyle === 'bubble') {
        return encodeWAMessage({ conversation: decoyText || 'XezBOT' });
    }
    return encodeWAMessage({
        reactionMessage: {
            key: {
                remoteJid: jid,
                fromMe: false,
                id: DECOY_ID_PREFIX + Date.now().toString(36).toUpperCase(),
                participant: senderIdentity
            },
            text: decoyText || 'XezBOT',
            senderTimestampMs: String(Date.now())
        }
    });
}

/**
 * Inti shield: bangun stanza terproteksi dari realBytes apa pun.
 * Dipakai shieldSendMessage (konten teks/media) dan shieldRawMessage
 * (objek proto bebas seperti botForwardedMessage/richResponse).
 */
async function assembleShieldStanza(sock, jid, realBytes, cfg, meId, meLid, opts = {}) {
    const decoyText = cfg.decoyText || DEFAULT_CONFIG.decoyText;
    const mode = cfg.mode === 'normal' ? 'normal' : 'strict';
    // decoyStyle:
    //  - 'hidden' : skmsg berisi reactionMessage ke pesan hantu -> TIDAK merender bubble di HP manusia,
    //               tetapi tersimpan di store bot CRM lawan (hanya mencatat reaction 'XezBOT')
    //  - 'bubble' : skmsg berisi conversation biasa
    const decoyStyle = opts.decoyStyle || cfg.decoyStyle || 'hidden';
    const msgId = opts.messageId || generateMessageIDV2(meId);
    let decoyBytes = null;
    if (!opts.skipSkmsg) {
        if (opts.decoyAsEdit) {
            decoyBytes = encodeWAMessage({
                protocolMessage: {
                    key: { remoteJid: jid, fromMe: true, id: opts.editKeyRef || msgId },
                    type: 14,
                    timestampMs: Date.now(),
                    editedMessage: { conversation: decoyText }
                }
            });
        } else {
            decoyBytes = buildDecoyPayloadBytes(jid, decoyText, decoyStyle, meLid || meId);
        }
    }

    // Atribut skmsg: decrypt-fail:hide bisa dimatikan via config/command
    // (hide ON  = device gagal dekripsi menyembunyikan pesan total)
    // (hide OFF = device gagal dekripsi menampilkan "Menunggu pesan ini...")
    const skMsgAttrs = { v: '2', type: 'skmsg', ...(cfg.hideOnFail !== false ? { 'decrypt-fail': 'hide' } : {}) };

    let isLidGroup = true;
    try {
        const groupMeta = await getCachedMeta(sock, jid);
        if (groupMeta) {
            isLidGroup = groupMeta.addressingMode === 'lid' || String(jid).endsWith('@g.us');
        }
    } catch (_) {}
    const groupSenderIdentity = isLidGroup && meLid ? meLid : meId;

    let groupCiphertext = null;
    let skdmBuf = null;
    if (!opts.skipSkmsg) {
        try {
            const encGroup = await sock.signalRepository.encryptGroupMessage({
                group: jid,
                data: decoyBytes,
                meId: groupSenderIdentity
            });
            groupCiphertext = encGroup.ciphertext;
            if (encGroup.senderKeyDistributionMessage) {
                skdmBuf = Buffer.from(encGroup.senderKeyDistributionMessage);
            }
        } catch (e) {
            console.error('[ANTI-CRM] encryptGroupMessage gagal:', e.message);
        }
    }

    const isBot2 = global.botNumber === '2' || global.isPrivateMode;

    async function resolveDevices(targetJids) {
        let devices = [];
        try {
            devices = await withTimeout(
                sock.getUSyncDevices(targetJids, true, false), 20000, []
            ) || [];
        } catch (_) {}
        // FAIL-SAFE: bila USync kosong/gagal kita TIDAK boleh mengarang entri
        // {jid} tanpa device index — itu membuat semua anggota dianggap HP
        // fisik manusia (index 0) dan raw dikirim ke seluruh grup termasuk bot.
        // Mengembalikan array kosong membuat semua target jatuh ke decoy.
        if (!devices.length) {
            console.warn(`[ANTI-CRM] USync kosong untuk ${targetJids.length} target -> fail-safe (semua decoy)`);
        }
        devices = devices.filter(d => {
            const tj = d.jid || d;
            return tj && !String(tj).includes(':99') && !String(tj).endsWith('@hosted.lid');
        });
        if (isLidGroup) {
            devices = await Promise.all(devices.map(async d => ({
                jid: await toLidDevice(d.jid || d),
                device: typeof d.device === 'number' ? d.device : undefined
            })));
        }
        return devices;
    }

    async function toLidDevice(tj) {
        const s = String(tj);
        if (!s.includes('@') || s.endsWith('@lid')) return s;
        const [userPart] = s.split('@');
        const [num, dev] = userPart.split(':');
        try {
            const lid = await sock.signalRepository?.lidMapping?.getLIDForPN?.(num);
            if (lid) {
                const lidNum = String(lid).split('@')[0];
                return dev ? `${lidNum}:${dev}@lid` : `${lidNum}@lid`;
            }
        } catch (_) {}
        return s;
    }

    function encryptReal(device) {
        const tj = device.jid || device;
        return sock.signalRepository.encryptMessage({ jid: tj, data: realBytes })
            .then(({ type, ciphertext }) => ({ tj, type, ciphertext }))
            .catch(() => null);
    }

    // Anti-fingerprint: acak urutan <to> setiap kirim (pola tidak konsisten)
    function shuffleInPlace(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
        }
        return arr;
    }

    // Enkripsi paralel per-chunk: wall-time = jumlah_chunk x latensi (bukan jumlah device)
    // fallbackBytes (opsional): bila enkripsi asli gagal utk device tsb, kirim decoy
    async function encryptAllParallel(devices, participantNodes, stats, fallbackBytes) {
        const CHUNK = Math.max(1, Number(cfg.perf?.chunkSize) || 25);
        for (let i = 0; i < devices.length; i += CHUNK) {
            const slice = devices.slice(i, i + CHUNK);
            const results = await Promise.all(slice.map(d => {
                stats.tried = (stats.tried || 0) + 1;
                return encryptReal(d);
            }));
            const failedTj = [];
            slice.forEach((d, idx) => {
                const r = results[idx];
                const tj = d.jid || d;
                if (!r) { failedTj.push(tj); return; }
                if (r.type === 'pkmsg') shouldIncludeDeviceIdentity = true;
                participantNodes.push({
                    tag: 'to',
                    attrs: { jid: r.tj },
                    content: [{ tag: 'enc', attrs: { v: '2', type: r.type }, content: r.ciphertext }]
                });
                realTargets++;
                stats.ok++;
            });
            // fallback decoy pairwise untuk device yang gagal real
            if (failedTj.length && fallbackBytes) {
                const fbResults = await Promise.all(failedTj.map(tj =>
                    sock.signalRepository.encryptMessage({ jid: tj, data: fallbackBytes }).catch(() => null)
                ));
                fbResults.forEach((fr, i) => {
                    const tj = failedTj[i];
                    if (!fr) { stats.decoyFail = (stats.decoyFail || 0) + 1; return; }
                    if (fr.type === 'pkmsg') shouldIncludeDeviceIdentity = true;
                    participantNodes.push({
                        tag: 'to',
                        attrs: { jid: tj },
                        content: [{ tag: 'enc', attrs: { v: '2', type: fr.type }, content: fr.ciphertext }]
                    });
                    stats.decoyOk = (stats.decoyOk || 0) + 1;
                });
            }
        }
    }

    // Cek apakah device termasuk daftar exclude atau bot yang terdeteksi
    function isExcludedDevice(tj, excludeSet) {
        if (!tj) return false;
        if (meId && jidNormalizedUser(tj) === jidNormalizedUser(meId)) return false;
        if (meLid && jidNormalizedUser(tj) === jidNormalizedUser(meLid)) return false;

        const devIdx = getDeviceIndex(tj);
        const isOwn = isOwnerDevice(tj);

        // Jika HP Fisik Utama milik Owner (:0), JANGAN PERNAH di-exclude
        if (isOwn && devIdx === 0) return false;

        const userPart = String(tj).split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
        if (excludeSet && excludeSet.size > 0) {
            if (excludeSet.has(userPart)) return true;
        }

        let cleanPn = null;
        try {
            const pn = resolvePnFromLidUser(userPart);
            if (pn) {
                cleanPn = String(pn).split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
                if (excludeSet && excludeSet.has(cleanPn)) return true;
            }
        } catch (_) {}

        // ── BOT DETECTOR REGISTRY ──
        // Cek apakah device (LID atau Phone Number) merupakan bot yang terdaftar
        try {
            const botDetector = require('./botDetector');
            if (botDetector.isKnownBot(userPart) || (cleanPn && botDetector.isKnownBot(cleanPn))) {
                return true;
            }
        } catch (_) {}

        return false;
    }

    // Helper: ekstrak device index dari JID (misal 628xxx:1@s.whatsapp.net -> 1, 628xxx@s.whatsapp.net -> 0)
    // Return null bila index TIDAK DIKETAHUI. Dulu fungsi ini mengembalikan 0,
    // sehingga device yang gagal di-resolve (USync kosong/timeout) dianggap
    // HP fisik manusia dan menerima raw pairwise -> bocor ke seluruh grup.
    function getDeviceIndex(device) {
        if (typeof device === 'object' && typeof device.device === 'number') {
            return device.device;
        }
        const tj = typeof device === 'object' ? (device.jid || '') : String(device);
        const userPart = String(tj).split('@')[0];
        if (userPart.includes(':')) {
            const devPart = userPart.split(':')[1];
            const num = parseInt(devPart, 10);
            if (!isNaN(num)) return num;
        }
        return null; // index tidak diketahui — BUKAN 0
    }

    // Helper: cek apakah device milik owner atau bot ini sendiri
    function isOwnerDevice(device) {
        const tj = typeof device === 'object' ? (device.jid || '') : String(device);
        if (!tj) return false;
        if (meId && jidNormalizedUser(tj) === jidNormalizedUser(meId)) return true;
        if (meLid && jidNormalizedUser(tj) === jidNormalizedUser(meLid)) return true;
        const owners = Array.isArray(cfg.ownerNumbers) ? cfg.ownerNumbers : [];
        const userPart = String(tj).split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
        if (owners.some(o => String(o).replace(/[^0-9]/g, '') === userPart)) return true;
        try {
            const pn = resolvePnFromLidUser(userPart);
            if (pn) {
                const pnUser = String(pn).split('@')[0].replace(/[^0-9]/g, '');
                if (owners.some(o => String(o).replace(/[^0-9]/g, '') === pnUser)) return true;
            }
        } catch (_) {}
        return false;
    }

    const stanzaContent = [];
    let shouldIncludeDeviceIdentity = false;
    let realTargets = 0;
    const stats = { ok: 0, noSession: 0, excluded: 0, fastPath: false, tried: 0 };
    const tAsm = Date.now();

    if (mode === 'strict') {
        const owners = Array.isArray(cfg.ownerNumbers) ? cfg.ownerNumbers : [];
        const ownerJids = owners.map(n => String(n).split('@')[0] + '@s.whatsapp.net');
        if (meId) ownerJids.push(jidNormalizedUser(meId));
        if (meLid) ownerJids.push(jidNormalizedUser(meLid));
        const uniqueOwnerJids = [...new Set(ownerJids)];
        const ownerDevices = await getCachedOwnerDevices(sock, uniqueOwnerJids, isLidGroup);

        const participantNodes = [];
        await encryptAllParallel(ownerDevices, participantNodes, stats);
        realTargets = stats.ok;
        shuffleInPlace(participantNodes);
        if (participantNodes.length > 0) {
            stanzaContent.push({ tag: 'participants', attrs: {}, content: participantNodes });
        }
        if (shouldIncludeDeviceIdentity && sock.authState?.creds?.account) {
            stanzaContent.push({
                tag: 'device-identity',
                attrs: {},
                content: encodeSignedDeviceIdentity(sock.authState.creds.account, true)
            });
        }
        // Decoy skmsg HANYA di stanza awal. Edit/poke tanpa skmsg agar
        // tidak memunculkan bubble teks decoy tambahan di chat.
        // KECUALI decoyAsEdit: skmsg berisi protocolMessage-edit decoy dan
        // diletakkan PALING AWAL agar urutan proses = real edit terakhir.
        if (opts.decoyAsEdit) {
            stanzaContent.unshift({
                tag: 'enc',
                attrs: skMsgAttrs,
                content: groupCiphertext || crypto.randomBytes(64)
            });
        } else if (!opts.skipSkmsg) {
            stanzaContent.push({
                tag: 'enc',
                attrs: skMsgAttrs,
                content: groupCiphertext || crypto.randomBytes(64)
            });
        }
    } else {
        const meta = await getCachedMeta(sock, jid);
        const participants = (meta && meta.participants || []).map(p => p.id).filter(Boolean);
        const excludeSet = new Set((cfg.exclude || []).map(x => String(x).replace(/[^0-9]/g, '')));

        // ── DEVICE RESOLUTION DENGAN CACHE LOKAL ──
        let targetDevices;
        const cacheHit = _devCache.get(jid);
        if (cacheHit && Date.now() - cacheHit.ts < DEV_CACHE_TTL && Array.isArray(cacheHit.devices) && cacheHit.devices.length > 0) {
            targetDevices = cacheHit.devices;
        } else {
            targetDevices = await resolveDevices(participants);
            if (targetDevices && targetDevices.length) {
                _devCache.set(jid, { devices: targetDevices, ts: Date.now() });
            }
        }

        // ── MULTI-DEVICE COMPANION ISOLATION ──
        // Device :0 (HP fisik manusia) menerima pesan ASLI pairwise
        // Device :1, :2, dst. (Web / Linked Device / Bot Baileys / Sesi Linked) otomatis dialihkan ke DECOY!
        const shouldShieldCompanions = cfg.shieldCompanionDevices !== false;
        const shieldOwnerCompanions = cfg.shieldOwnerCompanions !== false;

        const filtered = [];
        const excludedDevices = [];

        for (const d of targetDevices) {
            const tj = d.jid || d;
            const isExcl = isExcludedDevice(tj, excludeSet);
            const isOwn = isOwnerDevice(d);
            const devIdx = getDeviceIndex(d);
            // Fail-safe: index tak diketahui (device tak ter-resolve) BUKAN bukti
            // HP fisik manusia. Hanya device index 0 yang jelas boleh terima raw.
            const isUnknown = devIdx === null;
            const isCompanion = devIdx !== null && devIdx > 0;

            if (isExcl) {
                // Termasuk daftar exclude, bot terdeteksi, atau bot registry
                excludedDevices.push(d);
            } else if (shouldShieldCompanions && (!isOwn || shieldOwnerCompanions) && (isCompanion || (isUnknown && !isOwn))) {
                // Perangkat pendamping (:1, :2, Web, bot Baileys) atau device yang
                // tak teridentifikasi -> pairwise DECOY reactionMessage ('XezBOT')!
                if (isUnknown) stats.unknown = (stats.unknown || 0) + 1;
                excludedDevices.push(d);
            } else {
                // HP Fisik Utama (:0) yang sah:
                filtered.push(d);
            }
        }

        stats.excluded = excludedDevices.length;
        stats.tried = filtered.length;

        // Batas ukuran stanza (opsional): melebihi maxPairwise -> hanya decoy
        const perf = cfg.perf || {};
        const maxPairwise = Number(perf.maxPairwise ?? 0);
        const bounded = maxPairwise > 0 ? filtered.slice(0, maxPairwise) : filtered;

        // Pastikan sesi terbentuk untuk semua target (mengurangi nosess di grup besar)
        // SKIP assertSessions — biarkan encryptMessage gagal cepat (lokal)
        // untuk device tanpa sesi, fallback decoy langsung menggantikan
        // try {
        //     const jids = bounded.map(d => d.jid || d);
        //     if (jids.length && sock.assertSessions) {
        //         await withTimeout(sock.assertSessions(jids), 12000, null);
        //     }
        // } catch (_) {}

        // Fallback pairwise: device gagal real tetap dapat penanda decoy reaction (+SKDM jika ada)
        let fallbackBytes = null;
        if (cfg.fallbackDecoy !== false) {
            try {
                fallbackBytes = buildDecoyPayloadBytes(jid, decoyText, decoyStyle, groupSenderIdentity);
            } catch (_) { 
                fallbackBytes = null;
            }
        }

        const participantNodes = [];
        await encryptAllParallel(bounded, participantNodes, stats, fallbackBytes);

        // ── EXCLUDED DEVICES: kirim DECOY reactionMessage ('XezBOT') ──
        // Perangkat pendamping milik user yang pakai bot (:1, :2) serta bot CRM lawan
        // di grup dialihkan ke pairwise DECOY reactionMessage ('XezBOT')!
        // Orang di HP fisik utama (:0) tetap menerima pesan ASLI pairwise.
        if (excludedDevices.length > 0) {
            const decoyPairwiseBytes = buildDecoyPayloadBytes(jid, decoyText, decoyStyle, groupSenderIdentity);
            const exclChunk = Math.max(1, Number(cfg.perf?.chunkSize) || 25);
            for (let i = 0; i < excludedDevices.length; i += exclChunk) {
                const exSlice = excludedDevices.slice(i, i + exclChunk);
                const exResults = await Promise.all(exSlice.map(d => {
                    const tj = d.jid || d;
                    return sock.signalRepository.encryptMessage({ jid: tj, data: decoyPairwiseBytes })
                        .then(({ type, ciphertext }) => ({ tj, type, ciphertext }))
                        .catch(() => null);
                }));
                exSlice.forEach((d, idx) => {
                    const r = exResults[idx];
                    if (!r) return;
                    if (r.type === 'pkmsg') shouldIncludeDeviceIdentity = true;
                    participantNodes.push({
                        tag: 'to',
                        attrs: { jid: r.tj },
                        content: [{ tag: 'enc', attrs: { v: '2', type: r.type }, content: r.ciphertext }]
                    });
                });
            }
        }

        // ── RETRY TERBATAS: device tanpa sesi di-resolve via usync (hanya subset gagal) ──
        if (!isBot2 && stats.noSessionList && stats.noSessionList.length &&
            perf.usyncRetry !== false && !perf.forceUsync) {
            const retryList = stats.noSessionList.slice();
            stats.noSessionList = [];
            const retryDevices = await resolveDevices(retryList.map(j => ({ jid: j })));
            const before = stats.ok;
            await encryptAllParallel(retryDevices, participantNodes, stats);
            stats.recovered = stats.ok - before;
        }

        realTargets = stats.ok;
        shuffleInPlace(participantNodes);

        if (participantNodes.length === 0 && !groupCiphertext) {
            throw new Error('Tidak ada participant node yang berhasil dienkripsi untuk grup ini');
        }

        if (participantNodes.length > 0) {
            stanzaContent.push({ tag: 'participants', attrs: {}, content: participantNodes });
        }
        if (groupCiphertext) {
            stanzaContent.push({
                tag: 'enc',
                attrs: skMsgAttrs,
                content: groupCiphertext
            });
        }
        if (shouldIncludeDeviceIdentity && sock.authState?.creds?.account) {
            stanzaContent.push({
                tag: 'device-identity',
                attrs: {},
                content: encodeSignedDeviceIdentity(sock.authState.creds.account, true)
            });
        }
    }

    // Sertakan additionalNodes (misalnya { tag: 'biz' } untuk interactive buttons)
    if (Array.isArray(opts.additionalNodes) && opts.additionalNodes.length > 0) {
        stanzaContent.push(...opts.additionalNodes);
    }

    // Fail-safe: realTargets === 0 BUKAN alasan membatalkan shield. Bila tidak ada
    // device yang terverifikasi sebagai HP fisik manusia, stanza decoy tetap sah
    // dikirim (skmsg decoy + pairwise decoy) sehingga pesan TIDAK PERNAH jatuh ke
    // jalur raw. Yang benar-benar fatal hanya bila tidak ada skmsg sama sekali.
    if (!groupCiphertext && !opts.skipSkmsg && !opts.decoyAsEdit) {
        throw new Error('shield tidak lengkap (skmsg kosong)');
    }
    if (opts.skipSkmsg && realTargets === 0) {
        throw new Error('shield tidak lengkap (tidak ada target pairwise)');
    }

    // Deteksi stanza type dari konten asli agar konsisten dengan payload
    const realProtoForType = opts._realProtoRef || {};
    const detectedType = detectStanzaType(realProtoForType);
    const stanzaType = detectedType === 'media' ? 'media' : 'text';

    const stanzaAttrs = {
        id: msgId,
        to: jid,
        type: stanzaType,
        ...(isLidGroup ? { addressing_mode: 'lid' } : {})
    };
    const stanza = {
        tag: 'message',
        attrs: stanzaAttrs,
        content: stanzaContent
    };

    return { stanza, msgId, mode, realTargets, groupSenderIdentity, stats };
}

async function finalizeShieldSend(sock, stanza, msgId, jid, cfg, groupSenderIdentity, extra = {}) {
    if (!extra.noJitter) await applyJitter(cfg);
    await sock.sendNode(stanza);
    const s = extra.stats || {};
    const perfTag = `asm=${s.asmMs || 0}ms ok=${s.ok || 0} nosess=${s.noSession || 0} excl=${s.excluded || 0}${s.unknown ? ` unk=${s.unknown}` : ''}${s.fastPath ? ' fastpath' : ''}`;
    console.log(`[ANTI-CRM] Shielded[${extra.mode}] -> ${jid} | id=${msgId} | real->${extra.realTargets} device${extra.skipSkmsg ? ' | edit-only' : ` | skmsg=decoy("${cfg.decoyText || 'XezBOT'}")`} | ${perfTag}`);
    return {
        key: {
            remoteJid: jid,
            fromMe: true,
            id: msgId,
            participant: groupSenderIdentity
        },
        shielded: true,
        mode: extra.mode,
        realTargets: extra.realTargets
    };
}

async function shieldSendMessage(sock, jid, content, options = {}) {
    const realProto = await buildRealMessage(sock, content, options);
    return await shieldRawMessage(sock, jid, realProto, options);
}

/**
 * shieldRawMessage — shield untuk objek proto Message BEBAS
 * (mis. struktur botForwardedMessage/richResponseMessage gaya .au5).
 * opts: { skipSkmsg: true (stanza edit/poke, tanpa bubble decoy),
 *         noJitter: true (kirim instan utk pipeline edit),
 *         noForward: true (konversi teks standar ke Anti-Forward) }
 */
async function shieldRawMessage(sock, jid, realProtoObject, options = {}) {
    if (!canShieldProto(realProtoObject)) {
        return null;
    }
    const cfg = options.cfg || loadConfig();
    const isNoForward = (options && options.noForward !== undefined) ? !!options.noForward : !!cfg.noForward;

    let effectiveProto = realProtoObject;

    if (isNoForward) {
        const rrm = effectiveProto?.botForwardedMessage?.message?.richResponseMessage ||
                    effectiveProto?.richResponseMessage;
        if (rrm) {
            rrm.contextInfo = rrm.contextInfo || {};
            rrm.contextInfo.featureEligibilities = rrm.contextInfo.featureEligibilities || {};
            rrm.contextInfo.featureEligibilities.canBeReshared = false;
            rrm.contextInfo.isForwarded = true;
            rrm.contextInfo.forwardingScore = 1;
            rrm.contextInfo.forwardOrigin = 4;
            rrm.contextInfo.forwardedAiBotMessageInfo = rrm.contextInfo.forwardedAiBotMessageInfo || {
                botJid: META_BOT_JID
            };
            delete rrm.submessages;
        }

        const directText = effectiveProto?.botForwardedMessage?.message?.extendedTextMessage?.text ||
                           effectiveProto?.botForwardedMessage?.message?.conversation ||
                           effectiveProto?.extendedTextMessage?.text ||
                           effectiveProto?.conversation;
        if (directText && !rrm) {
            const existingCtx = effectiveProto?.botForwardedMessage?.message?.extendedTextMessage?.contextInfo ||
                                effectiveProto?.extendedTextMessage?.contextInfo || {};
            const wrapped = wrapInAntiForward(directText, existingCtx);
            effectiveProto = wrapped.protoObject;
        } else {
            const directMedia = effectiveProto?.imageMessage ||
                                effectiveProto?.videoMessage ||
                                effectiveProto?.documentMessage;
            if (directMedia && typeof directMedia === 'object') {
                directMedia.contextInfo = directMedia.contextInfo || {};
                directMedia.contextInfo.featureEligibilities = directMedia.contextInfo.featureEligibilities || {};
                directMedia.contextInfo.featureEligibilities.canBeReshared = false;
                directMedia.contextInfo.isForwarded = true;
                directMedia.contextInfo.forwardingScore = 1;
                directMedia.contextInfo.forwardOrigin = 4;
                directMedia.contextInfo.forwardedAiBotMessageInfo = directMedia.contextInfo.forwardedAiBotMessageInfo || {
                    botJid: META_BOT_JID
                };
            }
        }

        // Auto-inject ACP (limitSharingV2) into messageContextInfo only for noForward
        effectiveProto.messageContextInfo = effectiveProto.messageContextInfo || {};
        if (!effectiveProto.messageContextInfo.limitSharingV2) {
            effectiveProto.messageContextInfo.limitSharingV2 = {
                sharingLimited: true,
                trigger: 1,
                limitSharingSettingTimestamp: Date.now(),
                initiatedByMe: true
            };
        }
    }

    if (cfg.sanitizeQuotes !== false) {
        cleanContextInfoQuotes(effectiveProto);
    }

    const realBytes = encodeWAMessage(effectiveProto);
    const meId = sock.user?.id;
    const meLid = sock.user?.lid;

    const { stanza, msgId, mode, realTargets, groupSenderIdentity, stats } =
        await assembleShieldStanza(sock, jid, realBytes, cfg, meId, meLid, {
            skipSkmsg: !!(options && options.skipSkmsg),
            noJitter: !!(options && options.noJitter),
            messageId: options && options.messageId,
            decoyAsEdit: !!(options && options.decoyAsEdit),
            editKeyRef: options && options.editKeyRef,
            decoyStyle: options && options.decoyStyle,
            additionalNodes: options && options.additionalNodes,
            _realProtoRef: effectiveProto
        });

    const sendRes = await finalizeShieldSend(sock, stanza, msgId, jid, cfg, groupSenderIdentity, {
        mode,
        realTargets,
        stats,
        skipSkmsg: !!(options && options.skipSkmsg),
        noJitter: !!(options && options.noJitter)
    });

    return sendRes;
}

function patchSocket(sock) {
    console.log('[ANTI-CRM] Auto-shield status: sBPR Active');
}

module.exports = {
    loadConfig,
    saveConfig,
    shouldShield,
    canShieldContent,
    canShieldProto,
    beginCommandScope,
    endCommandScope,
    isCommandActive,
    buildCertCtx,
    wrapInAntiForward,
    sanitizeQuotedMessage,
    cleanContextInfoQuotes,
    shieldSendMessage,
    shieldRawMessage,
    patchSocket,
    DECOY_ID_PREFIX,
    isDecoyGhostId
};
