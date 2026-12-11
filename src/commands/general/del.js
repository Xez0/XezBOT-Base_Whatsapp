function getContextInfo(msg) {
    if (!msg || !msg.message) return null;
    let m = msg.message;
    while (m) {
        if (m.ephemeralMessage?.message) m = m.ephemeralMessage.message;
        else if (m.viewOnceMessage?.message) m = m.viewOnceMessage.message;
        else if (m.viewOnceMessageV2?.message) m = m.viewOnceMessageV2.message;
        else if (m.documentWithCaptionMessage?.message) m = m.documentWithCaptionMessage.message;
        else if (m.groupStatusMessageV2?.message) m = m.groupStatusMessageV2.message;
        else if (m.botForwardedMessage?.message) m = m.botForwardedMessage.message;
        else break;
    }
    return (
        m.extendedTextMessage?.contextInfo ||
        m.imageMessage?.contextInfo ||
        m.videoMessage?.contextInfo ||
        m.audioMessage?.contextInfo ||
        m.documentMessage?.contextInfo ||
        m.stickerMessage?.contextInfo ||
        m.interactiveResponseMessage?.contextInfo ||
        m.buttonsResponseMessage?.contextInfo ||
        m.listResponseMessage?.contextInfo ||
        m.templateButtonReplyMessage?.contextInfo ||
        m.conversationContextInfo?.contextInfo ||
        m.contextInfo ||
        null
    );
}

module.exports = {
    name: 'del',
    aliases: ['delete', 'd'],
    description: 'Hapus pesan bot atau pesan yang di-reply untuk semua orang',
    async execute({ sock, from, msg, isGroup }) {
        try {
            const quotedMsg = getContextInfo(msg);

            if (!quotedMsg?.stanzaId) {
                await sock.sendMessage(from, { text: '> ❌ *F O R M A T   S A L A H !*\n> \u200B\u200B_Reply pesan yang ingin dihapus._' }, { quoted: msg });
                return;
            }

            // Deteksi apakah pesan yang di-reply itu dari bot sendiri (mendukung PN dan LID)
            const toNum = (jid) => (jid || '').split(':')[0].split('@')[0];
            const botNumbers = [toNum(sock.user?.id), toNum(sock.user?.lid)].filter(Boolean);
            const participantNumber = toNum(quotedMsg.participant);
            const cachedTarget = global.messageCache?.get(quotedMsg.stanzaId);
            const isFromBot = Boolean(
                (participantNumber && botNumbers.includes(participantNumber)) ||
                (global.botSentMsgIds && global.botSentMsgIds.has(quotedMsg.stanzaId)) ||
                cachedTarget?.key?.fromMe === true ||
                (!isGroup && !quotedMsg.participant)
            );

            // Coba hapus status terkait jika yang di-delete adalah konfirmasi pengiriman status
            try {
                if (global.statusConfirmations) {
                    const statusData = global.statusConfirmations.get(quotedMsg.stanzaId);
                    if (statusData) {
                        console.log(`[DEL] Quoted message is a status confirmation. Deleting status ID ${statusData.statusMessageId} in ${statusData.targetJid}`);
                        const statusDeleteKey = {
                            remoteJid: statusData.targetJid,
                            id: statusData.statusMessageId,
                            fromMe: true
                        };
                        await sock.sendMessage(statusData.targetJid, { delete: statusDeleteKey });
                        global.statusConfirmations.delete(quotedMsg.stanzaId);
                        if (global.allSentStatuses) {
                            global.allSentStatuses = global.allSentStatuses.filter(s => s.confirmationMessageId !== quotedMsg.stanzaId);
                        }
                        if (global.lastSentStatusesByGroup) {
                            for (const [grp, data] of global.lastSentStatusesByGroup.entries()) {
                                if (data.confirmationMessageId === quotedMsg.stanzaId) {
                                    global.lastSentStatusesByGroup.delete(grp);
                                }
                            }
                        }
                    }
                }
            } catch (statusDelErr) {
                console.error('[DEL] Failed to delete linked status:', statusDelErr);
            }

            if (isFromBot) {
                // Hapus pesan milik bot sendiri untuk semua orang (Sender Revoke edit="7" -> tanpa participant)
                const selfTargetKey = {
                    remoteJid: from,
                    id: quotedMsg.stanzaId,
                    fromMe: true
                };
                await sock.sendMessage(from, { delete: selfTargetKey });
                return;
            }

            // Hapus pesan member lain / pesan pengirim sendiri untuk semua orang (Admin Revoke edit="8" jika di grup)
            const rawParticipant = quotedMsg.participant || cachedTarget?.key?.participant || undefined;
            const cleanParticipant = rawParticipant ? rawParticipant.replace(/:\d+@/, '@') : undefined;
            const targetKey = {
                remoteJid: from,
                id: quotedMsg.stanzaId,
                participant: isGroup ? cleanParticipant : undefined,
                fromMe: false
            };

            await sock.sendMessage(from, { delete: targetKey });

        } catch (err) {
            console.error('Delete error:', err);
            await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Gagal menghapus pesan._' });
        }
    }
};

