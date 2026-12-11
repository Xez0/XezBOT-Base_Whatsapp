'use strict';

/**
 * GenAIActionListPrimitive.js — Typename Induk untuk Daftar Aksi Pilihan
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIActionListPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIActionListPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIActionListPrimitive (Official Meta AI Action List Selection)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI ACTION LIST PRIMITIVE*',
                'Typename: `GenAIActionListPrimitive`',
                'Command Induk: `.GenAIActionListPrimitive`',
                '',
                'Deskripsi:',
                'Komponen menu daftar opsi aksi bertingkat resmi Meta AI yang memungkinkan pengguna memilih alur tindakan lanjutan.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIActionListPrimitive all` — Kirim kartu daftar pilihan tindakan',
                '• `.GenAIActionListPrimitive menu` — Contoh daftar menu opsi operasional'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📋', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '📑', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIActionListPrimitive • Action List');
            rich.addText('*Daftar Opsi Tindakan Meta AI (Action List):*\nPilih tindakan yang ingin Anda eksekusi:');

            rich.addTask({ title: '1. Verifikasi Status Sistem & Port', status: 'COMPLETED' });
            rich.addTask({ title: '2. Audit Typename APK & Proto', status: 'COMPLETED' });
            rich.addTask({ title: '3. Sinkronisasi Modul ke Server VPS', status: 'IN_PROGRESS' });

            rich.addSuggest(['Mulai Sinkronisasi', 'Tampilkan Log Lengkap']);
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIActionListPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

