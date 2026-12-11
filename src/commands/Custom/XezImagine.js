'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezImagine',
    aliases: [],
    description: 'Custom Typename Imagine Primitive untuk kartu generasi AI Imagine — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ IMAGINE COMPONENT* 」',
                '│',
                '│ *Section*   : `XezImagine`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezImagine`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen kartu simulasi generasi citra AI Meta Imagine dengan prompt',
                '│ masukan, status kesiapan, dan tombol interaksi langsung.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezImagine all` — Demonstrasi kartu Imagine hasil generasi citra',
                '│ • `.XezImagine <teks prompt>` — Kartu Imagine dengan prompt kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '✨', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🎨', key: msg.key } }).catch(() => {});

            const prompt = (sub === 'all' ? 'Columbina Celestial Archon in Cosmic Garden, 8K Ultra Detailed' : args.join(' ').trim());
            const rich = new XezRich(sock);
            rich.addXezImagine({
                prompt: prompt,
                status: 'READY',
                image: 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg',
                url: 'https://xezz.dev'
            });
            await rich.send(from);
        } catch (err) {
            console.error('[XezImagine] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezImagine: ${err.message}` }).catch(() => {});
        }
    }
};
