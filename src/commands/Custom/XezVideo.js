'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezVideo',
    aliases: [],
    description: 'Custom Typename Video Primitive untuk kartu pemutar video native Meta AI — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').trim();

        if (sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ VIDEO COMPONENT* 」',
                '│',
                '│ *Section*   : `XezVideo`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezVideo`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen kartu pemutar media video interaktif native Meta AI',
                '│ dengan thumbnail pratinjau, durasi playback, dan stream playback.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezVideo` — Mengirimkan kartu video demonstrasi resmi',
                '│ • `.XezVideo <url mp4>` — Kartu video dari URL kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📹', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🎬', key: msg.key } }).catch(() => {});

            const url = sub.startsWith('http') ? sub : 'https://xezz.dev/sample.mp4';
            const rich = new XezRich(sock);
            rich.addXezVideo(url, {
                duration: 15,
                fileLength: 1024000,
                thumbnail: 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg'
            });
            await rich.send(from);
        } catch (err) {
            console.error('[XezVideo] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezVideo: ${err.message}` }).catch(() => {});
        }
    }
};
