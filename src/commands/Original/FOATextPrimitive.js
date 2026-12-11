'use strict';

/**
 * FOATextPrimitive.js — Typename Induk untuk Facebook Open Arts Native Text
 * Direktori: src/commands/Original/
 * Strict Case: .FOATextPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'FOATextPrimitive',
    aliases: [],
    description: 'Typename Induk: FOATextPrimitive (Official Facebook Open Arts Native Text)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*FOA TEXT PRIMITIVE*',
                'Typename: `FOATextPrimitive`',
                'Command Induk: `.FOATextPrimitive`',
                '',
                'Deskripsi:',
                'Komponen teks murni Facebook Open Arts (FOA) resmi Meta Platforms yang digunakan untuk merender tipografi judul, keterangan, dan subteks visual.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.FOATextPrimitive all` — Kirim seluruh variasi tipografi FOA Text',
                '• `.FOATextPrimitive title` — Contoh tipografi judul resmi',
                '• `.FOATextPrimitive caption` — Contoh keterangan teks'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🔤', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '✍️', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('FOATextPrimitive • Native Open Arts Text');
            rich.addText('*Meta Facebook Open Arts Typography:*');
            rich.addFOAText('Xez Official Architecture • High-Performance Multi-Device Messaging Protocol');
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[FOATextPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

