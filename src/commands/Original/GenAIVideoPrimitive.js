'use strict';

/**
 * GenAIVideoPrimitive.js — Typename Induk untuk Video AI Native
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIVideoPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIVideoPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIVideoPrimitive (Official Meta AI Native Video Component)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI VIDEO PRIMITIVE*',
                'Typename: `GenAIVideoPrimitive`',
                'Command Induk: `.GenAIVideoPrimitive`',
                '',
                'Deskripsi:',
                'Komponen rendering berkas video generatif AI native WhatsApp dengan dukungan thumbnail tersemat dan kontrol pemutaran video.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIVideoPrimitive all` — Kirim contoh pemutar video native',
                '• `.GenAIVideoPrimitive video` — Pratinjau video AI'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🎬', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🎥', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIVideoPrimitive • Native Video');
            rich.addText('*Pratinjau Video Native Meta AI:*');
            rich.addReels(['https://www.w3schools.com/html/mov_bbb.mp4']);

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIVideoPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

