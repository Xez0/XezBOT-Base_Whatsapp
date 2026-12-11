'use strict';

/**
 * GenAILabelPrimitive.js — Typename Induk untuk Label Badge Resmi Meta AI
 * Direktori: src/commands/Original/
 * Strict Case: .GenAILabelPrimitive
 */

const labelCommand = require('../rich/label');

module.exports = {
    name: 'GenAILabelPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAILabelPrimitive (Official Meta AI Label Badge)',
    ownerOnly: true,

    async execute(ctx) {
        const { sock, from, msg, args = [] } = ctx;
        const sub = (args[0] || '').toLowerCase();

        // 1. Tampilkan Menu Informasi jika dipanggil tanpa argumen
        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI LABEL PRIMITIVE*',
                'Typename: `GenAILabelPrimitive`',
                'Command Induk: `.GenAILabelPrimitive`',
                '',
                'Deskripsi:',
                'Komponen label badge grafis resmi Meta AI WhatsApp yang dirender via Litho horizontal scroll container, mendukung kustomisasi warna teks, background override, dan animasi ID.',
                '',
                '*Daftar Sub-Command / Contoh Pemanggilan:*',
                '• `.GenAILabelPrimitive default` — Kirim badge default `░▒▓█ XezBOT █▓▒░`',
                '• `.GenAILabelPrimitive <teks>` — Kirim badge label dengan teks kustom',
                '• Flag Opsional:',
                '  `-bg=<HEX>` (contoh: `-bg=0A2540FF` / Biru Gelap)',
                '  `-fg=<HEX>` (contoh: `-fg=CCE5FFFF` / Biru Terang)',
                '  `-var=<VARIANT>` (contoh: `-var=POSITIVE`, `-var=NEGATIVE`)',
                '',
                '*Catatan Mesin:*',
                'ID Animasi (`animateid`) dan `botResponseId` di-generate secara dinamis (UUID v4) per pesan dan dipasangkan dengan trigger auto-unduh micro-poke (ProtocolMessage Type 14) agar langsung ter-render otomatis di aplikasi WhatsApp pengguna.'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🏷️', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        if (sub === 'default') {
            return await labelCommand.execute({ sock, from, msg, args: ['░▒▓█ XezBOT █▓▒░'] });
        }

        return await labelCommand.execute(ctx);
    }
};

