'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezSpacer',
    aliases: [],
    description: 'Custom Typename Spacer Primitive untuk jeda vertikal presisi antar komponen — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').trim();

        if (sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ SPACER COMPONENT* 」',
                '│',
                '│ *Section*   : `XezSpacer`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezSpacer`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen spasi vertikal presisi (Spacer) native Meta AI',
                '│ untuk memberikan jarak vertikal antar komponen kartu.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezSpacer <tinggi spasi dalam angka>` (Default: 24)',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📏', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } }).catch(() => {});

            const height = parseInt(sub) || 24;
            const rich = new XezRich(sock);
            rich.addXezText('*Blok Konten Pertama (Sebelum Spacer)*');
            rich.addXezSpacer(height);
            rich.addXezText(`*Blok Konten Kedua (Setelah Spacer Jarak ${height}px)*`);
            await rich.send(from);
        } catch (err) {
            console.error('[XezSpacer] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezSpacer: ${err.message}` }).catch(() => {});
        }
    }
};
