module.exports = {
    name: 'add',
    description: 'Menambahkan nomor ke dalam grup (Admin Only)',
    async execute({ sock, from, args, msg, usedPrefix, isGroup }) {
        if (!isGroup) {
            await sock.sendMessage(from, { text: '> ❌ *Command ini hanya bisa digunakan di dalam grup!*' }, { quoted: msg });
            return;
        }

        try {
            const { jidNormalizedUser } = require('@whiskeysockets/baileys');
            const groupMetadata = await sock.groupMetadata(from);
            const participants = groupMetadata.participants;

            // Kumpulkan semua kemungkinan ID bot
            const botIds = new Set();
            const botJid = jidNormalizedUser(sock.user.id);
            botIds.add(botJid);
            botIds.add(botJid.split('@')[0].split(':')[0]); // nomor saja
            
            if (sock.user.lid) {
                const lidNorm = jidNormalizedUser(sock.user.lid);
                botIds.add(lidNorm);
                botIds.add(lidNorm.split('@')[0].split(':')[0]);
            }
            
            const matchesIds = (participantId, idSet) => {
                const norm = jidNormalizedUser(participantId);
                const num = norm.split('@')[0].split(':')[0];
                return idSet.has(norm) || idSet.has(num);
            };

            const botData = participants.find(p => matchesIds(p.id, botIds));
            if (!botData?.admin) {
                await sock.sendMessage(from, { text: '> ❌ *Jadikan bot sebagai Admin terlebih dahulu agar bisa menambahkan member!*' }, { quoted: msg });
                return;
            }

            const senderIds = new Set();
            const rawSenderId = msg.key.participant || msg.key.remoteJid;
            const senderJid = jidNormalizedUser(rawSenderId);
            senderIds.add(senderJid);
            senderIds.add(senderJid.split('@')[0].split(':')[0]);
            
            const senderData = participants.find(p => matchesIds(p.id, senderIds));
            if (!senderData?.admin) {
                await sock.sendMessage(from, { text: '> ❌ *Maaf, hanya Admin grup yang bisa menggunakan command ini!*' }, { quoted: msg });
                return;
            }
        } catch (err) {
            console.error('[ADD] Error checking admin status:', err);
            await sock.sendMessage(from, { text: '> ❌ *Gagal mengecek status Admin.*' }, { quoted: msg });
            return;
        }

        // Ambil nomor dari args, text, atau reply
        let users = [];
        if (msg.message?.extendedTextMessage?.contextInfo?.participant) {
            // Jika mereply pesan seseorang
            users.push(msg.message.extendedTextMessage.contextInfo.participant);
        } else if (args.length > 0) {
            // Jika menulis nomor langsung
            let number = args.join('').replace(/[^0-9]/g, ''); // Hapus semua karakter selain angka
            if (number.startsWith('0')) {
                number = '62' + number.slice(1);
            }
            if (number) {
                users.push(number + '@s.whatsapp.net');
            }
        }

        if (users.length === 0) {
            await sock.sendMessage(from, { text: `> ​​❌ *Format salah!*\n> \u200B\u200B_Contoh:_ \`${usedPrefix}add 6281234567890\` atau reply pesan orangnya.` }, { quoted: msg });
            return;
        }

        try {
            await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } });

            const response = await sock.groupParticipantsUpdate(from, users, "add");

            // WhatsApp mengembalikan status untuk setiap nomor
            let resultText = '> ✅ *M E M B E R   D I T A M B A H K A N*\n> \u200B\u200Bㅤ\n';
            for (let i = 0; i < response.length; i++) {
                let participant = response[i];
                let status = participant.status;
                // Gunakan nomor asli yang di-request, bukan LID acak dari WhatsApp
                let originalJid = users[i] || participant.jid;
                let numStr = originalJid.split('@')[0];
                
                if (status === '200') {
                    resultText += `> ​​🟢 Sukses menambahkan @${numStr}\n`;
                } else if (status === '403') {
                    resultText += `> ​​🔴 Gagal menambahkan @${numStr} (Nomor ini membatasi privasi grup)\n`;
                } else if (status === '408') {
                    resultText += `> ​​🔴 Gagal (nomor ini baru saja keluar dari grup)\n`;
                } else if (status === '409') {
                    resultText += `> ​​🔵 @${numStr} sudah ada di dalam grup\n`;
                } else {
                    resultText += `> ​​❌ Gagal menambahkan @${numStr} (Status: ${status})\n`;
                }
            }

            await sock.sendMessage(from, { text: resultText, mentions: users }, { quoted: msg });
            await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });

        } catch (error) {
            console.error('[ADD] Error:', error);
            await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            await sock.sendMessage(from, { text: `> ​​❌ *E R R O R*\n> \u200B\u200Bㅤ\n> \u200B\u200B_Gagal memproses penambahan: ${error.message}_` }, { quoted: msg });
        }
    }
};

