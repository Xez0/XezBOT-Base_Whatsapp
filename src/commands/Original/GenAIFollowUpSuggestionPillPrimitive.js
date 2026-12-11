'use strict';

/**
 * GenAIFollowUpSuggestionPillPrimitive.js — Typename Induk untuk Suggestion Pills
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIFollowUpSuggestionPillPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIFollowUpSuggestionPillPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIFollowUpSuggestionPillPrimitive (Official Meta AI Follow-Up Suggestion Pills)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI FOLLOW UP SUGGESTION PILL PRIMITIVE*',
                'Typename: `GenAIFollowUpSuggestionPillPrimitive`',
                'Command Induk: `.GenAIFollowUpSuggestionPillPrimitive`',
                '',
                'Deskripsi:',
                'Komponen tombol kapsul (pill buttons) interaktif resmi Meta AI yang menyajikan opsi pertanyaan lanjutan yang dapat langsung ditekan pengguna.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIFollowUpSuggestionPillPrimitive all` — Kirim kartu respons dengan 3 tombol pill',
                '• `.GenAIFollowUpSuggestionPillPrimitive code` — Tombol saran seputar kode pemrograman',
                '• `.GenAIFollowUpSuggestionPillPrimitive general` — Tombol saran umum (Ringkas, Jelaskan, Buat Rangkuman)'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '💊', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '✨', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIFollowUpSuggestionPillPrimitive • Suggestion Pills');
            rich.addText('*Penjelasan Topik WhatsApp Native:*\nProtokol Unified Response mendukung navigasi interaktif berbasis pill.');

            let pills = ['Jelaskan lebih detail', 'Berikan contoh kode', 'Ringkas materi ini'];
            if (sub === 'code') pills = ['Optimasi performa', 'Refactor ke TypeScript', 'Buat unit test'];

            rich.addSuggest(pills);
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIFollowUpSuggestionPillPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

