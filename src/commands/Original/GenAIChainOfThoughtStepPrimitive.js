'use strict';

/**
 * GenAIChainOfThoughtStepPrimitive.js — Typename Induk untuk Langkah Penalaran Chain-of-Thought
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIChainOfThoughtStepPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIChainOfThoughtStepPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIChainOfThoughtStepPrimitive (Official Meta AI Chain-of-Thought Reasoning Step)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI CHAIN OF THOUGHT STEP PRIMITIVE*',
                'Typename: `GenAIChainOfThoughtStepPrimitive`',
                'Command Induk: `.GenAIChainOfThoughtStepPrimitive`',
                '',
                'Deskripsi:',
                'Komponen visualisasi alur penalaran bertahap (Chain-of-Thought Reasoning) model Meta AI untuk memaparkan logika pemecahan masalah.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIChainOfThoughtStepPrimitive all` — Kirim urutan 3 langkah penalaran sistematis',
                '• `.GenAIChainOfThoughtStepPrimitive logic` — Contoh penalaran logika algoritma',
                '• `.GenAIChainOfThoughtStepPrimitive math` — Contoh langkah pembuktian matematika'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🔗', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🧠', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAIChainOfThoughtStepPrimitive • Chain of Thought');
            rich.addText('*Alur Penalaran Model (Chain of Thought):*');

            rich.addTask({
                title: 'Langkah 1: Parsing Tipe Data & Skema',
                status: 'COMPLETED'
            });
            rich.addTask({
                title: 'Langkah 2: Validasi Strict Case-Sensitivity',
                status: 'COMPLETED'
            });
            rich.addTask({
                title: 'Langkah 3: Perenderan Unified Response Native',
                status: 'IN_PROGRESS'
            });

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIChainOfThoughtStepPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

