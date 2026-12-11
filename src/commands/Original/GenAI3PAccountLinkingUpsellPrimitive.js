'use strict';

/**
 * GenAI3PAccountLinkingUpsellPrimitive.js — Typename Induk untuk Penautkan Akun Pihak Ketiga
 * Direktori: src/commands/Original/
 * Strict Case: .GenAI3PAccountLinkingUpsellPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAI3PAccountLinkingUpsellPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAI3PAccountLinkingUpsellPrimitive (Official Meta AI Third-Party Account Linking Prompt)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI 3P ACCOUNT LINKING UPSELL PRIMITIVE*',
                'Typename: `GenAI3PAccountLinkingUpsellPrimitive`',
                'Command Induk: `.GenAI3PAccountLinkingUpsellPrimitive`',
                '',
                'Deskripsi:',
                'Komponen antarmuka resmi Meta AI WhatsApp untuk menawarkan penautan akun layanan pihak ketiga (seperti Spotify, Google, Microsoft, atau Canva) guna memperluas kapabilitas bot.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAI3PAccountLinkingUpsellPrimitive all` — Kirim kartu penautan akun pihak ketiga',
                '• `.GenAI3PAccountLinkingUpsellPrimitive spotify` — Contoh penautan akun Spotify Musik',
                '• `.GenAI3PAccountLinkingUpsellPrimitive google` — Contoh penautan akun Google Workspace'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🔗', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🔐', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAI3PAccountLinkingUpsellPrimitive • Account Linking');
            rich.addText('*Hubungkan Layanan Eksternal ke Meta AI:*\nTautkan akun Anda untuk menikmati integrasi musik, dokumen, dan kalender secara langsung di ruang obrolan.');
            rich.addDivider();

            const serviceName = sub === 'google' ? 'Google Workspace' : (sub === 'spotify' ? 'Spotify Premium' : 'Layanan Pihak Ketiga');
            rich.addTip(`Akses fitur sinkronisasi langsung dengan menghubungkan akun ${serviceName} Anda.`);
            rich.addSuggest([`Tautkan ${serviceName}`, 'Pelajari Kebijakan Privasi']);

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAI3PAccountLinkingUpsellPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

