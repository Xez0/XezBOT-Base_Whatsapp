'use strict';

/**
 * GenAIMetadataTextPrimitive.js — Typename Induk untuk Anotasi Metadata Teks
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIMetadataTextPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIMetadataTextPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIMetadataTextPrimitive (Official Meta AI Metadata Footnote & Citation Text)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI METADATA TEXT PRIMITIVE*',
                'Typename: `GenAIMetadataTextPrimitive`',
                'Command Induk: `.GenAIMetadataTextPrimitive`',
                '',
                'Deskripsi:',
                'Komponen teks tipografi sekunder Meta AI untuk catatan kaki (footnote), sitasi numerik, disclaimer bot, dan metadata waktu pembuatan.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIMetadataTextPrimitive all` — Kirim seluruh variasi teks metadata',
                '• `.GenAIMetadataTextPrimitive disclaimer` — Contoh catatan disclaimer privasi/AI',
                '• `.GenAIMetadataTextPrimitive citation` — Contoh anotasi sitasi sumber referensi',
                '• `.GenAIMetadataTextPrimitive <teks>` — Teks metadata sekunder kustom'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🏷️', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '📝', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIMetadataTextPrimitive • Footnote & Metadata');
            rich.addText('*Jawaban Utama Respons AI:*\nSistem telah menganalisis parameter yang diberikan secara komprehensif.');
            rich.addDivider();

            if (sub === 'disclaimer' || sub === 'all') {
                rich.addTip('Informasi yang dihasilkan oleh Meta AI dapat mengandung ketidakakuratan verifikasi.');
            }
            if (sub === 'citation' || sub === 'all') {
                rich.addMetadata('Sitasi referensi: [1] WhatsApp Baileys Protocol Specs (2026).');
            }
            if (sub !== 'disclaimer' && sub !== 'citation' && sub !== 'all') {
                rich.addMetadata(args.join(' '));
            }

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIMetadataTextPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

