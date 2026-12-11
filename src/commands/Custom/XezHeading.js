'use strict';

/**
 * XezHeading.js — Command Kustom untuk Hierarki Heading H1 s/d H6
 * Direktori: src/commands/Custom/
 * Typename Kustom:
 * • Section   : XezHeading{1-6}
 * • Layout    : XezSingleLayout
 * • Primitive : XezMarkdownText
 * 
 * Aturan:
 * 1. Tanpa quoted (langsung kirim ke room/chat).
 * 2. Full custom Typenames di seluruh layer GraphQL (Section, Layout, Primitive) seperti Nixel.
 * 3. Mendukung flag -1 s/d -6 (contoh: .XezHeading -1 <teks>).
 * 4. bypassDownload: false (mencegah sendEdit Baileys yang merusak payload dan mengosongkan bubble).
 */

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezHeading',
    aliases: [],
    description: 'Custom Typename Heading (H1-H6) dengan full custom typenames di seluruh layer (Section, Layout, Primitive) — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').trim();

        // 1. Tampilkan Menu Panduan jika dipanggil tanpa argumen atau help/info/menu (TANPA QUOTED)
        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ HEADING COMPONENT* 」',
                '│',
                '│ *Section*   : `XezHeading{1-6}`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezMarkdownText`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen heading kustom dari Xez Engine untuk',
                '│ memformat teks judul dan subjudul bertingkat (H1-H6)',
                '│ dengan full custom Typename di seluruh layer GraphQL.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezHeading <teks>`',
                '│   ↳ Render Heading H1 default (`XezHeading1`)',
                '│ • `.XezHeading -<1-6> <teks>`',
                '│   ↳ Render Heading level 1 s/d 6 (`XezHeading{1-6}`)',
                '│ • `.XezHeading all`',
                '│   ↳ Render showcase seluruh level H1 sampai H6',
                '│',
                '│ *Contoh Praktis:*',
                '│ • `.XezHeading -1 Pengumuman Server`',
                '│ • `.XezHeading -2 Jadwal Maintenance Mingguan`',
                '│ • `.XezHeading -3 Detail Pembaruan Sistem`',
                '│ • `.XezHeading all`',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📌', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }); // TANPA QUOTED
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } }).catch(() => {});

            // 2. Showcase All Headings (TANPA QUOTED)
            if (sub.toLowerCase() === 'all') {
                const rich = new XezRich(sock, { dynamic: false });
                rich.setFooter('Typename: XezHeading Showcase • H1-H6');

                for (let i = 1; i <= 6; i++) {
                    rich.addXezHeading(i, `Heading Level ${i} (XezHeading${i})`);
                }

                // TANPA QUOTED & aman tanpa sendEdit yang membuat bubble blank
                return await rich.send(from);
            }

            // 3. Cek flag -1 s/d -6 (contoh: .XezHeading -1 <teks>)
            let level = 1;
            let text = '';

            const dashMatch = sub.match(/^[-]?([1-6])$/);
            if (dashMatch) {
                level = parseInt(dashMatch[1], 10);
                text = args.slice(1).join(' ').trim();
                if (!text) text = `Xez Heading Level ${level}`;
            } else {
                level = 1;
                text = args.join(' ').trim();
            }

            const rich = new XezRich(sock);
            rich.addXezHeading(level, text);

            // TANPA QUOTED & aman tanpa sendEdit yang membuat bubble blank
            await rich.send(from);


        } catch (err) {
            console.error('[XezHeading] Error executing command:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezHeading: ${err.message}` }).catch(() => {});
        }
    }
};
