'use strict';

/**
 * GenAIFooterActionPrimitive.js — Typename Induk untuk Bar Aksi Footer
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIFooterActionPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIFooterActionPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIFooterActionPrimitive (Official Meta AI Footer Action Bar)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI FOOTER ACTION PRIMITIVE*',
                'Typename: `GenAIFooterActionPrimitive`',
                'Command Induk: `.GenAIFooterActionPrimitive`',
                '',
                'Deskripsi:',
                'Komponen bilah aksi footer respons AI resmi Meta Platforms (tombol Feedback Like/Dislike, Copy Teks, Bagikan, dan Regenerate).',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIFooterActionPrimitive all` — Kirim respons dengan seluruh 4 aksi footer',
                '• `.GenAIFooterActionPrimitive feedback` — Hanya aksi feedback (Like & Dislike)',
                '• `.GenAIFooterActionPrimitive copy` — Aksi salin cepat & bagikan'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🔘', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIFooterActionPrimitive • Native Action Bar');
            rich.addText('*Evaluasi Sistem Selesai:*\nSeluruh komponen berjalan optimal dan siap digunakan.');

            rich.addFooterAction({
                feedback: sub !== 'copy',
                copy: sub !== 'feedback',
                share: sub === 'all' || sub === 'copy',
                regenerate: sub === 'all'
            });

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIFooterActionPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

