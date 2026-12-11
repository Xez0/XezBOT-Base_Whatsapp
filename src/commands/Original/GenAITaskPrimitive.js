'use strict';

/**
 * GenAITaskPrimitive.js — Typename Induk untuk Checklist & Task Status Steps
 * Direktori: src/commands/Original/
 * Strict Case: .GenAITaskPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAITaskPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAITaskPrimitive (Official Meta AI Multi-Step Task & Checklist)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI TASK PRIMITIVE*',
                'Typename: `GenAITaskPrimitive`',
                'Command Induk: `.GenAITaskPrimitive`',
                '',
                'Deskripsi:',
                'Komponen checklist dan alur tugas bertahap (multi-step workflow) resmi Meta AI dengan indikator status otomatis (COMPLETED, IN_PROGRESS, PENDING).',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAITaskPrimitive all` — Kirim seluruh variasi alur tugas',
                '• `.GenAITaskPrimitive checklist` — Contoh checklist rencana eksekusi',
                '• `.GenAITaskPrimitive workflow` — Contoh alur tahapan pengembangan bot'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📋', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});

            if (sub === 'all' || sub === 'workflow') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAITaskPrimitive • Deployment Workflow');
                rich.addText('*Tahapan Deployment & Hardening Engine XezBot:*');
                rich.addTask([
                    { title: 'Reverse Engineering DEX WhatsApp Smali & Proto', status: 'COMPLETED' },
                    { title: 'Implementasi 100% Anti-CRM Decoy pada skmsg', status: 'COMPLETED' },
                    { title: 'In-Memory Atomic Pre-Validation & Fallback Decoy', status: 'COMPLETED' },
                    { title: 'Pemisahan Folder Original untuk Typename Induk', status: 'IN_PROGRESS' },
                    { title: 'Penyusunan Arsip Read-Only README.md', status: 'PENDING' }
                ]);
                await rich.send(from, { quoted: msg });
            } else {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAITaskPrimitive • Task Checklist');
                rich.addText('*Checklist Verifikasi Fitur:*');
                rich.addTask([
                    { title: 'Uji Coba Strict Case-Sensitive Matching', status: 'COMPLETED' },
                    { title: 'Uji Coba Parameterless Menu Informasi', status: 'IN_PROGRESS' },
                    { title: 'Validasi Live Deployment ke VPS', status: 'PENDING' }
                ]);
                await rich.send(from, { quoted: msg });
            }
        } catch (err) {
            console.error('[GenAITaskPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

