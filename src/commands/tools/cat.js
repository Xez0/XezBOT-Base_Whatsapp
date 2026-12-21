/**
 * .cat — Baca isi teks dari file/document yang di-reply
 * Mirip perintah `cat` di Linux: menampilkan konten teks dari file.
 *
 * Usage: Reply ke file/document → ketik .cat
 * Mendukung: .js, .json, .txt, .py, .md, .html, .css, .ts, .sh, dll.
 */

const { downloadContentFromMessage, downloadMediaMessage } = require('@whiskeysockets/baileys');

function getRealMessage(message) {
    if (!message) return null;
    if (message.ephemeralMessage) return getRealMessage(message.ephemeralMessage.message);
    if (message.viewOnceMessage) return getRealMessage(message.viewOnceMessage.message);
    if (message.viewOnceMessageV2) return getRealMessage(message.viewOnceMessageV2.message);
    if (message.viewOnceMessageV2Extension) return getRealMessage(message.viewOnceMessageV2Extension.message);
    if (message.documentWithCaptionMessage) return getRealMessage(message.documentWithCaptionMessage.message);
    return message;
}

// Ekstensi / mimetype yang dianggap teks
const TEXT_MIMETYPES = [
    'text/', 'application/json', 'application/javascript',
    'application/xml', 'application/x-sh', 'application/x-python',
    'application/x-yaml', 'application/x-toml',
];
const TEXT_EXTENSIONS = [
    '.txt', '.js', '.mjs', '.cjs', '.ts', '.json', '.json5',
    '.py', '.rb', '.php', '.go', '.rs', '.java', '.c', '.cpp',
    '.h', '.cs', '.swift', '.kt', '.sh', '.bash', '.zsh', '.fish',
    '.html', '.htm', '.css', '.scss', '.sass', '.less',
    '.md', '.markdown', '.yaml', '.yml', '.toml', '.ini',
    '.env', '.conf', '.config', '.xml', '.svg', '.csv',
    '.log', '.sql', '.graphql', '.gql', '.proto', '.code'
];

function isTextFile(fileName, mimetype) {
    const ext = fileName ? ('.' + fileName.split('.').pop().toLowerCase()) : '';
    if (TEXT_EXTENSIONS.includes(ext)) return true;
    if (mimetype && TEXT_MIMETYPES.some(t => mimetype.startsWith(t))) return true;
    return false;
}

// Batas karakter sebelum dikirim sebagai file
const MAX_TEXT_CHARS = 4000;

module.exports = {
    name: 'cat',
    aliases: ['read', 'getfile'],
    ownerOnly: false,
    description: 'Baca isi teks dari file/document yang di-reply (seperti `cat` di Linux)',
    async execute({ sock, from, msg }) {
        await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

        try {
            // Ambil contextInfo dari reply
            const contextInfo = msg.message?.extendedTextMessage?.contextInfo
                || msg.message?.imageMessage?.contextInfo
                || msg.message?.videoMessage?.contextInfo;

            if (!contextInfo?.quotedMessage && !contextInfo?.stanzaId) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                await sock.sendMessage(from, {
                    text: '❌ Reply ke file/document lalu ketik `.cat`'
                }, { quoted: msg });
                return;
            }

            // Ambil pesan quoted — prioritas messageCache (lebih lengkap)
            let rawQuoted = contextInfo.quotedMessage;
            if (contextInfo.stanzaId && global.messageCache) {
                const cached = global.messageCache.get(contextInfo.stanzaId);
                if (cached?.message) rawQuoted = cached.message;
            }

            const realMsg = getRealMessage(rawQuoted);
            if (!realMsg) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                await sock.sendMessage(from, { text: '❌ Pesan tidak valid.' }, { quoted: msg });
                return;
            }

            // Harus ada documentMessage atau fallback ke text/code message
            const docMsg = realMsg.documentMessage;
            if (!docMsg) {
                // FALLBACK KHUSUS: Cek format `richResponseMessage` (output dari .code)
                let codeText = '';

                // Cek khusus struktur botForwardedMessage -> richResponseMessage -> codeMetadata
                try {
                    const richMsg = realMsg.botForwardedMessage?.message?.richResponseMessage 
                                 || realMsg.richResponseMessage;
                    if (richMsg && richMsg.submessages) {
                        for (const sub of richMsg.submessages) {
                            if (sub.codeMetadata && Array.isArray(sub.codeMetadata.codeBlocks)) {
                                codeText = sub.codeMetadata.codeBlocks.map(b => b.codeContent || '').join('');
                                break;
                            }
                        }
                    }
                } catch (e) {
                    console.log('[CAT] Gagal parsing richResponseMessage:', e);
                }

                // FALLBACK UMUM: Coba ambil teks pesan biasa
                if (!codeText) {
                    const extractText = (obj) => {
                        if (!obj || typeof obj !== 'object') return '';
                        if (obj.text) return obj.text;
                        if (obj.caption) return obj.caption;
                        if (obj.body && typeof obj.body === 'string') return obj.body;
                        if (obj.body && obj.body.text) return obj.body.text;
                        if (obj.contentText) return obj.contentText;
                        if (obj.conversation) return obj.conversation;
                        
                        for (const key of Object.keys(obj)) {
                            if (key === 'messageContextInfo' || key === 'key') continue;
                            if (typeof obj[key] === 'object') {
                                const res = extractText(obj[key]);
                                if (res) return res;
                            }
                        }
                        return '';
                    };
                    codeText = extractText(realMsg);
                }

                if (codeText) {
                    await sock.sendMessage(from, { text: codeText }, { quoted: msg });
                    await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
                    return;
                }

                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                await sock.sendMessage(from, {
                    text: '❌ Bukan file/document atau teks.\n_.cat_ hanya bisa digunakan untuk dokumen atau pesan teks/kode.\n\nTipe pesan: ' + Object.keys(realMsg).join(', ')
                }, { quoted: msg });
                return;
            }

            const fileName = docMsg.fileName || 'file';
            const mimetype = docMsg.mimetype || '';

            // Validasi: hanya file teks
            if (!isTextFile(fileName, mimetype)) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                await sock.sendMessage(from, {
                    text: `❌ File *${fileName}* bukan file teks yang didukung.\n\nEkstensi yang didukung: ${TEXT_EXTENSIONS.join(', ')}`
                }, { quoted: msg });
                return;
            }

            // Download file
            let buffer = null;

            // Metode 1: downloadContentFromMessage
            if (docMsg.directPath || docMsg.url) {
                try {
                    const stream = await downloadContentFromMessage(docMsg, 'document');
                    const chunks = [];
                    for await (const chunk of stream) chunks.push(chunk);
                    buffer = Buffer.concat(chunks);
                } catch (e) {
                    console.log(`[CAT] downloadContentFromMessage gagal: ${e.message}`);
                }
            }

            // Metode 2: downloadMediaMessage (fallback)
            if (!buffer || buffer.length === 0) {
                try {
                    const dlMsg = {
                        key: {
                            remoteJid: from,
                            fromMe: false,
                            id: contextInfo.stanzaId || msg.key.id,
                            participant: contextInfo.participant || msg.key.participant
                        },
                        message: realMsg
                    };
                    buffer = await downloadMediaMessage(dlMsg, 'buffer', {}, {
                        reuploadRequest: sock.updateMediaMessage
                    });
                } catch (e) {
                    console.log(`[CAT] downloadMediaMessage gagal: ${e.message}`);
                }
            }

            if (!buffer || buffer.length === 0) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                await sock.sendMessage(from, {
                    text: '❌ Gagal mengunduh file. Coba lagi atau pastikan pesan belum expired.'
                }, { quoted: msg });
                return;
            }

            // Konversi ke teks
            const textContent = buffer.toString('utf8');

            // Kirim langsung sebagai teks penuh (full plain text) tanpa peduli panjang
            await sock.sendMessage(from, {
                text: textContent
            }, { quoted: msg });

            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});

        } catch (err) {

            console.error('[CAT] Error:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            await sock.sendMessage(from, {
                text: `❌ Error: ${err.message}`
            }, { quoted: msg });
        }
    }
};

