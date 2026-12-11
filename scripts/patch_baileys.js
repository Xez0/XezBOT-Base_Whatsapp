'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BAILEYS = path.join(ROOT, 'node_modules', '@whiskeysockets', 'baileys', 'lib');
const DECODE_FILE = path.join(BAILEYS, 'Utils', 'decode-wa-message.js');
const RECV_FILE = path.join(BAILEYS, 'Socket', 'messages-recv.js');
const SOCKET_FILE = path.join(BAILEYS, 'Socket', 'socket.js');

function patchFile(filePath, oldStr, newStr, label, marker) {
    if (!fs.existsSync(filePath)) {
        console.log(`[skip] ${label}: file tidak ada (${filePath})`);
        return false;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const normalized = raw.replace(/\r\n/g, '\n');

    if (normalized.includes(marker)) {
        console.log(`[ok] ${label}: sudah terpasang`);
        return true;
    }
    if (!normalized.includes(oldStr)) {
        console.error(`[GAGAL] ${label}: target tidak ditemukan di ${filePath}`);
        return false;
    }
    const updated = normalized.replace(oldStr, newStr).replace(/\n/g, eol);
    fs.writeFileSync(filePath, updated, 'utf8');
    console.log(`[ok] ${label}: berhasil dipasang`);
    return true;
}

// Patch 1: simpan stanza mentah untuk keperluan detector/patroli.
patchFile(
    DECODE_FILE,
    `    if (key.fromMe) {\n        fullMessage.status = proto.WebMessageInfo.Status.SERVER_ACK;\n    }\n    return {`,
    `    if (key.fromMe) {\n        fullMessage.status = proto.WebMessageInfo.Status.SERVER_ACK;\n    }\n    if (fullMessage) fullMessage._rawStanza = stanza;\n    return {`,
    '_rawStanza',
    'fullMessage._rawStanza = stanza;'
);

// Patch 2: jangan fan-out retry receipt ke semua participant grup.
patchFile(
    RECV_FILE,
    'const sendToAll = !jidDecode(participant)?.device;',
    'const sendToAll = !isJidGroup(remoteJid) && !jidDecode(participant)?.device;',
    'sendToAll group guard',
    'const sendToAll = !isJidGroup(remoteJid) && !jidDecode(participant)?.device;'
);

// Patch 3: handle & ack stanza <status> (backport upstream v7.0.1 #2958).
patchFile(
    RECV_FILE,
    `    ws.on('CB:message', async (node) => {\n        await processNode('message', node, 'processing message', handleMessage);\n    });\n    ws.on('CB:call', async (node) => {`,
    `    ws.on('CB:message', async (node) => {\n        await processNode('message', node, 'processing message', handleMessage);\n    });\n    ws.on('CB:status', async (node) => {\n        await processNode('message', node, 'processing status', handleMessage);\n    });\n    ws.on('CB:call', async (node) => {`,
    'CB:status handler',
    "ws.on('CB:status'"
);

// Patch 4: listener stanza yang throw tidak boleh membunuh socket (backport upstream v7.0.2).
const OLD_ON_MESSAGE = `    const onMessageReceived = async (data) => {
        await noise.decodeFrame(data, frame => {
            // reset ping timeout
            lastDateRecv = new Date();
            let anyTriggered = false;
            anyTriggered = ws.emit('frame', frame);
            // if it's a binary node
            if (!(frame instanceof Uint8Array)) {
                const msgId = frame.attrs.id;
                if (logger.level === 'trace') {
                    logger.trace({ xml: binaryNodeToString(frame), msg: 'recv xml' });
                }
                /* Check if this is a response to a message we sent */
                anyTriggered = ws.emit(\`\${DEF_TAG_PREFIX}\${msgId}\`, frame) || anyTriggered;
                /* Check if this is a response to a message we are expecting */
                const l0 = frame.tag;
                const l1 = frame.attrs || {};
                const l2 = Array.isArray(frame.content) ? frame.content[0]?.tag : '';
                for (const key of Object.keys(l1)) {
                    anyTriggered = ws.emit(\`\${DEF_CALLBACK_PREFIX}\${l0},\${key}:\${l1[key]},\${l2}\`, frame) || anyTriggered;
                    anyTriggered = ws.emit(\`\${DEF_CALLBACK_PREFIX}\${l0},\${key}:\${l1[key]}\`, frame) || anyTriggered;
                    anyTriggered = ws.emit(\`\${DEF_CALLBACK_PREFIX}\${l0},\${key}\`, frame) || anyTriggered;
                }
                anyTriggered = ws.emit(\`\${DEF_CALLBACK_PREFIX}\${l0},,\${l2}\`, frame) || anyTriggered;
                anyTriggered = ws.emit(\`\${DEF_CALLBACK_PREFIX}\${l0}\`, frame) || anyTriggered;
                if (!anyTriggered && logger.level === 'debug') {
                    logger.debug({ unhandled: true, msgId, fromMe: false, frame }, 'communication recv');
                }
            }
        });
    };`;

const NEW_ON_MESSAGE = `    const onMessageReceived = async (data) => {
        try {
            await noise.decodeFrame(data, frame => {
                try {
                    // reset ping timeout
                    lastDateRecv = new Date();
                    let anyTriggered = false;
                    anyTriggered = ws.emit('frame', frame);
                    // if it's a binary node
                    if (!(frame instanceof Uint8Array)) {
                        const msgId = frame.attrs.id;
                        if (logger.level === 'trace') {
                            logger.trace({ xml: binaryNodeToString(frame), msg: 'recv xml' });
                        }
                        /* Check if this is a response to a message we sent */
                        anyTriggered = ws.emit(\`\${DEF_TAG_PREFIX}\${msgId}\`, frame) || anyTriggered;
                        /* Check if this is a response to a message we are expecting */
                        const l0 = frame.tag;
                        const l1 = frame.attrs || {};
                        const l2 = Array.isArray(frame.content) ? frame.content[0]?.tag : '';
                        for (const key of Object.keys(l1)) {
                            anyTriggered = ws.emit(\`\${DEF_CALLBACK_PREFIX}\${l0},\${key}:\${l1[key]},\${l2}\`, frame) || anyTriggered;
                            anyTriggered = ws.emit(\`\${DEF_CALLBACK_PREFIX}\${l0},\${key}:\${l1[key]}\`, frame) || anyTriggered;
                            anyTriggered = ws.emit(\`\${DEF_CALLBACK_PREFIX}\${l0},\${key}\`, frame) || anyTriggered;
                        }
                        anyTriggered = ws.emit(\`\${DEF_CALLBACK_PREFIX}\${l0},,\${l2}\`, frame) || anyTriggered;
                        anyTriggered = ws.emit(\`\${DEF_CALLBACK_PREFIX}\${l0}\`, frame) || anyTriggered;
                        if (!anyTriggered && logger.level === 'debug') {
                            logger.debug({ unhandled: true, msgId, fromMe: false, frame }, 'communication recv');
                        }
                    }
                } catch (err) {
                    logger.error(
                        { err, tag: frame instanceof Uint8Array ? undefined : frame.tag },
                        'error in handling received frame'
                    );
                }
            });
        } catch (err) {
            logger.error({ err }, 'error in decoding frame');
            void end(err);
        }
    };`;

patchFile(
    SOCKET_FILE,
    OLD_ON_MESSAGE,
    NEW_ON_MESSAGE,
    'frame listener try/catch',
    "'error in handling received frame'"
);

// Patch 5: hook rawDecrypted protobuf untuk verifikasi kriptografi reporting_token V2 & V3 langsung saat dekripsi.
patchFile(
    DECODE_FILE,
    `                        const rawDecrypted = e2eType !== 'plaintext' ? unpadRandomMax16(msgBuffer) : msgBuffer;\n                        let msg = proto.Message.decode(rawDecrypted);\n                        msg = msg.deviceSentMessage?.message || msg;`,
    `                        const rawDecrypted = e2eType !== 'plaintext' ? unpadRandomMax16(msgBuffer) : msgBuffer;\n                        let msg = proto.Message.decode(rawDecrypted);\n                        const isDeviceSent = Boolean(msg.deviceSentMessage?.message);\n                        msg = msg.deviceSentMessage?.message || msg;\n                        if (typeof globalThis.__onBaileysDecrypted === 'function') {\n                            try { globalThis.__onBaileysDecrypted(fullMessage, stanza, rawDecrypted, msg, isDeviceSent, e2eType); } catch (_) {}\n                        }`,
    'rawDecrypted reporting_token hook',
    'globalThis.__onBaileysDecrypted'
);
