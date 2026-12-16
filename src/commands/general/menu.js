'use strict';

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { ButtonV2 } = require('../../lib/MessageBuilder');

const LOGO_PATH = path.join(__dirname, '../../assets/xezbot_logo.jpg');
let menuThumbPromise = null;

async function getMenuThumbnail() {
    if (!fs.existsSync(LOGO_PATH)) return null;
    if (!menuThumbPromise) {
        menuThumbPromise = sharp(LOGO_PATH)
            .resize(480, 240, { fit: 'contain', background: { r: 11, g: 20, b: 26, alpha: 1 } })
            .jpeg({ quality: 82 })
            .toBuffer()
            .catch(() => fs.readFileSync(LOGO_PATH));
    }
    return menuThumbPromise;
}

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
                for (const cmd of list.sort((a, b) => a.name.localeCompare(b.name))) {
                    lines.push(cat === 'ORIGINAL'
                        ? `• \`${usedPrefix}${cmd.name}\``
                        : `• \`${usedPrefix}${cmd.name}\` — ${cmd.description || '-'}`);
                }
                lines.push('');
            }
        }

        const body = lines.join('\n').trim();

        try {
            const thumb = await getMenuThumbnail();
            const btn = new ButtonV2(sock)
                .setTitle(config.botName)
                .setSubtitle(`${commands.size} Command • Prefix: ${usedPrefix}`)
                .setBody(body)
                .setFooter(`${config.botName} • Powered by Baileys`)
                .addButton('🏓 Ping', `${usedPrefix}ping`)
                .addButton('ℹ️ Info Bot', `${usedPrefix}info`);

            if (thumb) btn.setRawThumbnail(thumb);
            await btn.send(from, { quoted: msg });
        } catch (err) {
            console.error('[MENU] Location button gagal:', err.message);
            await sock.sendMessage(from, { text: body }, { quoted: msg });
        }
    }
};
