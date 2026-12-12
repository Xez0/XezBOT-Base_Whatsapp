'use strict';

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '../../data');
const SHARED_FILE_PATH = path.join(DATA_DIR, 'swgc_blacklist.json');

function ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
}

function resolveBotNum(botNum) {
    if (botNum) return String(botNum);
    if (global.botNumber) return String(global.botNumber);
    if (global.sessionName && global.sessionName.includes('2')) return '2';
    return '1';
}

function getFilePath(botNum) {
    const bNum = resolveBotNum(botNum);
    return path.join(DATA_DIR, `swgc_blacklist_bot${bNum}.json`);
}

function loadBlacklist(botNum) {
    ensureDataDir();
    const bNum = resolveBotNum(botNum);
    const targetFile = getFilePath(bNum);
    try {
        if (fs.existsSync(targetFile)) {
            const raw = fs.readFileSync(targetFile, 'utf8');
            return JSON.parse(raw);
        } else if (fs.existsSync(SHARED_FILE_PATH)) {
            // Muat dari file lama sebagai baseline
            const raw = fs.readFileSync(SHARED_FILE_PATH, 'utf8');
            return JSON.parse(raw);
        }
    } catch (e) {
        console.error(`[SWGC Blacklist Bot ${bNum}] Gagal membaca data blacklist:`, e.message);
    }
    return {};
}

function saveBlacklist(data, botNum) {
    ensureDataDir();
    const bNum = resolveBotNum(botNum);
    const targetFile = getFilePath(bNum);
    try {
        fs.writeFileSync(targetFile, JSON.stringify(data || {}, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error(`[SWGC Blacklist Bot ${bNum}] Gagal menyimpan data blacklist:`, e.message);
        return false;
    }
}

function normalizeGroupJid(jid) {
    if (!jid) return null;
    let clean = String(jid).replace(/[<>"'\s]/g, '').toLowerCase();
    if (!clean.endsWith('@g.us') && !clean.includes('@')) {
        clean = clean + '@g.us';
    }
    return clean.split('@')[0] + '@g.us';
}

function isBlacklisted(jid, botNum) {
    if (!jid) return false;
    const cleanJid = normalizeGroupJid(jid);
    if (!cleanJid) return false;
    const list = loadBlacklist(botNum);
    return !!list[cleanJid] || !!list[jid];
}

function addBlacklist(jid, name, addedBy, botNum) {
    if (!jid) return null;
    const cleanJid = normalizeGroupJid(jid);
    if (!cleanJid) return null;
    const bNum = resolveBotNum(botNum);
    const list = loadBlacklist(bNum);
    const entry = {
        id: cleanJid,
        name: name || cleanJid,
        addedAt: Date.now(),
        addedBy: addedBy || '',
        botNumber: bNum
    };
    list[cleanJid] = entry;
    saveBlacklist(list, bNum);
    return entry;
}

function removeBlacklist(jid, botNum) {
    if (!jid) return false;
    const cleanJid = normalizeGroupJid(jid);
    if (!cleanJid) return false;
    const bNum = resolveBotNum(botNum);
    const list = loadBlacklist(bNum);
    if (list[cleanJid] || list[jid]) {
        delete list[cleanJid];
        delete list[jid];
        saveBlacklist(list, bNum);
        return true;
    }
    return false;
}

function getBlacklistList(botNum) {
    const list = loadBlacklist(botNum);
    return Object.values(list);
}

/**
 * Resolves user input (link WA / JID / current group) into group JID and Subject
 */
async function resolveGroupTarget(sock, input, currentFrom) {
    let target = (input || '').replace(/[<>"']/g, '').trim();

    // 1. Jika kosong dan sedang di dalam grup
    if (!target && currentFrom && currentFrom.endsWith('@g.us')) {
        let name = currentFrom;
        try {
            const meta = await sock.groupMetadata(currentFrom);
            if (meta?.subject) name = meta.subject;
        } catch (_) {}
        return { jid: currentFrom, name };
    }

    if (!target) return null;

    // 2. Link undangan grup (chat.whatsapp.com/XXXXX)
    const linkMatch = target.match(/(?:chat\.whatsapp\.com\/|invite\/)([a-zA-Z0-9_-]{10,})/i);
    if (linkMatch && linkMatch[1]) {
        const inviteCode = linkMatch[1];
        try {
            if (sock && typeof sock.groupGetInviteInfo === 'function') {
                const info = await sock.groupGetInviteInfo(inviteCode);
                if (info && info.id) {
                    const jid = info.id.includes('@g.us') ? info.id : `${info.id}@g.us`;
                    return {
                        jid,
                        name: info.subject || jid
                    };
                }
            }
        } catch (err) {
            console.error('[SWGC Blacklist] Gagal resolve invite code:', err.message);
            throw new Error(`Link grup tidak valid atau sudah kadaluarsa (${err.message})`);
        }
    }

    // 3. JID format (120363xxx@g.us atau sekadar digit 120363xxx)
    let cleanJid = target;
    if (!cleanJid.endsWith('@g.us') && /^\d{15,20}$/.test(cleanJid)) {
        cleanJid = `${cleanJid}@g.us`;
    }

    if (cleanJid.endsWith('@g.us')) {
        let name = cleanJid;
        try {
            if (sock && typeof sock.groupMetadata === 'function') {
                const meta = await sock.groupMetadata(cleanJid).catch(() => null);
                if (meta?.subject) name = meta.subject;
            }
        } catch (_) {}
        return { jid: cleanJid, name };
    }

    return null;
}

module.exports = {
    isBlacklisted,
    addBlacklist,
    removeBlacklist,
    getBlacklistList,
    resolveGroupTarget,
    resolveBotNum
};
