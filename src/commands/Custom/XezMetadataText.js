'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezMetadataText',
    aliases: [],
    description: 'Custom Typename Metadata Text Primitive untuk disclaimer & teks sekunder — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').trim();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ METADATA TEXT COMPONENT* 」',
                '│',
                '│ *Section*   : `XezMetadataText`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezMetadataText`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen teks metadata / disclaimer kustom dari Xez Engine untuk',
                '│ merender catatan kaki, informasi privasi, dan atribusi sistem AI.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezMetadataText <teks disclaimer/metadata>`',
                '│',
                '│ *Contoh Praktis:*',
                '│ • `.XezMetadataText Pesan ini digenerate otomatis oleh Xez AI Engine.`',
                '│ • `.XezMetadataText ⓘ Respon AI dapat bervariasi tergantung konteks percakapan.`',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📌', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } }).catch(() => {});

            const text = args.join(' ').trim();
            const rich = new XezRich(sock);
            rich.addXezMetadata(text);
            await rich.send(from);
        } catch (err) {
            console.error('[XezMetadataText] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezMetadataText: ${err.message}` }).catch(() => {});
        }
    }
};
