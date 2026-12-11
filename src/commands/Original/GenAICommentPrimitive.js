'use strict';

/**
 * GenAICommentPrimitive.js — Typename Induk untuk Komentar Entitas AI
 * Direktori: src/commands/Original/
 * Strict Case: .GenAICommentPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAICommentPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAICommentPrimitive (Official Meta AI Entity Commentary Card)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI COMMENT PRIMITIVE*',
                'Typename: `GenAICommentPrimitive`',
                'Command Induk: `.GenAICommentPrimitive`',
                '',
                'Deskripsi:',
                'Komponen kartu ulasan, catatan analisis, dan komentar sintesis Meta AI terhadap konten media atau entitas eksternal.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAICommentPrimitive all` — Kirim kartu komentar entitas',
                '• `.GenAICommentPrimitive review` — Ulasan teknis terhadap artefak kode'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '💬', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '✍️', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAICommentPrimitive • Entity Commentary');
            rich.addText('*Catatan Analisis AI (Commentary):*\nBerdasarkan pemeriksaan struktur DEX APK, seluruh antarmuka primitif telah memenuhi spesifikasi resmi Meta.');
            rich.addDivider();
            rich.addTip('Komentar ini disusun secara otomatis berdasarkan audit skema GraphQL WhatsApp.');

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAICommentPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

