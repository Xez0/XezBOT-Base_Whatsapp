'use strict';

/**
 * GenAI3PExtWidgetPrimitive.js — Typename Induk untuk Third-Party Extensions Widget
 * Direktori: src/commands/Original/
 * Strict Case: .GenAI3PExtWidgetPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAI3PExtWidgetPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAI3PExtWidgetPrimitive (Official Meta AI Third-Party Interactive Widget)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI 3P EXT WIDGET PRIMITIVE*',
                'Typename: `GenAI3PExtWidgetPrimitive`',
                'Command Induk: `.GenAI3PExtWidgetPrimitive`',
                '',
                'Deskripsi:',
                'Komponen antarmuka integrasi aplikasi pihak ketiga resmi Meta AI (Standard Header, Calendar Events, CTA Buttons, Toast Feedback).',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAI3PExtWidgetPrimitive all` — Kirim widget kalender dan agenda interaktif',
                '• `.GenAI3PExtWidgetPrimitive event` — Contoh widget agenda kalender resmi',
                '• `.GenAI3PExtWidgetPrimitive action` — Contoh widget dengan tombol aksi konfirmasi'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🧩', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '📅', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAI3PExtWidgetPrimitive • 3P Extension Widget');
            rich.addText('*Integrasi Ekstensi Pihak Ketiga (3P Widget):*');

            rich.addWidget({
                title: 'Konferensi WhatsApp Developer 2026',
                header: { title: 'Jadwal Acara Mendatang' },
                actions: [
                    { label: 'Konfirmasi Hadir (RSVP)', toast: 'Kehadiran Anda telah dicatat!' },
                    { label: 'Tambahkan ke Google Calendar', toast: 'Sinkronisasi kalender berhasil.' }
                ]
            });

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAI3PExtWidgetPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

