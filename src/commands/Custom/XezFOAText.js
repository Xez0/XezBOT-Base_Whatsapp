'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezFOAText',
    aliases: [],
    description: 'Custom Typename FOA Text Primitive untuk tipografi Family of Apps — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').trim();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ FOA TEXT COMPONENT* 」',
                '│',
                '│ *Section*   : `XezFOAText`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezFOAText`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen tipografi teks FOA (Family of Apps) kustom dari Xez Engine',
                '│ untuk merender teks antarmuka bergaya Meta FOA native.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezFOAText <teks>`',
                '│',
                '│ *Contoh Praktis:*',
                '│ • `.XezFOAText Selamat datang di antarmuka terintegrasi Xez Family of Apps.`',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📌', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } }).catch(() => {});

            const text = args.join(' ').trim();
            const rich = new XezRich(sock);
            rich.addXezFOAText(text);
            await rich.send(from);
        } catch (err) {
            console.error('[XezFOAText] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezFOAText: ${err.message}` }).catch(() => {});
        }
    }
};
