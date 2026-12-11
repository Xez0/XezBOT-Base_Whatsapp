'use strict';

/**
 * GenAIHScrollLayoutViewModel.js — Typename Induk untuk Layout Carousel Horizontal
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIHScrollLayoutViewModel
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIHScrollLayoutViewModel',
    aliases: [],
    description: 'Typename Induk: GenAIHScrollLayoutViewModel (Official Meta AI Horizontal Scroll Carousel Container)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI HSCROLL LAYOUT VIEW MODEL*',
                'Typename: `GenAIHScrollLayoutViewModel`',
                'Command Induk: `.GenAIHScrollLayoutViewModel`',
                '',
                'Deskripsi:',
                'Model tata letak kontainer geser horizontal (carousel/slider) resmi Meta AI yang menampung kartu-kartu primitif dalam satu deretan geser samping.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIHScrollLayoutViewModel all` — Kirim contoh carousel horizontal native',
                '• `.GenAIHScrollLayoutViewModel carousel` — Pratinjau carousel multi-item'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🎠', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '↔️', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIHScrollLayoutViewModel • Horizontal Carousel');
            rich.addText('*Tata Letak Carousel Horizontal (HScroll):*');

            rich.addReels([
                'https://www.w3schools.com/html/mov_bbb.mp4',
                'https://www.w3schools.com/html/movie.mp4'
            ]);

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIHScrollLayoutViewModel] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

