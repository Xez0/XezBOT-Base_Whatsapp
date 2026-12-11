'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezMap',
    aliases: [],
    description: 'Custom Typename Map Primitive untuk kartu navigasi peta & koordinat lokasi — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ MAP COMPONENT* 」',
                '│',
                '│ *Section*   : `XezMap`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezMap`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen kartu lokasi dan titik navigasi peta koordinat native Meta AI',
                '│ dengan judul lokasi, subtitle alamat, dan link peta interaktif.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezMap all` — Demonstrasi titik lokasi server',
                '│ • `.XezMap jakarta` — Titik koordinat pusat Jakarta',
                '│ • `.XezMap <Nama Lokasi>` — Peta lokasi dengan nama kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📍', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🗺️', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);

            if (sub === 'jakarta' || sub === 'all') {
                rich.addXezMap({
                    title: 'Monumen Nasional (Monas)',
                    subtitle: 'Jakarta Pusat, DKI Jakarta, Indonesia',
                    lat: -6.1754,
                    lng: 106.8272,
                    url: 'https://maps.google.com/?q=-6.1754,106.8272'
                });
            } else {
                const title = args.join(' ').trim();
                rich.addXezMap({
                    title: title,
                    subtitle: 'Titik Koordinat Lokasi',
                    lat: -6.2088,
                    lng: 106.8456,
                    url: 'https://maps.google.com/?q=-6.2088,106.8456'
                });
            }

            await rich.send(from);
        } catch (err) {
            console.error('[XezMap] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezMap: ${err.message}` }).catch(() => {});
        }
    }
};
