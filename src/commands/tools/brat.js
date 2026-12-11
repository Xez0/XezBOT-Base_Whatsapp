const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { runWithLimit } = require('../../lib/concurrency');
const axios = require('axios');
const webpmux = require('node-webpmux');

const TEMP_DIR = path.join(__dirname, '../../temp');
if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });

if (!global.bratReactSessions) {
    global.bratReactSessions = new Map();
}

const EMOJI_BIASA = '👍';
const EMOJI_GIF = '❤️';
const EMOJI_VIDEO = '🔥';

const BRAT_API_BASE = 'https://api.siputzx.my.id/api/m/brat';

// Fungsi Fetch Murni (Tanpa Zero Width Space)
async function fetchBrat(text, isAnimated = false) {
    let url = `${BRAT_API_BASE}?text=${encodeURIComponent(text)}&delay=500`;
    if (isAnimated) url += '&isAnimated=true';

    const response = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 15000
    });
    return Buffer.from(response.data);
}

// Fungsi Edit Pesan Progress
async function animateProgress(sock, from, key, icon, current, total, text, delay) {
    await sock.sendMessage(from, {
        text: `> ​​${icon} *${text}*`,
        edit: key
    });
}

// Fungsi Konversi FFmpeg (WebP & MP4)
function convertToWebp(inputPath, outputPath, isAnimated = false) {
    return new Promise((resolve, reject) => {
        let ffmpegCmd;
        if (isAnimated) {
            ffmpegCmd = `ffmpeg -i "${inputPath}" -vf "scale=512:512:force_original_aspect_ratio=decrease,fps=15" -loop 0 -an -vcodec libwebp -lossless 0 -q:v 40 -compression_level 6 -preset picture -y "${outputPath}"`;
        } else {
            ffmpegCmd = `ffmpeg -i "${inputPath}" -vf "scale=512:512:force_original_aspect_ratio=decrease" -vcodec libwebp -lossless 0 -compression_level 4 -q:v 50 -preset default -an -vsync 0 -y "${outputPath}"`;
        }

        exec(ffmpegCmd, (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
}

// Fungsi Injeksi Metadata EXIF (Pengganti wa-sticker-formatter)
async function addMetadata(webpPath, packname, author) {
    const img = new webpmux.Image();
    await img.load(webpPath);

    const json = {
        "sticker-pack-id": "XezBOT",
        "sticker-pack-name": packname,
        "sticker-pack-publisher": author,
        "emojis": [""]
    };

    const exifAttr = Buffer.from([0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]);
    const jsonBuff = Buffer.from(JSON.stringify(json), "utf-8");
    const exif = Buffer.concat([exifAttr, jsonBuff]);
    exif.writeUIntLE(jsonBuff.length, 14, 4);

    img.exif = exif;
    await img.save(webpPath);
}

// Fungsi Utama Generate Brat
async function generateBrat(sock, from, msg, bratText, mode) {
    let progressMsg;
    const timestamp = Date.now();

    // Tentukan semua jalur file temp untuk dibersihkan di blok finally
    const rawPath = path.join(TEMP_DIR, `raw_brat_${timestamp}.png`);
    const webpPath = path.join(TEMP_DIR, `brat_${timestamp}.webp`);
    const rawGifPath = path.join(TEMP_DIR, `raw_brat_${timestamp}.gif`);
    const rawVideoPath = path.join(TEMP_DIR, `brat_raw_${timestamp}.gif`);
    const videoPath = path.join(TEMP_DIR, `brat_${timestamp}.mp4`);

    try {
        const labels = { biasa: 'Stiker Biasa', gif: 'Stiker GIF Animasi', video: 'Video Brat' };

        progressMsg = await sock.sendMessage(from, {
            text: `⏳ *Membuat ${labels[mode]}...*`
        }, { quoted: msg });

        // =========================
        // STIKER BIASA
        // =========================
        if (mode === 'biasa') {
            const buffer = await fetchBrat(bratText, false);
            fs.writeFileSync(rawPath, buffer);

            await convertToWebp(rawPath, webpPath, false);
            
            // Suntikkan Metadata XezBOT
            await addMetadata(webpPath, 'XezBOT', msg.pushName || 'User');

            await sock.sendMessage(
                from,
                { sticker: fs.readFileSync(webpPath) },
                { quoted: msg }
            );
        }

        // =========================
        // GIF STICKER ANIMATED
        // =========================
        else if (mode === 'gif') {
            await animateProgress(sock, from, progressMsg.key, '🎥', 0, 3, 'Memproses animasi Brat...', 1500);

            let buffer;
            try {
                buffer = await fetchBrat(bratText, true);
            } catch (err) {
                await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
                await sock.sendMessage(from, { text: '❌ *Gagal mengunduh Brat API*', edit: progressMsg.key });
                return;
            }

            fs.writeFileSync(rawGifPath, buffer);

            await convertToWebp(rawGifPath, webpPath, true);
            
            // Suntikkan Metadata XezBOT
            await addMetadata(webpPath, 'XezBOT', msg.pushName || 'User');

            await sock.sendMessage(
                from,
                { sticker: fs.readFileSync(webpPath) },
                { quoted: msg }
            );
        }

        // =========================
        // VIDEO → STIKER VIDEO (Animated WebP)
        // =========================
        else if (mode === 'video') {
            await animateProgress(sock, from, progressMsg.key, '🎥', 0, 3, 'Memproses video Brat...', 1500);

            let buffer;
            try {
                buffer = await fetchBrat(bratText, true);
            } catch (err) {
                await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
                await sock.sendMessage(from, { text: '❌ *Gagal mengunduh Brat API*', edit: progressMsg.key });
                return;
            }

            fs.writeFileSync(rawVideoPath, buffer);

            // Konversi ke animated WebP stiker (bukan MP4)
            await convertToWebp(rawVideoPath, webpPath, true);
            
            // Suntikkan Metadata XezBOT
            await addMetadata(webpPath, 'XezBOT', msg.pushName || 'User');

            await sock.sendMessage(
                from,
                { sticker: fs.readFileSync(webpPath) },
                { quoted: msg }
            );
        }

        await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
        await sock.sendMessage(from, { text: `✅ *Berhasil!*`, edit: progressMsg.key });

    } catch (err) {
        console.error('Brat error:', err);
        await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
        if (progressMsg) {
            await sock.sendMessage(from, {
                text: '❌ *Gagal membuat Brat*\nTerjadi kesalahan internal/FFmpeg.',
                edit: progressMsg.key
            });
        }
    } finally {
        // Hapus semua file sementara jika ada
        [rawPath, webpPath, rawGifPath, rawVideoPath, videoPath].forEach(filePath => {
            try {
                if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            } catch (e) {}
        });
    }
}

module.exports = {
    name: 'brat',
    aliases: ['bart'],
    description: 'Buat stiker/video Brat (react emoji untuk pilih format)',

    async execute({ sock, from, args, msg, usedPrefix, sender }) {
        const actualText = args.join(' ').trim();

        if (!actualText) {
            await sock.sendMessage(from, {
                text: `> ​​❌ *T E K S   K O S O N G !*\n> \u200B\u200B_Contoh:_ \`${usedPrefix}brat halo semua\``
            }, { quoted: msg });
            return;
        }

        const choiceMsg = await sock.sendMessage(from, {
            text: `> ​​🎨 *P I L I H   F O R M A T*\n> \u200B\u200Bㅤ\n> \u200B\u200BReact pesan ini dengan emoji:\n> \u200B\u200Bㅤ\n> \u200B\u200B👍  →  Stiker Biasa\n> \u200B\u200B❤️  →  Stiker GIF Animasi\n> \u200B\u200B🔥  →  Video MP4\n> \u200B\u200Bㅤ\n> \u200B\u200B_Teks: "${actualText}"_`
        }, { quoted: msg });

        global.bratReactSessions.set(choiceMsg.key.id, {
            text: actualText,
            sender: sender,
            from: from,
            originalMsg: msg,
            timestamp: Date.now()
        });

        setTimeout(() => {
            if (global.bratReactSessions.has(choiceMsg.key.id)) {
                global.bratReactSessions.delete(choiceMsg.key.id);
            }
        }, 120000);
    },

    async handleReaction({ sock, reactionMsg }) {
        const reactedMsgId = reactionMsg.key.id;
        const emoji = reactionMsg.text;

        const session = global.bratReactSessions.get(reactedMsgId);
        if (!session) return false;

        global.bratReactSessions.delete(reactedMsgId);

        let mode = null;
        if (['👍', '👍🏻', '👍🏼', '👍🏽', '👍🏾', '👍🏿'].includes(emoji)) mode = 'biasa';
        else if (['❤️', '❤'].includes(emoji)) mode = 'gif';
        else if (emoji === '🔥') mode = 'video';

        if (!mode) {
            await sock.sendMessage(session.from, {
                text: '> ❌ _Emoji tidak dikenali. Gunakan 👍 ❤️ atau 🔥_'
            }, { quoted: session.originalMsg });
            return true;
        }

        await sock.sendMessage(session.from, {
            react: { text: "⏳", key: session.originalMsg.key }
        });

        try {
            await runWithLimit('encode', session.sender, async () => {
                await generateBrat(sock, session.from, session.originalMsg, session.text, mode);
            });
        } catch (err) {
            if (
                err.message.includes('task yang sedang berjalan') ||
                err.message.includes('overflow') ||
                err.message.includes('Timeout')
            ) {
                await sock.sendMessage(session.from, {
                    text: `> ​​⏳ *B O T   S I B U K*\n> \u200B\u200B_${err.message}_`
                }, { quoted: session.originalMsg });
            } else {
                await sock.sendMessage(session.from, {
                    react: { text: "❌", key: session.originalMsg.key }
                });
            }
        }
        return true;
    },

    EMOJI_BIASA,
    EMOJI_GIF,
    EMOJI_VIDEO
};
