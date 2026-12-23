const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
let sharp = null; try { sharp = require('sharp'); } catch {}
const pb = require('protobufjs/minimal');
const {
    proto,
    downloadContentFromMessage,
    writeRandomPadMax16,
    generateMessageIDV2
} = require('@whiskeysockets/baileys');

const Writer = pb.Writer;

const STATE_DIR = path.join(__dirname, '../../../data/group_themes');
const STATE_INDEX = path.join(STATE_DIR, 'index.json');
if (!fs.existsSync(STATE_DIR)) fs.mkdirSync(STATE_DIR, { recursive: true });

const COLOR_PRESETS = {
    hitam: '121212',
    hijau: '2ecc71',
    merah: 'e74c3c',
    kuning: 'f1c40f',
    oren: 'e67e22',
    putih: 'f5f6fa',
    biru: '1e90ff',
    ungu: '9b59b6'
};

const WA_THEMES = {
    'default': 'Default',
    'whatsapp-green': 'WhatsApp-Green',
    'pearl-indigo': 'Pearl-Indigo',
    'tyrian-purple': 'Tyrian-Purple',
    'sunset-orange': 'Sunset-Orange',
    'merino-teal': 'Merino-Teal',
    'royal-blue': 'Royal-Blue',
    'dark-cerulean': 'Dark-Cerulean',
    'charcoal-green': 'Charcoal-Green',
    'persian-plum': 'Persian-Plum',
    'dune-mono': 'Dune-Mono',
    'default-blue': 'Default-Blue',
    'default-mono': 'Default-Mono',
    'sky-blue': 'Sky-Blue',
    'brown': 'Brown',
    'cream': 'Cream',
    'emerald': 'Emerald',
    'lemon': 'Lemon',
    'lime': 'Lime',
    'pink': 'Pink',
    'red': 'Red',
    'sunrise-orange': 'Sunrise-Orange',
    'warm-yellow': 'Warm-Yellow',
    'whatsapp-green-tonal': 'WhatsApp-Green@Tonal',
    'pearl-indigo-tonal': 'Pearl-Indigo@Tonal',
    'pearl-indigo-minimal': 'Pearl-Indigo@Minimal',
    'tyrian-purple-tonal': 'Tyrian-Purple@Tonal',
    'sunset-orange-tonal': 'Sunset-Orange@Tonal',
    'merino-teal-tonal': 'Merino-Teal@Tonal',
    'royal-blue-tonal': 'Royal-Blue@Tonal',
    'dark-cerulean-tonal': 'Dark-Cerulean@Tonal',
    'charcoal-green-tonal': 'Charcoal-Green@Tonal',
    'persian-plum-tonal': 'Persian-Plum@Tonal',
    'dune-mono-tonal': 'Dune-Mono@Tonal',
    'default-blue-tonal': 'Default-Blue@Tonal',
    'default-blue-minimal': 'Default-Blue@Minimal',
    'default-mono-tonal': 'Default-Mono@Tonal',
    'default-mono-minimal': 'Default-Mono@Minimal',
    'sky-blue-tonal': 'Sky-Blue@Tonal',
    'sky-blue-minimal': 'Sky-Blue@Minimal',
    'brown-tonal': 'Brown@Tonal',
    'cream-tonal': 'Cream@Tonal',
    'emerald-tonal': 'Emerald@Tonal',
    'lemon-tonal': 'Lemon@Tonal',
    'lime-tonal': 'Lime@Tonal',
    'pink-tonal': 'Pink@Tonal',
    'red-tonal': 'Red@Tonal',
    'sunrise-orange-tonal': 'Sunrise-Orange@Tonal',
    'warm-yellow-tonal': 'Warm-Yellow@Tonal'
};

const WA_THEME_BASE_HEX = {
    'default': { light: 'efeae2', dark: '0b141a' },
    'whatsapp-green': { light: 'd9fdd3', dark: '103529' },
    'pearl-indigo': { light: 'e0e7ff', dark: '1e1b4b' },
    'tyrian-purple': { light: 'f3e8ff', dark: '3b0764' },
    'sunset-orange': { light: 'ffedd5', dark: '431407' },
    'merino-teal': { light: 'ccfbf1', dark: '134e4a' },
    'royal-blue': { light: 'dbeafe', dark: '172554' },
    'dark-cerulean': { light: 'e0f2fe', dark: '0c4a6e' },
    'charcoal-green': { light: 'dcfce7', dark: '14332b' },
    'persian-plum': { light: 'fee2e2', dark: '450a0a' },
    'dune-mono': { light: 'ede6db', dark: '292524' },
    'default-blue': { light: 'dbeafe', dark: '0f172a' },
    'default-mono': { light: 'e5e7eb', dark: '18181b' },
    'sky-blue': { light: 'e0f2fe', dark: '082f49' },
    'brown': { light: 'efebe9', dark: '3e2723' },
    'cream': { light: 'faf3e0', dark: '2c2519' },
    'emerald': { light: 'd1fae5', dark: '064e3b' },
    'lemon': { light: 'fef9c3', dark: '422006' },
    'lime': { light: 'ecfccb', dark: '1a2e05' },
    'pink': { light: 'fce7f3', dark: '500724' },
    'red': { light: 'fee2e2', dark: '450a0a' },
    'sunrise-orange': { light: 'ffedd5', dark: '431407' },
    'warm-yellow': { light: 'fef3c7', dark: '451a03' }
};

function getWaThemeBaseColors(waThemeValue) {
    const entry = Object.entries(WA_THEMES).find(([, v]) => v === waThemeValue);
    const key = entry ? entry[0].replace(/-(tonal|minimal)$/, '') : 'default';
    return WA_THEME_BASE_HEX[key] || WA_THEME_BASE_HEX['default'];
}

function resolveWaTheme(input) {
    if (!input) return null;
    const raw = String(input).trim();
    const key = raw.toLowerCase();
    if (WA_THEMES[key]) return WA_THEMES[key];
    const byVal = Object.values(WA_THEMES).find(v => v.toLowerCase() === key);
    return byVal || null;
}

const normId = (jid) => String(jid || '').split('@')[0].split(':')[0];

function readStateIndex() {
    try {
        if (!fs.existsSync(STATE_INDEX)) return {};
        return JSON.parse(fs.readFileSync(STATE_INDEX, 'utf8')) || {};
    } catch {
        return {};
    }
}

function writeStateIndex(idx) {
    fs.writeFileSync(STATE_INDEX, JSON.stringify(idx, null, 2), 'utf8');
}

function getGroupImageFile(from) {
    const safe = String(from || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    return path.join(STATE_DIR, `${safe}.img`);
}

function loadGroupThemeState(from) {
    const idx = readStateIndex();
    return idx[from] || null;
}

function saveGroupThemeState(from, patch, rawImageBuffer = null) {
    const idx = readStateIndex();
    const prev = idx[from] || {};
    const next = { ...prev, ...patch, updatedAt: Date.now() };
    if (rawImageBuffer && Buffer.isBuffer(rawImageBuffer)) {
        const imgPath = getGroupImageFile(from);
        fs.writeFileSync(imgPath, rawImageBuffer);
        next.imageFile = path.basename(imgPath);
    }
    idx[from] = next;
    writeStateIndex(idx);
    return next;
}

function clearGroupThemeState(from) {
    const idx = readStateIndex();
    const prev = idx[from];
    if (prev?.imageFile) {
        const p = path.join(STATE_DIR, prev.imageFile);
        try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch {}
    }
    delete idx[from];
    writeStateIndex(idx);
}

function scaleHexToArgb(hex6, brightnessPct = 100) {
    const clean = String(hex6 || '000000').replace('#', '');
    const num = parseInt(clean, 16);
    const factor = Math.max(0, (brightnessPct ?? 100) / 100);
    const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 0xff) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 0xff) * factor)));
    const b = Math.max(0, Math.min(255, Math.round((num & 0xff) * factor)));
    return ((0xff000000 | (r << 16) | (g << 8) | b) >>> 0);
}

async function applyImageBrightness(rawBuf, brightnessPct = 100) {
    if (brightnessPct === null || brightnessPct === undefined || brightnessPct === 100) {
        return rawBuf;
    }
    const factor = Math.max(0, brightnessPct / 100);
    if (factor <= 1) {
        return sharp(rawBuf)
            .rotate()
            .linear(factor, 0)
            .jpeg({ quality: 90 })
            .toBuffer();
    }
    return sharp(rawBuf)
        .rotate()
        .modulate({ brightness: factor })
        .jpeg({ quality: 90 })
        .toBuffer();
}

function findImageMedia(obj, depth = 0, hintType = '') {
    if (!obj || typeof obj !== 'object' || depth > 7) return null;

    if (obj.imageMessage) return findImageMedia(obj.imageMessage, depth + 1, 'image');
    if (obj.documentMessage && /^image\//i.test(obj.documentMessage.mimetype || '')) {
        return findImageMedia(obj.documentMessage, depth + 1, 'document');
    }
    if (obj.viewOnceMessage?.message) return findImageMedia(obj.viewOnceMessage.message, depth + 1, hintType);
    if (obj.viewOnceMessageV2?.message) return findImageMedia(obj.viewOnceMessageV2.message, depth + 1, hintType);
    if (obj.viewOnceMessageV2Extension?.message) {
        return findImageMedia(obj.viewOnceMessageV2Extension.message, depth + 1, hintType);
    }
    if (obj.ephemeralMessage?.message) return findImageMedia(obj.ephemeralMessage.message, depth + 1, hintType);
    if (obj.documentWithCaptionMessage?.message) {
        return findImageMedia(obj.documentWithCaptionMessage.message, depth + 1, 'document');
    }
    if (obj.groupStatusMessageV2?.message) return findImageMedia(obj.groupStatusMessageV2.message, depth + 1, hintType);
    if (obj.editedMessage?.message) return findImageMedia(obj.editedMessage.message, depth + 1, hintType);

    if (obj.message && typeof obj.message === 'object') {
        const found = findImageMedia(obj.message, depth + 1, hintType);
        if (found) return found;
    }

    if (obj.mediaKey && (obj.directPath || obj.url)) {
        const mime = String(obj.mimetype || '');
        if (hintType === 'image' || /^image\//i.test(mime)) {
            const dlType = hintType || (mime && !/^image\/(jpeg|jpg|png|webp)$/i.test(mime) ? 'document' : 'image');
            return { media: obj, dlType };
        }
    }

    return null;
}

function unwrapMessage(message) {
    if (!message || typeof message !== 'object') return null;
    if (message.ephemeralMessage?.message) return unwrapMessage(message.ephemeralMessage.message);
    if (message.viewOnceMessage?.message) return unwrapMessage(message.viewOnceMessage.message);
    if (message.viewOnceMessageV2?.message) return unwrapMessage(message.viewOnceMessageV2.message);
    if (message.viewOnceMessageV2Extension?.message) return unwrapMessage(message.viewOnceMessageV2Extension.message);
    if (message.documentWithCaptionMessage?.message) return unwrapMessage(message.documentWithCaptionMessage.message);
    if (message.groupStatusMessageV2?.message) return unwrapMessage(message.groupStatusMessageV2.message);
    if (message.deviceSentMessage?.message) return unwrapMessage(message.deviceSentMessage.message);
    if (message.botInvokeMessage?.message) return unwrapMessage(message.botInvokeMessage.message);
    return message;
}

function extractMediaTarget(msg) {
    const realMsg = unwrapMessage(msg?.message);
    const quotedCtx = realMsg?.extendedTextMessage?.contextInfo ||
        realMsg?.[Object.keys(realMsg || {})[0]]?.contextInfo;
    let rawQuoted = quotedCtx?.quotedMessage;
    if (!rawQuoted && global.messageCache && quotedCtx?.stanzaId) {
        const cached = global.messageCache.get(quotedCtx.stanzaId);
        if (cached) rawQuoted = cached.message || cached;
    }

    if (rawQuoted) {
        const foundQuoted = findImageMedia(rawQuoted);
        if (foundQuoted) return foundQuoted;
    }
    if (realMsg) {
        const foundSelf = findImageMedia(realMsg);
        if (foundSelf) return foundSelf;
    }
    return null;
}

async function getMediaBuffer(target) {
    const { media, dlType } = target;
    const stream = await downloadContentFromMessage(media, dlType);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
}

async function fetchUrlBuffer(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ctype = res.headers.get('content-type') || '';
    if (!/^image\//i.test(ctype)) throw new Error('URL bukan file gambar');
    return Buffer.from(await res.arrayBuffer());
}

async function recoverLastWallpaperFromDb(from) {
    const dbFile = path.join(__dirname, '../../../data/messages.db');
    if (!fs.existsSync(dbFile)) return null;
    let sqlite3;
    try { sqlite3 = require('sqlite3'); } catch { return null; }

    const rows = await new Promise((resolve) => {
        const db = new sqlite3.Database(dbFile, sqlite3.OPEN_READONLY, (err) => {
            if (err) return resolve([]);
            db.all(
                'SELECT data FROM message_cache_v2 WHERE data LIKE ? AND (data LIKE ? OR data LIKE ?) ORDER BY timestamp DESC LIMIT 20',
                [`%${from}%`, '%.tema%', '%.setbggc%'],
                (qErr, res) => {
                    db.close(() => {});
                    resolve(qErr || !Array.isArray(res) ? [] : res);
                }
            );
        });
    });

    for (const row of rows) {
        try {
            const parsed = JSON.parse(row.data);
            if (parsed?.key?.fromMe) continue;
            const target = extractMediaTarget(parsed);
            if (target) {
                const buf = await getMediaBuffer(target);
                if (Buffer.isBuffer(buf) && buf.length > 0) {
                    return saveGroupThemeState(from, { mode: 'image', brightnessPct: 100 }, buf);
                }
            }
            const realM = unwrapMessage(parsed?.message);
            const rawTxt = String(realM?.extendedTextMessage?.text || realM?.conversation || '').trim();
            const argTxt = rawTxt.replace(/^[.!#/\\]?(?:tema|settema|theme|temagc|setbggc)\b/i, '').trim();
            if (!argTxt || /^(list|daftar|themes)$/i.test(argTxt)) continue;
            const stripped = argTxt
                .replace(/(?:^|\s)--?(?:terang|cerah|kecerahan|bright(?:ness)?|dim|gelap|redup)(?:=|\s+)\d{1,3}%?/gi, '')
                .replace(/(?:^|\s)(?:terang|cerah|kecerahan|bright(?:ness)?|dim|gelap|redup)(?:=|\s+)\d{1,3}%?/gi, '')
                .replace(/(?:^|\s)--?doodle(?:=|\s+)(?:on|off|true|false)/gi, '')
                .trim();
            if (!stripped || /^\d{1,3}%$/.test(stripped)) continue;
            if (/^(reset|hapus|clear|limpar)$/i.test(stripped)) return null;
            const waT = resolveWaTheme(stripped);
            if (waT) {
                return saveGroupThemeState(from, { mode: 'waTheme', waTheme: waT, colorSchemeId: waT, brightnessPct: 100 });
            }
            const pHex = COLOR_PRESETS[stripped.toLowerCase()] || (/^#?[0-9a-f]{6}$/i.test(stripped) ? stripped.replace('#', '') : null);
            if (pHex) {
                return saveGroupThemeState(from, { mode: 'hex', hex: pHex.toLowerCase(), brightnessPct: 100 });
            }
        } catch {}
    }
    return null;
}

function encryptChatWallpaper(imgBuf) {
    const mediaKey = crypto.randomBytes(32);
    const expanded = Buffer.from(
        crypto.hkdfSync('sha256', mediaKey, Buffer.alloc(32), Buffer.from('WhatsApp Chat Wallpaper Keys'), 112)
    );
    const iv = expanded.subarray(0, 16);
    const cipherKey = expanded.subarray(16, 48);
    const macKey = expanded.subarray(48, 80);

    const cipher = crypto.createCipheriv('aes-256-cbc', cipherKey, iv);
    const enc = Buffer.concat([cipher.update(imgBuf), cipher.final()]);
    const mac = crypto.createHmac('sha256', macKey).update(Buffer.concat([iv, enc])).digest().subarray(0, 10);
    const encFile = Buffer.concat([enc, mac]);

    return {
        encFile,
        mediaKey,
        fileSha256: crypto.createHash('sha256').update(imgBuf).digest(),
        fileEncSha256: crypto.createHash('sha256').update(encFile).digest()
    };
}

async function uploadDirectWallpaperMms(sock, encFile, fileEncSha256) {
    const mediaConn =
        (await sock.refreshMediaConn?.(false).catch(() => null)) ||
        (await sock.refreshMediaConn?.(true).catch(() => null));
    const auth = mediaConn?.auth;
    const hosts = mediaConn?.hosts?.length ? mediaConn.hosts : [{ hostname: 'mmg.whatsapp.net' }];
    if (!auth) return null;

    const token = fileEncSha256.toString('base64url');
    for (const h of hosts) {
        const host = h.hostname || h;
        const url = `https://${host}/mms/chat-wallpaper-image/${encodeURIComponent(token)}?auth=${encodeURIComponent(auth)}&token=${encodeURIComponent(token)}`;
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/octet-stream',
                    Origin: 'https://web.whatsapp.com'
                },
                body: encFile,
                signal: AbortSignal.timeout(30000)
            });
            if (!res.ok) continue;
            const json = await res.json().catch(() => null);
            const directPath = json?.direct_path || json?.directPath;
            if (directPath) return directPath;
        } catch {}
    }
    return null;
}

async function uploadWallpaper(sock, imgBuf) {
    const { encFile, mediaKey, fileEncSha256, fileSha256 } = encryptChatWallpaper(imgBuf);

    const directMmsPath = await uploadDirectWallpaperMms(sock, encFile, fileEncSha256);
    if (directMmsPath) {
        return { directPath: directMmsPath, mediaKey, fileEncSha256, fileSha256 };
    }

    const tmpFile = path.join(os.tmpdir(), `wp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.enc`);
    try {
        fs.writeFileSync(tmpFile, encFile);
        const up = await sock.waUploadToServer(tmpFile, {
            fileEncSha256B64: fileEncSha256.toString('base64'),
            mediaType: 'image'
        });
        if (!up?.directPath) {
            throw new Error('Server CDN tidak mengembalikan directPath');
        }
        return { directPath: up.directPath, mediaKey, fileEncSha256, fileSha256 };
    } finally {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
}

function encodeChatThemePayload(themeObj) {
    const ChatThemeSetting = proto?.Message?.ChatThemeSetting;
    if (ChatThemeSetting?.encode) {
        return ChatThemeSetting.encode(ChatThemeSetting.create(themeObj)).finish();
    }

    const w = Writer.create().uint32(8).int64(themeObj.settingTimestampMs || Date.now());
    if (themeObj.clearTheme) {
        w.uint32(16).bool(true);
        return w.finish();
    }
    if (themeObj.colorSchemeId) {
        w.uint32(26).string(themeObj.colorSchemeId);
    }
    if (themeObj.defaultWallpaper) {
        w.uint32(82).fork().uint32(8).bool(Boolean(themeObj.defaultWallpaper.isDoodleEnabled)).ldelim();
    } else if (themeObj.solidColor) {
        const { backgroundLightArgb, backgroundDarkArgb, isDoodleEnabled = true } = themeObj.solidColor;
        w.uint32(90)
            .fork()
            .uint32(13).fixed32(backgroundLightArgb)
            .uint32(21).fixed32(backgroundDarkArgb)
            .uint32(24).bool(isDoodleEnabled)
            .ldelim();
    } else if (themeObj.customImage) {
        const { directPath, mediaKey, fileEncSha256, fileSha256, dimLevel = 0 } = themeObj.customImage;
        w.uint32(106)
            .fork()
            .uint32(10).string(directPath)
            .uint32(18).bytes(mediaKey)
            .uint32(26).bytes(fileEncSha256)
            .uint32(34).bytes(fileSha256)
            .uint32(45).float(dimLevel)
            .ldelim();
    }
    return w.finish();
}

async function sendGroupChatTheme(sock, from, meta, themePayload) {
    const themeBytes = encodeChatThemePayload(themePayload);
    const encodedMsg = Writer.create()
        .uint32(98)
        .fork()
        .uint32(16).int32(34)
        .uint32(242).bytes(themeBytes)
        .ldelim()
        .finish();

    const me = sock.authState?.creds?.me || sock.user || {};
    const modo = meta.addressingMode || 'lid';
    const meId = modo === 'lid' && me.lid ? me.lid : me.id;
    const { ciphertext } = await sock.signalRepository.encryptGroupMessage({
        group: from,
        data: writeRandomPadMax16(encodedMsg),
        meId
    });

    await sock.sendNode({
        tag: 'message',
        attrs: {
            id: generateMessageIDV2(me.id),
            to: from,
            type: 'media',
            addressing_mode: modo
        },
        content: [
            {
                tag: 'enc',
                attrs: {
                    v: '2',
                    type: 'skmsg',
                    mediatype: 'chat_theme'
                },
                content: ciphertext
            }
        ]
    });
}

async function buildPayloadFromSavedWallpaper(from, colorSchemeId) {
    const saved = loadGroupThemeState(from);
    const themePayload = { settingTimestampMs: Date.now(), colorSchemeId };
    if (!saved) {
        themePayload.defaultWallpaper = { isDoodleEnabled: true };
        return themePayload;
    }
    const bPct = saved.brightnessPct ?? 100;
    const doodle = saved.isDoodleEnabled !== undefined ? Boolean(saved.isDoodleEnabled) : true;
    if (saved.mode === 'image' && saved.lastUpload?.directPath) {
        themePayload.customImage = {
            directPath: saved.lastUpload.directPath,
            mediaKey: Buffer.from(saved.lastUpload.mediaKey, 'base64'),
            fileEncSha256: Buffer.from(saved.lastUpload.fileEncSha256, 'base64'),
            fileSha256: Buffer.from(saved.lastUpload.fileSha256, 'base64'),
            dimLevel: 0
        };
    } else if (saved.mode === 'hex' && saved.hex) {
        const cor = scaleHexToArgb(saved.hex, bPct);
        themePayload.solidColor = {
            backgroundLightArgb: cor,
            backgroundDarkArgb: cor,
            isDoodleEnabled: doodle
        };
    } else if (saved.mode === 'waTheme' && saved.waTheme && bPct !== 100) {
        const base = getWaThemeBaseColors(saved.waTheme);
        themePayload.solidColor = {
            backgroundLightArgb: scaleHexToArgb(base.light, bPct),
            backgroundDarkArgb: scaleHexToArgb(base.dark, bPct),
            isDoodleEnabled: doodle
        };
    } else {
        themePayload.defaultWallpaper = { isDoodleEnabled: doodle };
    }
    return themePayload;
}

async function checkGroupThemeAccess(sock, from, msg, isOwner, sender) {
    const reply = (text) => sock.sendMessage(from, { text }, { quoted: msg });
    if (!from || !from.endsWith('@g.us')) {
        await reply('❌ Perintah ini hanya bisa digunakan di dalam grup.');
        return null;
    }
    const meta = await sock.groupMetadata(from).catch(() => null);
    if (!meta) {
        await reply('❌ Gagal mengambil metadata grup.');
        return null;
    }

    const senderNums = new Set([
        normId(sender),
        normId(msg?.key?.participant),
        normId(msg?.key?.participantAlt)
    ].filter(Boolean));
    const me = sock.authState?.creds?.me || sock.user || {};
    const botIds = new Set([normId(me.id), normId(me.lid)].filter(Boolean));

    const isSenderAdmin = meta.participants?.some((p) => {
        const ids = [normId(p.id), normId(p.lid), normId(p.phoneNumber)];
        return ids.some(id => id && senderNums.has(id)) && (p.admin === 'admin' || p.admin === 'superadmin');
    });
    const isBotAdmin = meta.participants?.some((p) => {
        const ids = [normId(p.id), normId(p.lid), normId(p.phoneNumber)];
        return ids.some(id => id && botIds.has(id)) && (p.admin === 'admin' || p.admin === 'superadmin');
    });

    if (!isSenderAdmin && !isOwner) {
        await reply('❌ Khusus Admin Grup atau Owner yang bisa mengganti tema grup.');
        return null;
    }
    if (meta.restrict && !isBotAdmin) {
        await reply('❌ Jadikan bot sebagai Admin Grup dulu supaya bisa mengubah tema grup.');
        return null;
    }
    return { meta, reply };
}

module.exports = {
    name: 'tema',
    aliases: ['settema', 'theme', 'temagc'],
    description: 'Mengubah tema & wallpaper chat grup (bawaan WA, hex, foto/URL, kecerahan, atau reset)',
    category: 'group',
    WA_THEMES,
    resolveWaTheme,
    sendGroupChatTheme,
    checkGroupThemeAccess,
    loadGroupThemeState,
    saveGroupThemeState,
    clearGroupThemeState,
    buildPayloadFromSavedWallpaper,
    async execute({ sock, from, msg, args = [], usedPrefix = '.', isOwner = false, sender }) {
        const access = await checkGroupThemeAccess(sock, from, msg, isOwner, sender);
        if (!access) return;
        const { meta, reply } = access;

        const rawQ = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
        const mediaTarget = extractMediaTarget(msg);

        if (!rawQ && !mediaTarget) {
            return reply(
                `🎨 *GANTI TEMA & WALLPAPER GRUP*\n\n` +
                `• *Tema Bawaan WA:* \`${usedPrefix}tema pink\` / \`${usedPrefix}tema royal-blue-tonal\`\n` +
                `• *Warna Hex:* \`${usedPrefix}tema #ff69b4\`\n` +
                `• *Wallpaper Foto/URL:* Reply/kirim foto atau link + \`${usedPrefix}tema\`\n` +
                `• *Atur Kecerahan Tema Aktif:* \`${usedPrefix}tema -terang 50\` (0–200) atau \`${usedPrefix}tema -dim 40\` (0–100)\n` +
                `  _(Bisa langsung \`${usedPrefix}tema -terang 50\` tanpa reply ulang, atau digabung \`${usedPrefix}tema pink -terang 60\`)_\n` +
                `• *Toggle Doodle:* \`${usedPrefix}tema -doodle off\`\n` +
                `• *Ganti Bubble Saja:* pakai \`${usedPrefix}bubblegc\`\n` +
                `• *Daftar Tema (49):* \`${usedPrefix}tema list\`\n` +
                `• *Reset Bawaan:* \`${usedPrefix}tema reset\``
            );
        }

        if (/^(list|daftar|themes)$/i.test(rawQ)) {
            const keys = Object.keys(WA_THEMES);
            return reply(
                `🎨 *DAFTAR TEMA BAWAAN WA (${keys.length})*\n\n` +
                keys.map((k, i) => `${i + 1}. \`${k}\` (${WA_THEMES[k]})`).join('\n') +
                `\n\n_Contoh: \`${usedPrefix}tema tyrian-purple\` atau \`${usedPrefix}tema -terang 60\`_`
            );
        }

        let workQ = rawQ;
        let brightnessPct = null;
        let dimLabel = '';

        const terangMatch = workQ.match(/(?:^|\s)--?(?:terang|cerah|kecerahan|bright(?:ness)?)(?:=|\s+)(\d{1,3})%?(?=\s|$)/i) ||
            workQ.match(/(?:^|\s)(?:terang|cerah|kecerahan|bright(?:ness)?)(?:=|\s+)(\d{1,3})%?(?=\s|$)/i);
        const dimMatch = workQ.match(/(?:^|\s)--?(?:dim|gelap|redup)(?:=|\s+)(\d{1,3})%?(?=\s|$)/i) ||
            workQ.match(/(?:^|\s)(?:dim|gelap|redup)(?:=|\s+)(\d{1,3})%?(?=\s|$)/i);
        const pctOnlyMatch = !terangMatch && !dimMatch ? workQ.match(/^(\d{1,3})%$/) : null;

        if (terangMatch) {
            brightnessPct = Math.max(0, Math.min(200, parseInt(terangMatch[1], 10)));
            dimLabel = ` (Kecerahan ${brightnessPct}%)`;
            workQ = workQ.replace(terangMatch[0], ' ').trim();
        } else if (dimMatch) {
            const dimVal = Math.max(0, Math.min(100, parseInt(dimMatch[1], 10)));
            brightnessPct = 100 - dimVal;
            dimLabel = ` (Redup ${dimVal}% / Kecerahan ${brightnessPct}%)`;
            workQ = workQ.replace(dimMatch[0], ' ').trim();
        } else if (pctOnlyMatch) {
            brightnessPct = Math.max(0, Math.min(200, parseInt(pctOnlyMatch[1], 10)));
            dimLabel = ` (Kecerahan ${brightnessPct}%)`;
            workQ = '';
        }

        let doodleOverride = null;
        const doodleMatch = workQ.match(/(?:^|\s)--?doodle(?:=|\s+)(on|off|true|false)(?=\s|$)/i);
        if (doodleMatch) {
            doodleOverride = /^(on|true)$/i.test(doodleMatch[1]);
            workQ = workQ.replace(doodleMatch[0], ' ').trim();
        }

        const q = workQ.trim();
        const urlMatch = q.match(/^(https?:\/\/\S+)$/i);
        const hasModifierOnly = !q && !mediaTarget && (brightnessPct !== null || doodleOverride !== null);

        await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

        try {
            const saved = loadGroupThemeState(from);
            const themePayload = { settingTimestampMs: Date.now() };
            if (saved?.colorSchemeId) {
                themePayload.colorSchemeId = saved.colorSchemeId;
            }

            const waTheme = resolveWaTheme(q);
            const presetHex = COLOR_PRESETS[q.toLowerCase()];
            const hexInput = presetHex || (/^#?[0-9a-f]{6}$/i.test(q) ? q.replace('#', '') : null);
            let modeLabel = '';

            if (/^(reset|hapus|clear|limpar)$/i.test(q)) {
                clearGroupThemeState(from);
                delete themePayload.colorSchemeId;
                themePayload.clearTheme = true;
                modeLabel = 'Reset ke tema bawaan';
            } else if (mediaTarget || urlMatch) {
                const rawBuf = mediaTarget
                    ? await getMediaBuffer(mediaTarget)
                    : await fetchUrlBuffer(urlMatch[1]);

                if (!Buffer.isBuffer(rawBuf) || !rawBuf.length) {
                    throw new Error('Buffer gambar kosong atau gagal diunduh');
                }

                const effBrightness = brightnessPct !== null ? brightnessPct : 100;
                const finalBuf = await applyImageBrightness(rawBuf, effBrightness);
                const up = await uploadWallpaper(sock, finalBuf);

                themePayload.customImage = {
                    directPath: up.directPath,
                    mediaKey: up.mediaKey,
                    fileEncSha256: up.fileEncSha256,
                    fileSha256: up.fileSha256,
                    dimLevel: 0
                };
                saveGroupThemeState(from, {
                    mode: 'image',
                    brightnessPct: effBrightness,
                    lastUpload: {
                        directPath: up.directPath,
                        mediaKey: up.mediaKey.toString('base64'),
                        fileEncSha256: up.fileEncSha256.toString('base64'),
                        fileSha256: up.fileSha256.toString('base64')
                    }
                }, rawBuf);
                modeLabel = (mediaTarget ? `Wallpaper (${mediaTarget.dlType})` : 'Wallpaper dari URL') + dimLabel;
            } else if (waTheme) {
                const effBrightness = brightnessPct !== null ? brightnessPct : 100;
                const effDoodle = doodleOverride !== null ? doodleOverride : (saved?.isDoodleEnabled ?? true);
                themePayload.colorSchemeId = waTheme;

                if (effBrightness !== 100) {
                    const base = getWaThemeBaseColors(waTheme);
                    themePayload.solidColor = {
                        backgroundLightArgb: scaleHexToArgb(base.light, effBrightness),
                        backgroundDarkArgb: scaleHexToArgb(base.dark, effBrightness),
                        isDoodleEnabled: effDoodle
                    };
                } else {
                    themePayload.defaultWallpaper = { isDoodleEnabled: effDoodle };
                }

                saveGroupThemeState(from, {
                    mode: 'waTheme',
                    waTheme,
                    colorSchemeId: waTheme,
                    brightnessPct: effBrightness,
                    isDoodleEnabled: effDoodle
                });
                modeLabel = `Tema WA ${waTheme}${dimLabel}`;
            } else if (hexInput) {
                const effBrightness = brightnessPct !== null ? brightnessPct : 100;
                const effDoodle = doodleOverride !== null ? doodleOverride : (saved?.isDoodleEnabled ?? true);
                const cor = scaleHexToArgb(hexInput, effBrightness);
                themePayload.solidColor = {
                    backgroundLightArgb: cor,
                    backgroundDarkArgb: cor,
                    isDoodleEnabled: effDoodle
                };
                saveGroupThemeState(from, {
                    mode: 'hex',
                    hex: hexInput.toLowerCase(),
                    brightnessPct: effBrightness,
                    isDoodleEnabled: effDoodle
                });
                modeLabel = `Warna #${hexInput.toUpperCase()}${dimLabel}`;
            } else if (hasModifierOnly) {
                let state = saved;
                if (!state) {
                    state = await recoverLastWallpaperFromDb(from);
                }
                const effBrightness = brightnessPct !== null ? brightnessPct : (state?.brightnessPct ?? 100);
                const effDoodle = doodleOverride !== null ? doodleOverride : (state?.isDoodleEnabled ?? true);

                if (state?.mode === 'image' && state.imageFile && fs.existsSync(path.join(STATE_DIR, state.imageFile))) {
                    const rawBuf = fs.readFileSync(path.join(STATE_DIR, state.imageFile));
                    const finalBuf = await applyImageBrightness(rawBuf, effBrightness);
                    const up = await uploadWallpaper(sock, finalBuf);
                    themePayload.customImage = {
                        directPath: up.directPath,
                        mediaKey: up.mediaKey,
                        fileEncSha256: up.fileEncSha256,
                        fileSha256: up.fileSha256,
                        dimLevel: 0
                    };
                    saveGroupThemeState(from, {
                        brightnessPct: effBrightness,
                        isDoodleEnabled: effDoodle,
                        lastUpload: {
                            directPath: up.directPath,
                            mediaKey: up.mediaKey.toString('base64'),
                            fileEncSha256: up.fileEncSha256.toString('base64'),
                            fileSha256: up.fileSha256.toString('base64')
                        }
                    });
                    modeLabel = `Wallpaper Aktif${dimLabel}`;
                } else if (state?.mode === 'hex' && state.hex) {
                    const cor = scaleHexToArgb(state.hex, effBrightness);
                    themePayload.solidColor = {
                        backgroundLightArgb: cor,
                        backgroundDarkArgb: cor,
                        isDoodleEnabled: effDoodle
                    };
                    saveGroupThemeState(from, { brightnessPct: effBrightness, isDoodleEnabled: effDoodle });
                    modeLabel = `Warna #${state.hex.toUpperCase()}${dimLabel}`;
                } else {
                    const activeTheme = state?.waTheme || state?.colorSchemeId || 'Default';
                    themePayload.colorSchemeId = activeTheme;
                    if (effBrightness !== 100) {
                        const base = getWaThemeBaseColors(activeTheme);
                        themePayload.solidColor = {
                            backgroundLightArgb: scaleHexToArgb(base.light, effBrightness),
                            backgroundDarkArgb: scaleHexToArgb(base.dark, effBrightness),
                            isDoodleEnabled: effDoodle
                        };
                    } else {
                        themePayload.defaultWallpaper = { isDoodleEnabled: effDoodle };
                    }
                    saveGroupThemeState(from, {
                        mode: 'waTheme',
                        waTheme: activeTheme,
                        colorSchemeId: activeTheme,
                        brightnessPct: effBrightness,
                        isDoodleEnabled: effDoodle
                    });
                    modeLabel = `Tema ${activeTheme}${dimLabel || (doodleOverride !== null ? ` (Doodle ${effDoodle ? 'ON' : 'OFF'})` : '')}`;
                }
            } else {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                return reply(
                    `Format tidak dikenali. Ketik \`${usedPrefix}tema list\` untuk melihat 49 tema bawaan WA, gunakan kode hex (\`#ff69b4\`), reply foto/URL, \`${usedPrefix}tema -terang 50\`, atau \`${usedPrefix}tema reset\`.`
                );
            }

            await sendGroupChatTheme(sock, from, meta, themePayload);

            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            return reply(`✅ Berhasil mengubah tema grup!\n🎨 *Tema:* ${modeLabel}`);
        } catch (err) {
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            return reply(`❌ Gagal mengubah tema grup:\n${err.message}`);
        }
    }
};

