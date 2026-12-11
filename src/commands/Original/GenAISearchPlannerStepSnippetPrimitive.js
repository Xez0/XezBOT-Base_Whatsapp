'use strict';

/**
 * GenAISearchPlannerStepSnippetPrimitive.js — Typename Induk untuk Cuplikan Langkah Planner Pencarian
 * Direktori: src/commands/Original/
 * Strict Case: .GenAISearchPlannerStepSnippetPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAISearchPlannerStepSnippetPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAISearchPlannerStepSnippetPrimitive (Official Meta AI Search Planner Step Snippet)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI SEARCH PLANNER STEP SNIPPET PRIMITIVE*',
                'Typename: `GenAISearchPlannerStepSnippetPrimitive`',
                'Command Induk: `.GenAISearchPlannerStepSnippetPrimitive`',
                '',
                'Deskripsi:',
                'Komponen cuplikan ringkasan ekstraksi data dari masing-masing langkah perayapan web yang dieksekusi oleh mesin pencari Meta AI.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAISearchPlannerStepSnippetPrimitive all` — Kirim cuplikan snippet langkah planner',
                '• `.GenAISearchPlannerStepSnippetPrimitive snippet` — Contoh ekstraksi fakta'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📑', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🔎', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAISearchPlannerStepSnippetPrimitive • Step Snippet');
            rich.addText('*Cuplikan Ekstraksi Fakta (Planner Snippet):*\n_"WhatsApp Baileys multi-device protocol uses Unified Response primitives to render modern card interfaces with native Android client performance."_');
            rich.addMetadata('Sumber: Ekstraksi Otomatis Node #2 (Verified Domain)');

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAISearchPlannerStepSnippetPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

