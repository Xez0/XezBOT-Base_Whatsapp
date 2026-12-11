'use strict';

/**
 * GenAIClippyFollowUpPrimitive.js — Typename Induk untuk Tindak Lanjut Asisten Clippy
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIClippyFollowUpPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIClippyFollowUpPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIClippyFollowUpPrimitive (Official Meta AI Clippy Follow-Up Action Card)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI CLIPPY FOLLOW UP PRIMITIVE*',
                'Typename: `GenAIClippyFollowUpPrimitive`',
                'Command Induk: `.GenAIClippyFollowUpPrimitive`',
                '',
                'Deskripsi:',
                'Komponen aksi tindak lanjut asisten cerdas Clippy Meta AI setelah mengeksekusi rekomendasi tindakan otomatis.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIClippyFollowUpPrimitive all` — Kirim kartu tindak lanjut Clippy',
                '• `.GenAIClippyFollowUpPrimitive next` — Rekomendasi langkah operasional selanjutnya'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📎', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🤖', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIClippyFollowUpPrimitive • Clippy Follow-Up');
            rich.addText('*Tindak Lanjut Rekomendasi Clippy:*\nTugas awal telah selesai. Apakah Anda ingin mengotomatiskan langkah berikutnya?');
            rich.addDivider();

            rich.addSuggest(['Deploy Pembaruan ke VPS', 'Uji Coba Strict Case', 'Buat Laporan Audit']);
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIClippyFollowUpPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

