'use strict';

const {
    proto,
    writeRandomPadMax16,
    generateMessageIDV2,
    jidNormalizedUser,
    jidEncode,
    jidDecode,
    encodeSignedDeviceIdentity
} = require('@whiskeysockets/baileys');

/**
 * Mengirim permintaan PLACEHOLDER_MESSAGE_RESEND (PDO) langsung ke perangkat utama (device 0)
 * TANPA membungkus di dalam deviceSentMessage (memperbaiki bug upstream Baileys v7 pada category='peer')
 * dan mengenkripsi menggunakan sesi Signal LID utama terlebih dahulu.
 */
async function sendRawPlaceholderResend(sock, messageKeys = [], cachedMetaById = {}) {
    const baseSock = sock?._rawSock || sock;
    const creds = baseSock?.authState?.creds;
    if (!baseSock || !creds?.me?.id || !baseSock.signalRepository || typeof baseSock.sendNode !== 'function') {
        return null;
    }

    const validKeys = [];
    const seen = new Set();
    for (const k of messageKeys) {
        if (!k?.id || !k?.remoteJid) continue;
        const sig = `${k.remoteJid}|${Boolean(k.fromMe)}|${k.id}|${k.participant || ''}`;
        if (seen.has(sig)) continue;
        seen.add(sig);
        const cleanKey = {
            remoteJid: k.remoteJid,
            fromMe: Boolean(k.fromMe),
            id: k.id
        };
        if (k.participant) cleanKey.participant = k.participant;
        validKeys.push(cleanKey);
    }
    if (!validKeys.length) return null;

    if (baseSock.placeholderResendCache) {
        for (const k of validKeys) {
            try {
                const existing = await baseSock.placeholderResendCache.get(k.id);
                if (!existing || existing === true) {
                    await baseSock.placeholderResendCache.set(k.id, cachedMetaById[k.id] || { key: k });
                }
            } catch (_) {}
        }
    }

    const peerProtoMsg = {
        protocolMessage: {
            type: proto.Message.ProtocolMessage.Type.PEER_DATA_OPERATION_REQUEST_MESSAGE,
            peerDataOperationRequestMessage: {
                peerDataOperationRequestType: proto.Message.PeerDataOperationRequestType.PLACEHOLDER_MESSAGE_RESEND,
                placeholderMessageResendRequest: validKeys.map((messageKey) => ({ messageKey }))
            }
        }
    };

    const paddedBytes = writeRandomPadMax16(proto.Message.encode(peerProtoMsg).finish());
    const mePnDecoded = jidDecode(creds.me.id);
    const meLidDecoded = creds.me?.lid ? jidDecode(creds.me.lid) : null;
    if (!mePnDecoded?.user) return null;

    const mePnJid = jidNormalizedUser(creds.me.id);
    const mePnDevice0 = jidEncode(mePnDecoded.user, 's.whatsapp.net', 0);
    const meLidDevice0 = meLidDecoded?.user ? jidEncode(meLidDecoded.user, 'lid', 0) : null;

    const candidates = [meLidDevice0, mePnDevice0].filter(Boolean);

    let encrypted = null;
    const runEncrypt = async () => {
        for (const targetJid of candidates) {
            try {
                encrypted = await baseSock.signalRepository.encryptMessage({
                    jid: targetJid,
                    data: paddedBytes
                });
                if (encrypted?.ciphertext) return;
            } catch (_) {}
        }
        if (!encrypted && typeof baseSock.assertSessions === 'function') {
            try {
                await baseSock.assertSessions(candidates, true);
            } catch (_) {}
            for (const targetJid of candidates) {
                try {
                    encrypted = await baseSock.signalRepository.encryptMessage({
                        jid: targetJid,
                        data: paddedBytes
                    });
                    if (encrypted?.ciphertext) return;
                } catch (_) {}
            }
        }
    };

    if (baseSock.authState?.keys?.transaction) {
        await baseSock.authState.keys.transaction(runEncrypt, mePnJid);
    } else {
        await runEncrypt();
    }

    if (!encrypted?.ciphertext) {
        return null;
    }

    const msgId = generateMessageIDV2(creds.me.id);
    const content = [
        {
            tag: 'meta',
            attrs: { appdata: 'default' }
        },
        {
            tag: 'enc',
            attrs: { v: '2', type: encrypted.type },
            content: encrypted.ciphertext
        }
    ];

    if (encrypted.type === 'pkmsg' && creds.account) {
        try {
            content.push({
                tag: 'device-identity',
                attrs: {},
                content: encodeSignedDeviceIdentity(creds.account, true)
            });
        } catch (_) {}
    }

    await baseSock.sendNode({
        tag: 'message',
        attrs: {
            id: msgId,
            type: 'text',
            category: 'peer',
            push_priority: 'high_force',
            to: mePnJid
        },
        content
    });

    console.log(`[PDO-RESEND] Sent raw peer placeholder resend (${msgId}) for IDs: ${validKeys.map(k => k.id).join(', ')}`);
    return msgId;
}

module.exports = {
    sendRawPlaceholderResend
};
