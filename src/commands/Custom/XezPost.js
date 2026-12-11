'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezPost',
    aliases: [],
    description: 'Custom Typename Post Primitive untuk feed postingan media sosial — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ POST COMPONENT* 」',
                '│',
                '│ *Section*   : `XezPost`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezPost`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen kartu feed postingan media sosial (Instagram/Threads/FB)',
                '│ lengkap dengan username pembuat, jumlah like, komentar, dan takarir.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezPost all` — Demonstrasi postingan rilis pembaruan',
                '│ • `.XezPost <caption postingan>` — Postingan dengan takarir kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📰', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '📱', key: msg.key } }).catch(() => {});

            const caption = args.join(' ').trim() || 'Rilis Resmi Xez Custom Typename Engine 2026. Lolos verifikasi WhatsApp native!';
            const rich = new XezRich(sock);
            rich.addXezPost({
                title: 'Xez Official Feed',
                subtitle: 'Pembaruan Komponen',
                username: 'xez.dev',
                caption: caption,
                likes: 12450,
                comments: 340,
                shares: 112,
                url: 'https://xezz.dev'
            });
            await rich.send(from);
        } catch (err) {
            console.error('[XezPost] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezPost: ${err.message}` }).catch(() => {});
        }
    }
};
