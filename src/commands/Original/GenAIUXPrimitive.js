'use strict';

/**
 * GenAIUXPrimitive.js — Typename Induk untuk Dasar Antarmuka UX Meta AI
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIUXPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIUXPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIUXPrimitive (Official Meta AI Base UX Component Wrapper)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI UX PRIMITIVE*',
                'Typename: `GenAIUXPrimitive`',
                'Command Induk: `.GenAIUXPrimitive`',
                '',
                'Deskripsi:',
                'Komponen antarmuka UX dasar tingkat rendah (low-level base primitive) yang menjadi induk dari seluruh komponen interaksi antarmuka Meta AI.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIUXPrimitive all` — Kirim contoh kartu pembungkus UX dasar',
                '• `.GenAIUXPrimitive demo` — Pratinjau antarmuka UX native'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '💠', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '✨', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIUXPrimitive • Base UX Primitive');
            rich.addText('*Base UX Primitive Meta AI:*\\nPondasi arsitektur antarmuka tingkat rendah yang membungkus seluruh hierarki komponen Unified Response.');
            rich.addDivider();
            rich.addTip('Seluruh primitif turunan mewarisi atribut dari GenAIUXPrimitive.');

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIUXPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

