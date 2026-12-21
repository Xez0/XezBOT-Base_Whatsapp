/**
 * .sa (Send Announce / sPR Bypass)
 *
 * Mengirim pesan ke grup WhatsApp yang sedang dalam mode "Hanya Admin"
 * (announce-only) menggunakan arsitektur alur sPR / sBPR (Signal-Based Pairwise Relay).
 *
 * Alur Kerja:
 * 1. Resolusi perangkat aktif tiap member grup via groupMetadata & getUSyncDevices.
 * 2. Enkripsi pairwise individual untuk setiap perangkat peserta (<to jid="...">).
 * 3. Enkripsi broadcast decoy (skmsg) dengan atribut decrypt-fail="hide".
 * 4. Pembungkusan ke dalam stanza node binary XML <message> + <participants>.
 * 5. Pipelined dispatch via sock.sendNode(stanza).
 */

'use strict';

const {
    encodeWAMessage,
    generateMessageIDV2,
    jidNormalizedUser,
    jidDecode,
    encodeSignedDeviceIdentity
} = require('@whiskeysockets/baileys');
const crypto = require('crypto');

module.exports = {
    name: 'sa',
    aliases: ['sendannounce', 'bypass-announce', 'sprtag-sa', 'sa'],
    description: 'Kirim pesan ke grup announce-only via alur sPR/sBPR Pairwise Relay',
    ownerOnly: true,

    async execute({ sock, from, msg, text, args, usedPrefix, isOwner, sender, isGroup }) {
        if (!isOwner) return;

        const prefix = typeof usedPrefix === 'string' && usedPrefix ? usedPrefix : '.';

        // --- 1. Parse target JID & Message Text
        let targetJid = from;
        let contentParts = [];

        for (const arg of (args || [])) {
            const s = String(arg).trim();
            if (s.endsWith('@g.us') || s.endsWith('@s.whatsapp.net')) {
                targetJid = s;
            } else {
                contentParts.push(s);
            }
        }

        let messageText = contentParts.join(' ').trim();

        // Cek jika membalas pesan (quoted text)
        if (!messageText && msg.message) {
            const contextInfo = msg.message.extendedTextMessage?.contextInfo ||
                                msg.message.imageMessage?.contextInfo ||
                                msg.message.videoMessage?.contextInfo ||
                                msg.message.documentMessage?.contextInfo;
            const quotedMsg = contextInfo?.quotedMessage;
            if (quotedMsg) {
                messageText = quotedMsg.conversation ||
                              quotedMsg.extendedTextMessage?.text ||
                              quotedMsg.imageMessage?.caption ||
                              quotedMsg.videoMessage?.caption ||
                              '';
            }
        }

        // --- 2. Help Info
        if (!messageText || messageText === '--help' || messageText === '-h') {
            const help = "```\n" +
                `$ .sa --help\n\n` +
                `[COMMAND]\n` +
                `  sa - Send Announce via sPR/sBPR Pairwise Relay\n\n` +
                `[USAGE]\n` +
                `  ${prefix}sa <pesan>\n` +
                `  ${prefix}sa <jid_grup> <pesan>\n` +
                `  ${prefix}sa (reply pesan untuk kirim ulang isinya)\n\n` +
                `[DESCRIPTION]\n` +
                `  Mengirim pesan ke grup announce-only menggunakan\n` +
                `  alur enkripsi pairwise sPR per-perangkat target.\n\n` +
                `[EXAMPLES]\n` +
                `  ${prefix}sa Halo semua!\n` +
                `  ${prefix}sa 120363...@g.us Pesan penting\n` +
                "```";
            return await sock.sendMessage(from, { text: help }, { quoted: msg });
        }

        // --- 3. Eksekusi Pengiriman
        const startTime = Date.now();
        const isTargetGroup = targetJid.endsWith('@g.us');

        try {
            if (!isTargetGroup) {
                // Pengiriman langsung jika target chat pribadi
                await sock.sendMessage(targetJid, { text: messageText });
                return await sock.sendMessage(from, {
                    text: "```\n" +
                          `$ .sa: direct sent\n` +
                          `> target  : ${targetJid}\n` +
                          `> message : ${messageText.slice(0, 80)}${messageText.length > 80 ? '...' : ''}\n` +
                          `> time    : ${Date.now() - startTime}ms\n` +
                          "```"
                }, { quoted: msg });
            }

            // --- A. Muat Metadata Grup & Addressing Mode
            let groupMeta = null;
            try {
                groupMeta = await Promise.race([
                    sock.groupMetadata(targetJid),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout metadata')), 5000))
                ]);
            } catch (_) {
                if (sock.chats && sock.chats[targetJid]?.metadata) {
                    groupMeta = sock.chats[targetJid].metadata;
                }
            }

            if (!groupMeta || !groupMeta.participants || !groupMeta.participants.length) {
                throw new Error('Gagal memuat peserta grup atau grup tidak ditemukan.');
            }

            const participants = groupMeta.participants;
            const isLidGroup = groupMeta.addressingMode === 'lid' || targetJid.endsWith('@g.us');
            const meId = sock.user?.id;
            const meLid = sock.user?.lid;
            const groupSenderIdentity = isLidGroup && meLid ? meLid : meId;

            // --- B. Enumerasi Perangkat Anggota Grup (USync)
            const participantJids = participants.map(p => p.id).filter(Boolean);
            let targetDevices = [];

            if (typeof sock.getUSyncDevices === 'function') {
                try {
                    const usyncList = await Promise.race([
                        sock.getUSyncDevices(participantJids, true, false),
                        new Promise(r => setTimeout(() => r([]), 3500))
                    ]);
                    if (usyncList && usyncList.length > 0) targetDevices = usyncList;
                } catch (_) {}
            }

            if (!targetDevices.length) {
                for (const jid of participantJids) {
                    targetDevices.push({ jid });
                }
            }

            const validDevices = targetDevices.filter(d => {
                if (!d || !d.jid) return false;
                if (String(d.jid).includes(':99') || String(d.jid).endsWith('@hosted.lid')) return false;
                return true;
            });

            // --- C. Format & Encode Payload Pesan Asli
            const messagePayload = { conversation: messageText };
            const messageBytes = encodeWAMessage(messagePayload);

            // --- D. Siapkan Decoy Group Ciphertext (skmsg)
            const decoyPayload = { conversation: 'XezBOT' };
            const decoyBytes = encodeWAMessage(decoyPayload);
            let groupCiphertext = null;

            try {
                const encGroup = await sock.signalRepository.encryptGroupMessage({
                    group: targetJid,
                    data: decoyBytes,
                    meId: groupSenderIdentity
                });
                groupCiphertext = encGroup.ciphertext;
            } catch (grpErr) {
                // Fallback jika belum ada sesi sender key grup
                groupCiphertext = crypto.randomBytes(96);
            }

            // --- E. Enkripsi Pairwise Tiap Perangkat Penerima
            let shouldIncludeIdentity = false;
            const participantNodes = [];

            for (const device of validDevices) {
                const devJid = device.jid;
                try {
                    const { type, ciphertext } = await sock.signalRepository.encryptMessage({
                        jid: devJid,
                        data: messageBytes
                    });
                    if (type === 'pkmsg') shouldIncludeIdentity = true;
                    participantNodes.push({
                        tag: 'to',
                        attrs: { jid: devJid },
                        content: [{ tag: 'enc', attrs: { v: '2', type }, content: ciphertext }]
                    });
                } catch (encErr) {
                    // Skip device jika belum punya prekey
                }
            }

            if (!participantNodes.length) {
                throw new Error('Tidak ada perangkat penerima yang berhasil dienkripsi.');
            }

            // --- F. Konstruksi Stanza Node
            const msgId = generateMessageIDV2(sock.user?.id);
            const stanzaContent = [];

            if (groupCiphertext) {
                stanzaContent.push({
                    tag: 'enc',
                    attrs: { v: '2', type: 'skmsg', 'decrypt-fail': 'hide' },
                    content: groupCiphertext
                });
            }

            stanzaContent.push({
                tag: 'participants',
                attrs: {},
                content: participantNodes
            });

            if (shouldIncludeIdentity && sock.authState?.creds?.account) {
                stanzaContent.push({
                    tag: 'device-identity',
                    attrs: {},
                    content: encodeSignedDeviceIdentity(sock.authState.creds.account, true)
                });
            }

            const stanza = {
                tag: 'message',
                attrs: {
                    id: msgId,
                    to: targetJid,
                    type: 'text',
                    ...(isLidGroup ? { addressing_mode: 'lid' } : {})
                },
                content: stanzaContent
            };

            // --- G. Dispatch Stanza via sendNode
            await sock.sendNode(stanza);

            const durationMs = Date.now() - startTime;
            console.log(`[SA] ✅ Dispatched sPR stanza to ${targetJid} (${participantNodes.length} devices, ID: ${msgId}, time: ${durationMs}ms)`);

            // --- H. Kirim Feedback Terminal
            const report = "```\n" +
                `$ .sa: dispatched\n` +
                `> target   : ${targetJid}\n` +
                `> msgId    : ${msgId}\n` +
                `> devices  : ${participantNodes.length}/${validDevices.length}\n` +
                `> pipeline : sPR Pairwise Relay (sendNode)\n` +
                `> elapsed  : ${durationMs}ms\n` +
                "```";

            await sock.sendMessage(from, { text: report }, { quoted: msg });

        } catch (err) {
            console.error('[SA ERROR]', err);
            await sock.sendMessage(from, {
                text: "```\n" +
                      `$ .sa: error\n` +
                      `> target : ${targetJid}\n` +
                      `> reason : ${err.message || err}\n` +
                      "```"
            }, { quoted: msg });
        }
    }
};
