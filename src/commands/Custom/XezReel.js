'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezReel',
    aliases: [],
    description: 'Custom Typename Reel Primitive untuk pratinjau video reels vertikal 9:16 — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ REEL COMPONENT* 」',
                '│',
                '│ *Section*   : `XezReel`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezReel`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen kartu cuplikan video Reels (rasio 9:16) native Meta AI',
                '│ dengan nama kreator, jumlah penonton, likes, dan shares.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezReel all` — Demonstrasi video Reel cuplikan fitur',
                '│ • `.XezReel <judul reel>` — Kartu Reel dengan judul kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🎬', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '▶️', key: msg.key } }).catch(() => {});

            const title = args.join(' ').trim() || 'Xez Architecture Showcase — Instant Bloom & Zero Blank';
            const rich = new XezRich(sock);
            rich.addXezReel({
                title: title,
                username: 'xez.official',
                views: 1500000,
                likes: 88500,
                shares: 4200,
                source: 'IG',
                url: 'https://xezz.dev'
            });
            await rich.send(from);
        } catch (err) {
            console.error('[XezReel] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezReel: ${err.message}` }).catch(() => {});
        }
    }
};
