'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezSearchResult',
    aliases: [],
    description: 'Custom Typename Search Result Primitive untuk kartu sumber sitasi penelusuran web — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ SEARCH RESULT COMPONENT* 」',
                '│',
                '│ *Section*   : `XezSearchResult`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezSearchResult`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen kartu sitasi sumber pencarian web (Search Result) Meta AI',
                '│ menampilkan ikon favicon sumber, judul referensi, dan domain rujukan.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezSearchResult all` — Demonstrasi sitasi portal web resmi',
                '│ • `.XezSearchResult <sumber>` — Buat sitasi penelusuran kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🌐', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🔍', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);
            rich.addXezText('*Sumber Rujukan & Sitasi Terverifikasi:*');

            rich.addXezSearchResult([
                {
                    title: 'Xez Developer Portal & Architecture Guide',
                    domain: 'xezz.dev',
                    url: 'https://xezz.dev/docs'
                },
                {
                    title: 'Meta Open Source Specification Repository',
                    domain: 'meta.com',
                    url: 'https://opensource.fb.com'
                },
                {
                    title: 'Node.js & Baileys Protocol Documentation',
                    domain: 'github.com',
                    url: 'https://github.com/WhiskeySockets/Baileys'
                }
            ]);

            await rich.send(from);
        } catch (err) {
            console.error('[XezSearchResult] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezSearchResult: ${err.message}` }).catch(() => {});
        }
    }
};
