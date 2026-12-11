'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezImage',
    aliases: [],
    description: 'Custom Typename Image Primitive untuk pratinjau gambar visual kaya native — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').trim();

        if (sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ IMAGE COMPONENT* 」',
                '│',
                '│ *Section*   : `XezImage`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezImage`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen kartu gambar visual resolusi tinggi native Meta AI WhatsApp',
                '│ dengan full custom Typename di seluruh layer GraphQL.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezImage` — Mengirimkan gambar resmi tema Columbina',
                '│ • `.XezImage <url gambar>` — Mengirimkan gambar dari URL kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🖼️', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🎨', key: msg.key } }).catch(() => {});

            const url = sub.startsWith('http') ? sub : 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';
            const rich = new XezRich(sock);
            rich.addXezImage(url, { width: 1024, height: 1024 });
            await rich.send(from);
        } catch (err) {
            console.error('[XezImage] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezImage: ${err.message}` }).catch(() => {});
        }
    }
};
