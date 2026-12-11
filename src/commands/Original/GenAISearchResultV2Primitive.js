'use strict';

/**
 * GenAISearchResultV2Primitive.js — Typename Induk untuk Hasil Pencarian V2
 * Direktori: src/commands/Original/
 * Strict Case: .GenAISearchResultV2Primitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAISearchResultV2Primitive',
    aliases: [],
    description: 'Typename Induk: GenAISearchResultV2Primitive (Official Meta AI Search Result V2 Multi-Source Cards)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI SEARCH RESULT V2 PRIMITIVE*',
                'Typename: `GenAISearchResultV2Primitive`',
                'Command Induk: `.GenAISearchResultV2Primitive`',
                '',
                'Deskripsi:',
                'Komponen kartu hasil pencarian web generasi kedua resmi Meta AI dengan dukungan multikartu sumber, sitasi domain, dan cuplikan teks kaya.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAISearchResultV2Primitive all` — Kirim hasil pencarian V2 dengan 3 kartu sumber',
                '• `.GenAISearchResultV2Primitive web` — Hasil pencarian web umum',
                '• `.GenAISearchResultV2Primitive news` — Hasil pencarian berita terkini'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🔎', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🌐', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAISearchResultV2Primitive • Search Engine V2');
            rich.addText('*Hasil Pencarian Terintegrasi Meta AI (V2):*');

            rich.addSource({
                title: 'WhatsApp Protocol Specifications (Meta Platforms)',
                url: 'https://whatsapp.com',
                snippet: 'Dokumentasi resmi arsitektur pengiriman pesan terpadu Unified Response dan primitif UI.',
                domain: 'whatsapp.com'
            });

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAISearchResultV2Primitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

