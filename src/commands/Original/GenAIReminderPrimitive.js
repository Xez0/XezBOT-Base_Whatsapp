'use strict';

/**
 * GenAIReminderPrimitive.js — Typename Induk untuk Kartu Pengingat / Agenda
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIReminderPrimitive
 */

const gaicepCommand = require('../rich/gaicep');

module.exports = {
    name: 'GenAIReminderPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIReminderPrimitive (Official Meta AI Schedule Reminder & Agenda Card)',
    ownerOnly: false,

    async execute(ctx) {
        const { sock, from, msg, args = [] } = ctx;
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI REMINDER PRIMITIVE*',
                'Typename: `GenAIReminderPrimitive`',
                'Command Induk: `.GenAIReminderPrimitive`',
                '',
                'Deskripsi:',
                'Komponen kartu pengingat agenda tanggal dan waktu resmi Meta AI dengan tombol tambah ke kalender pengingat.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIReminderPrimitive all` — Kirim kartu pengingat agenda resmi',
                '• `.GenAIReminderPrimitive reminder` — Contoh kartu pengingat jadwal'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '⏰', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        return await gaicepCommand.execute({ sock, from, msg, args: ['reminder'] });
    }
};

