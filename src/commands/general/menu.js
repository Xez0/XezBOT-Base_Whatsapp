'use strict';

const { ButtonV2 } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'menu',
    aliases: ['help', 'm'],
    description: 'Menampilkan daftar menu bot',
    async execute({ sock, msg, from, pushName, usedPrefix, commands, config }) {
        const grouped = {};
        for (const cmd of commands.values()) {
            const cat = (cmd.category || 'general').toUpperCase();
            if (!grouped[cat]) grouped[cat] = [];
            grouped[cat].push(cmd);
        }

        const lines = [
            `Halo *${pushName || 'User'}*!`,
            `Selamat datang di *${config.botName}*`,
            `Prefix: \`${usedPrefix}\` | Total Command: *${commands.size}*`,
            '',
        ];

        for (const [cat, list] of Object.entries(grouped).sort()) {
            lines.push(`*── [ ${cat} (${list.length}) ] ──*`);
            if (cat === 'CUSTOM') {
                lines.push(`• 27 komponen XezCustom UI — ketik \`${usedPrefix}listcustom\``);
            } else if (cat === 'ORIGINAL') {
                lines.push(`• 49 komponen GenAI/FOA Native — ketik \`${usedPrefix}listoriginal\``);
            } else {
                for (const cmd of list.sort((a, b) => a.name.localeCompare(b.name))) {
                    lines.push(`• \`${usedPrefix}${cmd.name}\` — ${cmd.description || '-'}`);
                }
            }
            lines.push('');
        }

        const body = lines.join('\n').trim();

        try {
            const btn = new ButtonV2(sock, { quoted: msg });
            btn.setBody(body);
            btn.setFooter(`${config.botName} • Powered by Baileys`);
            btn.addQuickReply('🏓 Ping', `${usedPrefix}ping`);
            btn.addQuickReply('🎨 Rich Demo', `${usedPrefix}richdemo`);
            btn.addQuickReply('🧩 List Rich UI', `${usedPrefix}listrich`);
            await btn.send(from);
        } catch {
            await sock.sendMessage(from, { text: body }, { quoted: msg });
        }
    }
};
