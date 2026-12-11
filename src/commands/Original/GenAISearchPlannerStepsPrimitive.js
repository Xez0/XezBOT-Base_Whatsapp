'use strict';

/**
 * GenAISearchPlannerStepsPrimitive.js — Typename Induk untuk Langkah Perencanaan Pencarian Multi-Tahap
 * Direktori: src/commands/Original/
 * Strict Case: .GenAISearchPlannerStepsPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAISearchPlannerStepsPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAISearchPlannerStepsPrimitive (Official Meta AI Multi-Step Search Planner)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI SEARCH PLANNER STEPS PRIMITIVE*',
                'Typename: `GenAISearchPlannerStepsPrimitive`',
                'Command Induk: `.GenAISearchPlannerStepsPrimitive`',
                '',
                'Deskripsi:',
                'Komponen orkestrasi perayapan multi-sumber resmi Meta AI yang memetakan strategi pencarian informasi ke dalam tahapan query bertingkat.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAISearchPlannerStepsPrimitive all` — Kirim alur kerja planner pencarian lengkap',
                '• `.GenAISearchPlannerStepsPrimitive plan` — Rencana strategi pencarian'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🗺️', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🧭', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAISearchPlannerStepsPrimitive • Search Planner');
            rich.addText('*Strategi Perayapan Informasi (Search Planner Steps):*');

            rich.addTask({ title: 'Tahap 1: Query Keyword DEX APK Meta Platforms', status: 'COMPLETED' });
            rich.addTask({ title: 'Tahap 2: Cross-Check GraphQL Bundle Typenames', status: 'COMPLETED' });
            rich.addTask({ title: 'Tahap 3: Sintesis Hasil Validasi Antarmuka Native', status: 'IN_PROGRESS' });

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAISearchPlannerStepsPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

