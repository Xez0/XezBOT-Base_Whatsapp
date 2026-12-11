'use strict';

/**
 * GenAIChainingSuggestionPrimitive.js — Typename Induk untuk Saran Percakapan Berantai
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIChainingSuggestionPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIChainingSuggestionPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIChainingSuggestionPrimitive (Official Meta AI Chained Suggestion Prompts)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI CHAINING SUGGESTION PRIMITIVE*',
                'Typename: `GenAIChainingSuggestionPrimitive`',
                'Command Induk: `.GenAIChainingSuggestionPrimitive`',
                '',
                'Deskripsi:',
                'Komponen penyaji alur saran topik percakapan berantai yang dirancang Meta AI untuk memandu pengguna mengeksplorasi konteks diskusi lebih mendalam.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIChainingSuggestionPrimitive all` — Kirim rantai saran topik lanjutan',
                '• `.GenAIChainingSuggestionPrimitive research` — Rantai eksplorasi riset arsitektur'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '⛓️', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '💡', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIChainingSuggestionPrimitive • Conversation Chaining');
            rich.addText('*Rantai Eksplorasi Topik Lanjutan:*\nBerikut beberapa cabang analisis yang relevan dengan pokok bahasan saat ini:');

            rich.addSuggest([
                '1. Bagaimana enkripsi Baileys bekerja?',
                '2. Jelaskan struktur internal DEX WhatsApp',
                '3. Perbedaan Unified Response & pesan biasa'
            ]);

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIChainingSuggestionPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

