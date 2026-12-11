'use strict';

/**
 * GenAIFilePrimitive.js — Typename Induk untuk Penanganan Berkas File Native
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIFilePrimitive
 */

const gaicepCommand = require('../rich/gaicep');

module.exports = {
    name: 'GenAIFilePrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIFilePrimitive (Official Meta AI Native File Payload Primitive)',
    ownerOnly: false,

    async execute(ctx) {
        const { sock, from, msg, args = [] } = ctx;
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI FILE PRIMITIVE*',
                'Typename: `GenAIFilePrimitive`',
                'Command Induk: `.GenAIFilePrimitive`',
                '',
                'Deskripsi:',
                'Komponen primitif berkas internal WhatsApp untuk merepresentasikan transmisi lampiran dokumen dan payload data biner terstruktur.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIFilePrimitive all` — Kirim kartu pratinjau berkas native',
                '• `.GenAIFilePrimitive doc` — Contoh transmisi berkas dokumen'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📄', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        return await gaicepCommand.execute({ sock, from, msg, args: ['filelink'] });
    }
};

