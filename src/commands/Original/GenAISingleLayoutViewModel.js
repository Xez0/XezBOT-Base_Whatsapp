'use strict';

/**
 * GenAISingleLayoutViewModel.js — Typename Induk untuk Single Layout Container
 * Direktori: src/commands/Original/
 * Strict Case: .GenAISingleLayoutViewModel
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAISingleLayoutViewModel',
    aliases: [],
    description: 'Typename Induk: GenAISingleLayoutViewModel (Official Meta AI Single Primitive Container)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI SINGLE LAYOUT VIEW MODEL*',
                'Typename: `GenAISingleLayoutViewModel`',
                'Command Induk: `.GenAISingleLayoutViewModel`',
                '',
                'Deskripsi:',
                'Model tata letak pembungkus tunggal (Single Container) standar yang digunakan WhatsApp untuk merender setiap elemen primitif secara mandiri.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAISingleLayoutViewModel all` — Kirim contoh pesan dalam pembungkus Single Layout',
                '• `.GenAISingleLayoutViewModel demo` — Pratinjau single container'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📦', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '📦', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAISingleLayoutViewModel • Single Container');
            rich.addText('*Single Layout Container:*\nElemen ini dibungkus secara independen di dalam `GenAISingleLayoutViewModel`.');
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAISingleLayoutViewModel] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

