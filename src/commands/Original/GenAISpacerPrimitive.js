'use strict';

/**
 * GenAISpacerPrimitive.js — Typename Induk untuk Vertical Spacing / Padding
 * Direktori: src/commands/Original/
 * Strict Case: .GenAISpacerPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAISpacerPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAISpacerPrimitive (Official Meta AI Vertical Spacing Primitive)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI SPACER PRIMITIVE*',
                'Typename: `GenAISpacerPrimitive`',
                'Command Induk: `.GenAISpacerPrimitive`',
                '',
                'Deskripsi:',
                'Komponen pengatur jarak kosong vertikal (vertical spacing / padding) resmi Meta AI WhatsApp dengan ukuran piksel terukur (8px, 16px, 32px).',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAISpacerPrimitive all` — Kirim seluruh variasi ukuran spasi',
                '• `.GenAISpacerPrimitive small` — Jarak spasi vertikal kecil (8px)',
                '• `.GenAISpacerPrimitive medium` — Jarak spasi vertikal sedang (16px)',
                '• `.GenAISpacerPrimitive large` — Jarak spasi vertikal besar (32px)'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📏', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '↕️', key: msg.key } }).catch(() => {});

            const size = sub === 'small' ? 8 : sub === 'large' ? 32 : 16;
            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter(`GenAISpacerPrimitive • Spacer (${size}px)`);
            rich.addText('*Paragraf Bagian Atas*\nTeks sebelum elemen spasi vertikal diterapkan.');
            rich.addSpacer({ size });
            rich.addText(`*Paragraf Bagian Bawah*\nTeks setelah elemen spasi GenAISpacerPrimitive berukuran ${size}px.`);
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAISpacerPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

