'use strict';

/**
 * GenAIP13NTransparencyPrimitive.js — Typename Induk untuk Transparansi Personalisasi AI
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIP13NTransparencyPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIP13NTransparencyPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIP13NTransparencyPrimitive (Official Meta AI Personalization Transparency Notice)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI P13N TRANSPARENCY PRIMITIVE*',
                'Typename: `GenAIP13NTransparencyPrimitive`',
                'Command Induk: `.GenAIP13NTransparencyPrimitive`',
                '',
                'Deskripsi:',
                'Komponen transparansi personalisasi (P13N = Personalization) resmi Meta AI yang memaparkan alasan mengapa suatu konten atau rekomendasi disajikan kepada pengguna.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIP13NTransparencyPrimitive all` — Kirim pemberitahuan transparansi AI',
                '• `.GenAIP13NTransparencyPrimitive notice` — Penjelasan faktor personalisasi'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🛡️', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🔍', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIP13NTransparencyPrimitive • Transparency Notice');
            rich.addText('*Mengapa Anda Melihat Respons Ini? (P13N Transparency):*\nRespons disusun berdasarkan riwayat interaksi dan preferensi bahasa yang Anda gunakan di WhatsApp.');
            rich.addDivider();
            rich.addTip('Anda dapat mengelola pengaturan data dan personalisasi Meta AI kapan saja melalui menu Pengaturan Privasi.');
            rich.addSuggest(['Kelola Preferensi AI', 'Pelajari Algoritma Meta']);

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIP13NTransparencyPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

