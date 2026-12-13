/**
 * .vot (View Once Text)
 * 
 * Mengirim pesan teks sekali lihat (1x View Once).
 * Begitu dibuka oleh penerima, pesan akan langsung hangus/terhapus permanen.
 * 
 * Penggunaan:
 *   .vot          → Menampilkan menu panduan & penjelasan lengkap
 *   .vot <teks>   → Mengirim teks dalam mode View Once
 */

'use strict';

module.exports = {
    name: 'vot',
    aliases: ['votext', 'viewoncetext'],
    description: 'Mengirim pesan teks sekali lihat (View Once Text)',
    ownerOnly: false,

    async execute({ sock, from, msg, text, args, usedPrefix }) {
        const prefix = typeof usedPrefix === 'string' && usedPrefix ? usedPrefix : '.';

        // Ambil isi teks setelah command
        const rawTokens = (text || '').trim().split(/\s+/);
        const cmdName = rawTokens.shift();
        const contentText = rawTokens.join(' ').trim();

        // Cek apakah hanya mengetik command atau meminta bantuan
        const isHelp = !contentText || ['-h', '--help', 'help', '-?', '?'].includes(contentText.toLowerCase());

        if (isHelp) {
            const divider = '─────────────────────';
            const menuText = [
                `╭${divider}`,
                `│ 🔒 *VIEW ONCE TEXT (VOT)*`,
                `├${divider}`,
                `│ *Perintah* : \`${prefix}vot <teks>\``,
                `│ *Fungsi*   : Pesan teks 1x lihat`,
                `│ *Alias*    : \`${prefix}votext\`, \`${prefix}viewoncetext\``,
                `├${divider}`,
                `│ 📖 *PANDUAN PENGGUNAAN*`,
                `│`,
                `│ Mengirim pesan teks rahasia sekali lihat.`,
                `│ Pesan akan langsung hangus & terhapus`,
                `│ otomatis setelah dibuka 1 kali oleh`,
                `│ penerima pesan di WhatsApp.`,
                `│`,
                `│ 📌 *Contoh Penggunaan:*`,
                `│ • \`${prefix}vot Password wifi: rahasia123\``,
                `│ • \`${prefix}vot PIN ATM: 987654\``,
                `│ • \`${prefix}vot Jangan disebar ke siapa-siapa ya!\``,
                `│`,
                `│ 💡 _Sangat cocok untuk menjaga privasi_`,
                `│ _informasi penting, password, atau rahasia._`,
                `╰${divider}`
            ].join('\n');

            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            // Deteksi mention nomor telepon @628xxx dalam teks jika ada
            const mentionedJid = [];
            const phoneMatches = contentText.match(/@(\d{9,16})/g);
            if (phoneMatches) {
                for (const pm of phoneMatches) {
                    const jid = pm.replace('@', '') + '@s.whatsapp.net';
                    if (!mentionedJid.includes(jid)) {
                        mentionedJid.push(jid);
                    }
                }
            }

            // Konstruksi payload View Once Text sesuai WhatsApp Protobuf
            const viewOncePayload = {
                viewOnceMessage: {
                    message: {
                        extendedTextMessage: {
                            text: contentText,
                            viewOnce: true,
                            ...(mentionedJid.length > 0 ? {
                                contextInfo: {
                                    mentionedJid
                                }
                            } : {})
                        }
                    }
                }
            };

            // Kirim pesan View Once via relayMessage untuk memastikan wrapper tidak dipangkas
            await sock.relayMessage(from, viewOncePayload, { quoted: msg });

        } catch (err) {
            console.error('[VOT ERROR]', err);
            await sock.sendMessage(from, { 
                text: `❌ *Gagal mengirim pesan View Once:*\n\`\`\`${err.message || err}\`\`\`` 
            }, { quoted: msg });
        }
    }
};

