'use strict';

/**
 * GenATableUXPrimitive.js — Typename Induk untuk Native Table / Matrix UX
 * Direktori: src/commands/Original/
 * Strict Case: .GenATableUXPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenATableUXPrimitive',
    aliases: [],
    description: 'Typename Induk: GenATableUXPrimitive (Official Meta AI Multi-Column Table & Matrix)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENA TABLE UX PRIMITIVE*',
                'Typename: `GenATableUXPrimitive`',
                'Command Induk: `.GenATableUXPrimitive`',
                '',
                'Deskripsi:',
                'Komponen tabel dan matriks multi-kolom Meta AI WhatsApp untuk menyajikan data terstruktur, komparasi spesifikasi, matriks status, dan laporan metrik.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenATableUXPrimitive all` — Kirim seluruh variasi tabel data',
                '• `.GenATableUXPrimitive simple` — Contoh tabel 2 kolom ringkas',
                '• `.GenATableUXPrimitive matrix` — Contoh matriks benchmark performa',
                '• `.GenATableUXPrimitive comparison` — Contoh tabel perbandingan sPR vs sBPR',
                '• `.GenATableUXPrimitive pricing` — Contoh tabel paket fitur & status'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📊', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '📈', key: msg.key } }).catch(() => {});

            if (sub === 'all' || sub === 'comparison') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenATableUXPrimitive • Comparison Matrix');
                rich.addText('*Komparasi Arsitektur Protokol WhatsApp:*');
                rich.addTable({
                    headers: ['Fitur / Indikator', 'sPR (Lama)', 'sBPR (Baru)'],
                    rows: [
                        ['Payload skmsg', 'Teks Asli', 'DECOY (XezBOT)'],
                        ['Anti-CRM Leak', 'Bocor ke CRM', '100% Anti-CRM'],
                        ['Pengiriman Stanza', 'Streaming Parsial', 'Atomic Dispatch'],
                        ['Device Error Hand.', 'Drop / Null', 'Fallback Decoy'],
                        ['Proteksi Bot 2', 'Overhead Berat', 'Bypass Ringan']
                    ]
                });
                await rich.send(from, { quoted: msg });
            } else if (sub === 'matrix') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenATableUXPrimitive • Benchmark Matrix');
                rich.addText('*Matriks Benchmark Performa VPS:*');
                rich.addTable({
                    headers: ['Proses ID', 'Nama Bot', 'RAM RSS', 'Status Sesi'],
                    rows: [
                        ['PID 0', 'botwaxez', '160 MB', 'Online 24/7'],
                        ['PID 1', 'botwaxez-2', '164 MB', 'Online (Priv)'],
                        ['PID 2', 'lacak-tracker', '14 MB', 'Port 8080']
                    ]
                });
                await rich.send(from, { quoted: msg });
            } else if (sub === 'pricing') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenATableUXPrimitive • Plan Matrix');
                rich.addText('*Daftar Tier Layanan XezBot:*');
                rich.addTable({
                    headers: ['Paket', 'Limit Harian', 'Fitur Khusus', 'Status'],
                    rows: [
                        ['Standar', '100 Req/hari', 'AI & Downloader', 'Aktif'],
                        ['VIP', 'Unlimited', 'sBPR + Anti-CRM', 'Aktif'],
                        ['Owner', 'Root Access', 'Direct Eval & IPC', 'Root']
                    ]
                });
                await rich.send(from, { quoted: msg });
            } else {
                // Simple 2-column table
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenATableUXPrimitive • Simple Table');
                rich.addText('*Ringkasan Data Entitas:*');
                rich.addTable({
                    headers: ['Atribut', 'Nilai Konfigurasi'],
                    rows: [
                        ['Engine Typename', 'GenATableUXPrimitive'],
                        ['Protokol Rendering', 'Unified Response Layout'],
                        ['Status Eksekusi', 'Lolos Verifikasi']
                    ]
                });
                await rich.send(from, { quoted: msg });
            }
        } catch (err) {
            console.error('[GenATableUXPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

