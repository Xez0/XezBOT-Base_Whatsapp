'use strict';

const {
    encodeWAMessage,
    generateMessageIDV2,
    jidNormalizedUser,
    jidDecode,
    encodeSignedDeviceIdentity
} = require('@whiskeysockets/baileys');

module.exports = {
    name: 'cm2',
    aliases: ['censormessage2', 'censor2'],
    description: 'Pesan Khusus Target di Grup (Hybrid Pairwise): Target melihat pesan, orang lain invisible / zero bubble.',
    async execute({ sock, from, msg, isGroup, args }) {
        const isActuallyGroup = isGroup || (from && from.endsWith('@g.us'));
        if (!isActuallyGroup) {
            const quotedOpt = (msg && msg.message) ? { quoted: msg } : {};
            return await sock.sendMessage(from, { text: '❌ Perintah ini hanya bisa digunakan di dalam grup!' }, quotedOpt);
        }

        try {
            const senderJid = msg?.key?.participant || msg?.participant || msg?.key?.remoteJid || from;
            let textArgs = Array.isArray(args) ? args.join(' ') : String(args || '');

            // Parse target jika ada (-t, reply, atau mention)
            const contextInfo = msg?.message?.extendedTextMessage?.contextInfo ||
                msg?.message?.imageMessage?.contextInfo ||
                msg?.message?.videoMessage?.contextInfo;

            let targetJids = [];

            // 1. Parse -t / -target
            const targetMatch = textArgs.match(/-(?:target|t)\s+([^\s]+)/);
            if (targetMatch) {
                const rawTargets = targetMatch[1].split(',');
                for (let t of rawTargets) {
                    if (t.trim()) {
                        let jid = t.trim();
                        if (!jid.includes('@')) jid += '@s.whatsapp.net';
                        targetJids.push(jid);
                    }
                }
                textArgs = textArgs.replace(targetMatch[0], '').trim();
            }

            // 2. Parse mention / reply
            if (targetJids.length === 0 && contextInfo) {
                if (contextInfo.participant) {
                    targetJids.push(contextInfo.participant);
                }
                if (contextInfo.mentionedJid && contextInfo.mentionedJid.length > 0) {
                    for (const m of contextInfo.mentionedJid) {
                        if (!targetJids.includes(m)) targetJids.push(m);
                    }
                }
            }

            // 3. Parse tag @nomor
            if (targetJids.length === 0) {
                const tagMatch = textArgs.match(/@(\d+)/g);
                if (tagMatch) {
                    for (const tm of tagMatch) {
                        const jid = tm.replace('@', '') + '@s.whatsapp.net';
                        if (!targetJids.includes(jid)) targetJids.push(jid);
                        textArgs = textArgs.replace(tm, '').trim();
                    }
                }
            }

            // 4. Default target: Pengirim / Owner jika tidak ditentukan
            if (targetJids.length === 0) {
                targetJids.push(senderJid);
            }

            let textToSend = textArgs.replace(/@\d+/g, '').trim();
            if (!textToSend) {
                textToSend = '🔒 Pesan rahasia ini HANYA kamu yang bisa melihatnya di grup ini!';
            }

            // Normalisasi target JID (PN dan LID)
            const normalizedTargets = [];
            for (const t of targetJids) {
                normalizedTargets.push(jidNormalizedUser(t));
                try {
                    const tLid = await sock.signalRepository.lidMapping.getLIDForPN(t);
                    if (tLid) normalizedTargets.push(jidNormalizedUser(tLid));
                } catch (_) {}
                try {
                    const tPn = await sock.signalRepository.lidMapping.getPNForLID(t);
                    if (tPn) normalizedTargets.push(jidNormalizedUser(tPn));
                } catch (_) {}
            }

            const isTargetDevice = (deviceJid) => {
                const normalized = jidNormalizedUser(deviceJid);
                const userPart = jidDecode(deviceJid)?.user;
                return normalizedTargets.some(t => t.includes(userPart) || normalized === t);
            };

            const groupMeta = await sock.groupMetadata(from);
            const participants = groupMeta.participants || [];

            if (!participants.length) {
                return await sock.sendMessage(from, { text: '❌ Gagal membaca peserta grup.' });
            }

            const meId = sock.user.id;
            const meLid = sock.user.lid;
            const isLidGroup = groupMeta.addressingMode === 'lid' || from.endsWith('@g.us');

            // Enumerate semua device aktif
            const participantJids = participants.map(p => p.id);
            const devices = [];

            try {
                if (sock.getUSyncDevices) {
                    const usyncList = await sock.getUSyncDevices(participantJids, true, false);
                    if (usyncList && usyncList.length > 0) {
                        devices.push(...usyncList);
                    }
                }
            } catch (e) {
                console.log('[CM2] getUSyncDevices fallback:', e.message);
            }

            if (devices.length === 0) {
                for (const jid of participantJids) {
                    devices.push({ jid, user: jidDecode(jid)?.user });
                }
            }

            const msgId = generateMessageIDV2(sock.user?.id);
            const participantNodes = [];
            let shouldIncludeDeviceIdentity = false;

            // Pesan untuk target
            const msgForTarget = {
                extendedTextMessage: {
                    text: textToSend,
                    contextInfo: {
                        mentionedJid: targetJids.filter(j => j.endsWith('@s.whatsapp.net'))
                    }
                }
            };

            // Untuk orang lain: gunakan Reaction Message kosong ke ID dummy agar WhatsApp TIDAK membuat bubble chat!
            const msgForOthers = {
                reactionMessage: {
                    key: {
                        remoteJid: from,
                        fromMe: false,
                        id: 'DUMMY_' + Date.now()
                    },
                    text: ''
                }
            };

            const defaultBytes = encodeWAMessage(msgForOthers);
            const groupSenderIdentity = isLidGroup && meLid ? meLid : meId;

            let groupCiphertext = null;
            try {
                const encGroup = await sock.signalRepository.encryptGroupMessage({
                    group: from,
                    data: defaultBytes,
                    meId: groupSenderIdentity
                });
                groupCiphertext = encGroup.ciphertext;
            } catch (skErr) {
                console.log('[CM2] Sender key group encryption notice:', skErr.message);
            }

            for (const device of devices) {
                const targetJid = device.jid;
                if (!targetJid) continue;

                const isTarget = isTargetDevice(targetJid);
                const personalizedMsg = isTarget ? msgForTarget : msgForOthers;

                try {
                    const bytes = encodeWAMessage(personalizedMsg);
                    const { type, ciphertext } = await sock.signalRepository.encryptMessage({
                        jid: targetJid,
                        data: bytes
                    });

                    if (type === 'pkmsg') {
                        shouldIncludeDeviceIdentity = true;
                    }

                    participantNodes.push({
                        tag: 'to',
                        attrs: { jid: targetJid },
                        content: [
                            {
                                tag: 'enc',
                                attrs: { v: '2', type },
                                content: ciphertext
                            }
                        ]
                    });

                    console.log(`[CM2] ✅ Pairwise node for ${targetJid} (isTarget: ${isTarget}) [${type}]`);
                } catch (encErr) {
                    console.error(`[CM2] ❌ Failed to encrypt for ${targetJid}:`, encErr.message);
                }
            }

            // Susun Stanza Hybrid Group
            const stanzaContent = [];

            if (groupCiphertext) {
                stanzaContent.push({
                    tag: 'enc',
                    attrs: { v: '2', type: 'skmsg' },
                    content: groupCiphertext
                });
            }

            if (participantNodes.length > 0) {
                stanzaContent.push({
                    tag: 'participants',
                    attrs: {},
                    content: participantNodes
                });
            }

            if (shouldIncludeDeviceIdentity && sock.authState?.creds?.account) {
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
                    to: from,
                    type: 'text',
                    ...(isLidGroup ? { addressing_mode: 'lid' } : {})
                },
                content: stanzaContent
            };

            console.log(`[CM2] Mengirim hybrid pairwise stanza ke grup ${from} (Target: ${targetJids.join(', ')})...`);
            await sock.sendNode(stanza);
            console.log(`[CM2] 🚀 Berhasil mengirim cm2 ke grup ${from}!`);

        } catch (err) {
            console.error('[CM2] Error in cm2 execution:', err);
            const quotedOpt = (msg && msg.message) ? { quoted: msg } : {};
            await sock.sendMessage(from, { text: `❌ Terjadi kesalahan: ${err.message}` }, quotedOpt);
        }
    }
};
