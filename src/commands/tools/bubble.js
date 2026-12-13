const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'bubble',
    aliases: ['pills', 'suggest'],
    description: 'Mengirim pesan bubble / suggestion pills Meta AI (gunakan | untuk pisah bubble)',
    async execute({ sock, from, msg, args }) {
        try {
            // Ambil argumen teks murni (tanpa nama command dan tanpa prefix)
            const rawArgs = (args || []).join(' ').trim();

            // Pisahkan dengan '|'. Jika kosong, default 'XezBOT'
            let pills = rawArgs
                ? rawArgs.split('|').map(s => s.trim()).filter(Boolean)
                : ['XezBOT'];

            if (pills.length === 0) {
                pills = ['XezBOT'];
            }

            // Gunakan MessageBuilder V4.7 (AIRich) langsung
            const rich = new AIRich(sock, { dynamic: false });
            rich.addSuggest(pills);

            // MessageBuilder V4.7 send() menangani:
            // 1. Initial relay
            // 2. bypassDownload: true langsung mengirim sendEdit auto-unduh secara instan
            // 3. Tanpa quoted (karena opsi quoted tidak diisi)
            await rich.send(from, {
                bypassDownload: true,
                forwarded: true
            });

        } catch (err) {
            console.error('[BUBBLE] Error sending bubble:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim bubble: ${err.message}` }).catch(() => {});
        }
    }
};

