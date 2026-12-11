'use strict';

/**
 * GenAIGridLayoutViewModel.js — Typename Induk untuk Layout Kisi Grid 2D
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIGridLayoutViewModel
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIGridLayoutViewModel',
    aliases: [],
    description: 'Typename Induk: GenAIGridLayoutViewModel (Official Meta AI 2D Grid Layout Container)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI GRID LAYOUT VIEW MODEL*',
                'Typename: `GenAIGridLayoutViewModel`',
                'Command Induk: `.GenAIGridLayoutViewModel`',
                '',
                'Deskripsi:',
                'Model tata letak kontainer kisi grid dua dimensi (2x2 / multi-baris) resmi Meta AI untuk menampilkan kumpulan gambar atau kartu dalam format grid yang rapi.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIGridLayoutViewModel all` — Kirim contoh tata letak grid multi-komponen',
                '• `.GenAIGridLayoutViewModel grid` — Pratinjau grid gambar 2x2'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '▦', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🔳', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIGridLayoutViewModel • 2D Grid');
            rich.addText('*Tata Letak Kisi Grid (GridLayoutViewModel):*');

            rich.addImage([
                'https://picsum.photos/400/400?1',
                'https://picsum.photos/400/400?2',
                'https://picsum.photos/400/400?3',
                'https://picsum.photos/400/400?4'
            ]);

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIGridLayoutViewModel] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

