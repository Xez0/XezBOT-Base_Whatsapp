'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezFooterAction',
    aliases: [],
    description: 'Custom Typename Footer Action Primitive untuk tombol call-to-action link — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ FOOTER ACTION COMPONENT* 」',
                '│',
                '│ *Section*   : `XezFooterAction`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezFooterAction`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen tombol call-to-action di bagian footer kartu Meta AI',
                '│ untuk mengarahkan pengguna ke tautan resmi web atau dokumentasi.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezFooterAction all` — Demonstrasi footer link resmi',
                '│ • `.XezFooterAction <Label Tombol> | <URL>` — Tombol kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🔘', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🔗', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);
            rich.addXezText('*Informasi Ekosistem XezBot & Dokumentasi:*');

            if (sub === 'all') {
                rich.addXezFooterAction({
                    text: 'Kunjungi Portal Resmi xezz.dev',
                    url: 'https://xezz.dev'
                });
            } else {
                const raw = args.join(' ');
                const [label, url] = raw.split('|').map(s => s.trim());
                rich.addXezFooterAction({
                    text: label || 'Akses Tautan',
                    url: url || 'https://xezz.dev'
                });
            }

            await rich.send(from);
        } catch (err) {
            console.error('[XezFooterAction] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezFooterAction: ${err.message}` }).catch(() => {});
        }
    }
};
