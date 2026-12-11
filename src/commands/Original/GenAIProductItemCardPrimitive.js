'use strict';

/**
 * GenAIProductItemCardPrimitive.js — Typename Induk untuk E-Commerce Product Card
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIProductItemCardPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

const SAMPLE_IMAGE = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';

module.exports = {
    name: 'GenAIProductItemCardPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIProductItemCardPrimitive (Official Meta AI E-Commerce Product Card)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI PRODUCT ITEM CARD PRIMITIVE*',
                'Typename: `GenAIProductItemCardPrimitive`',
                'Command Induk: `.GenAIProductItemCardPrimitive`',
                '',
                'Deskripsi:',
                'Komponen kartu katalog produk e-commerce Meta AI WhatsApp dengan judul barang, harga mata uang, gambar produk, dan tombol tautan toko langsung.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIProductItemCardPrimitive all` — Kirim seluruh variasi kartu produk',
                '• `.GenAIProductItemCardPrimitive product` — Contoh kartu produk standar',
                '• `.GenAIProductItemCardPrimitive discount` — Contoh kartu produk dengan penawaran khusus'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🛍️', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🏷️', key: msg.key } }).catch(() => {});

            if (sub === 'all' || sub === 'discount') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIProductItemCardPrimitive • Special Offer');
                rich.addText('*Katalog Produk Pilihan Meta Store:*');
                rich.addProduct({
                    title: 'Columbina Exclusive Collector Artbook',
                    price: 'Rp 250.000',
                    originalPrice: 'Rp 350.000',
                    currency: 'IDR',
                    rating: '5.0',
                    reviews: '1,240',
                    image: SAMPLE_IMAGE,
                    url: 'https://xezz.dev/store/columbina-artbook'
                });
                await rich.send(from, { quoted: msg });
            } else {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIProductItemCardPrimitive • Standard Product');
                rich.addText('*Detail Produk Katalog:*');
                rich.addProduct({
                    title: 'XezBot VIP Membership (1 Bulan)',
                    price: 'Rp 50.000',
                    currency: 'IDR',
                    rating: '4.9',
                    reviews: '580',
                    image: SAMPLE_IMAGE,
                    url: 'https://xezz.dev/store/vip'
                });
                await rich.send(from, { quoted: msg });
            }
        } catch (err) {
            console.error('[GenAIProductItemCardPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

