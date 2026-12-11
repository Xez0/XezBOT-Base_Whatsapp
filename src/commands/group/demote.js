const { jidNormalizedUser } = require('@whiskeysockets/baileys');

module.exports = {
    name: 'demote',
    description: 'Berhentikan member dari admin grup',
    async execute({ sock, from, msg, isGroup, args, config }) {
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
            if (!senderData?.admin) {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Maaf, command ini hanya untuk Admin Grup!_' });
                return;
            }

            let target = '';
            const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
            if (mentioned.length > 0) {
                target = mentioned[0];
            } else if (msg.message?.extendedTextMessage?.contextInfo?.participant) {
                target = msg.message.extendedTextMessage.contextInfo.participant;
            }

            if (!target) {
                await sock.sendMessage(from, { text: '> ❌ *F O R M A T   S A L A H !*\n> \u200B\u200B_Tag admin atau reply pesan admin yang ingin diberhentikan._' });
                return;
            }

            const targetIds = new Set();
            const targetJid = jidNormalizedUser(target);
            targetIds.add(targetJid);
            targetIds.add(targetJid.split('@')[0].split(':')[0]);

            // Jangan demote bot sendiri
            if ([...botIds].some(id => targetIds.has(id))) {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Bot tidak bisa men-demote dirinya sendiri._' });
                return;
            }

            // Jangan demote owner bot
            const ownerNumbers = config?.ownerNumbers || [];
            const targetNumber = targetJid.split('@')[0].split(':')[0];
            if (ownerNumbers.includes(targetNumber)) {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Tidak bisa memberhentikan Owner Bot!_' });
                return;
            }

            const targetData = participants.find(p => matchesIds(p.id, targetIds));
            if (!targetData?.admin) {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Member tersebut bukan admin grup._' });
                return;
            }

            // Jangan demote superadmin (pembuat grup)
            if (targetData?.admin === 'superadmin') {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Tidak bisa memberhentikan pembuat grup (superadmin)._' });
                return;
            }

            const fullTargetId = targetData?.id || target;
            await sock.groupParticipantsUpdate(from, [fullTargetId], "demote");
            
            const displayNumber = targetJid.split('@')[0].split(':')[0];
            await sock.sendMessage(from, { 
                text: `> ​​✅ *B E R H A S I L !*\n> \u200B\u200B_@${displayNumber} telah diberhentikan dari Admin Grup._`, 
                mentions: [fullTargetId] 
            });

        } catch (err) {
            console.error('Demote error:', err);
            await sock.sendMessage(from, { text: '❌ Gagal memberhentikan admin. Error: ' + err.message });
        }
    }
};

