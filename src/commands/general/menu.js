'use strict';

const fs = require('fs');
const path = require('path');
let sharp = null; try { sharp = require('sharp'); } catch {}
const { ButtonV2 } = require('../../lib/MessageBuilder');

const LOGO_PATH = path.join(__dirname, '../../assets/xezbot_logo.jpg');
let menuThumbPromise = null;

async function getMenuThumbnail() {
    if (!fs.existsSync(LOGO_PATH)) return null;
    if (!menuThumbPromise) {
        if (!sharp) return fs.readFileSync(LOGO_PATH);
        // 300x300 contain agar pas rasio locationMessage tanpa memotong logo
        menuThumbPromise = sharp(LOGO_PATH)
            .resize(300, 300, { fit: 'contain', background: { r: 11, g: 20, b: 26, alpha: 1 } })
            .jpeg({ quality: 80 })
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
            if (cat === 'ORIGINAL') continue;
            if (!grouped[cat]) grouped[cat] = [];
            grouped[cat].push(cmd);
        }

        const categories = Object.keys(grouped).sort();
        const filter = (args[0] || '').trim().toUpperCase();
        const selectedCats = filter && filter !== 'ALL' && grouped[filter] ? [filter] : categories;
        const totalShown = Object.values(grouped).reduce((acc, list) => acc + list.length, 0);

        const body = [
            `Halo *${pushName || 'User'}*!`,
            `Selamat datang di *${config.botName}*`,
            `Prefix: \`${usedPrefix}\` • Total: *${totalShown} Command*`,
        ].join('\n');

        const footerLines = [];
        if (filter && filter !== 'ALL' && !grouped[filter]) {
            footerLines.push(`Kategori "${filter}" tidak ditemukan.`);
            footerLines.push(`Tersedia: ${categories.map(c => c.toLowerCase()).join(', ')}`);
        } else {
            for (const cat of selectedCats) {
                const list = grouped[cat].sort((a, b) => a.name.localeCompare(b.name));
                footerLines.push(`╭─「 *${cat}* (${list.length}) 」`);
                for (const cmd of list) {
                    footerLines.push(`│ • ${usedPrefix}${cmd.name}`);
                }
                footerLines.push('╰────────────');
                footerLines.push('');
            }
            footerLines.push(`${config.botName} • Ketik ${usedPrefix}menu <kategori> untuk filter`);
        }

        const footerText = footerLines.join('\n').trim();

        try {
            const thumb = await getMenuThumbnail();
            const btn = new ButtonV2(sock)
                .setTitle(config.botName)
                .setSubtitle(`${totalShown} Command • Prefix: ${usedPrefix}`)
                .setBody(body)
                .setFooter(footerText)
                .addButton('🏓 Ping', `${usedPrefix}ping`)
                .addButton('ℹ️ Info Bot', `${usedPrefix}info`);

            if (thumb) btn.setRawThumbnail(thumb);
            await btn.send(from, { quoted: msg });
        } catch (err) {
            console.error('[MENU] Location button gagal:', err.message);
            await sock.sendMessage(from, { text: `${body}\n\n${footerText}` }, { quoted: msg });
        }
    }
};
