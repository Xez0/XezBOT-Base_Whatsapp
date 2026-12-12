'use strict';

const { sendGroupPersonalizedTag } = require('../../lib/sPR_Full');

const executeSprTagXez = async ({ sock, from, msg, isGroup, args = [] }) => {
    if (!isGroup) {
        return await sock.sendMessage(from, { text: '❌ Perintah ini hanya bisa digunakan di dalam grup!' }, { quoted: msg });
    }

    try {
        const targetGroupXez = from;
        const customTextXez = args.join(' ').trim();

        await sock.sendMessage(targetGroupXez, { text: '⏳ _Menjalankan sPR_Full.sendGroupPersonalizedTag..._' }, { quoted: msg });

        // Eksekusi pengiriman tag personalisasi unik
        await sendGroupPersonalizedTag(sock, targetGroupXez, customTextXez);

    } catch (errXez) {
        console.error('[TES-SPR ERROR]', errXez);
        await sock.sendMessage(from, { text: `❌ Gagal memproses tes-spr: ${errXez.message}` });
    }
};

module.exports = {
    name: 'tes-spr',
    aliases: ['tesspr', 'sprtag'],
    description: 'Test Eksekusi sPR_Full (Avatar Profil & Tag Personalisasi Unik per-anggota)',
    execute: executeSprTagXez
};

