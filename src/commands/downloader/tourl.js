const { downloadContentFromMessage, downloadMediaMessage } = require('@whiskeysockets/baileys');
const { pipeline } = require('stream/promises');
const crypto = require('crypto');
const FormData = require('form-data');
const axios = require('axios');
const mime = require('mime-types');
const path = require('path');
const fs = require('fs');
const instaboxClient = require('../../lib/instaboxClient');

const TEMP_DIR = path.join(__dirname, '../../temp');

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const CONFIG_PATH = path.join(__dirname, '../../../data/tourl_config.json');

// Muat konfigurasi default provider
function loadConfig() {
    try {
        if (fs.existsSync(CONFIG_PATH)) {
            const data = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
            if (data && data.defaultProvider) {
                return data;
            }
        }
    } catch (e) {
        console.error('[TOURL CONFIG] Gagal membaca config:', e.message);
    }
    return { defaultProvider: 'quax' };
}

// Simpan konfigurasi default provider
function saveConfig(config) {
    try {
        const dir = path.dirname(CONFIG_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8');
    } catch (e) {
        console.error('[TOURL CONFIG] Gagal menyimpan config:', e.message);
    }
}

// Unpack view-once, ephemeral, or wrapped messages
function getRealMessage(message) {
    if (!message) return null;
    if (message.ephemeralMessage) return getRealMessage(message.ephemeralMessage.message);
    if (message.viewOnceMessage) return getRealMessage(message.viewOnceMessage.message);
    if (message.viewOnceMessageV2) return getRealMessage(message.viewOnceMessageV2.message);
    if (message.viewOnceMessageV2Extension) return getRealMessage(message.viewOnceMessageV2Extension.message);
    if (message.documentWithCaptionMessage) return getRealMessage(message.documentWithCaptionMessage.message);
    if (message.groupStatusMessageV2) return getRealMessage(message.groupStatusMessageV2.message);
    if (message.deviceSentMessage) return getRealMessage(message.deviceSentMessage.message);
    if (message.botInvokeMessage) return getRealMessage(message.botInvokeMessage.message);
    return message;
}

// Parse target provider from arguments: uguu, pomf, quax, tmpfiles, x0
function parseProvider(args = []) {
    const strList = Array.isArray(args) ? args : [args];
    for (const item of strList) {
        if (!item) continue;
        const clean = String(item).toLowerCase().trim().replace(/^[-/]+/, '');
        if (clean === 'uguu') return 'uguu';
        if (clean === 'pomf' || clean === 'pomf2') return 'pomf';
        if (clean === 'quax' || clean === 'qu.ax') return 'quax';
        if (clean === 'tmpfiles' || clean === 'tmpfile') return 'tmpfiles';
        if (clean === 'x0' || clean === 'x0at' || clean === 'x0.at') return 'x0';
    }
    return null;
}

// Parse custom duration in seconds for providers that support it (Tmpfiles: 60s - 172800s)
function parseDuration(args = []) {
    const strList = Array.isArray(args) ? args : [args];
    for (const item of strList) {
        if (!item) continue;
        const clean = String(item).toLowerCase().trim();
        if (/^[-/]*(uguu|pomf|pomf2|quax|qu\.ax|tmpfiles|tmpfile|x0|x0at|x0\.at|set)$/.test(clean)) {
            continue;
        }

        const match = clean.match(/^(\d+)\s*(s|detik|sec|m|menit|min|h|jam|hour|d|hari|day)?$/);
        if (match) {
            const val = parseInt(match[1], 10);
            const unit = match[2] || '';
            if (isNaN(val) || val <= 0) continue;

            let seconds = val;
            if (['m', 'menit', 'min'].includes(unit)) {
                seconds = val * 60;
            } else if (['h', 'jam', 'hour'].includes(unit)) {
                seconds = val * 3600;
            } else if (['d', 'hari', 'day'].includes(unit)) {
                seconds = val * 86400;
            } else if (['s', 'detik', 'sec'].includes(unit)) {
                seconds = val;
            } else if (!unit) {
                // Tanpa satuan: jika < 60 anggap menit (misal 10 -> 10m = 600s), selain itu detik
                seconds = val < 60 ? val * 60 : val;
            }

            // Batas API Tmpfiles: 60 detik (1 menit) s.d. 172.800 detik (48 jam / 2 hari)
            if (seconds < 60) seconds = 60;
            if (seconds > 172800) seconds = 172800;
            return seconds;
        }
    }
    return null;
}

// 1. Upload stream to Uguu.se (Maks 128 MB, 3 Jam)
async function uploadUguu(filePath, fileSize, filename, mimetype) {
    const form = new FormData();
    form.append('files[]', fs.createReadStream(filePath), {
        filename: filename || 'file.bin',
        contentType: mimetype || 'application/octet-stream',
        knownLength: fileSize
    });

    const res = await axios.post('https://uguu.se/upload.php', form, {
        headers: {
            ...form.getHeaders(),
            'User-Agent': USER_AGENT
        },
        timeout: 90000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity
    });

    if (res.data && res.data.success && Array.isArray(res.data.files) && res.data.files.length > 0) {
        return res.data.files[0].url;
    }
    throw new Error(res.data?.description || 'Gagal mengunggah file ke Uguu.');
}

// 2. Upload stream to Pomf2 (pomf2.lain.la) (Maks 512 MB, Semi-Permanen)
async function uploadPomf(filePath, fileSize, filename, mimetype) {
    const form = new FormData();
    form.append('files[]', fs.createReadStream(filePath), {
        filename: filename || 'file.bin',
        contentType: mimetype || 'application/octet-stream',
        knownLength: fileSize
    });

    const res = await axios.post('https://pomf2.lain.la/upload.php', form, {
        headers: {
            ...form.getHeaders(),
            'User-Agent': USER_AGENT
        },
        timeout: 90000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity
    });

    if (res.data && res.data.success && Array.isArray(res.data.files) && res.data.files.length > 0) {
        return res.data.files[0].url;
    }
    throw new Error(res.data?.description || 'Gagal mengunggah file ke Pomf2.');
}

// 4. Upload stream to Qu.ax (Maks 256 MB, Permanen)
async function uploadQuax(filePath, fileSize, filename, mimetype) {
    const form = new FormData();
    form.append('files[]', fs.createReadStream(filePath), {
        filename: filename || 'file.bin',
        contentType: mimetype || 'application/octet-stream',
        knownLength: fileSize
    });

    const res = await axios.post('https://qu.ax/upload.php', form, {
        headers: {
            ...form.getHeaders(),
            'User-Agent': USER_AGENT
        },
        timeout: 90000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity
    });

    if (res.data && res.data.success && Array.isArray(res.data.files) && res.data.files.length > 0) {
        return res.data.files[0].url;
    }
    throw new Error(res.data?.description || 'Gagal mengunggah file ke Qu.ax.');
}

// 5. Upload stream to Tmpfiles.org (Maks 10 GB, Default 60 Menit, Custom 1 Menit - 48 Jam)
async function uploadTmpfiles(filePath, fileSize, filename, mimetype, expireSeconds = null) {
    const form = new FormData();
    form.append('file', fs.createReadStream(filePath), {
        filename: filename || 'file.bin',
        contentType: mimetype || 'application/octet-stream',
        knownLength: fileSize
    });
    if (expireSeconds && expireSeconds >= 60 && expireSeconds <= 172800) {
        form.append('expire', String(expireSeconds));
    }

    const res = await axios.post('https://tmpfiles.org/api/v1/upload', form, {
        headers: {
            ...form.getHeaders(),
            'User-Agent': USER_AGENT
        },
        timeout: 90000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity
    });

    const rawUrl = res.data?.data?.url;
    if (rawUrl) {
        return rawUrl.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
    }
    throw new Error(res.data?.message || 'Gagal mengunggah file ke Tmpfiles.');
}

// 6. Upload stream to x0.at (Maks 1 GB, 3 s.d. 100 Hari)
async function uploadX0(filePath, fileSize, filename, mimetype) {
    const form = new FormData();
    form.append('file', fs.createReadStream(filePath), {
        filename: filename || 'file.bin',
        contentType: mimetype || 'application/octet-stream',
        knownLength: fileSize
    });

    const res = await axios.post('https://x0.at/', form, {
        headers: {
            ...form.getHeaders(),
            'User-Agent': USER_AGENT
        },
        timeout: 90000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity
    });

    const url = typeof res.data === 'string' ? res.data.trim() : '';
    if (url.startsWith('http://') || url.startsWith('https://')) {
        return url;
    }
    throw new Error(res.data || 'Gagal mengunggah file ke x0.at.');
}

async function uploadDirect(provider, tempFilePath, fileSize, filename, mimetype, durationSeconds) {
    if (provider === 'uguu') return await uploadUguu(tempFilePath, fileSize, filename, mimetype);
    if (provider === 'pomf') return await uploadPomf(tempFilePath, fileSize, filename, mimetype);
    if (provider === 'quax') return await uploadQuax(tempFilePath, fileSize, filename, mimetype);
    if (provider === 'tmpfiles') return await uploadTmpfiles(tempFilePath, fileSize, filename, mimetype, durationSeconds);
    if (provider === 'x0') return await uploadX0(tempFilePath, fileSize, filename, mimetype);
    throw new Error(`Provider tidak dikenal: ${provider}`);
}

module.exports = {
    name: 'tourl',
    aliases: ['tolink', 'upload'],
    description: 'Unggah media ke Quax, Pomf2, Tmpfiles, Uguu, atau x0.at dan dapatkan direct link',
    async execute({ sock, from, msg, args = [], usedPrefix = '.' }) {
        const config = loadConfig();
        const defaultProvider = config.defaultProvider || 'quax';

        // 1. Fitur Set Default Provider: .tourl set <nama provider>
        if (args.length > 0 && String(args[0]).toLowerCase() === 'set') {
            const targetProvider = parseProvider(args.slice(1));
            if (!targetProvider) {
                await sock.sendMessage(from, {
                    text: `❌ *Format Salah!*\n\nGunakan: \`${usedPrefix}tourl set <nama provider>\`\nContoh:\n• \`${usedPrefix}tourl set -quax\`\n• \`${usedPrefix}tourl set -pomf\`\n• \`${usedPrefix}tourl set -tmpfiles\`\n• \`${usedPrefix}tourl set -uguu\`\n• \`${usedPrefix}tourl set -x0\`\n\nPilihan provider yang tersedia:\n• -quax\n• -pomf\n• -tmpfiles\n• -uguu\n• -x0`
                }, { quoted: msg });
                return;
            }

            config.defaultProvider = targetProvider;
            saveConfig(config);

            await sock.sendMessage(from, {
                text: `✅ *Default Provider Berhasil Diubah!*\n\nDefault provider sekarang: *-${targetProvider}*.\nKini kamu bisa langsung reply media sambil ketik \`${usedPrefix}tourl\` untuk langsung mengunggah.`
            }, { quoted: msg });
            return;
        }

        let explicitProvider = parseProvider(args);

        // 2. Cari media dari pesan yang di-reply atau pesan saat ini
        const quotedCtx = msg.message?.extendedTextMessage?.contextInfo ||
            msg.message?.[Object.keys(msg.message || {})[0]]?.contextInfo;
        const stanzaId = quotedCtx?.stanzaId;
        let rawQuoted = quotedCtx?.quotedMessage;

        if (!rawQuoted && global.messageCache && stanzaId) {
            const cached = global.messageCache.get(stanzaId);
            if (cached) rawQuoted = cached.message || cached;
        }

        const realQuoted = getRealMessage(rawQuoted);
        const realDirect = getRealMessage(msg.message);

        const mediaKeys = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage'];
        let targetMessage = null;
        let isQuoted = false;
        let foundMediaKey = null;

        if (realQuoted) {
            foundMediaKey = mediaKeys.find(k => realQuoted[k]);
            if (foundMediaKey) {
                targetMessage = realQuoted;
                isQuoted = true;
            }
        }

        if (!foundMediaKey && realDirect) {
            foundMediaKey = mediaKeys.find(k => realDirect[k]);
            if (foundMediaKey) {
                targetMessage = realDirect;
                isQuoted = false;
            }
        }

        // 3. Jika tidak ada provider eksplisit dan TIDAK ADA media -> Tampilkan Menu Penjelasan
        const durationSeconds = parseDuration(args);

        const helpText = `*Media Uploader (${usedPrefix}tourl)*

*Penggunaan:*
• Balas (reply) media dengan perintah:
  - \`${usedPrefix}tourl\` (otomatis pakai default: -${defaultProvider})
  - \`${usedPrefix}tourl -quax\`
  - \`${usedPrefix}tourl -pomf\`
  - \`${usedPrefix}tourl -tmpfiles [durasi]\`
  - \`${usedPrefix}tourl -uguu\`
  - \`${usedPrefix}tourl -x0\`
• Atau kirim media langsung dengan caption di atas.

*Pengaturan Default:*
• \`${usedPrefix}tourl set <nama provider>\`
  (Contoh: \`${usedPrefix}tourl set -x0\`)
• *Default saat ini:* \`-${defaultProvider}\`

*Pilihan Provider:*
• *-uguu*
  - Server : Uguu.se
  - Masa Aktif : 3 Jam (Temporary)
  - Batas Ukuran : Maks 128 MB

• *-pomf* (atau \`-pomf2\`)
  - Server : Pomf2 (pomf2.lain.la)
  - Masa Aktif : Semi-Permanen
  - Batas Ukuran : Maks 512 MB

• *-quax*
  - Server : Qu.ax
  - Masa Aktif : Permanen
  - Batas Ukuran : Maks 256 MB

• *-tmpfiles* (Bisa Custom Durasi)
  - Server : Tmpfiles.org
  - Masa Aktif : 60 Menit (Default), bisa diatur 1m s.d. 48h
  - Batas Ukuran : Maks 10 GB
  - Opsi Durasi : 10m, 30m, 2h, 1d (contoh: \`${usedPrefix}tourl -tmpfiles 10m\`)

• *-x0* (atau \`-x0at\`)
  - Server : x0.at
  - Masa Aktif : 3 s.d. 100 Hari (Tergantung ukuran file)
  - Batas Ukuran : Maks 1 GB (1024 MiB)

*Contoh:*
• Reply media langsung: \`${usedPrefix}tourl\`
• Reply foto ke Uguu: \`${usedPrefix}tourl -uguu\`
• Reply media ke x0.at: \`${usedPrefix}tourl -x0\`
• Reply ke Tmpfiles 10 menit: \`${usedPrefix}tourl -tmpfiles 10m\`
• Ganti default ke x0: \`${usedPrefix}tourl set -x0\`

*Catatan:*
• Output langsung berupa direct link URL hasil media yang diunggah.
• Media yang didukung: Foto, Video, Audio, Dokumen, dan Stiker.`;

        if (!explicitProvider && (!foundMediaKey || !targetMessage)) {
            await sock.sendMessage(from, { text: helpText }, { quoted: msg });
            return;
        }

        // Jika ada provider eksplisit tapi tidak ada media
        if (explicitProvider && (!foundMediaKey || !targetMessage)) {
            await sock.sendMessage(from, {
                text: `❌ *Media Tidak Ditemukan!*\n\nSilakan reply gambar, video, audio, stiker, atau dokumen dengan \`${usedPrefix}tourl -${explicitProvider}\`.`
            }, { quoted: msg });
            return;
        }

        // Tentukan provider yang akan dipakai (jika tidak ada opsi eksplisit, gunakan default)
        const provider = explicitProvider || defaultProvider;

        const mediaObj = targetMessage[foundMediaKey];

        // Tentukan tipe media untuk downloadContentFromMessage
        let downloadType = 'image';
        if (foundMediaKey === 'videoMessage') downloadType = 'video';
        else if (foundMediaKey === 'audioMessage') downloadType = 'audio';
        else if (foundMediaKey === 'stickerMessage') downloadType = 'sticker';
        else if (foundMediaKey === 'documentMessage') downloadType = 'document';

        // Tentukan MIME type dan ekstensi file yang tepat
        let mimetype = mediaObj.mimetype || '';
        if (!mimetype) {
            if (foundMediaKey === 'imageMessage') mimetype = 'image/jpeg';
            else if (foundMediaKey === 'videoMessage') mimetype = 'video/mp4';
            else if (foundMediaKey === 'audioMessage') mimetype = 'audio/mp4';
            else if (foundMediaKey === 'stickerMessage') mimetype = 'image/webp';
            else mimetype = 'application/octet-stream';
        }

        let ext = mime.extension(mimetype);
        if (!ext || ext === 'bin') {
            if (foundMediaKey === 'imageMessage') ext = 'jpg';
            else if (foundMediaKey === 'videoMessage') ext = 'mp4';
            else if (foundMediaKey === 'audioMessage') ext = 'mp3';
            else if (foundMediaKey === 'stickerMessage') ext = 'webp';
            else ext = 'bin';
        }
        if (ext === 'jpeg') ext = 'jpg';
        if (ext === 'oga') ext = 'ogg';

        let filename = mediaObj.fileName;
        if (filename) {
            filename = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
        } else {
            const prefixName = foundMediaKey.replace('Message', '').toLowerCase();
            filename = `${prefixName}_${Date.now()}.${ext}`;
        }

        await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

        if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
        const tempFilePath = path.join(TEMP_DIR, `tourl_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`);
        let downloaded = false;

        try {
            // Metode 1: downloadContentFromMessage stream langsung ke disk (0 buffer RAM)
            if (mediaObj.directPath) {
                try {
                    const stream = await downloadContentFromMessage(mediaObj, downloadType);
                    await pipeline(stream, fs.createWriteStream(tempFilePath));
                    if (fs.existsSync(tempFilePath) && fs.statSync(tempFilePath).size > 0) {
                        downloaded = true;
                    }
                } catch (e) {
                    console.log(`[TOURL] downloadContentFromMessage gagal: ${e.message}`);
                }
            }

            // Metode 2: downloadMediaMessage stream fallback ke disk
            if (!downloaded) {
                try {
                    const targetDownloadMsg = isQuoted ? {
                        key: {
                            remoteJid: from,
                            fromMe: false,
                            id: quotedCtx?.stanzaId || msg.key.id,
                            participant: quotedCtx?.participant || msg.key.participant
                        },
                        message: targetMessage
                    } : msg;
                    const fallbackStream = await downloadMediaMessage(
                        targetDownloadMsg,
                        'stream',
                        {},
                        { reuploadRequest: sock?.updateMediaMessage }
                    );
                    await pipeline(fallbackStream, fs.createWriteStream(tempFilePath));
                    if (fs.existsSync(tempFilePath) && fs.statSync(tempFilePath).size > 0) {
                        downloaded = true;
                    }
                } catch (e) {
                    console.log(`[TOURL] downloadMediaMessage gagal: ${e.message}`);
                }
            }

            if (!downloaded || !fs.existsSync(tempFilePath) || fs.statSync(tempFilePath).size === 0) {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                await sock.sendMessage(from, {
                    text: '❌ *Gagal:* Tidak dapat mengunduh media dari pesan tersebut.'
                }, { quoted: msg });
                return;
            }

            const fileSize = fs.statSync(tempFilePath).size;
            let finalUrl = '';
            let lastErr = null;

            // Prioritas 1: Offload upload ke Instabox worker untuk provider utama
            const ibResult = await instaboxClient.offloadTourlUpload({
                filePath: tempFilePath,
                provider,
                filename,
                mimetype,
                expireSeconds: durationSeconds
            });

            if (ibResult && ibResult.url) {
                finalUrl = ibResult.url;
            } else {
                // Fallback: Upload langsung dari VPS via disk stream, lalu fallback ke provider lain yang aktif
                const fallbackChain = [provider, ...['quax', 'pomf', 'tmpfiles'].filter(p => p !== provider)];
                for (const candidate of fallbackChain) {
                    try {
                        finalUrl = await uploadDirect(candidate, tempFilePath, fileSize, filename, mimetype, durationSeconds);
                        if (finalUrl) {
                            if (candidate !== provider) {
                                console.log(`[TOURL] Provider ${provider} gagal, berhasil dialihkan ke ${candidate}`);
                            }
                            break;
                        }
                    } catch (upErr) {
                        lastErr = upErr;
                        console.error(`[TOURL] Upload via ${candidate} gagal: ${upErr.message}`);
                    }
                }
            }

            if (!finalUrl) {
                throw lastErr || new Error('Tautan hasil unggah kosong.');
            }

            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            await sock.sendMessage(from, { text: finalUrl }, { quoted: msg });
        } catch (err) {
            console.error(`[TOURL ERROR] Provider: ${provider}, Error:`, err.message);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            await sock.sendMessage(from, {
                text: `❌ *Gagal Unggah:* ${err.message}`
            }, { quoted: msg });
        } finally {
            try {
                if (fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
            } catch (_) {}
        }
    }
};

