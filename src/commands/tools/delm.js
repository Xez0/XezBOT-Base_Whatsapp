/**
 * .delm / .dmsg (Delete Message / Hapus Pesan Orang Tanpa Admin)
 * Support:
 * 1. Reply pesan yang ingin dihapus
 * 2. Tag @user (hapus pesan terakhir user tersebut di grup)
 * 3. Tanpa tag/reply (.delm) -> otomatis hapus pesan terakhir orang lain di grup
 * XezBOT / botwaxez
 */

const crypto = require('crypto');
const { generateMessageIDV2 } = require('@whiskeysockets/baileys');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const db = require('../../lib/db');
const { getPnForLid, getLidForPn } = require('../../lib/lidCache');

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

async function findTargetMessage(sock, from, msg, args) {
    const contextInfo = getContextInfo(msg);
    
    // 1. Prioritas 1: Reply Pesan
    if (contextInfo?.stanzaId) {
        console.log(`[DELM] Target stanzaId ditemukan dari Reply: ${contextInfo.stanzaId}`);
        return contextInfo.stanzaId;
    }

    // 2. Prioritas 2: Tag / Mention User
    const mentions = contextInfo?.mentionedJid || [];
    const targetIdentifiers = new Set();

    for (const jid of mentions) {
        targetIdentifiers.add(jid);
        const pn = getPnForLid(jid);
        if (pn) targetIdentifiers.add(pn);
        const lid = getLidForPn(jid);
        if (lid) targetIdentifiers.add(lid);
        targetIdentifiers.add(jid.split('@')[0].split(':')[0]);
    }

    const tagIndices = [];
    if (args && args.length > 0) {
        for (let i = 0; i < args.length; i++) {
            const a = args[i];
            if (a.startsWith('@')) {
                tagIndices.push(i);
                const tagRaw = a.slice(1).trim();
                if (tagRaw) {
                    targetIdentifiers.add(tagRaw);
                    const rawNum = tagRaw.replace(/[^0-9]/g, '');
                    if (rawNum) {
                        targetIdentifiers.add(rawNum);
                        targetIdentifiers.add(`${rawNum}@s.whatsapp.net`);
                        const lid = getLidForPn(`${rawNum}@s.whatsapp.net`);
                        if (lid) targetIdentifiers.add(lid);
                    }
                }
            }
        }
    }

    if (from.endsWith('@g.us') && tagIndices.length > 0) {
        try {
            const meta = await sock.groupMetadata(from).catch(() => null);
            if (meta && meta.participants) {
                for (const p of meta.participants) {
                    for (const id of Array.from(targetIdentifiers)) {
                        if (p.id && (p.id.includes(id) || p.id.startsWith(id))) {
                            targetIdentifiers.add(p.id);
                        }
                    }
                }
            }
        } catch (e) {}
    }

    const identifiersList = Array.from(targetIdentifiers).filter(Boolean);
    console.log(`[DELM] Searching target message for:`, identifiersList);

    if (identifiersList.length > 0) {
        // A. Cek Memory Map (global.messageCache)
        if (global.messageCache) {
            const entries = Array.from(global.messageCache.values());
            for (let i = entries.length - 1; i >= 0; i--) {
                const m = entries[i];
                if (!m || !m.key || !m.key.id || m.key.id === msg.key.id) continue;
                if (m.key.remoteJid !== from) continue;

                const mParticipant = (m.key.participant || m.participant || '').split('@')[0].split(':')[0];
                const mFullPart = m.key.participant || m.participant || '';

                for (const id of identifiersList) {
                    const cleanId = id.split('@')[0].split(':')[0];
                    if (mFullPart === id || mFullPart.includes(id) || mParticipant === cleanId) {
                        console.log(`[DELM] Target stanzaId ditemukan di Memory Cache: ${m.key.id}`);
                        return m.key.id;
                    }
                }
            }
        }

        // B. Cek SQLite Persistent DB
        const dbMsg = await db.findLatestMessageByParticipant(from, identifiersList);
        if (dbMsg && dbMsg.key && dbMsg.key.id && dbMsg.key.id !== msg.key.id) {
            console.log(`[DELM] Target stanzaId ditemukan di SQLite DB: ${dbMsg.key.id}`);
            return dbMsg.key.id;
        }
    }

    // 3. Prioritas 3 (Fallback): Jika tidak ada tag/mention dan tidak reply, cari pesan terakhir orang lain di grup ini
    if (tagIndices.length === 0) {
        const botNumber = (sock.user?.id || '').split('@')[0].split(':')[0];
        const senderNumber = (msg.key.participant || msg.key.remoteJid || '').split('@')[0].split(':')[0];

        if (global.messageCache) {
            const entries = Array.from(global.messageCache.values());
            for (let i = entries.length - 1; i >= 0; i--) {
                const m = entries[i];
                if (!m || !m.key || !m.key.id || m.key.id === msg.key.id) continue;
                if (m.key.remoteJid !== from) continue;

                const p = (m.key.participant || m.participant || '').split('@')[0].split(':')[0];
                if (p && p !== botNumber && p !== senderNumber) {
                    console.log(`[DELM] Menggunakan pesan terakhir orang lain di grup: ${m.key.id}`);
                    return m.key.id;
                }
            }
        }
    }

    return null;
}

async function deleteMessageById(sock, from, stanzaId) {
    if (!stanzaId) return false;
    try {
        console.log(`[DELM] Menjalankan delete zero-trace pada stanzaId: ${stanzaId} di ${from}`);

        // Resolve identitas bot (LID & PN) sesuai addressingMode grup
        const myPn = sock.user?.id ? `${sock.user.id.split(':')[0]}@s.whatsapp.net` : undefined;
        const myLid = sock.user?.lid ? `${sock.user.lid.split(':')[0]}@lid` : undefined;
        let addressingMode = 'lid';
        if (from && from.endsWith('@g.us')) {
            try {
                const gMeta = await sock.groupMetadata(from).catch(() => null);
                if (gMeta?.addressingMode) addressingMode = gMeta.addressingMode;
            } catch (_) {}
        }
        const primaryPart = (addressingMode === 'lid' && myLid) ? myLid : (myPn || myLid);
        const secondaryPart = (primaryPart === myLid) ? myPn : myLid;

        const bypassOpts = { skipAntiCrm: true, _antiCrmBypass: true, isDelm: true };
        const statusMetaNodes = [{ tag: 'meta', attrs: { is_group_status: 'true' } }];

        // Step 1: Kirim temporary groupStatusMessageV2 (persis .delm asli, tanpa extra meta node)
        const tempId = await sock.relayMessage(
            from,
            {
                groupStatusMessageV2: {
                    message: {
                        extendedTextMessage: {
                            text: '',
                            contextInfo: {
                                isGroupStatus: true,
                            },
                        },
                    },
                },
            },
            { ...bypassOpts }
        );

        // Step 2: Overwrite stanzaId target via protocolMessage type 14 (persis .delm asli)
        const tempId2 = await sock.relayMessage(
            from,
            {
                protocolMessage: {
                    key: {
                        jid: from,
                        fromMe: true,
                        id: tempId,
                    },
                    type: 14,
                    editedMessage: {
                        extendedTextMessage: {
                            text: '\0',
                            contextInfo: {
                                isGroupStatus: false,
                            },
                        },
                    },
                },
            },
            {
                messageId: stanzaId,
                ...bypassOpts,
            }
        );

        await delay(100);

        // Step 3A: Hapus tempId2 persis pola .delm asli (1x, tanpa participant) agar tidak muncul "Pesan ini telah dihapus"
        // Step 3B: Hapus tempId (status grup) dengan meta is_group_status="true" + edit:"7" + participant LID/PN
        const keyStatusPrimary = { remoteJid: from, id: tempId, fromMe: true, ...(primaryPart ? { participant: primaryPart } : {}) };
        const keyStatusSimple = { remoteJid: from, id: tempId, fromMe: true };

        await Promise.allSettled([
            sock.sendMessage(from, { delete: { remoteJid: from, id: tempId2, fromMe: true } }, { ...bypassOpts }),
            sock.sendMessage(from, { delete: keyStatusSimple }, { ...bypassOpts }),
            sock.relayMessage(from, {
                protocolMessage: { key: keyStatusPrimary, type: 0 }
            }, {
                messageId: generateMessageIDV2(sock.user?.id),
                additionalAttributes: { edit: '7' },
                additionalNodes: statusMetaNodes,
                ...bypassOpts
            }),
            sock.relayMessage(from, {
                protocolMessage: { key: keyStatusSimple, type: 0 }
            }, {
                messageId: generateMessageIDV2(sock.user?.id),
                additionalAttributes: { edit: '7' },
                additionalNodes: statusMetaNodes,
                ...bypassOpts
            }),
            ...(secondaryPart ? [
                sock.relayMessage(from, {
                    protocolMessage: {
                        key: { remoteJid: from, id: tempId, fromMe: true, participant: secondaryPart },
                        type: 0
                    }
                }, {
                    messageId: generateMessageIDV2(sock.user?.id),
                    additionalAttributes: { edit: '7' },
                    additionalNodes: statusMetaNodes,
                    ...bypassOpts
                })
            ] : [])
        ]);

        // Wave-2 hanya untuk tempId (status grup), JANGAN sentuh tempId2 lagi
        await delay(600);
        await Promise.allSettled([
            sock.relayMessage(from, {
                protocolMessage: { key: keyStatusPrimary, type: 0 }
            }, {
                messageId: generateMessageIDV2(sock.user?.id),
                additionalAttributes: { edit: '7' },
                additionalNodes: statusMetaNodes,
                ...bypassOpts
            }),
            sock.relayMessage(from, {
                protocolMessage: { key: keyStatusSimple, type: 0 }
            }, {
                messageId: generateMessageIDV2(sock.user?.id),
                additionalAttributes: { edit: '7' },
                additionalNodes: statusMetaNodes,
                ...bypassOpts
            })
        ]);

        console.log(`[DELM] ✅ Zero-trace delete selesai | tempId=${tempId} | tempId2=${tempId2} | mode=${addressingMode} | part=${primaryPart}`);
        return true;
    } catch (e) {
        console.error('[dmsg]', e);
        return false;
    }
}

module.exports = {
    name: 'delm',
    aliases: ['dmsg', 'deletemsg'],
    ownerOnly: true,
    description: 'Delete Message (Hapus pesan orang lain via Reply atau Tag @user)',
    deleteMessageById,
    findTargetMessage,
    async execute({ sock, from, msg, args, isOwner }) {
        if (!isOwner) return;

        const stanzaId = await findTargetMessage(sock, from, msg, args);

        if (!stanzaId) {
            return await sock.sendMessage(from, { 
                text: '❌ *Target pesan tidak ditemukan!*\n\n💡 *Penyebab:*\n• Belum me-reply pesan target, atau\n• User yang di-tag belum pernah mengirim pesan di grup ini saat bot aktif.\n\n👉 *Cara paling mudah:* Reply/balas langsung pesan yang ingin dihapus lalu ketik `.delm`.' 
            }, { quoted: msg });
        }

        try {
            await deleteMessageById(sock, from, stanzaId);
        } catch (e) {
            console.error('[dmsg]', e);
            await sock.sendMessage(from, { text: '❌ Error: ' + (e?.message || e) }, { quoted: msg });
        }
    }
};

