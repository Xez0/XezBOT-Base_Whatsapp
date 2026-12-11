'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { downloadContentFromMessage, downloadMediaMessage } = require('@whiskeysockets/baileys');

const SCRAPERS_DIR = path.join(__dirname, 'scrapers');

function unwrapMessage(m) {
    if (!m || typeof m !== 'object') return null;
    if (m.ephemeralMessage?.message) return unwrapMessage(m.ephemeralMessage.message);
    if (m.viewOnceMessage?.message) return unwrapMessage(m.viewOnceMessage.message);
    if (m.viewOnceMessageV2?.message) return unwrapMessage(m.viewOnceMessageV2.message);
    if (m.viewOnceMessageV2Extension?.message) return unwrapMessage(m.viewOnceMessageV2Extension.message);
    if (m.documentWithCaptionMessage?.message) return unwrapMessage(m.documentWithCaptionMessage.message);
    if (m.groupStatusMessageV2?.message) return unwrapMessage(m.groupStatusMessageV2.message);
    return m;
}

function parseJsonFromOutput(stdout) {
    const text = String(stdout || '').trim();
    if (!text) return null;
    const markerIdx = text.lastIndexOf('===== JSON =====');
    const slice = markerIdx >= 0 ? text.slice(markerIdx + '===== JSON ====='.length).trim() : text;
    try {
        return JSON.parse(slice);
    } catch {
        const firstBrace = slice.search(/[\[{]/);
        const lastBrace = Math.max(slice.lastIndexOf('}'), slice.lastIndexOf(']'));
        if (firstBrace >= 0 && lastBrace > firstBrace) {
            try {
                return JSON.parse(slice.slice(firstBrace, lastBrace + 1));
            } catch {}
        }
        return null;
    }
}

function runScraperCli(scriptName, args = [], timeoutMs = 120000) {
    const scriptPath = path.join(SCRAPERS_DIR, scriptName);
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xez-scr-'));

    return new Promise((resolve, reject) => {
        execFile(
            process.execPath,
            [scriptPath, ...args],
            { cwd: workDir, timeout: timeoutMs, maxBuffer: 25 * 1024 * 1024 },
            (err, stdout, stderr) => {
                let parsed = parseJsonFromOutput(stdout);
                if (!parsed) {
                    const resFile = path.join(workDir, 'result.json');
                    if (fs.existsSync(resFile)) {
                        try { parsed = JSON.parse(fs.readFileSync(resFile, 'utf8')); } catch {}
                    }
                }
                if (parsed) {
                    return resolve({ data: parsed, workDir, stdout, stderr, exitErr: err });
                }
                if (err) {
                    return reject(new Error((stderr || stdout || err.message || 'Scraper gagal').trim().slice(-400)));
                }
                resolve({ data: null, workDir, stdout, stderr });
            }
        );
    });
}

function cleanupDir(dir) {
    if (!dir) return;
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
}

function findMediaInMsg(obj, allowedTypes = ['image', 'video', 'document']) {
    const u = unwrapMessage(obj);
    if (!u) return null;
    if (allowedTypes.includes('image') && u.imageMessage) return { media: u.imageMessage, dlType: 'image', raw: u };
    if (allowedTypes.includes('video') && u.videoMessage) return { media: u.videoMessage, dlType: 'video', raw: u };
    if (allowedTypes.includes('document') && u.documentMessage) return { media: u.documentMessage, dlType: 'document', raw: u };
    return null;
}

async function extractMediaToTemp(sock, from, msg, allowedTypes = ['image']) {
    const realMsg = unwrapMessage(msg?.message);
    const qCtx = realMsg?.extendedTextMessage?.contextInfo || realMsg?.[Object.keys(realMsg || {})[0]]?.contextInfo;
    let rawQuoted = qCtx?.quotedMessage;
    if (!rawQuoted && global.messageCache && qCtx?.stanzaId) {
        const cached = global.messageCache.get(qCtx.stanzaId);
        if (cached) rawQuoted = cached.message || cached;
    }

    let found = rawQuoted ? findMediaInMsg(rawQuoted, allowedTypes) : null;
    let isQuoted = !!found;
    if (!found && realMsg) {
        found = findMediaInMsg(realMsg, allowedTypes);
        isQuoted = false;
    }
    if (!found) return null;

    let buf = null;
    if (found.media.directPath) {
        try {
            const stream = await downloadContentFromMessage(found.media, found.dlType);
            const chunks = [];
            for await (const ch of stream) chunks.push(ch);
            buf = Buffer.concat(chunks);
        } catch {}
    }
    if (!buf || !buf.length) {
        const dlMsg = isQuoted ? {
            key: {
                remoteJid: from,
                fromMe: false,
                id: qCtx?.stanzaId || msg.key.id,
                participant: qCtx?.participant || msg.key.participant
            },
            message: found.raw
        } : msg;
        buf = await downloadMediaMessage(dlMsg, 'buffer', {}, { reuploadRequest: sock?.updateMediaMessage });
    }
    if (!buf || !buf.length) throw new Error('Gagal mengunduh media.');

    const mime = String(found.media.mimetype || '');
    const ext = mime.includes('png') ? 'png'
        : mime.includes('webp') ? 'webp'
        : mime.includes('mp4') || found.dlType === 'video' ? 'mp4'
        : 'jpg';
    const filePath = path.join(os.tmpdir(), `xez_med_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`);
    fs.writeFileSync(filePath, buf);

    return {
        filePath,
        dlType: found.dlType,
        mimetype: mime,
        cleanup: () => { try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {} }
    };
}

async function runWithReact(sock, from, msg, fn) {
    const react = (emoji) => sock.sendMessage(from, { react: { text: emoji, key: msg.key } }).catch(() => {});
    const reply = (text) => sock.sendMessage(from, { text }, { quoted: msg });
    await react('⏳');
    try {
        await fn({ react, reply });
        await react('✅');
    } catch (err) {
        await react('❌');
        await reply(`❌ *Gagal:* ${err?.message || err}`);
    }
}

module.exports = {
    SCRAPERS_DIR,
    runScraperCli,
    cleanupDir,
    extractMediaToTemp,
    runWithReact
};
