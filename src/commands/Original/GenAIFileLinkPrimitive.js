'use strict';

/**
 * GenAIFileLinkPrimitive.js — Typename Induk untuk Kartu Tautan Berkas/Dokumen
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIFileLinkPrimitive
 */

const gaicepCommand = require('../rich/gaicep');

module.exports = {
    name: 'GenAIFileLinkPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIFileLinkPrimitive (Official Meta AI Document & File Download Card)',
    ownerOnly: false,

    async execute(ctx) {
        const { sock, from, msg, args = [] } = ctx;
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI FILE LINK PRIMITIVE*',
                'Typename: `GenAIFileLinkPrimitive`',
                'Command Induk: `.GenAIFileLinkPrimitive`',
                '',
                'Deskripsi:',
                'Komponen kartu pratinjau berkas dokumen (PDF, ZIP, DOCX) native Meta AI dengan informasi ukuran berkas dan tombol unduh langsung.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIFileLinkPrimitive all` — Kirim kartu berkas dokumen resmi',
                '• `.GenAIFileLinkPrimitive pdf` — Contoh berkas dokumen PDF',
                '• `.GenAIFileLinkPrimitive zip` — Contoh berkas arsip kode'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📁', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        return await gaicepCommand.execute({ sock, from, msg, args: ['filelink'] });
    }
};

