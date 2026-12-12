const { jidNormalizedUser } = require('@whiskeysockets/baileys');

module.exports = {
    name: 'kickall',
    description: 'Keluarkan semua member dari grup (Khusus Owner/Superadmin)',
    async execute({ sock, from, msg, isGroup, isOwner, config }) {
        if (!isGroup) {
            await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Hanya untuk di dalam grup!_' });
            return;
        }

        try {
            const groupMetadata = await sock.groupMetadata(from);
            const participants = groupMetadata.participants;
            
            // === MENCOCOKKAN ID ===
            const botIds = new Set();
            const botJid = jidNormalizedUser(sock.user.id);
            botIds.add(botJid);
            botIds.add(botJid.split('@')[0].split(':')[0]);
            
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
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Bot harus menjadi admin grup terlebih dahulu!_' });
                return;
            }

            const senderIds = new Set();
            const rawSenderId = msg.key.participant || msg.key.remoteJid;
            const senderJid = jidNormalizedUser(rawSenderId);
            senderIds.add(senderJid);
            senderIds.add(senderJid.split('@')[0].split(':')[0]);
            
            const senderData = participants.find(p => matchesIds(p.id, senderIds));
            
            // Hanya owner bot atau superadmin grup (admin utama) yang boleh
            if (!isOwner && senderData?.admin !== 'superadmin') {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Maaf, command ini hanya untuk Owner Bot dan Admin Utama (Pembuat Grup)!_' });
                return;
            }

            // Kumpulkan ID yang akan di-kick
            const ownerNumbers = config?.ownerNumbers || [];
            const idsToKick = [];

            for (const p of participants) {
                const pId = p.id;
                const pJid = jidNormalizedUser(pId);
                const pNum = pJid.split('@')[0].split(':')[0];

                // Jangan kick bot
                if (matchesIds(pId, botIds)) continue;

                // Jangan kick owner bot
                if (ownerNumbers.includes(pNum)) continue;

                // Jangan kick superadmin
                if (p.admin === 'superadmin') continue;

                // Jangan kick pengirim pesan
                if (matchesIds(pId, senderIds)) continue;

                idsToKick.push(pId);
            }

            if (idsToKick.length === 0) {
                await sock.sendMessage(from, { text: '> ℹ️ _Tidak ada member yang bisa dikeluarkan._' });
                return;
            }

            await sock.sendMessage(from, { text: `> ​​⚠️ *P E R I N G A T A N   A N T I - B A N*\n> \u200B\u200B_Proses kickall sangat berisiko banned dari sistem keamanan WhatsApp jika dilakukan secara massal._\n> \u200B\u200B_Untuk menghindari pemblokiran akun, sistem akan mengeluarkan member secara sangat perlahan (1 per 1 dengan jeda waktu acak)._\n> \u200B\u200Bㅤ\n> \u200B\u200B⏳ *Mulai mengeluarkan ${idsToKick.length} member...*\n> \u200B\u200B_Proses ini mungkin memakan waktu agak lama._` });

            // Eksekusi secara bertahap super lambat (Anti-Ban Jitter)
            let successCount = 0;
            for (let i = 0; i < idsToKick.length; i++) {
                try {
                    await sock.groupParticipantsUpdate(from, [idsToKick[i]], "remove");
                    successCount++;
                    
                    // Jeda acak antara 2 hingga 5 detik per kick untuk meniru manusia
                    const delayMs = Math.floor(Math.random() * 3000) + 2000;
                    await new Promise(r => setTimeout(r, delayMs));
                } catch (e) {
                    console.error('Single kick error:', e);
                    // Tambahan delay jika terjadi error (mungkin rate limit)
                    await new Promise(r => setTimeout(r, 5000));
                }
            }
            
            await sock.sendMessage(from, { text: `> ​​✅ *B E R H A S I L !*\n> \u200B\u200B_Telah mengeluarkan ${successCount} member dari grup dengan aman._` });

        } catch (err) {
            console.error('KickAll error:', err);
            await sock.sendMessage(from, { text: '❌ Gagal meng-kick member. Error: ' + err.message });
        }
    }
};

