'use strict';

/**
 * GenAISportsWidgetPrimitive.js — Typename Induk untuk Widget Skor Olahraga Live
 * Direktori: src/commands/Original/
 * Strict Case: .GenAISportsWidgetPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAISportsWidgetPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAISportsWidgetPrimitive (Official Meta AI Live Sports Score Widget)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI SPORTS WIDGET PRIMITIVE*',
                'Typename: `GenAISportsWidgetPrimitive`',
                'Command Induk: `.GenAISportsWidgetPrimitive`',
                '',
                'Deskripsi:',
                'Komponen widget skor pertandingan dan jadwal olahraga langsung resmi Meta AI dengan papan skor visual, logo tim, dan status pertandingan terkini.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAISportsWidgetPrimitive all` — Kirim widget skor pertandingan olahraga',
                '• `.GenAISportsWidgetPrimitive football` — Contoh skor liga sepak bola',
                '• `.GenAISportsWidgetPrimitive match` — Contoh papan skor live'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '⚽', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🏆', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAISportsWidgetPrimitive • Live Sports Score');
            rich.addText('*Papan Skor Pertandingan Langsung (Live Match):*');

            rich.addTable([
                ['Tim Bertanding', 'Skor', 'Status'],
                ['Real Madrid', '3', 'Selesai'],
                ['Barcelona', '1', 'FT (90 Min)']
            ]);

            rich.addTip('Data diperbarui secara real-time melalui Sports Feed Meta AI.');
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAISportsWidgetPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

