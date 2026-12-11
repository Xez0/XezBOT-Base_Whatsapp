'use strict';

/**
 * GenAIMetaSubsQuotaUpsellPrimitive.js — Typename Induk untuk Quota Limit & Upsell Banner
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIMetaSubsQuotaUpsellPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIMetaSubsQuotaUpsellPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIMetaSubsQuotaUpsellPrimitive (Official Meta AI Subscription Quota & Upsell Banner)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI META SUBS QUOTA UPSELL PRIMITIVE*',
                'Typename: `GenAIMetaSubsQuotaUpsellPrimitive`',
                'Command Induk: `.GenAIMetaSubsQuotaUpsellPrimitive`',
                '',
                'Deskripsi:',
                'Komponen banner pemberitahuan kuota komputasi dan penawaran peningkatan langganan Meta AI Subscription resmi.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIMetaSubsQuotaUpsellPrimitive all` — Kirim kartu notifikasi limit kuota',
                '• `.GenAIMetaSubsQuotaUpsellPrimitive quota` — Contoh peringatan batas komputasi harian',
                '• `.GenAIMetaSubsQuotaUpsellPrimitive upgrade` — Contoh penawaran fitur eksklusif Meta AI Pro'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '💎', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⭐', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIMetaSubsQuotaUpsellPrimitive • Subscription Upsell');
            rich.addText('*Pemberitahuan Kuota Meta AI:*\nAnda telah menggunakan 90% dari batas komputasi harian Anda.');
            rich.addDivider();
            rich.addTip('Tingkatkan ke Meta AI Premium untuk akses tanpa batas dan pemrosesan prioritas.');
            rich.addSuggest(['Tingkatkan Akun Sekarang', 'Lihat Detail Paket Langganan']);

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIMetaSubsQuotaUpsellPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

