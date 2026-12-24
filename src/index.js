'use strict';

const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    makeCacheableSignalKeyStore,
    fetchLatestBaileysVersion,
    Browsers,
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const readline = require('readline');
const qrcode = require('qrcode-terminal');
const config = require('../config');
const { handleCommand, isOwner } = require('./commands/handler');
const { saveLidMapping, getPnForLid } = require('./lib/lidCache');
const db = require('./lib/db');
const { wrapSock, isDailyLimitReached } = require('./lib/antiSpam');

const args = process.argv.slice(2);
const sessionArg = args.find(a => a.startsWith('--session='));
const sessionDir = sessionArg ? sessionArg.split('=')[1] : (process.env.SESSION_DIR || 'auth_session');
const privateMode = args.includes('--private');

global.botEnabled = true;
global.messageCache = global.messageCache || new Map();

process.on('unhandledRejection', (err) => console.error('[UNHANDLED]', err));

function getRealMessage(message) {
    if (!message) return null;
    const wrappers = [
        'ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2',
        'viewOnceMessageV2Extension', 'documentWithCaptionMessage',
        'groupStatusMessageV2', 'groupStatusMessage', 'associatedChildMessage',
        'deviceSentMessage', 'editedMessage', 'botForwardedMessage',
    ];
    for (const key of wrappers) {
        if (message[key]?.message) return getRealMessage(message[key].message);
    }
    return message;
}

function extractText(realMsg) {
    if (!realMsg) return '';
    if (realMsg.conversation) return realMsg.conversation;
    if (realMsg.extendedTextMessage?.text) return realMsg.extendedTextMessage.text;
    if (realMsg.imageMessage?.caption) return realMsg.imageMessage.caption;
    if (realMsg.videoMessage?.caption) return realMsg.videoMessage.caption;
    if (realMsg.buttonsResponseMessage?.selectedButtonId) return realMsg.buttonsResponseMessage.selectedButtonId;
    if (realMsg.listResponseMessage?.singleSelectReply?.selectedRowId) return realMsg.listResponseMessage.singleSelectReply.selectedRowId;
    if (realMsg.templateButtonReplyMessage?.selectedId) return realMsg.templateButtonReplyMessage.selectedId;
    const nfm = realMsg.interactiveResponseMessage?.nativeFlowResponseMessage;
    if (nfm?.paramsJson) {
        try {
            const parsed = JSON.parse(nfm.paramsJson);
            if (parsed.id) return parsed.id;
        } catch {}
    }
    return '';
}

function ask(question) {
    console.log(question);
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise(resolve => rl.question('> ', ans => { rl.close(); resolve(ans.trim()); }));
}

let cachedBaileysVersion = null;

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    if (!cachedBaileysVersion) {
        const fetched = await fetchLatestBaileysVersion().catch(() => null);
        if (fetched?.version) cachedBaileysVersion = fetched.version;
    }
    const version = cachedBaileysVersion;
    const logger = pino({ level: 'silent' });

    const sock = makeWASocket({
        version,
        logger,
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, logger),
        },
        browser: Browsers.ubuntu('Chrome'),
        printQRInTerminal: false,
        markOnlineOnConnect: true,
        syncFullHistory: false,
    });

    if (!sock.authState.creds.registered) {
        const pairingArg = args.find(a => a.startsWith('--pairing='));
        let phone = (pairingArg ? pairingArg.split('=')[1] : process.env.PAIRING_NUMBER || '').replace(/\D/g, '');
        if (!phone) {
            const mode = await ask('[AUTH] Login method? Ketik 1 (QR Code) atau 2 (Pairing Code):');
            if (mode === '2') {
                phone = (await ask('[AUTH] Masukkan nomor WA (contoh 628123456789):')).replace(/\D/g, '');
            }
        }
        if (phone) {
            setTimeout(async () => {
                try {
                    const code = await sock.requestPairingCode(phone);
                    console.log(`\n[PAIRING CODE] ${code?.match(/.{1,4}/g)?.join('-') || code}\n`);
                } catch (e) {
                    console.error('[PAIRING] Gagal:', e.message);
                }
            }, 3000);
        }
    }

    const safeSock = wrapSock(sock);

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('group-participants.update', ({ id, participants, action }) => {
        if (action === 'add') {
            try { require('./commands/group/chm').recordJoin(safeSock, id, participants); } catch {}
        }
    });

    sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
        if (qr) {
            console.log('\n[QR] Scan QR berikut di WhatsApp:');
            qrcode.generate(qr, { small: true });
        }
        if (connection === 'open') {
            console.log(`[READY] ${config.botName} terhubung (${sessionDir})${privateMode ? ' [PRIVATE MODE]' : ''}`);
        }
        if (connection === 'close') {
            const code = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = code !== DisconnectReason.loggedOut;
            console.log(`[CONN] Koneksi terputus (code: ${code}). ${shouldReconnect ? 'Menghubungkan ulang...' : 'Logged out.'}`);
            if (shouldReconnect) setTimeout(startBot, 3000);
        }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;
        for (const msg of messages) {
            if (!msg.message || msg.key.remoteJid === 'status@broadcast') continue;

            if (msg.key?.id) {
                global.messageCache.set(msg.key.id, msg);
                if (global.messageCache.size > 1000) global.messageCache.delete(global.messageCache.keys().next().value);
                try { db.saveMessage?.(msg); } catch {}
            }

            const from = msg.key.remoteJid;
            const sender = msg.key.participant || from;
            const pnJid = msg.key.participantPn || msg.key.senderPn;
            if (pnJid) saveLidMapping(sender, pnJid);
            const senderPhone = (pnJid || getPnForLid(sender) || sender).split('@')[0].split(':')[0].replace(/\D/g, '');

            if (privateMode && !isOwner(senderPhone, msg.key.fromMe)) continue;

            const realMsg = getRealMessage(msg.message);
            const text = extractText(realMsg).trim();
            if (!text) continue;

            const prefixMatch = text.match(config.prefixes);
            const directCmd = !prefixMatch
                ? (/^\$\$?(?:$|[\s-])/.test(text) ? '$' : (/^(?:-->|>)(?:$|[\s])/.test(text) ? 'eval' : null))
                : null;
            if (!prefixMatch && !directCmd) continue;

            if (isDailyLimitReached() && !isOwner(senderPhone, msg.key.fromMe)) {
                await safeSock.sendMessage(from, {
                    text: '> 😴 *B O T   I S T I R A H A T*\n> ㅤ\n> _Bot sudah mencapai batas pesan harian untuk menjaga keamanan akun._\n> _Silakan coba lagi besok._\n> ㅤ\n> _*XezBOT*_'
                }, { quoted: msg });
                continue;
            }

            await handleCommand({
                sock: safeSock,
                msg,
                realMsg,
                from,
                sender,
                senderPhone,
                pushName: msg.pushName || 'User',
                text,
                usedPrefix: prefixMatch ? prefixMatch[0] : '',
                directCmd,
            });
        }
    });
}

startBot().catch(err => {
    console.error('[FATAL]', err);
    process.exit(1);
});
