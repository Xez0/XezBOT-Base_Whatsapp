'use strict';

/**
 * GenAIClippyWidgetPrimitive.js — Typename Induk untuk Clippy Assistant Widget
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIClippyWidgetPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIClippyWidgetPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIClippyWidgetPrimitive (Official Meta AI Clippy Interactive Assistant Widget)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI CLIPPY WIDGET PRIMITIVE*',
                'Typename: `GenAIClippyWidgetPrimitive`',
                'Command Induk: `.GenAIClippyWidgetPrimitive`',
                '',
                'Deskripsi:',
                'Komponen widget bantuan interaktif Clippy Meta AI dengan kartu rekomendasi tugas otomatis dan tindak lanjut terarah.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIClippyWidgetPrimitive all` — Kirim widget Clippy asisten interaktif',
                '• `.GenAIClippyWidgetPrimitive help` — Panduan asisten cerdas',
                '• `.GenAIClippyWidgetPrimitive tools` — Widget perkakas otomasi'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📎', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🤖', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIClippyWidgetPrimitive • Interactive Clippy');
            rich.addText('*Asisten Pintar Clippy Meta AI:*\nTampaknya Anda sedang mengonfigurasi command original. Apakah Anda butuh rekomendasi parameter?');

            rich.addSuggest(['Gunakan PascalCase', 'Jalankan uji coba live', 'Lihat arsitektur DEX']);
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIClippyWidgetPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

