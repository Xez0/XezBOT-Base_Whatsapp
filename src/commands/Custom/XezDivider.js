'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezDivider',
    aliases: [],
    description: 'Custom Typename Divider Primitive untuk garis pembatas visual antar konten — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').trim();

        if (sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ DIVIDER COMPONENT* 」',
                '│',
                '│ *Section*   : `XezDivider`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezDivider`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen garis pembatas (Divider) horizontal native Meta AI',
                '│ untuk memisahkan blok teks atau kartu secara visual dan elegan.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezDivider` — Render contoh teks berpemisah garis native',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '➖', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);
            rich.addXezText('*Bagian Atas: Ringkasan Informasi Sistem*');
            rich.addXezDivider();
            rich.addXezText('*Bagian Bawah: Data Tambahan Setelah Garis Pembatas Native*');
            await rich.send(from);
        } catch (err) {
            console.error('[XezDivider] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezDivider: ${err.message}` }).catch(() => {});
        }
    }
};
