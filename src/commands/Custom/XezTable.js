'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezTable',
    aliases: [],
    description: 'Custom Typename Table UX Primitive untuk tabel data multi-kolom & perbandingan — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ TABLE COMPONENT* 」',
                '│',
                '│ *Section*   : `XezTable`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezTable`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen tabel dan matriks data kustom dari Xez Engine untuk',
                '│ menyajikan data terstruktur, komparasi spesifikasi, dan laporan metrik',
                '│ dengan full custom Typename di seluruh layer GraphQL.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezTable all` — Seluruh variasi tabel demonstrasi',
                '│ • `.XezTable comparison` — Tabel perbandingan arsitektur',
                '│ • `.XezTable matrix` — Matriks performa VPS & Bot',
                '│ • `.XezTable pricing` — Tabel paket fitur & tier status',
                '│ • `.XezTable <teks>` — Tabel ringkas dengan judul kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📊', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '📈', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);

            if (sub === 'all' || sub === 'comparison') {
                rich.addXezText('*Komparasi Arsitektur Protokol XezBot:*');
                rich.addXezTable([
                    ['Fitur / Indikator', 'Standar Meta AI', 'Xez Custom Engine'],
                    ['Typename Layer', 'Bawaan Meta AI', 'Full Custom Xez'],
                    ['Render Integrity', 'Biasa / Rentan', '100% Native Hash Collided'],
                    ['Auto Unduh / Bloom', 'Perlu Klik Unduh', 'Micro-Poke 150ms Instant'],
                    ['Anti-CRM Leak', 'Bocor ke Log CRM', 'Protected Stanza Payload']
                ]);
            } else if (sub === 'matrix') {
                rich.addXezText('*Matriks Status Layanan Sistem VPS:*');
                rich.addXezTable([
                    ['Layanan', 'Status', 'Alokasi RAM', 'Uptime'],
                    ['botwaxez (PM2 0)', 'ACTIVE', '164 MB', '99.9%'],
                    ['botwaxez-2 (PM2 1)', 'ACTIVE', '168 MB', '99.9%'],
                    ['lacak-tracker', 'RUNNING', '18 MB', '100%']
                ]);
            } else if (sub === 'pricing') {
                rich.addXezText('*Daftar Tier Layanan & Privilege:*');
                rich.addXezTable([
                    ['Tier', 'Kapasitas Request', 'Akses Fitur', 'Status'],
                    ['Standar', '100 / hari', 'Fitur Umum & Media', 'Tersedia'],
                    ['VIP', 'Unlimited', 'sBPR & Custom Typename', 'Aktif'],
                    ['Owner', 'Root Access', 'Direct Eval & IPC', 'Root']
                ]);
            } else {
                const title = args.join(' ').trim() || 'Ringkasan Konfigurasi';
                rich.addXezText(`*${title}:*`);
                rich.addXezTable([
                    ['Komponen', 'Nama Typename', 'Validasi Hash'],
                    ['Section', 'XezTable', 'Lolos Native'],
                    ['Layout', 'XezSingleLayout', 'Lolos Native'],
                    ['Primitive', 'XezTable', 'Lolos Native']
                ]);
            }

            await rich.send(from);
        } catch (err) {
            console.error('[XezTable] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezTable: ${err.message}` }).catch(() => {});
        }
    }
};
