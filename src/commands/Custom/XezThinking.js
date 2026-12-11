'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezThinking',
    aliases: [],
    description: 'Custom Typename Bot Thinking Status Primitive dengan animasi shimmer — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').trim();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ THINKING COMPONENT* 」',
                '│',
                '│ *Section*   : `XezThinking`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezThinking`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen animasi shimmer status "Sedang Berpikir" native Meta AI',
                '│ untuk memberikan umpan balik visual saat bot memproses tugas rumit.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezThinking <teks status thinking>`',
                '│ • `.XezThinking` (Default: XezBOT sedang menganalisis kueri...)',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🧠', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '✨', key: msg.key } }).catch(() => {});

            const text = args.join(' ').trim() || 'XezBOT sedang menganalisis kueri Anda...';
            const rich = new XezRich(sock);
            rich.addXezThinking(text, { inProgress: true });
            await rich.send(from);
        } catch (err) {
            console.error('[XezThinking] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezThinking: ${err.message}` }).catch(() => {});
        }
    }
};
