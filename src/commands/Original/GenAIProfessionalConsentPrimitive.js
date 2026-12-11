'use strict';

/**
 * GenAIProfessionalConsentPrimitive.js — Typename Induk untuk Persetujuan Ketentuan Profesional
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIProfessionalConsentPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIProfessionalConsentPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIProfessionalConsentPrimitive (Official Meta AI Professional Terms & Consent Sheet)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI PROFESSIONAL CONSENT PRIMITIVE*',
                'Typename: `GenAIProfessionalConsentPrimitive`',
                'Command Induk: `.GenAIProfessionalConsentPrimitive`',
                '',
                'Deskripsi:',
                'Komponen lembar persetujuan kepatuhan dan ketentuan bisnis resmi Meta AI saat pengguna menggunakan kapabilitas AI untuk tujuan profesional atau komersial.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIProfessionalConsentPrimitive all` — Kirim lembar persetujuan profesional',
                '• `.GenAIProfessionalConsentPrimitive consent` — Contoh formulir persetujuan'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📜', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚖️', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIProfessionalConsentPrimitive • Professional Consent');
            rich.addText('*Ketentuan Penggunaan Komersial Meta AI:*\nDengan mengaktifkan fitur tingkat profesional, Anda menyetujui standar akurasi, lisensi output, dan batas tanggung jawab hukum Meta Platforms.');
            rich.addDivider();
            rich.addSuggest(['Saya Menyetujui Ketentuan', 'Baca Dokumen Lengkap', 'Batal']);

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIProfessionalConsentPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

