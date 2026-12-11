const { jidNormalizedUser } = require('@whiskeysockets/baileys');

module.exports = {
    name: 'kick',
    description: 'Keluarkan member dari grup',
    async execute({ sock, from, msg, isGroup, args, config }) {
        if (!isGroup) {
            await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Hanya untuk di dalam grup!_' });
            return;
        }

        try {
            const groupMetadata = await sock.groupMetadata(from);
            const participants = groupMetadata.participants;
            
            // === MENCOCOKKAN ID ===
            // WhatsApp sekarang menggunakan LID (Local Identifier) di grup
            const botIds = new Set();
            const botJid = jidNormalizedUser(sock.user.id);
            botIds.add(botJid);
            botIds.add(botJid.split('@')[0].split(':')[0]);
            
            if (sock.user.lid) {
                const lidNorm = jidNormalizedUser(sock.user.lid);
                botIds.add(lidNorm);
                botIds.add(lidNorm.split('@')[0].split(':')[0]);
            }
            
            // Helper: cek apakah participant ID cocok dengan kumpulan ID
            const matchesIds = (participantId, idSet) => {
                const norm = jidNormalizedUser(participantId);
                const num = norm.split('@')[0].split(':')[0];
                return idSet.has(norm) || idSet.has(num);
            };
            
            // Cek bot admin
            const botData = participants.find(p => matchesIds(p.id, botIds));
            
            if (!botData?.admin) {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Bot harus menjadi admin grup terlebih dahulu!_' });
                return;
            }

            // Kumpulkan semua kemungkinan ID sender
            const senderIds = new Set();
            const rawSenderId = msg.key.participant || msg.key.remoteJid;
            const senderJid = jidNormalizedUser(rawSenderId);
            senderIds.add(senderJid);
            senderIds.add(senderJid.split('@')[0].split(':')[0]);
            
            const senderData = participants.find(p => matchesIds(p.id, senderIds));
            
            if (!senderData?.admin) {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Maaf, command ini hanya untuk Admin Grup!_' });
                return;
            }

            // Get target: dari mention ATAU dari reply
            let target = '';
            const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
            if (mentioned.length > 0) {
                target = mentioned[0];
            } else if (msg.message?.extendedTextMessage?.contextInfo?.participant) {
                target = msg.message.extendedTextMessage.contextInfo.participant;
            }

            if (!target) {
                await sock.sendMessage(from, { text: '> ❌ *F O R M A T   S A L A H !*\n> \u200B\u200B_Tag member atau reply pesan member yang ingin dikick._' });
                return;
            }

            const targetIds = new Set();
            const targetJid = jidNormalizedUser(target);
            targetIds.add(targetJid);
            targetIds.add(targetJid.split('@')[0].split(':')[0]);

            // Jangan kick bot sendiri
            if ([...botIds].some(id => targetIds.has(id))) {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Bot tidak bisa meng-kick dirinya sendiri._' });
                return;
            }

            // Jangan kick owner bot
            const ownerNumbers = config?.ownerNumbers || [];
            const targetNumber = targetJid.split('@')[0].split(':')[0];
            if (ownerNumbers.includes(targetNumber)) {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Tidak bisa mengeluarkan Owner Bot!_' });
                return;
            }

            // Cari target di participant list
            const targetData = participants.find(p => matchesIds(p.id, targetIds));
            
            // Jangan kick superadmin (pembuat grup)
            if (targetData?.admin === 'superadmin') {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Tidak bisa mengeluarkan pembuat grup (superadmin)._' });
                return;
            }

            // Gunakan ID asli dari participant list
            const fullTargetId = targetData?.id || target;

            await sock.groupParticipantsUpdate(from, [fullTargetId], "remove");
            
            const displayNumber = targetJid.split('@')[0].split(':')[0];
            await sock.sendMessage(from, { 
                text: `> ​​✅ *B E R H A S I L !*\n> \u200B\u200B_@${displayNumber} telah dikeluarkan._`, 
                mentions: [fullTargetId] 
            });

        } catch (err) {
            console.error('Kick error:', err);
            await sock.sendMessage(from, { text: '❌ Gagal meng-kick member. Error: ' + err.message });
        }
    }
};


