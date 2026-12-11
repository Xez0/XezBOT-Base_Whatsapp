/**
 * Sticker Meme Generator — XezBOT
 * 
 * Membuat stiker meme klasik dengan teks atas/bawah (putih, border hitam tebal).
 * Gunakan: .smeme teks atas | teks bawah  (reply gambar/stiker/video)
 *          .smeme teks saja               (teks bawah saja, style klasik)
 */
const { downloadMediaMessage, downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { exec } = require('child_process');
const webpmux = require('node-webpmux');
const { runWithLimit } = require('../../lib/concurrency');

const TEMP_DIR = path.join(__dirname, '../../temp');
if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });

// ========================================
//  FONT RESOLVER
// ========================================
/**
 * Cari font bold yang tersedia untuk overlay teks meme.
 * Prioritas: bundled Impact → system DejaVu Bold → fontconfig fallback
 */
let _cachedFontArg = null;
function getFontArg() {
    if (_cachedFontArg) return _cachedFontArg;

    const windir = process.env.WINDIR || process.env.SystemRoot || 'C:/Windows';
    const candidates = [
        path.join(__dirname, '../assets/impact.ttf'),
        path.join(__dirname, '../assets/Impact.ttf'),
        path.join(windir, 'Fonts/Impact.ttf'),
        path.join(windir, 'Fonts/impact.ttf'),
        path.join(windir, 'Fonts/arialbd.ttf'),
        path.join(windir, 'Fonts/Arial.ttf'),
        '/usr/share/fonts/truetype/msttcorefonts/Impact.ttf',
        '/usr/share/fonts/truetype/msttcorefonts/impact.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf',
        '/usr/local/share/fonts/Impact.ttf',
        '/usr/local/share/fonts/DejaVuSans-Bold.ttf',
    ];

    for (const p of candidates) {
        if (fs.existsSync(p)) {
            // FFmpeg drawtext filter needs escaping for backslashes and colons (especially on Windows)
            const escapedPath = p.replace(/\\/g, '/').replace(/:/g, '\\:');
            _cachedFontArg = `fontfile='${escapedPath}':`;
            console.log(`[SMEME] Font ditemukan: ${p} (escaped: ${escapedPath})`);
            return _cachedFontArg;
        }
    }

    // Fallback: fontconfig name (membutuhkan FFmpeg dengan --enable-libfontconfig)
    console.log('[SMEME] Tidak ada font file ditemukan, menggunakan fontconfig fallback: Sans');
    _cachedFontArg = 'font=Sans:';
    return _cachedFontArg;
}

// Helper untuk escape path pada filter FFmpeg (Windows & Linux)
function escapeFfmpegPath(p) {
    return p.replace(/\\/g, '/').replace(/:/g, '\\:');
}

// ========================================
//  DYNAMIC FONT SIZE
// ========================================
function calcFontSize(text) {
    if (!text) return 48;
    const len = text.length;
    if (len <= 12) return 48;
    if (len <= 18) return 42;
    if (len <= 25) return 36;
    if (len <= 35) return 28;
    if (len <= 50) return 22;
    return 18;
}

// ========================================
//  EXIF METADATA INJECTOR
// ========================================
async function addMetadata(webpPath, packname, author) {
    const img = new webpmux.Image();
    await img.load(webpPath);

    const json = {
        "sticker-pack-id": "XezBOT",
        "sticker-pack-name": packname,
        "sticker-pack-publisher": author,
        "emojis": ["😂"]
    };

    const exifAttr = Buffer.from([0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]);
    const jsonBuff = Buffer.from(JSON.stringify(json), "utf-8");
    const exif = Buffer.concat([exifAttr, jsonBuff]);
    exif.writeUIntLE(jsonBuff.length, 14, 4);

    img.exif = exif;
    await img.save(webpPath);
}

// ========================================
//  COMMAND
// ========================================
module.exports = {
    name: 'smeme',
    aliases: ['meme'],
    description: 'Buat stiker meme dengan teks atas/bawah (reply gambar/stiker/video)',

    async execute({ sock, from, msg, args, usedPrefix, sender }) {
        const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        const imageMessage = msg.message?.imageMessage || quotedMsg?.imageMessage;
        const videoMessage = msg.message?.videoMessage || quotedMsg?.videoMessage;
        const stickerMessage = quotedMsg?.stickerMessage;

        const isHelp = args.some(a => ['-h', '--help', '-help', 'help', '-?'].includes(String(a).toLowerCase()));
        const helpText = `*Sticker Meme Generator (.smeme)*

*Penggunaan:*
Balas (reply) gambar, stiker, atau video (<10 detik):
• ${usedPrefix}smeme <teks atas> | <teks bawah>
• ${usedPrefix}smeme <teks bawah>
• ${usedPrefix}smeme <teks atas> |

*Contoh:*
• ${usedPrefix}smeme KETIKA KAMU | KETIDURAN
• ${usedPrefix}smeme KETIKA KAMU LUPA PR
• ${usedPrefix}smeme KETIKA KAMU KETIDURAN |

*Format Teks:*
• *Teks atas & bawah :* Pisahkan dengan tanda \`|\`
• *Teks bawah saja   :* Tulis teks tanpa tanda \`|\`
• *Teks atas saja    :* Beri tanda \`|\` di akhir kalimat

*Catatan:*
• Durasi video maksimal 10 detik untuk stiker animasi.
• Ukuran font otomatis disesuaikan secara proporsional.`;

        // Bantuan langsung (-h / --help) atau jika dipanggil tanpa media
        if (isHelp || (!imageMessage && !stickerMessage && !videoMessage)) {
            await sock.sendMessage(from, { text: helpText }, { quoted: msg });
            return;
        }

        // Durasi video maksimal 10 detik
        if (videoMessage && videoMessage.seconds > 10) {
            await sock.sendMessage(from, {
                text: '❌ *Gagal:* Durasi video maksimal 10 detik untuk dijadikan stiker meme.'
            }, { quoted: msg });
            return;
        }

        // Validasi teks
        const memeText = args.join(' ').trim();
        if (!memeText) {
            await sock.sendMessage(from, {
                text: `❌ *Teks Kosong!*\n\nMasukkan teks meme yang ingin dibuat.\n\n*Contoh:*\n• \`${usedPrefix}smeme KETIKA | KAMU LUPA PR\`\n• \`${usedPrefix}smeme KETIKA KAMU KETIDURAN\``
            }, { quoted: msg });
            return;
        }

        let topText = '';
        let bottomText = '';
        if (memeText.includes('|')) {
            const parts = memeText.split('|').map(s => s.trim());
            topText = parts[0] || '';
            bottomText = parts.slice(1).join(' ').trim() || '';
        } else {
            bottomText = memeText;
        }

        await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

        const tmpId = crypto.randomBytes(4).toString('hex');
        const ext = videoMessage ? '.mp4' : (stickerMessage ? '.webp' : '.png');
        const tmpIn = path.join(TEMP_DIR, `meme_in_${tmpId}${ext}`);
        const tmpOut = path.join(TEMP_DIR, `meme_out_${tmpId}.webp`);
        const topTextFile = path.join(TEMP_DIR, `meme_top_${tmpId}.txt`);
        const bottomTextFile = path.join(TEMP_DIR, `meme_bot_${tmpId}.txt`);
        const allTempFiles = [tmpIn, tmpOut, topTextFile, bottomTextFile];

        try {
            await runWithLimit('encode', sender, async () => {
                // ── Download Media ──
                let buffer;
                if (imageMessage) {
                    const mediaMsg = (imageMessage === msg.message?.imageMessage)
                        ? msg
                        : { ...msg, message: { imageMessage: quotedMsg.imageMessage } };
                    buffer = await downloadMediaMessage(mediaMsg, 'buffer', {});
                } else if (videoMessage) {
                    const mediaMsg = (videoMessage === msg.message?.videoMessage)
                        ? msg
                        : { ...msg, message: { videoMessage: quotedMsg.videoMessage } };
                    buffer = await downloadMediaMessage(mediaMsg, 'buffer', {});
                } else if (stickerMessage) {
                    try {
                        const stream = await downloadContentFromMessage(stickerMessage, 'sticker');
                        let chunks = [];
                        for await (const chunk of stream) chunks.push(chunk);
                        buffer = Buffer.concat(chunks);
                    } catch (e) {
                        console.log('[SMEME] downloadContentFromMessage fallback:', e.message);
                        const stickerMsg = { ...msg, message: { stickerMessage: quotedMsg.stickerMessage } };
                        buffer = await downloadMediaMessage(stickerMsg, 'buffer', {});
                    }
                }

                if (!buffer || buffer.length < 100) throw new Error('Gagal mengunduh media');
                fs.writeFileSync(tmpIn, buffer);

                // ── Build FFmpeg Filter Chain ──
                const fontArg = getFontArg();
                
                // Jaga rasio gambar dengan padding transparan (color=black@0) agar background tidak hitam
                let filterParts = [
                    'scale=512:512:force_original_aspect_ratio=decrease',
                    'pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0'
                ];

                if (videoMessage) {
                    filterParts.push('fps=10');
                }

                // Teks atas
                if (topText) {
                    const fontSize = calcFontSize(topText);
                    const processedText = topText.toUpperCase().replace(/%/g, '%%');
                    fs.writeFileSync(topTextFile, processedText);
                    const escapedTopPath = escapeFfmpegPath(topTextFile);
                    filterParts.push(
                        `drawtext=${fontArg}textfile='${escapedTopPath}':fontsize=${fontSize}:fontcolor=white:borderw=4:bordercolor=black:x=(w-text_w)/2:y=12`
                    );
                }

                // Teks bawah
                if (bottomText) {
                    const fontSize = calcFontSize(bottomText);
                    const processedText = bottomText.toUpperCase().replace(/%/g, '%%');
                    fs.writeFileSync(bottomTextFile, processedText);
                    const escapedBottomPath = escapeFfmpegPath(bottomTextFile);
                    filterParts.push(
                        `drawtext=${fontArg}textfile='${escapedBottomPath}':fontsize=${fontSize}:fontcolor=white:borderw=4:bordercolor=black:x=(w-text_w)/2:y=h-th-12`
                    );
                }

                // ── Execute FFmpeg ──
                const filterChain = filterParts.join(',');
                let ffmpegCmd;
                if (videoMessage) {
                    ffmpegCmd = `ffmpeg -i "${tmpIn}" -vf "${filterChain}" -vcodec libwebp -lossless 0 -q:v 30 -preset default -loop 0 -an -vsync 0 -pix_fmt yuva420p -y "${tmpOut}"`;
                } else {
                    ffmpegCmd = `ffmpeg -i "${tmpIn}" -vf "${filterChain}" -vcodec libwebp -lossless 0 -q:v 50 -preset default -an -vsync 0 -pix_fmt yuva420p -y "${tmpOut}"`;
                }
                console.log(`[SMEME] Executing FFmpeg...`);

                await new Promise((resolve, reject) => {
                    exec(ffmpegCmd, { timeout: 45000 }, (err, stdout, stderr) => {
                        if (err) {
                            console.error('[SMEME] FFmpeg error:', stderr?.slice(-300));
                            reject(new Error('FFmpeg gagal memproses media'));
                        } else {
                            resolve();
                        }
                    });
                });

                if (!fs.existsSync(tmpOut)) throw new Error('FFmpeg output file not found');

                // ── Inject EXIF & Send Sticker ──
                await addMetadata(tmpOut, 'XezBOT Meme', msg.pushName || 'User');
                await sock.sendMessage(from, { sticker: fs.readFileSync(tmpOut) }, { quoted: msg });
                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
            });
        } catch (err) {
            console.error('[SMEME] Error:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });

            if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
                await sock.sendMessage(from, { text: `⏳ *Bot Sibuk*\n_${err.message}_` }, { quoted: msg });
            } else {
                await sock.sendMessage(from, { text: '❌ *Gagal membuat stiker meme. Coba lagi.*' }, { quoted: msg });
            }
        } finally {
            // Cleanup semua file sementara
            for (const f of allTempFiles) {
                try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch (e) {}
            }
        }
    }
};

