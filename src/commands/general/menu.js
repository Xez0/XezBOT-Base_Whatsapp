'use strict';

const fs = require('fs');
const path = require('path');
const { ButtonV2 } = require('../../lib/MessageBuilder');

const LOGO_PATH = path.join(__dirname, '../../assets/xezbot_logo.jpg');
const LOGO_BUFFER = fs.existsSync(LOGO_PATH) ? fs.readFileSync(LOGO_PATH) : null;

module.exports = {
    name: 'menu',
    aliases: ['help', 'm'],
    description: 'Menampilkan daftar menu bot',
    async execute({ sock, msg, from, pushName, usedPrefix = '.', args = [], commands, config }) {
        const grouped = {};
        for (const cmd of commands.values()) {
            const cat = (cmd.category || 'general').toUpperCase();
            if (!grouped[cat]) grouped[cat] = [];
            grouped[cat].push(cmd);
        }

        const categories = Object.keys(grouped).sort();
        const filter = (args[0] || '').trim().toUpperCase();
        const selectedCats = filter && filter !== 'ALL' && grouped[filter] ? [filter] : categories;

        const lines = [
            `Halo *${pushName || 'User'}*!`,
            `Selamat datang di *${config.botName}*`,
            `Prefix: \`${usedPrefix}\` | Total Command: *${commands.size}*`,
            '',
        ];

        if (filter && filter !== 'ALL' && !grouped[filter]) {
            lines.push(`Kategori *${filter}* tidak ditemukan.`);
            lines.push(`Kategori tersedia: ${categories.map(c => `\`${c.toLowerCase()}\``).join(', ')}`);
        } else {
            for (const cat of selectedCats) {
                const list = grouped[cat];
                lines.push(`*── [ ${cat} (${list.length}) ] ──*`);
                if (cat === 'ORIGINAL' && filter !== 'ORIGINAL') {
                    lines.push(`• ${list.length} komponen GenAI/FOA Native — ketik \`${usedPrefix}listoriginal\` atau \`${usedPrefix}menu original\``);
                } else {
                    for (const cmd of list.sort((a, b) => a.name.localeCompare(b.name))) {
                        lines.push(`• \`${usedPrefix}${cmd.name}\` — ${cmd.description || '-'}`);
                    }
                }
                lines.push('');
            }
        }

        const body = lines.join('\n').trim();
        const categoryRows = [
            { title: 'Semua Menu', description: `Tampilkan seluruh kategori (${commands.size} command)`, id: `${usedPrefix}menu all` },
            ...categories.map(cat => ({
                title: cat,
                description: `${grouped[cat].length} command`,
                id: `${usedPrefix}menu ${cat.toLowerCase()}`,
            })),
        ];

        try {
            const btn = new ButtonV2(sock)
                .setTitle(config.botName)
                .setSubtitle(`${commands.size} Command • Prefix: ${usedPrefix}`)
                .setBody(body)
                .setFooter(`${config.botName} • Powered by Baileys`)
                .addRawButton({
                    buttonId: `${usedPrefix}menu`,
                    buttonText: { displayText: '📋 Pilih Kategori' },
                    type: 1,
                    nativeFlowInfo: {
                        name: 'single_select',
                        paramsJson: JSON.stringify({
                            title: '📋 Kategori Menu',
                            sections: [{ title: config.botName, rows: categoryRows }],
                        }),
                    },
                })
                .addButton('🏓 Ping', `${usedPrefix}ping`)
                .addButton('ℹ️ Info Bot', `${usedPrefix}info`)
                .addButton('🎨 Rich Demo', `${usedPrefix}richdemo`);

            if (LOGO_BUFFER) btn.setThumbnail(LOGO_BUFFER);
            await btn.send(from, { quoted: msg });
        } catch (err) {
            console.error('[MENU] Location button gagal:', err.message);
            await sock.sendMessage(from, { text: body }, { quoted: msg });
        }
    }
};
