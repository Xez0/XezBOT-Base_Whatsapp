'use strict';

/**
 * GenAILocationPermissionPrimitive.js — Typename Induk untuk Izin Lokasi Perangkat
 * Direktori: src/commands/Original/
 * Strict Case: .GenAILocationPermissionPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAILocationPermissionPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAILocationPermissionPrimitive (Official Meta AI Location Permission Prompt)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI LOCATION PERMISSION PRIMITIVE*',
                'Typename: `GenAILocationPermissionPrimitive`',
                'Command Induk: `.GenAILocationPermissionPrimitive`',
                '',
                'Deskripsi:',
                'Komponen dialog resmi Meta AI untuk meminta izin akses lokasi geografis pengguna demi memberikan rekomendasi tempat atau cuaca terdekat.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAILocationPermissionPrimitive all` — Kirim dialog izin lokasi',
                '• `.GenAILocationPermissionPrimitive prompt` — Prompt otorisasi koordinat GPS'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📍', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🛰️', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('GenAILocationPermissionPrimitive • Location Permission');
            rich.addText('*Permintaan Akses Lokasi Meta AI:*\nUntuk memberikan informasi rute dan tempat terdekat, Meta AI memerlukan izin akses lokasi perangkat Anda.');
            rich.addDivider();
            rich.addTip('Lokasi Anda hanya digunakan untuk memproses permintaan saat ini sesuai Kebijakan Privasi Meta.');
            rich.addSuggest(['Izinkan Akses Lokasi', 'Gunakan Lokasi Manual', 'Tolak']);

            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAILocationPermissionPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

