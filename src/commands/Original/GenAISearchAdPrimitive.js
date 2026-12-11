'use strict';

/**
 * GenAISearchAdPrimitive.js — Typename Induk untuk Iklan Penelusuran Bersponsor
 * Direktori: src/commands/Original/
 * Strict Case: .GenAISearchAdPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAISearchAdPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAISearchAdPrimitive (Official Meta AI Sponsored Search Ad Card)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI SEARCH AD PRIMITIVE*',
                'Typename: `GenAISearchAdPrimitive`',
                'Command Induk: `.GenAISearchAdPrimitive`',
                '',
                'Deskripsi:',
                'Komponen kartu iklan penelusuran bersponsor resmi Meta AI dengan label promosi transparan, domain pengiklan, dan tombol call-to-action promosi.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAISearchAdPrimitive all` — Kirim contoh kartu iklan pencarian bersponsor',
                '• `.GenAISearchAdPrimitive ad` — Pratinjau iklan bersponsor'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📢', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🏷️', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAISearchAdPrimitive • Sponsored Ad');
            rich.addText('*Hasil Pencarian Bersponsor:*');

            rich.addSource({
                title: 'WhatsApp Business Cloud API (Resmi Meta)',
                url: 'https://business.whatsapp.com',
                snippet: 'Kembangkan bisnis Anda secara global dengan integrasi Cloud API langsung tanpa perantara.',
                domain: 'business.whatsapp.com (Sponsored)'
            });

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAISearchAdPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

