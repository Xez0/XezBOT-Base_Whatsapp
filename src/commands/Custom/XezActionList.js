'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezActionList',
    aliases: [],
    description: 'Custom Typename Action List Primitive untuk menu aksi interaktif — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ ACTION LIST COMPONENT* 」',
                '│',
                '│ *Section*   : `XezActionList`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezActionList`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen daftar tombol aksi terstruktur (Action List) native Meta AI',
                '│ untuk menyediakan beberapa opsi tindakan interaktif dalam satu kartu.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezActionList all` — Demonstrasi menu aksi lengkap',
                '│ • `.XezActionList menu` — Menu navigasi cepat',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📑', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);
            rich.addXezText('*Menu Aksi Interaktif Xez Engine:*');

            rich.addXezActionList([
                { title: '🌐 Buka Dashboard Web', url: 'https://xezz.dev/dashboard' },
                { title: '📖 Baca Dokumentasi API', url: 'https://xezz.dev/docs' },
                { title: '💬 Hubungi Customer Care', url: 'https://xezz.dev/support' }
            ], { title: 'Pilih Tindakan:' });

            await rich.send(from);
        } catch (err) {
            console.error('[XezActionList] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezActionList: ${err.message}` }).catch(() => {});
        }
    }
};
