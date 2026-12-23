'use strict';

const fs = require('fs');
const path = require('path');

const DIR_PATH = path.join(__dirname, '../../data/group_trust');
if (!fs.existsSync(DIR_PATH)) {
    fs.mkdirSync(DIR_PATH, { recursive: true });
}

const memoryCache = new Map();

function sanitizeFilename(groupId) {
    return String(groupId).replace(/[:\\\/<>*?"|]/g, '_') + '.json';
}

function getFilePath(groupId) {
    return path.join(DIR_PATH, sanitizeFilename(groupId));
}

function getGroupTrust(groupId) {
    if (!groupId) return null;

    if (memoryCache.has(groupId)) {
        return memoryCache.get(groupId);
    }

    const file = getFilePath(groupId);
    let data = {
        id: groupId,
        name: '',
        updatedAt: Date.now(),
        group: {
            all: false,
            commands: []
        },
        users: {}
    };

    if (fs.existsSync(file)) {
        try {
            data = JSON.parse(fs.readFileSync(file, 'utf8'));
            data.group = data.group || { all: false, commands: [] };
            data.users = data.users || {};
        } catch (err) {
            console.error(`[groupTrust] Error reading file for ${groupId}:`, err.message);
        }
    }

    memoryCache.set(groupId, data);
    return data;
}

function saveGroupTrust(groupId, data) {
    if (!groupId || !data) return false;
    data.updatedAt = Date.now();
    memoryCache.set(groupId, data);

    try {
        const file = getFilePath(groupId);
        fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (err) {
        console.error(`[groupTrust] Error saving file for ${groupId}:`, err.message);
        return false;
    }
}

const COMMAND_ALIASES = {
    'crm': ['crm', '→', '-->', '->', '➡️', '➡'],
    '→': ['crm', '→', '-->', '->', '➡️', '➡'],
    '-->': ['crm', '→', '-->', '->', '➡️', '➡'],
    '->': ['crm', '→', '-->', '->', '➡️', '➡'],
    '➡️': ['crm', '→', '-->', '->', '➡️', '➡'],
    '➡': ['crm', '→', '-->', '->', '➡️', '➡'],
    'addnode': ['addnode', 'adn', '↑', '⬆️', '⬆'],
    'adn': ['addnode', 'adn', '↑', '⬆️', '⬆'],
    '↑': ['addnode', 'adn', '↑', '⬆️', '⬆'],
    '⬆️': ['addnode', 'adn', '↑', '⬆️', '⬆'],
    '⬆': ['addnode', 'adn', '↑', '⬆️', '⬆'],
    'insp': ['insp', 'ins', '←', '⬅️', '⬅'],
    'ins': ['insp', 'ins', '←', '⬅️', '⬅'],
    '←': ['insp', 'ins', '←', '⬅️', '⬅'],
    '⬅️': ['insp', 'ins', '←', '⬅️', '⬅'],
    '⬅': ['insp', 'ins', '←', '⬅️', '⬅'],
    'runcrm': ['runcrm', '$'],
    '$': ['runcrm', '$'],
    '$$': ['$$'],
    'lm': ['lm', 'listmsg', 'listmessage', 'lastchat'],
    'listmsg': ['lm', 'listmsg', 'listmessage', 'lastchat'],
    'listmessage': ['lm', 'listmsg', 'listmessage', 'lastchat'],
    'lastchat': ['lm', 'listmsg', 'listmessage', 'lastchat'],
};

function getCommandCheckList(commandName) {
    const cleanCmd = String(commandName || '').toLowerCase().replace(/^\./, '');
    const set = new Set([cleanCmd]);
    if (COMMAND_ALIASES[cleanCmd]) {
        COMMAND_ALIASES[cleanCmd].forEach((a) => set.add(a));
    }
    try {
        const handler = require('../commands/handler');
        if (handler && handler.commands instanceof Map) {
            const resolved = handler.aliases?.get(cleanCmd) || cleanCmd;
            const target = handler.commands.get(resolved);
            if (target) {
                set.add(target.name.toLowerCase());
                if (Array.isArray(target.aliases)) {
                    target.aliases.forEach((a) => set.add(String(a).toLowerCase()));
                }
            }
        }
    } catch (_) {}
    return Array.from(set);
}

function isGroupTrustAllowed(groupId, sender, commandName, senderPhone) {
    if (!groupId || !commandName) return false;
    const cleanCmd = String(commandName).toLowerCase().replace(/^\./, '');
    const data = getGroupTrust(groupId);
    if (!data) return false;

    if (data.group?.all === true) {
        return true;
    }
    const checkList = getCommandCheckList(cleanCmd);
    if (Array.isArray(data.group?.commands)) {
        const groupCmds = data.group.commands.map((c) => String(c).toLowerCase().replace(/^\./, ''));
        if (checkList.some((c) => groupCmds.includes(c))) {
            return true;
        }
    }

    if (data.users && typeof data.users === 'object') {
        const possibleKeys = [];
        if (sender) {
            possibleKeys.push(sender);
            possibleKeys.push(sender.split('@')[0].split(':')[0]);
            possibleKeys.push(sender.split('@')[0].split(':')[0] + '@s.whatsapp.net');
        }
        if (senderPhone) {
            possibleKeys.push(senderPhone);
            possibleKeys.push(senderPhone + '@s.whatsapp.net');
        }

        for (const key of possibleKeys) {
            const userConfig = data.users[key];
            if (userConfig) {
                if (userConfig.all === true) return true;
                if (Array.isArray(userConfig.commands)) {
                    const uCmds = userConfig.commands.map((c) => String(c).toLowerCase().replace(/^\./, ''));
                    if (checkList.some((c) => uCmds.includes(c))) {
                        return true;
                    }
                }
            }
        }
    }

    return false;
}

function trustCommand(groupId, { targetType, targetJid, targetPhone, command, groupName }) {
    const data = getGroupTrust(groupId);
    if (groupName) data.name = groupName;

    const cleanCmd = String(command).trim().toLowerCase().replace(/^\./, '');
    const isAll = cleanCmd === '-all' || cleanCmd === 'all';

    if (targetType === 'group') {
        if (isAll) {
            data.group.all = true;
        } else {
            data.group.commands = data.group.commands || [];
            if (!data.group.commands.includes(cleanCmd)) {
                data.group.commands.push(cleanCmd);
            }
        }
    } else if (targetType === 'user') {
        const userKey = (targetPhone ? `${targetPhone}@s.whatsapp.net` : targetJid) || targetJid;
        data.users = data.users || {};
        data.users[userKey] = data.users[userKey] || {
            all: false,
            commands: [],
            phone: targetPhone || (userKey.includes('@') ? userKey.split('@')[0] : userKey),
            addedAt: Date.now()
        };

        if (isAll) {
            data.users[userKey].all = true;
        } else {
            data.users[userKey].commands = data.users[userKey].commands || [];
            if (!data.users[userKey].commands.includes(cleanCmd)) {
                data.users[userKey].commands.push(cleanCmd);
            }
        }
    }

    return saveGroupTrust(groupId, data);
}

function untrustCommand(groupId, { targetType, targetJid, targetPhone, command }) {
    const data = getGroupTrust(groupId);
    const cleanCmd = String(command || '').trim().toLowerCase().replace(/^\./, '');
    const isAll = cleanCmd === '-all' || cleanCmd === 'all' || !cleanCmd;
    const checkList = getCommandCheckList(cleanCmd);

    if (targetType === 'group') {
        if (isAll) {
            data.group.all = false;
            data.group.commands = [];
        } else {
            data.group.commands = (data.group.commands || []).filter((c) => !checkList.includes(c));
        }
    } else if (targetType === 'user') {
        const userKey = (targetPhone ? `${targetPhone}@s.whatsapp.net` : targetJid) || targetJid;
        if (data.users && data.users[userKey]) {
            if (isAll) {
                delete data.users[userKey];
            } else {
                data.users[userKey].commands = (data.users[userKey].commands || []).filter((c) => !checkList.includes(c));
            }
        }
    }

    return saveGroupTrust(groupId, data);
}

module.exports = {
    getGroupTrust,
    saveGroupTrust,
    isGroupTrustAllowed,
    trustCommand,
    untrustCommand
};
