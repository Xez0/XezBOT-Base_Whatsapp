'use strict';

/**
 * GenAIBotProgressStatusPrimitive.js — Typename Induk untuk Progress Status Indicator
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIBotProgressStatusPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIBotProgressStatusPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIBotProgressStatusPrimitive (Official Meta AI Progress Status)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI BOT PROGRESS STATUS PRIMITIVE*',
                'Typename: `GenAIBotProgressStatusPrimitive`',
                'Command Induk: `.GenAIBotProgressStatusPrimitive`',
                '',
                'Deskripsi:',
                'Komponen indikator tahapan komputasi dan pemrosesan resmi Meta AI dengan dukungan icon status (SEARCH, WEB, AI).',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIBotProgressStatusPrimitive search` — Indikator perayapan web (Icon SEARCH)',
                '• `.GenAIBotProgressStatusPrimitive generate` — Indikator perakitan respons (Icon AI)',
                '• `.GenAIBotProgressStatusPrimitive done` — Indikator status selesai (State COMPLETED)',
                '• `.GenAIBotProgressStatusPrimitive all` — Kirim seluruh varian status'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📊', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIBotProgressStatusPrimitive • Native Progress');

            if (sub === 'search' || sub === 'all') {
                rich.addProgress('Mencari data terkini di web...', { icon: 'SEARCH', inProgress: true });
            }
            if (sub === 'generate' || sub === 'all') {
                rich.addProgress('Menyusun sintesis data respons AI...', { icon: 'AI', inProgress: true });
            }
            if (sub === 'done' || sub === 'all') {
                rich.addProgress('Ekstraksi data berhasil diselesaikan.', { icon: 'AI', inProgress: false });
            }

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIBotProgressStatusPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

