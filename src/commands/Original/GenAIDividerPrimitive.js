'use strict';

/**
 * GenAIDividerPrimitive.js — Typename Induk untuk Visual Divider / Separator
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIDividerPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIDividerPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIDividerPrimitive (Official Meta AI Horizontal Section Divider)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI DIVIDER PRIMITIVE*',
                'Typename: `GenAIDividerPrimitive`',
                'Command Induk: `.GenAIDividerPrimitive`',
                '',
                'Deskripsi:',
                'Komponen garis pemisah horizontal resmi Meta AI WhatsApp untuk membatasi antar bagian pesan secara rapi, simetris, dan estetis.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIDividerPrimitive all` — Kirim seluruh variasi pemisah section',
                '• `.GenAIDividerPrimitive line` — Contoh garis pemisah antar paragraf'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '➖', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '✨', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIDividerPrimitive • Section Divider');
            rich.addText('*Section Pertama: Ringkasan Sistem*\nBagian ini memuat pengantar dan deskripsi umum modul.');
            rich.addDivider();
            rich.addText('*Section Kedua: Detail Teknis*\nBagian ini dipisahkan oleh garis native GenAIDividerPrimitive.');
            rich.addDivider();
            rich.addText('*Section Ketiga: Penutup*\nBagian akhir pesan yang rapi tanpa simbol manual.');
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIDividerPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

