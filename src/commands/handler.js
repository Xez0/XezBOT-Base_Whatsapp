'use strict';

const fs = require('fs');
const path = require('path');
const config = require('../../config');

const commands = new Map();
const aliases = new Map();

function loadCommands(dir = __dirname) {
    commands.clear();
    aliases.clear();

    const walk = (folder, category) => {
        for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
            const fullPath = path.join(folder, entry.name);
            if (entry.isDirectory()) {
                walk(fullPath, entry.name);
                continue;
            }
            if (!entry.name.endsWith('.js') || entry.name === 'handler.js') continue;

            delete require.cache[require.resolve(fullPath)];
            const cmd = require(fullPath);
            if (!cmd || !cmd.name || typeof cmd.execute !== 'function') continue;

            cmd.category = cmd.category || category || 'general';
            commands.set(cmd.name.toLowerCase(), cmd);

            if (Array.isArray(cmd.aliases)) {
                for (const alias of cmd.aliases) {
                    aliases.set(alias.toLowerCase(), cmd.name.toLowerCase());
                }
            }
        }
    };

    walk(dir, 'general');
    return commands;
}

loadCommands();

function isOwner(senderPhone, fromMe) {
    if (fromMe) return true;
    const clean = (senderPhone || '').replace(/\D/g, '');
    return Boolean(clean && config.ownerNumbers.includes(clean));
}

async function handleCommand(ctx) {
    const { text, usedPrefix, directCmd, sock, msg, from, senderPhone } = ctx;
    if (!text) return false;

    const parts = directCmd ? [] : text.slice(usedPrefix.length).trim().split(/\s+/);
    const rawName = (directCmd || parts.shift() || '').toLowerCase();
    if (!rawName) return false;

    const cmdName = aliases.get(rawName) || rawName;
    const cmd = commands.get(cmdName);
    if (!cmd) return false;

    const owner = isOwner(senderPhone, msg.key?.fromMe);
    if (global.selfMode && !owner) return false;
    if ((!global.botEnabled || global.mutedGroups?.has(from)) && cmdName !== 'on' && !owner) return false;

    if (cmd.ownerOnly && !owner) {
        await sock.sendMessage(from, { text: 'Perintah ini hanya untuk Owner.' }, { quoted: msg });
        return true;
    }

    if (cmd.groupOnly && !from.endsWith('@g.us')) {
        await sock.sendMessage(from, { text: 'Perintah ini hanya bisa digunakan di dalam grup.' }, { quoted: msg });
        return true;
    }

    try {
        await cmd.execute({ ...ctx, isGroup: from.endsWith('@g.us'), args: parts, isOwner: owner, commands, config });
    } catch (err) {
        console.error(`[CMD:${cmdName}]`, err);
        await sock.sendMessage(from, { text: `Terjadi kesalahan: ${err.message}` }, { quoted: msg }).catch(() => {});
    }
    return true;
}

module.exports = { commands, aliases, loadCommands, handleCommand, isOwner };
