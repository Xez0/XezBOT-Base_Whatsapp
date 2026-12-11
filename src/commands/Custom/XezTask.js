'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezTask',
    aliases: [],
    description: 'Custom Typename Task Primitive untuk checklist status & manajemen tugas — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ TASK COMPONENT* 」',
                '│',
                '│ *Section*   : `XezTask`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezTask`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen daftar tugas interaktif (Task Checklist) native Meta AI',
                '│ dengan indikator status PENDING, IN_PROGRESS, dan COMPLETED.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezTask all` — Daftar checklist proyek lengkap',
                '│ • `.XezTask <judul task>` — Buat task baru (Status: Selesai)',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📋', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);

            if (sub === 'all') {
                rich.addXezText('*Daftar Checklist Implementasi Fitur Custom Xez:*');
                rich.addXezTask('Pencarian Hash Collision 29 Typenames', { status: 'COMPLETED' });
                rich.addXezTask('Integrasi Micro-Poke 150ms Auto-Unduh', { status: 'COMPLETED' });
                rich.addXezTask('Pembuatan 24 Modul Custom di /Custom', { status: 'COMPLETED' });
                rich.addXezTask('Deployment & Pengujian Live di Grup Target', { status: 'IN_PROGRESS' });
            } else {
                const title = args.join(' ').trim();
                rich.addXezText('*Checklist Status Tugas:*');
                rich.addXezTask(title, { status: 'COMPLETED' });
            }

            await rich.send(from);
        } catch (err) {
            console.error('[XezTask] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezTask: ${err.message}` }).catch(() => {});
        }
    }
};
