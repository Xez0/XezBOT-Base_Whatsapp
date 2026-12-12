const fs = require('fs');
const path = require('path');

const FILE_PATH = path.join(__dirname, '../../data/auto_leave.json');
const TRUSTED_GC_PATH = path.join(__dirname, '../../data/trusted_gc.json');

// Memory cache
let config = {
    disabledGroups: {}, // { [groupJid]: { disabledAt: timestamp, groupName: '', reason: '' } }
    updatedAt: Date.now()
};

function load() {
    try {
        const dir = path.dirname(FILE_PATH);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        if (fs.existsSync(FILE_PATH)) {
            const data = JSON.parse(fs.readFileSync(FILE_PATH, 'utf8'));
            config = {
                disabledGroups: data.disabledGroups || {},
                updatedAt: data.updatedAt || Date.now()
            };
        }

        // Auto-sync grup dari whitelist (trusted_gc.json) agar auto-leave otomatis OFF!
        let hasNewFromWhitelist = false;
        if (fs.existsSync(TRUSTED_GC_PATH)) {
            try {
                const trustedList = JSON.parse(fs.readFileSync(TRUSTED_GC_PATH, 'utf8'));
                if (Array.isArray(trustedList)) {
                    for (const jid of trustedList) {
                        const clean = jid.includes('@') ? jid : `${jid}@g.us`;
                        if (!config.disabledGroups[clean]) {
                            config.disabledGroups[clean] = {
                                disabledAt: Date.now(),
                                groupName: 'Whitelist Grup (TrustGC)',
                                reason: 'whitelist'
                            };
                            hasNewFromWhitelist = true;
                        }
                    }
                }
            } catch (e) {
                console.error('[autoLeaveManager] Error syncing trusted_gc.json:', e.message);
            }
        }

        if (hasNewFromWhitelist || !fs.existsSync(FILE_PATH)) {
            save();
        }
    } catch (err) {
        console.error('[autoLeaveManager] Error loading auto_leave.json:', err.message);
    }
}

function save() {
    try {
        config.updatedAt = Date.now();
        fs.writeFileSync(FILE_PATH, JSON.stringify(config, null, 2), 'utf8');
    } catch (err) {
        console.error('[autoLeaveManager] Error saving auto_leave.json:', err.message);
    }
}

// Initial load
load();

/**
 * Cek apakah auto-leave dimatikan untuk grup ini
 * Grup dalam whitelist (trusted_gc / groupTrust -all) otomatis dianggap disabled (OFF).
 * @param {string} groupJid 
 * @returns {boolean} true jika auto-leave DIMATIKAN (bot tidak akan keluar)
 */
function isAutoLeaveDisabled(groupJid) {
    if (!groupJid) return false;
    const cleanJid = groupJid.includes('@') ? groupJid : `${groupJid}@g.us`;

    // 1. Cek di daftar disabledGroups
    if (config.disabledGroups && config.disabledGroups[cleanJid]) return true;

    // 2. Cek apakah grup ada di whitelist trustGc (trusted_gc.json)
    try {
        const { isTrustedGc } = require('./trustGc');
        if (typeof isTrustedGc === 'function' && isTrustedGc(cleanJid)) return true;
    } catch (_) {}

    // 3. Cek apakah grup di-whitelist seluruh command (-all) di groupTrust
    try {
        const { getGroupTrust } = require('./groupTrust');
        if (typeof getGroupTrust === 'function') {
            const gt = getGroupTrust(cleanJid);
            if (gt && gt.group && gt.group.all) return true;
        }
    } catch (_) {}

    return false;
}

/**
 * Mengatur status auto-leave untuk grup
 * @param {string} groupJid 
 * @param {boolean} enabled - true untuk ON (auto-leave aktif), false untuk OFF (auto-leave mati)
 * @param {string} groupName - nama grup opsional
 * @param {string} reason - alasan pengaturan (manual, whitelist, gc_trust_all)
 * @returns {boolean} status aktif auto-leave saat ini
 */
function setAutoLeave(groupJid, enabled, groupName = '', reason = 'manual') {
    if (!groupJid) return false;
    const cleanJid = groupJid.includes('@') ? groupJid : `${groupJid}@g.us`;

    if (enabled) {
        // ON: hapus dari daftar disabled (artinya auto-leave berjalan normal)
        if (config.disabledGroups && config.disabledGroups[cleanJid]) {
            delete config.disabledGroups[cleanJid];
            save();
        }
        return true;
    } else {
        // OFF: tambahkan ke daftar disabled (artinya bot dilarang auto-leave)
        config.disabledGroups = config.disabledGroups || {};
        config.disabledGroups[cleanJid] = {
            disabledAt: Date.now(),
            groupName: groupName || cleanJid,
            reason: reason
        };
        save();
        return false;
    }
}

/**
 * Mendapatkan daftar grup yang auto-leave-nya dimatikan
 * Menggabungkan config internal dan data whitelist (trusted_gc.json)
 * @returns {Array<{jid: string, groupName: string, disabledAt: number, reason: string}>}
 */
function getDisabledGroups() {
    const result = new Map();

    // 1. Dari config auto_leave.json
    for (const [jid, val] of Object.entries(config.disabledGroups || {})) {
        result.set(jid, {
            jid,
            groupName: val.groupName || jid,
            disabledAt: val.disabledAt || 0,
            reason: val.reason || 'manual'
        });
    }

    // 2. Dari trusted_gc.json (Whitelist)
    try {
        const { getTrustedGcList } = require('./trustGc');
        if (typeof getTrustedGcList === 'function') {
            for (const jid of getTrustedGcList()) {
                const clean = jid.includes('@') ? jid : `${jid}@g.us`;
                if (!result.has(clean)) {
                    result.set(clean, {
                        jid: clean,
                        groupName: 'Whitelist Grup (TrustGC)',
                        disabledAt: 0,
                        reason: 'whitelist'
                    });
                }
            }
        }
    } catch (_) {}

    return Array.from(result.values());
}

module.exports = {
    isAutoLeaveDisabled,
    setAutoLeave,
    getDisabledGroups
};
