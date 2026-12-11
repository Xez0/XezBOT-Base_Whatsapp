'use strict';

/**
 * GenAIMapPrimitive.js — Typename Induk untuk Kartu Peta & Lokasi
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIMapPrimitive
 */

const gaicepCommand = require('../rich/gaicep');

module.exports = {
    name: 'GenAIMapPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIMapPrimitive (Official Meta AI Geographic Map & Location Card)',
    ownerOnly: false,

    async execute(ctx) {
        const { sock, from, msg, args = [] } = ctx;
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI MAP PRIMITIVE*',
                'Typename: `GenAIMapPrimitive`',
                'Command Induk: `.GenAIMapPrimitive`',
                '',
                'Deskripsi:',
                'Komponen kartu lokasi geografis Meta AI dengan visualisasi peta, koordinat navigasi, dan tombol petunjuk arah.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIMapPrimitive all` — Kirim kartu lokasi dan peta resmi',
                '• `.GenAIMapPrimitive location` — Lokasi kantor pusat WhatsApp Meta'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🗺️', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        return await gaicepCommand.execute({ sock, from, msg, args: ['map'] });
    }
};

