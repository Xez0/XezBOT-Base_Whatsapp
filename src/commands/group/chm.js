/**
 * .chm — Custom History Message (Ponytail rewrite, API-free)
 */
'use strict';

const crypto = require('node:crypto');
const zlib = require('node:zlib');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { proto, MEDIA_PATH_MAP, encodeSignedDeviceIdentity } = require('@whiskeysockets/baileys');
const { getPnForLid } = require('../../lib/lidCache');

const newId = () => crypto.randomBytes(8).toString('hex').toUpperCase();
const sha256 = (b) => crypto.createHash('sha256').update(b).digest();
const DEFAULT_SENDER = '0@s.whatsapp.net';
const PRESET_LINES = ['0: Halo XezBOT.', '11111: Halo Hadi.', '66666: Columbina Hyposelenia.'];
const DEFAULT_WEL_LINES = [
    '0: Selamat datang di grup <nama grup>',
    '13135550002: Cek deskripsi grup untuk informasi !'
];
const DEFAULT_WEL_LINES_EN = [
    '0: Welcome to <nama grup>',
    '13135550002: Check the group description for information!'
];
const CENBIR_ACCOUNTS = [
    { name: 'WhatsApp', num: '0' },
    { name: 'Meta AI', num: '13135550002' }
];
const AUTO_LINES = [
    '0: Selamat datang di grup <nama grup>',
    '13135550002: Cek deskripsi grup untuk informasi !'
];
const AUTO_LINES_EN = [
    '0: Welcome to <nama grup>',
    '13135550002: Check the group description for information!'
];
const SENDER_LINE_RE = /^(@?[\d\s().+-]{1,25}|[\w.+-]+@(?:s\.whatsapp\.net|lid|c\.us))\s*:\s*(.+)$/i;
const RECENT_JOINS_FILE = path.join(__dirname, '..', '..', '..', 'data', 'chm_recent_joins.json');
const AUTO_FILE = path.join(__dirname, '..', '..', '..', 'data', 'chm_auto.json');
const recentAutoSent = new Map();

function loadJsonFile(file) {
    try {
        if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {}
    return {};
}

function saveJsonFile(file, data) {
    try {
        const dir = path.dirname(file);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
    } catch {}
}

const loadRecentJoins = () => loadJsonFile(RECENT_JOINS_FILE);
const loadAutoConfig = () => loadJsonFile(AUTO_FILE);
const saveAutoConfig = (data) => saveJsonFile(AUTO_FILE, data);

function extractJoinJid(entry) {
    if (!entry) return '';
    if (typeof entry === 'object') return entry.id || entry.jid || entry.phoneNumber || '';
    const s = String(entry).trim();
    if (s.startsWith('{')) {
        try {
            const o = JSON.parse(s);
            return o.id || o.jid || o.phoneNumber || '';
        } catch {}
    }
    return s;
}

async function resolveTargetLang(sock, targetJid, gm = null, participantsHint = []) {
    const extractDigits = (jid) => {
        if (!jid) return '';
        const s = String(jid);
        if (s.endsWith('@lid')) return '';
        return s.split('@')[0].split(':')[0].replace(/\D/g, '');
    };
    const direct = extractDigits(targetJid);
    if (direct) return direct.startsWith('62') ? 'id' : 'en';

    const targetBare = String(targetJid || '').split('@')[0].split(':')[0];
    for (const p of (participantsHint || [])) {
        if (typeof p !== 'object' || !p) continue;
        const pIdBare = String(p.id || '').split('@')[0].split(':')[0];
        const pLidBare = String(p.lid || '').split('@')[0].split(':')[0];
        if ((pIdBare === targetBare || pLidBare === targetBare) && p.phoneNumber) {
            const d = extractDigits(p.phoneNumber);
            if (d) return d.startsWith('62') ? 'id' : 'en';
        }
    }

    try {
        const pn = getPnForLid(targetJid);
        const d = extractDigits(pn);
        if (d) return d.startsWith('62') ? 'id' : 'en';
    } catch {}

    try {
        const pn = await sock?.signalRepository?.lidMapping?.getPNForLID?.(targetJid);
        const d = extractDigits(pn);
        if (d) return d.startsWith('62') ? 'id' : 'en';
    } catch {}

    for (const pt of (gm?.participants || [])) {
        const pIdBare = String(pt?.id || '').split('@')[0].split(':')[0];
        if (pIdBare && pIdBare === targetBare && pt?.phoneNumber) {
            const d = extractDigits(pt.phoneNumber);
            if (d) return d.startsWith('62') ? 'id' : 'en';
        }
    }

    return 'id';
}

function recordJoin(sock, groupJid, participants) {
    if (!groupJid?.endsWith('@g.us') || !Array.isArray(participants) || !participants.length) return;
    const botNum = (sock?.user?.id || '').split('@')[0].split(':')[0];
    const botLid = (sock?.user?.lid || '').split('@')[0].split(':')[0];
    const now = Date.now();
    const incoming = participants
        .map(extractJoinJid)
        .filter((jid) => {
            if (!jid) return false;
            const bare = jid.split('@')[0].split(':')[0];
            return bare && bare !== botNum && (!botLid || bare !== botLid);
        });
    if (!incoming.length) return;

    const data = loadRecentJoins();
    const prev = Array.isArray(data[groupJid]) ? data[groupJid] : [];
    const byJid = new Map(prev.map((x) => [x.jid, x]));
    for (const jid of incoming) byJid.set(jid, { jid, ts: now });
    data[groupJid] = Array.from(byJid.values()).sort((a, b) => b.ts - a.ts).slice(0, 20);
    saveJsonFile(RECENT_JOINS_FILE, data);

    const autoCfg = loadAutoConfig()[groupJid];
    const autoOn = autoCfg === true || (autoCfg && autoCfg.enabled && (!autoCfg.botNum || autoCfg.botNum === botNum));
    if (!autoOn) return;

    const freshTargets = [];
    for (const jid of incoming) {
        const bare = jid.split('@')[0].split(':')[0];
        const key = `${groupJid}:${bare}`;
        const last = recentAutoSent.get(key) || 0;
        if (now - last < 60 * 1000) continue;
        recentAutoSent.set(key, now);
        freshTargets.push(jid);
    }
    if (recentAutoSent.size > 500) {
        for (const [k, ts] of recentAutoSent) if (now - ts > 120 * 1000) recentAutoSent.delete(k);
    }
    if (!freshTargets.length) return;

    // Burst guard: skip auto-welcome when joins flood in (>15 per 30s per group) or queue is long (>=20).
    const cb = (global.__chmAutoBurst = global.__chmAutoBurst || { pending: 0, perGroup: new Map() });
    const gb = cb.perGroup.get(groupJid) || { n: 0, t: 0 };
    if (now - gb.t > 30000) { gb.t = now; gb.n = 0; }
    gb.n += freshTargets.length;
    cb.perGroup.set(groupJid, gb);
    if (gb.n > 15 || cb.pending >= 20) {
        console.warn(`[CHM-AUTO] Burst guard: skip ${freshTargets.length} welcome di ${groupJid} (joins/30s=${gb.n}, pending=${cb.pending})`);
        return;
    }
    cb.pending++;

    console.log(`[CHM-AUTO] Triggered for ${groupJid} targets=${freshTargets.join(',')} bot=${botNum}`);
    setTimeout(() => {
        // Serialize auto-sends globally: burst joins queue up instead of running in parallel.
        global.__chmAutoChain = (global.__chmAutoChain || Promise.resolve()).then(async () => {
        try {
            const nowSec = Math.floor(Date.now() / 1000), win = (14 * 86400) - 60;
            let autoTs = nowSec - win, gm = null;
            try { gm = await sock.groupMetadata(groupJid); if (gm?.creation) autoTs = Math.max(Number(gm.creation) + 5, nowSec - win); } catch {}
            for (const tJid of freshTargets) {
                const lang = await resolveTargetLang(sock, tJid, gm, participants);
                const lines = renderWelLines(lang === 'en' ? AUTO_LINES_EN : AUTO_LINES, gm?.subject);
                const { messages } = buildMessages(lines, autoTs, groupJid, { useChain: false, reaction: '' });
                const res = await sendHistory(sock, groupJid, tJid, messages);
                console.log(`[CHM-AUTO] Sent (${lang}) to ${res.target} in ${groupJid} stanza=${res.id}`);
            }
        } catch (err) {
            console.error('[CHM-AUTO] Error:', err?.message || err);
        }
        }).catch(() => {}).finally(() => { cb.pending = Math.max(0, cb.pending - 1); });
    }, 5000);
}

function queryRecentJoinsFromDb(groupJid, sinceMs) {
    return new Promise((resolve) => {
        const dbFile = path.join(__dirname, '..', '..', '..', 'data', 'messages.db');
        if (!fs.existsSync(dbFile)) return resolve([]);
        let sqlite3;
        try { sqlite3 = require('sqlite3'); } catch { return resolve([]); }
        const db = new sqlite3.Database(dbFile, sqlite3.OPEN_READONLY, (err) => {
            if (err) return resolve([]);
            const sql = `SELECT timestamp, data FROM message_cache_v2 WHERE timestamp >= ? AND data LIKE ? AND (data LIKE '%GROUP_PARTICIPANT_ADD%' OR data LIKE '%GROUP_PARTICIPANT_INVITE%' OR data LIKE '%"messageStubType":27%' OR data LIKE '%"messageStubType":31%') ORDER BY timestamp DESC LIMIT 30`;
            db.all(sql, [sinceMs, `%${groupJid}%`], (qErr, rows) => {
                db.close(() => {});
                if (qErr || !Array.isArray(rows)) return resolve([]);
                const out = [];
                for (const r of rows) {
                    try {
                        const d = JSON.parse(r.data);
                        if (d?.key?.remoteJid !== groupJid) continue;
                        const st = d.messageStubType;
                        if (st !== 27 && st !== 31 && st !== 'GROUP_PARTICIPANT_ADD' && st !== 'GROUP_PARTICIPANT_INVITE') continue;
                        const params = Array.isArray(d.messageStubParameters) ? d.messageStubParameters : [];
                        for (const p of params) {
                            const jid = extractJoinJid(p);
                            if (jid) out.push({ jid, ts: Number(r.timestamp) || Date.now() });
                        }
                    } catch {}
                }
                resolve(out);
            });
        });
    });
}

async function getRecentJoinTargets(sock, groupJid, gm) {
    const now = Date.now();
    const botNum = (sock?.user?.id || '').split('@')[0].split(':')[0];
    const botLid = (sock?.user?.lid || '').split('@')[0].split(':')[0];

    const fromFile = Array.isArray(loadRecentJoins()[groupJid]) ? loadRecentJoins()[groupJid] : [];
    const fromDb = await queryRecentJoinsFromDb(groupJid, now - 24 * 60 * 60 * 1000);

    const byJid = new Map();
    for (const item of [...fromDb, ...fromFile]) {
        if (!item?.jid) continue;
        const bare = item.jid.split('@')[0].split(':')[0];
        if (!bare || bare === botNum || (botLid && bare === botLid)) continue;
        if (gm?.participants?.length) {
            const inGroup = gm.participants.some((pt) => {
                const pId = (pt.id || '').split('@')[0].split(':')[0];
                const pPn = (pt.phoneNumber || '').split('@')[0].split(':')[0];
                return pId === bare || (pPn && pPn === bare);
            });
            if (!inGroup) continue;
        }
        const prev = byJid.get(item.jid);
        if (!prev || item.ts > prev.ts) byJid.set(item.jid, item);
    }

    const sorted = Array.from(byJid.values()).sort((a, b) => b.ts - a.ts);
    if (!sorted.length) return [];
    const recent = sorted.filter((x) => now - x.ts <= 30 * 60 * 1000).map((x) => x.jid);
    if (recent.length) return recent;
    return [sorted[0].jid];
}

function renderWelLines(lines, groupName) {
    const name = groupName || 'grup ini';
    return (lines && lines.length ? lines : DEFAULT_WEL_LINES).map((l) =>
        String(l).replace(/<nama grup(?:<|>)?|{group}/gi, name)
    );
}

function renderCenbirLines(cleanLines) {
    if (cleanLines.some((l) => SENDER_LINE_RE.test(l))) return cleanLines;
    const customText = cleanLines.join(' ').trim();
    return CENBIR_ACCOUNTS.map((acc) => `${acc.num}: ${customText || `Halo, ini akun resmi ${acc.name}.`}`);
}

function renderMetaLines(cleanLines) {
    if (cleanLines.some((l) => SENDER_LINE_RE.test(l))) return cleanLines;
    const customText = cleanLines.join(' ').trim();
    return [`13135550002: ${customText || 'Halo, saya Meta AI.'}`];
}

function normalizeJid(val, fallback = DEFAULT_SENDER) {
    if (!val) return fallback;
    const t = String(val).trim().replace(/^@+/, '');
    if (t.includes('@')) return t.split(':')[0];
    const num = t.replace(/[^0-9]/g, '');
    return !num ? fallback : (num === '0' ? DEFAULT_SENDER : `${num}@s.whatsapp.net`);
}

function varint(n) {
    const out = [];
    while (n >= 0x80) { out.push((n & 0x7f) | 0x80); n >>>= 7; }
    out.push(n);
    return Buffer.from(out);
}

function computePhashV2(jids) {
    const canon = jids.map((jid) => {
        const at = jid.indexOf('@');
        if (at < 1) return jid;
        const [local, srv] = [jid.slice(0, at), jid.slice(at + 1)];
        const colon = local.indexOf(':');
        let user = colon >= 0 ? local.slice(0, colon) : local;
        const dev = colon >= 0 && /^\d+$/.test(local.slice(colon + 1)) ? local.slice(colon + 1) : '0';
        if (user.endsWith('.0')) user = user.slice(0, -2);
        return `${user}.0:${dev}@${srv === 'c.us' ? 's.whatsapp.net' : srv}`;
    }).sort();
    const h = crypto.createHash('sha256');
    for (const s of canon) h.update(Buffer.from(s, 'utf8'));
    return '2:' + h.digest().subarray(0, 6).toString('base64');
}

function packAndEncrypt(messages) {
    const serialized = Buffer.concat(messages.map((m) => {
        const b = Buffer.from(proto.WebMessageInfo.encode(m).finish());
        return Buffer.concat([Buffer.from([0x0a]), varint(b.length), b]);
    }));
    const compressed = zlib.deflateSync(serialized);
    const mediaKey = crypto.randomBytes(32);
    const exp = Buffer.from(crypto.hkdfSync('sha256', mediaKey, Buffer.alloc(0), Buffer.from('Group History'), 112));
    const cipher = crypto.createCipheriv('aes-256-cbc', exp.subarray(16, 48), exp.subarray(0, 16));
    const ct = Buffer.concat([cipher.update(compressed), cipher.final()]);
    const mac = crypto.createHmac('sha256', exp.subarray(48, 80)).update(exp.subarray(0, 16)).update(ct).digest().subarray(0, 10);
    const encrypted = Buffer.concat([ct, mac]);
    return { mediaKey, encrypted, fileSha256: sha256(compressed), fileEncSha256: sha256(encrypted), serialized, compressed };
}

async function sendHistory(sock, groupJid, targetJid, messages) {
    if (MEDIA_PATH_MAP) MEDIA_PATH_MAP['group-history'] = '/mms/group-history';
    const enc = packAndEncrypt(messages);
    const tmp = path.join(os.tmpdir(), `chm-${crypto.randomBytes(6).toString('hex')}.enc`);
    fs.writeFileSync(tmp, enc.encrypted);
    let upload;
    try {
        upload = await sock.waUploadToServer(tmp, { mediaType: 'group-history', fileEncSha256B64: enc.fileEncSha256.toString('base64'), timeoutMs: 60000 });
    } finally { try { fs.unlinkSync(tmp); } catch {} }
    if (!upload?.directPath) throw new Error('upload group-history gagal: directPath kosong');

    const meta = await sock.groupMetadata(groupJid);
    const match = meta.addressingMode === 'lid' && (meta.participants || []).find((p) => p.id === targetJid || p.phoneNumber === targetJid);
    const resolvedTarget = match?.id || targetJid;
    const oldest = Math.min(...messages.map((m) => Number(m.messageTimestamp)));

    const bundle = {
        messageHistoryBundle: {
            mimetype: 'application/protobuf',
            fileSha256: enc.fileSha256,
            mediaKey: enc.mediaKey,
            fileEncSha256: enc.fileEncSha256,
            directPath: upload.directPath,
            mediaKeyTimestamp: Math.floor(Date.now() / 1000),
            messageHistoryMetadata: { historyReceivers: [resolvedTarget], nonHistoryReceivers: [], messageCount: messages.length, oldestMessageTimestampInWindow: oldest, oldestMessageTimestampInBundle: oldest }
        },
        messageContextInfo: { messageSecret: crypto.randomBytes(32) }
    };

    const padLen = 1 + crypto.randomInt(15);
    const padded = Buffer.concat([Buffer.from(proto.Message.encode(bundle).finish()), Buffer.alloc(padLen, padLen)]);
    const senderId = (meta.addressingMode === 'lid' && sock.authState?.creds?.me?.lid) ? sock.authState.creds.me.lid : sock.authState?.creds?.me?.id;

    let devices = [];
    try { devices = await sock.getUSyncDevices((meta.participants || []).map((p) => p.id).filter(Boolean), false, false); } catch {}
    const deviceJids = [...new Set((devices || []).map((d) => d.jid).filter(Boolean))];
    if (!deviceJids.length) deviceJids.push(resolvedTarget, `${resolvedTarget}:16`);

    try { if (typeof sock.assertSessions === 'function') await sock.assertSessions([resolvedTarget]); } catch {}
    const { ciphertext, senderKeyDistributionMessage } = await sock.signalRepository.encryptGroupMessage({ group: groupJid, data: padded, meId: senderId });
    const skdm = { senderKeyDistributionMessage: { groupId: groupJid, axolotlSenderKeyDistributionMessage: senderKeyDistributionMessage } };
    const built = await sock.createParticipantNodes([resolvedTarget], skdm, { mediatype: 'group_history' });
    if (!built?.nodes?.length) throw new Error('tidak ada device target yang bisa dienkripsi');

    const id = '3EB0' + crypto.randomBytes(9).toString('hex').toUpperCase();
    const stanza = {
        tag: 'message',
        attrs: { id, to: groupJid, type: 'media', addressing_mode: meta.addressingMode || 'lid', phash: computePhashV2(deviceJids) },
        content: [{ tag: 'participants', attrs: {}, content: [...built.nodes] }, { tag: 'enc', attrs: { v: '2', type: 'skmsg', mediatype: 'group_history', 'decrypt-fail': 'hide' }, content: ciphertext }]
    };
    if (built.shouldIncludeDeviceIdentity && typeof encodeSignedDeviceIdentity === 'function') {
        try { stanza.content.push({ tag: 'device-identity', attrs: {}, content: encodeSignedDeviceIdentity(sock.authState.creds.account, true) }); } catch {}
    }
    await sock.sendNode(stanza);
    return { id, target: resolvedTarget, oldest, serialized: enc.serialized.length, compressed: enc.compressed.length };
}

function parseInput(rawBody, quotedCtx, fallbackSender) {
    let reaction = '', customTime = 0, useChain = false, debug = false, isWel = false, isCenbir = false, isMeta = false;
    let targetJid = quotedCtx?.mentionedJid?.[0] || quotedCtx?.participant || '';
    const cleanLines = [];

    for (const line of rawBody.split(/\r?\n/)) {
        const tokens = line.trim().split(/\s+/).filter(Boolean);
        const kept = [];
        for (let i = 0; i < tokens.length; i++) {
            const tk = tokens[i];
            if ((tk === '--reaction' || tk === '-r') && i + 1 < tokens.length) reaction = tokens[++i];
            else if (tk === '--time' && i + 1 < tokens.length) customTime = parseInt(tokens[++i], 10);
            else if (tk === '--target' && i + 1 < tokens.length) targetJid = normalizeJid(tokens[++i], targetJid);
            else if (tk === '--chain') useChain = true;
            else if (tk === '--debug') debug = true;
            else if (tk === '-wel' || tk === '--wel' || tk === '-welcome' || tk === '--welcome') isWel = true;
            else if (tk === '-cenbir' || tk === '--cenbir') isCenbir = true;
            else if (tk === '-meta' || tk === '--meta') isMeta = true;
            else if (tk.startsWith('@') && !line.includes(':')) { const n = tk.replace(/[^0-9]/g, ''); if (n && !targetJid) targetJid = `${n}@s.whatsapp.net`; }
            else kept.push(tk);
        }
        const joined = kept.join(' ').trim();
        if (joined) cleanLines.push(joined);
    }
    return { reaction, customTime, useChain, debug, isWel, isCenbir, isMeta, hasExplicitTarget: Boolean(targetJid), targetJid: normalizeJid(targetJid || fallbackSender), cleanLines };
}

function buildMessages(cleanLines, baseTs, groupJid, { useChain, reaction }) {
    const lines = cleanLines.length ? cleanLines : PRESET_LINES;
    const isScript = lines.some((l) => SENDER_LINE_RE.test(l));
    const items = [];

    if (isScript) {
        lines.forEach((l, i) => {
            const m = l.match(SENDER_LINE_RE);
            items.push({ sender: m ? normalizeJid(m[1]) : DEFAULT_SENDER, text: (m ? m[2] : l).trim(), ts: baseTs + i * 5 });
        });
    } else {
        const raw = cleanLines.join(' ').trim();
        let count = 1, txt = raw;
        if (raw.includes('|')) { const [t, c] = raw.split('|'); txt = t.trim(); count = Math.max(1, Math.min(parseInt(c, 10) || 1, 50)); }
        else if (/^\d+$/.test(raw)) { count = Math.max(1, Math.min(parseInt(raw, 10), 50)); txt = ''; }
        for (let i = 0; i < count; i++) items.push({ sender: DEFAULT_SENDER, text: txt ? (count > 1 ? `${txt} (${i + 1}/${count})` : txt) : `Pesan Fake #${i + 1}`, ts: baseTs + i * 5 });
    }

    const built = [];
    for (let i = 0; i < items.length; i++) {
        const it = items[i], prev = built[i - 1];
        const msg = { extendedTextMessage: { text: it.text } };
        if (useChain && prev) msg.extendedTextMessage.contextInfo = { stanzaId: prev.key.id, participant: prev.key.participant, quotedMessage: prev.message };
        const info = { key: { remoteJid: groupJid, fromMe: false, id: newId(), participant: it.sender }, message: msg, messageTimestamp: it.ts, participant: it.sender, status: 2 };
        if (reaction) info.reactions = [{ key: { remoteJid: groupJid, fromMe: false, id: newId(), participant: it.sender }, text: reaction, senderTimestampMs: it.ts * 1000, unread: false }];
        built.push(info);
    }
    return { messages: [...built].reverse(), senders: [...new Set(items.map((x) => x.sender))], count: built.length };
}

module.exports = {
    name: 'chm',
    aliases: ['customhistory', 'chmsg'],
    description: 'Custom History Message (API-free)',
    category: 'group',
    recordJoin,
    sendHistory,
    buildMessages,
    renderWelLines,
    AUTO_LINES,
    AUTO_LINES_EN,
    async execute({ sock, from, msg, text, usedPrefix, sender }) {
        const p = usedPrefix || '.';
        if (!from?.endsWith('@g.us')) return sock.sendMessage(from, { text: '❌ Fitur *.chm* hanya bisa digunakan di dalam grup!' }, { quoted: msg });

        const rawBody = ((text || '').trim().match(/\s([\s\S]*)/)?.[1] || '').trim();
        const quotedCtx = msg?.message?.extendedTextMessage?.contextInfo;

        if ((!rawBody && !quotedCtx?.participant) || ['-h', '--help', 'help', '-?'].includes(rawBody.toLowerCase())) {
            return sock.sendMessage(from, { text: `*[ CHM — CUSTOM HISTORY MESSAGE ]*\n\n• \`${p}chm @target\` — Kirim 3 pesan preset\n• \`${p}chm -welcome\` / \`${p}chm -wel\` — Kirim welcome WhatsApp & Meta AI ke member yang baru masuk grup\n• \`${p}chm -welcome @target\` — Kirim welcome WhatsApp & Meta AI ke target tertentu\n• \`${p}chm -cenbir [pesan]\` — Kirim bubble chat dari ${CENBIR_ACCOUNTS.length} akun centang biru (WhatsApp & Meta AI) ke member baru\n• \`${p}chm -cenbir [pesan] @target\` — Kirim bubble chat centang biru ke target tertentu\n• \`${p}chm -meta [pesan]\` — Kirim bubble chat khusus dari Meta AI ke member baru\n• \`${p}chm -meta [pesan] @target\` — Kirim bubble chat khusus dari Meta AI ke target tertentu\n• \`${p}chm -auto <on/off>\` — Auto kirim welcome WhatsApp & Meta AI saat ada yang baru masuk grup\n• \`${p}chm <pesan> @target\` — Kirim 1 pesan fake\n• \`${p}chm <pesan> | <jumlah> @target\` — Kirim N pesan\n• Reply pesan target + \`${p}chm <pesan>\`\n\n*Banyak Pengirim (Nomor / JID):*\n\`\`\`${p}chm @target\n0: Halo XezBOT.\n13135550002: Halo, saya Meta AI!\n628123456789: Halo!\n120220714856508@lid: Nimbrung ah\`\`\`\n\n*Opsi:* \`--chain\`, \`-r <emoji>\`, \`--time <unix>\`, \`--debug\`` }, { quoted: msg });
        }

        const autoMatch = rawBody.match(/^--?auto(?:\s+(on|off))?$/i);
        if (autoMatch) {
            const mode = autoMatch[1]?.toLowerCase();
            const cfg = loadAutoConfig();
            const cur = Boolean(cfg[from] === true || cfg[from]?.enabled);
            if (!mode) {
                return sock.sendMessage(from, { text: `*[ CHM AUTO ]*\n• Status grup ini: *${cur ? 'ON' : 'OFF'}*\n• Gunakan: \`${p}chm -auto on\` atau \`${p}chm -auto off\`` }, { quoted: msg });
            }
            if (mode === 'on') {
                const botNum = (sock?.user?.id || '').split('@')[0].split(':')[0];
                cfg[from] = { enabled: true, botNum };
                saveAutoConfig(cfg);
                return sock.sendMessage(from, { text: '✅ *CHM Auto* diaktifkan untuk grup ini.\nMember yang baru masuk akan langsung dikirimi pesan dari *WhatsApp* & *Meta AI*.' }, { quoted: msg });
            }
            delete cfg[from];
            saveAutoConfig(cfg);
            return sock.sendMessage(from, { text: '❌ *CHM Auto* dinonaktifkan untuk grup ini.' }, { quoted: msg });
        }

        if (msg?.key) await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});
        try {
            const parsed = parseInput(rawBody, quotedCtx, sender || msg.key.participant || msg.key.remoteJid);
            const nowSec = Math.floor(Date.now() / 1000), win = (14 * 86400) - 60;
            let autoTs = nowSec - win, gm = null;
            try { gm = await sock.groupMetadata(from); if (gm?.creation) autoTs = Math.max(Number(gm.creation) + 5, nowSec - win); } catch {}
            const targets = ((parsed.isWel || parsed.isCenbir || parsed.isMeta) && !parsed.hasExplicitTarget) ? await getRecentJoinTargets(sock, from, gm) : [parsed.targetJid];
            if (!targets.length) {
                if (msg?.key) await sock.sendMessage(from, { react: { text: '⚠️', key: msg.key } }).catch(() => {});
                const flag = parsed.isMeta ? '-meta' : (parsed.isCenbir ? '-cenbir' : '-wel');
                return sock.sendMessage(from, { text: `⚠️ Belum ada member baru yang terdeteksi masuk grup.\nTag target atau reply pesannya: \`${p}chm ${flag} @target\`` }, { quoted: msg });
            }

            const baseTs = (parsed.customTime > 0) ? parsed.customTime : autoTs;
            let lastRes = null, lastBuilt = null;
            for (const tJid of targets) {
                let inputLines;
                if (parsed.isWel && !parsed.cleanLines.length) {
                    const lang = await resolveTargetLang(sock, tJid, gm);
                    inputLines = renderWelLines(lang === 'en' ? DEFAULT_WEL_LINES_EN : DEFAULT_WEL_LINES, gm?.subject);
                } else {
                    inputLines = parsed.isWel
                        ? renderWelLines(parsed.cleanLines, gm?.subject)
                        : (parsed.isMeta ? renderMetaLines(parsed.cleanLines) : (parsed.isCenbir ? renderCenbirLines(parsed.cleanLines) : parsed.cleanLines));
                }
                lastBuilt = buildMessages(inputLines, baseTs, from, parsed);
                lastRes = await sendHistory(sock, from, tJid, lastBuilt.messages);
            }
            const res = lastRes;
            const { senders, count } = lastBuilt;

            if (msg?.key) await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            if (!parsed.debug) return;

            const targetDisp = res.target.endsWith('@lid') ? `\`${res.target}\`` : `@${res.target.replace(/[^0-9]/g, '')}`;
            return sock.sendMessage(from, {
                text: `*[ CHM — SENT ]*\n• *Target:* ${targetDisp}\n• *Pesan:* ${count}\n• *Pengirim:* ${senders.map((s) => `\`${s}\``).join(', ')}\n• *Timestamp:* \`${res.oldest}\`\n• *Stanza:* \`${res.id}\` (${res.serialized}B ➔ ${res.compressed}B)`,
                mentions: res.target.endsWith('@lid') ? [] : [res.target]
            }, { quoted: msg });
        } catch (err) {
            console.error('[CHM] Error:', err);
            if (msg?.key) await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            return sock.sendMessage(from, { text: `❌ *Gagal CHM:* _${err?.message || err}_` }, { quoted: msg });
        }
    }
};

// ponytail: self-check for parser, normalization, and protobuf/crypto round-trip
if (require.main === module) {
    const assert = require('node:assert/strict');
    assert.equal(normalizeJid('0'), '0@s.whatsapp.net');
    assert.equal(normalizeJid('+62 812-345'), '62812345@s.whatsapp.net');
    assert.equal(normalizeJid('120220@lid'), '120220@lid');
    const p = parseInput('--chain --debug -r 🔥 @62852\n0: A\n628111: B', null, '999@lid');
    assert.equal(p.useChain, true); assert.equal(p.debug, true); assert.equal(p.reaction, '🔥'); assert.equal(p.targetJid, '62852@s.whatsapp.net');
    const b = buildMessages(p.cleanLines, 1700000000, '123@g.us', p);
    assert.equal(b.count, 2);
    assert.equal(b.messages[0].participant, '628111@s.whatsapp.net'); // reversed order
    assert.ok(b.messages[0].message.extendedTextMessage.contextInfo.stanzaId);
    const enc = packAndEncrypt(b.messages);
    assert.ok(enc.encrypted.length > 0 && enc.fileSha256.length === 32 && enc.fileEncSha256.length === 32);
    const wel = renderWelLines(DEFAULT_WEL_LINES, 'Xez Group');
    assert.deepEqual(wel, ['0: Selamat datang di grup Xez Group', '13135550002: Cek deskripsi grup untuk informasi !']);
    const pc = parseInput('-cenbir Halo dunia @62852', null, '999@lid');
    assert.equal(pc.isCenbir, true);
    const cb = renderCenbirLines(pc.cleanLines);
    assert.equal(cb.length, CENBIR_ACCOUNTS.length);
    assert.equal(cb[0], '0: Halo dunia');
    const cbBuild = buildMessages(cb, 1700000000, '123@g.us', pc);
    assert.equal(cbBuild.count, CENBIR_ACCOUNTS.length);
    assert.deepEqual(renderWelLines(AUTO_LINES, 'Mff test ilmu'), [
        '0: Selamat datang di grup Mff test ilmu',
        '13135550002: Cek deskripsi grup untuk informasi !'
    ]);
    console.log('chm self-check passed');
}

