'use strict';

/**
 * GenAIPostPrimitive.js — Typename Induk untuk Social Media Feed Post Card
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIPostPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

const SAMPLE_IMAGE = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';

module.exports = {
    name: 'GenAIPostPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIPostPrimitive (Official Meta AI Social Media Post Card)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI POST PRIMITIVE*',
                'Typename: `GenAIPostPrimitive`',
                'Command Induk: `.GenAIPostPrimitive`',
                '',
                'Deskripsi:',
                'Komponen kartu postingan media sosial feed terstruktur Meta AI WhatsApp dengan profil pembuat, tanggal publikasi, metrik interaksi suka/komentar, dan tautan asli.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIPostPrimitive all` — Kirim seluruh variasi kartu postingan',
                '• `.GenAIPostPrimitive thread` — Format utas percakapan / artikel sosial',
                '• `.GenAIPostPrimitive status` — Format status singkat dengan foto profil'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📰', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '💬', key: msg.key } }).catch(() => {});

            if (sub === 'all' || sub === 'thread') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIPostPrimitive • Social Post Card');
                rich.addText('*Sorotan Postingan Meta AI:*');
                rich.addPost({
                    author: 'Xez',
                    title: 'XezBot v4.7 Update Release',
                    content: 'Engine sBPR resmi dirilis dengan garansi 100% Anti-CRM dan isolasi kegagalan per-perangkat tanpa kebocoran data.',
                    likes: 15420,
                    comments: 842,
                    url: 'https://xezz.dev/post/sbpr-release',
                    image: SAMPLE_IMAGE
                });
                await rich.send(from, { quoted: msg });
            } else {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIPostPrimitive • Status Update');
                rich.addText('*Pembaruan Status Komunitas:*');
                rich.addPost({
                    author: 'Meta AI Architecture Team',
                    title: 'Unified Response System Update',
                    content: 'Dukungan protokol rich components untuk WhatsApp Web dan mobile client kini aktif sepenuhnya.',
                    likes: 8930,
                    comments: 312,
                    url: 'https://xezz.dev/post/meta-unified',
                    image: SAMPLE_IMAGE
                });
                await rich.send(from, { quoted: msg });
            }
        } catch (err) {
            console.error('[GenAIPostPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

