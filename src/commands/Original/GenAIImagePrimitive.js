'use strict';

/**
 * GenAIImagePrimitive.js — Typename Induk untuk Kartu Gambar Tunggal AI
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIImagePrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIImagePrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIImagePrimitive (Official Meta AI Direct Image Card)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI IMAGE PRIMITIVE*',
                'Typename: `GenAIImagePrimitive`',
                'Command Induk: `.GenAIImagePrimitive`',
                '',
                'Deskripsi:',
                'Komponen penampil gambar AI tunggal native WhatsApp dengan rasio visual penuh dan atribut media resolusi tinggi.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIImagePrimitive all` — Kirim contoh kartu gambar AI native',
                '• `.GenAIImagePrimitive sample` — Kartu gambar demonstrasi resolusi tinggi',
                '• `.GenAIImagePrimitive <url_gambar>` — Render gambar dari tautan langsung'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🖼️', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🎨', key: msg.key } }).catch(() => {});

            const defaultImg = 'https://picsum.photos/1024/768';
            const imgUrl = (sub.startsWith('http://') || sub.startsWith('https://')) ? sub : defaultImg;

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIImagePrimitive • Direct AI Image');
            rich.addText('*Pratinjau Citra Visual Meta AI:*');
            rich.addImage(imgUrl, { width: 1024, height: 768, status: 'READY' });
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIImagePrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

