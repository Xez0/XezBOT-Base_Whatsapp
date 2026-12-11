'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezProductCard',
    aliases: [],
    description: 'Custom Typename Product Item Card Primitive untuk katalog e-commerce & toko — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ PRODUCT CARD COMPONENT* 」',
                '│',
                '│ *Section*   : `XezProductCard`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezProductCard`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen kartu katalog produk e-commerce resmi Meta AI WhatsApp',
                '│ dengan judul barang, harga mata uang, gambar produk, dan tombol tautan toko.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezProductCard all` — Seluruh variasi katalog produk',
                '│ • `.XezProductCard vip` — Produk Membership VIP XezBot',
                '│ • `.XezProductCard artbook` — Produk Merchandise Koleksi Eksklusif',
                '│ • `.XezProductCard <Nama> | <Harga> | <Brand>` — Produk kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🛍️', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🏷️', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);

            if (sub === 'vip') {
                rich.addXezProductCard({
                    id: 'PRD-XEZ-VIP',
                    title: 'XezBot VIP Membership (1 Bulan)',
                    brand: 'Xez Official',
                    price: 'Rp 50.000',
                    salePrice: 'Rp 35.000',
                    url: 'https://xezz.dev/store/vip'
                });
            } else if (sub === 'artbook' || sub === 'all') {
                rich.addXezProductCard({
                    id: 'PRD-COLUMBINA-ART',
                    title: 'Columbina Collector Exclusive Artbook',
                    brand: 'Xez Archive',
                    price: 'Rp 250.000',
                    salePrice: 'Rp 199.000',
                    url: 'https://xezz.dev/store/artbook'
                });
            } else if (args.join(' ').includes('|')) {
                const [title, price, brand] = args.join(' ').split('|').map(s => s.trim());
                rich.addXezProductCard({
                    title: title || 'Produk Xez',
                    price: price || 'Rp 100.000',
                    brand: brand || 'Xez Store',
                    url: 'https://xezz.dev/store'
                });
            } else {
                rich.addXezProductCard({
                    title: args.join(' ').trim() || 'XezBot Premium License',
                    price: 'Rp 75.000',
                    brand: 'Xez Ecosystem',
                    url: 'https://xezz.dev'
                });
            }

            await rich.send(from);
        } catch (err) {
            console.error('[XezProductCard] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezProductCard: ${err.message}` }).catch(() => {});
        }
    }
};
