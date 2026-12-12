'use strict';

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '../../data');
const LEGACY_STATUS_FILE = path.join(__dirname, '../../scratch/sent_statuses.json');
const SHARED_LEGACY_FILE = path.join(DATA_DIR, 'swgc2_history.json');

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
    return path.join(DATA_DIR, `swgc2_history_bot${bNum}.json`);
}

function loadHistory(botNum) {
    ensureDataDir();
    const bNum = resolveBotNum(botNum);
    const targetFile = getFilePath(bNum);
    let list = [];

    try {
        if (fs.existsSync(targetFile)) {
            const raw = fs.readFileSync(targetFile, 'utf8');
            list = JSON.parse(raw);
            if (!Array.isArray(list)) list = [];
        }

        // Jika target file kosong atau belum ada, coba fallback ke SHARED_LEGACY_FILE atau LEGACY_STATUS_FILE
        if (list.length === 0) {
            if (fs.existsSync(SHARED_LEGACY_FILE)) {
                try {
                    const rawShared = fs.readFileSync(SHARED_LEGACY_FILE, 'utf8');
                    const sharedList = JSON.parse(rawShared);
                    if (Array.isArray(sharedList) && sharedList.length > 0) {
                        const matched = sharedList.filter(item => {
                            const itemBot = item.botNumber || (item.sessionName?.includes('2') ? '2' : '1');
                            return String(itemBot) === bNum;
                        });
                        if (matched.length > 0) list = matched;
                    }
                } catch (_) {}
            }
            if (list.length === 0 && fs.existsSync(LEGACY_STATUS_FILE)) {
                try {
                    const rawLegacy = fs.readFileSync(LEGACY_STATUS_FILE, 'utf8');
                    const legacyList = JSON.parse(rawLegacy);
                    if (Array.isArray(legacyList) && legacyList.length > 0) {
                        const matched = legacyList.filter(item => {
                            const itemBot = item.botNumber || (item.sessionName?.includes('2') ? '2' : '1');
                            return String(itemBot) === bNum;
                        });
                        if (matched.length > 0) list = matched;
                    }
                } catch (_) {}
            }
        }
    } catch (e) {
        console.error(`[SWGC History Bot ${bNum}] Gagal membaca data history:`, e.message);
        list = [];
    }

    // Bersihkan status yang lebih dari 36 jam (otomatis expired di server WA)
    const cutoff = Date.now() - 36 * 60 * 60 * 1000;
    return list.filter(item => (item.timestamp || 0) > cutoff);
}

function saveHistory(list, botNum) {
    ensureDataDir();
    const bNum = resolveBotNum(botNum);
    const targetFile = getFilePath(bNum);
    try {
        const cleanList = Array.isArray(list) ? list : [];
        fs.writeFileSync(targetFile, JSON.stringify(cleanList, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error(`[SWGC History Bot ${bNum}] Gagal menyimpan data history:`, e.message);
        return false;
    }
}

function recordSentStatus(entry, botNum) {
    if (!entry || !entry.id || !entry.targetJid) return false;
    const bNum = resolveBotNum(botNum || entry.botNumber);
    const list = loadHistory(bNum);
    list.push({
        id: entry.id,
        targetJid: entry.targetJid,
        groupName: entry.groupName || '',
        fromJid: entry.fromJid || '',
        senderJid: entry.senderJid || '',
        botNumber: bNum,
        timestamp: entry.timestamp || Date.now(),
        confirmationId: entry.confirmationId || null
    });
    saveHistory(list, bNum);
    return true;
}

function getAllSentStatuses(botNum) {
    const bNum = resolveBotNum(botNum);
    return loadHistory(bNum);
}

function clearSentStatuses(botNum) {
    const bNum = resolveBotNum(botNum);
    saveHistory([], bNum);
    return true;
}

function removeStatus(id, botNum) {
    if (!id) return false;
    const bNum = resolveBotNum(botNum);
    const list = loadHistory(bNum);
    const filtered = list.filter(s => s.id !== id && s.statusMessageId !== id);
    if (filtered.length !== list.length) {
        saveHistory(filtered, bNum);
        return true;
    }
    return false;
}

module.exports = {
    recordSentStatus,
    getAllSentStatuses,
    clearSentStatuses,
    removeStatus,
    resolveBotNum
};
