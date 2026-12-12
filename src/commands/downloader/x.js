const path = require('path');
const fs = require('fs');
const util = require('util');
const { exec } = require('child_process');
const execPromise = util.promisify(exec);
const { runWithLimit } = require('../../lib/concurrency');
const instaboxClient = require('../../lib/instaboxClient');

const execPrefix = process.platform === 'win32' ? '' : 'exec nice -n 15 ';

if (!global.downloadCounter) global.downloadCounter = 0;

function formatDuration(sec) {
    if (!sec || isNaN(sec) || sec <= 0) return '00:00';
    const s = Math.round(sec);
    const m = Math.floor(s / 60);
    const remS = s % 60;
    if (m >= 60) {
        const h = Math.floor(m / 60);
        const remM = m % 60;
        return `${h}:${String(remM).padStart(2, '0')}:${String(remS).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(remS).padStart(2, '0')}`;
}

function formatSize(bytes) {
    if (!bytes || isNaN(bytes)) return 'Unknown';
    if (bytes < 1000) return `${bytes} B`;
    if (bytes < 1000 * 1000) return `${(bytes / 1000).toFixed(1)} KB`;
    return `${(bytes / (1000 * 1000)).toFixed(1)} MB`;
}

function createProgressBar(percent, width = 20) {
    const p = Math.min(100, Math.max(0, Math.round(percent)));
    const filled = Math.round(width * p / 100);
    const empty = width - filled;
    return `[${'█'.repeat(filled)}${'░'.repeat(empty)}] ${p}%`;
}

function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

function isImageBuffer(buffer) {
    if (!buffer || buffer.length < 4) return false;
    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) return true; // JPEG
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) return true; // PNG
    if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
        buffer.length >= 12 && buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50) return true; // WEBP
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) return true; // GIF
    return false;
}

function isValidMP4File(filepath) {
    try {
        if (!fs.existsSync(filepath)) return false;
        const stats = fs.statSync(filepath);
        if (stats.size < 1000) return false;
        const fd = fs.openSync(filepath, 'r');
        const buf = Buffer.alloc(16);
        fs.readSync(fd, buf, 0, 16, 0);
        fs.closeSync(fd);
        return buf.includes(Buffer.from([0x66, 0x74, 0x79, 0x70]));
    } catch (e) {
        return false;
    }
}

function getVideoInfo(filepath) {
    return new Promise((resolve) => {
        const cmd = `ffprobe -v error -show_entries format=duration -show_entries stream=index,codec_type,codec_name,pix_fmt,width,height,r_frame_rate,duration -show_entries stream_tags=rotate -show_entries stream_side_data=rotation -of json "${filepath}"`;
        exec(cmd, { timeout: 10000 }, (err, stdout) => {
            if (err || !stdout.trim()) {
                return resolve({ width: 0, height: 0, rawWidth: 0, rawHeight: 0, rotation: 0, hasRotation: false, codec: 'unknown', pix_fmt: '', duration: 0, fps: 30, videoDuration: 0, audioDuration: 0, effectiveDuration: 0, needsTrim: false });
            }
            try {
                const info = JSON.parse(stdout.trim());
                const streams = info.streams || [];
                const vStream = streams.find(s => s.codec_type === 'video') || streams[0];
                const aStream = streams.find(s => s.codec_type === 'audio');

                let fps = 30;
                const rFrameRate = vStream?.r_frame_rate;
                if (rFrameRate) {
                    const parts = rFrameRate.split('/');
                    if (parts.length === 2 && parseFloat(parts[1]) > 0) {
                        fps = parseFloat(parts[0]) / parseFloat(parts[1]);
                    } else if (parts.length === 1) {
                        fps = parseFloat(parts[0]);
                    }
                }
                if (isNaN(fps) || fps <= 0 || fps > 120) fps = 30;

                const vDur = parseFloat(vStream?.duration) || 0;
                const aDur = parseFloat(aStream?.duration) || 0;
                const fDur = parseFloat(info.format?.duration) || 0;

                let effDur = 0;
                let needsTrim = false;
                if (vDur > 0 && aDur > 0) {
                    if (Math.abs(vDur - aDur) > 2.0) {
                        effDur = Math.min(vDur, aDur);
                        needsTrim = true;
                    } else {
                        effDur = vDur || aDur;
                    }
                } else if (vDur > 0) {
                    effDur = vDur;
                } else if (aDur > 0) {
                    effDur = aDur;
                } else {
                    effDur = fDur;
                }

                let rotation = 0;
                if (vStream?.side_data_list) {
                    const s = vStream.side_data_list.find(x => x.rotation !== undefined);
                    if (s) rotation = parseInt(s.rotation) || 0;
                }
                if (!rotation && vStream?.tags?.rotate) {
                    rotation = parseInt(vStream.tags.rotate) || 0;
                }
                const hasRotation = Math.abs(rotation) === 90 || Math.abs(rotation) === 270;
                const rawWidth = parseInt(vStream?.width) || 0;
                const rawHeight = parseInt(vStream?.height) || 0;
                const visualWidth = hasRotation ? rawHeight : rawWidth;
                const visualHeight = hasRotation ? rawWidth : rawHeight;

                resolve({
                    codec: (vStream?.codec_name || 'unknown').toLowerCase(),
                    pix_fmt: (vStream?.pix_fmt || '').toLowerCase(),
                    width: visualWidth,
                    height: visualHeight,
                    rawWidth,
                    rawHeight,
                    rotation,
                    hasRotation,
                    duration: fDur,
                    videoDuration: vDur,
                    audioDuration: aDur,
                    effectiveDuration: effDur,
                    needsTrim,
                    fps
                });
            } catch (e) {
                resolve({ width: 0, height: 0, rawWidth: 0, rawHeight: 0, rotation: 0, hasRotation: false, codec: 'unknown', pix_fmt: '', duration: 0, fps: 30, videoDuration: 0, audioDuration: 0, effectiveDuration: 0, needsTrim: false });
            }
        });
    });
}

async function getVideoFPS(filePath) {
    try {
        const { stdout } = await execPromise(`ffprobe -v error -select_streams v -of default=noprint_wrappers=1:nokey=1 -show_entries stream=r_frame_rate "${filePath}"`, { timeout: 10000 });
        if (stdout) {
            const parts = stdout.trim().split('/');
            if (parts.length === 2 && parseFloat(parts[1]) > 0) {
                const fps = parseFloat(parts[0]) / parseFloat(parts[1]);
                return fps.toFixed(1).replace('.0', '');
            } else if (parts.length === 1) {
                return parseFloat(parts[0]).toFixed(1).replace('.0', '');
            }
        }
    } catch (e) {
        try {
            const { stderr } = await execPromise(`ffmpeg -i "${filePath}" 2>&1`, { timeout: 10000 });
            const match = stderr.match(/(\d+(?:\.\d+)?)\s*fps/i);
            if (match) return match[1];
        } catch (err) { }
    }
    return null;
}

async function encodeVideo(inputPath, outputPath, onProgress, options = {}) {
    const { hasDownscale, hasSmallsize, customFps, force60Fps } = options;
    try {
        const info = await getVideoInfo(inputPath);
        const totalDuration = info.effectiveDuration || info.duration || 0;
        let detectedFps = info.fps || 30;

        const fpsRes = await getVideoFPS(inputPath);
        if (fpsRes && !isNaN(parseFloat(fpsRes))) detectedFps = parseFloat(fpsRes);

        const originalSizeBytes = fs.statSync(inputPath).size;
        const actualWidth = info.width || 0;
        const actualHeight = info.height || 0;
        const codec = info.codec;
        const pixFmt = info.pix_fmt;

        const isAlreadyH264 = codec === 'h264';
        const isStandardPixFmt = pixFmt === 'yuv420p';
        const shouldCap60 = force60Fps && detectedFps > 60;
        const isSafeFps = !shouldCap60;
        const isUnderLimit = originalSizeBytes <= 2000 * 1024 * 1024;

        const trimArg = (info.needsTrim && info.effectiveDuration > 0) ? `-t ${info.effectiveDuration.toFixed(2)} ` : '';

        // PATH A: SMART FAST REMUX (Kualitas 100% Asli Kristal HD, Tanpa Re-encode, Anti-Burik)
        if (isAlreadyH264 && isStandardPixFmt && isSafeFps && isUnderLimit && !hasDownscale && !hasSmallsize && !info.hasRotation && !customFps) {
            try {
                const remuxCmd = `${execPrefix}ffmpeg -err_detect ignore_err -i "${inputPath}" ${trimArg}-map 0:v:0 -map 0:a:0? -c copy -avoid_negative_ts make_zero -movflags +faststart -y "${outputPath}" 2>&1`;
                const remuxTimeout = Math.max(300000, Math.ceil(originalSizeBytes / (1024 * 1024)) * 3000);
                await execPromise(remuxCmd, { timeout: remuxTimeout });
                if (fs.existsSync(outputPath) && fs.statSync(outputPath).size >= 1000 && isValidMP4File(outputPath)) {
                    if (onProgress) onProgress(100);
                    return { success: true, size: fs.statSync(outputPath).size, isRemux: true };
                }
            } catch (e) {
                console.warn('[X-REMUX] Remux gagal, fallback ke transcode:', e.message?.slice(0, 100));
                if (fs.existsSync(outputPath)) {
                    try { fs.unlinkSync(outputPath); } catch (err) {}
                }
            }
        }

        // PATH B: SMART TRANSCODE
        let outputFps = customFps ? customFps : (shouldCap60 ? 60 : Math.round(detectedFps));
        if (outputFps <= 0) outputFps = 30;

        const maxDim = Math.max(actualWidth, actualHeight);
        const h264Profile = 'high';
        const h264Level = (maxDim > 1920 || outputFps > 60) ? '5.1' : ((outputFps > 30 || maxDim >= 1920) ? '4.2' : '4.0');
        const reliableDuration = (info.duration > 3 ? info.duration : (totalDuration > 3 ? totalDuration : 0)) || 10;

        let qualityParams = '';
        if (hasSmallsize) {
            let targetVideoBitrate = totalDuration > 0
                ? Math.max(150000, Math.floor(((14 * 1024 * 1024 * 8) / totalDuration) - 143000))
                : 800000;
            let targetVBitrateK = Math.floor(targetVideoBitrate / 1000);
            qualityParams = `-c:v libx264 -profile:v ${h264Profile} -level:v ${h264Level} -crf 26 -maxrate ${Math.round(targetVBitrateK * 1.5)}k -bufsize ${targetVBitrateK * 3}k -preset veryfast`;
        } else if (hasDownscale) {
            if (originalSizeBytes > 98 * 1024 * 1024) {
                let targetVideoBitrate = totalDuration > 0
                    ? Math.max(500000, Math.floor(((90 * 1024 * 1024 * 8) / totalDuration) - 143000))
                    : 2000000;
                let targetVBitrateK = Math.floor(targetVideoBitrate / 1000);
                qualityParams = `-c:v libx264 -profile:v ${h264Profile} -level:v ${h264Level} -crf 22 -maxrate ${Math.round(targetVBitrateK * 1.3)}k -bufsize ${targetVBitrateK * 2}k -preset veryfast`;
            } else {
                qualityParams = `-c:v libx264 -profile:v ${h264Profile} -level:v ${h264Level} -crf 20 -preset veryfast -maxrate 6000k -bufsize 12000k`;
            }
        } else {
            const origBitrateBps = Math.floor((originalSizeBytes * 8) / reliableDuration);
            const origBitrateK = Math.floor(origBitrateBps / 1000);
            const maxTargetBitrateK = reliableDuration > 5 
                ? Math.max(1500, Math.floor(((93 * 1024 * 1024 * 8) / reliableDuration) / 1000) - 128) 
                : 50000;
            const safeMaxrateK = Math.min(maxTargetBitrateK, Math.max(6000, Math.round(origBitrateK * 1.5)));
            const safeBufsizeK = safeMaxrateK * 2;
            qualityParams = `-c:v libx264 -profile:v ${h264Profile} -level:v ${h264Level} -crf 17 -preset faster -maxrate ${safeMaxrateK}k -bufsize ${safeBufsizeK}k`;
        }

        const scaleFilter = 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
        const fpsFilter = (outputFps && Math.abs(detectedFps - outputFps) > 0.5) ? `,fps=${outputFps}` : '';
        const ffmpegCmd = `${execPrefix}ffmpeg -loglevel warning -stats -threads 2 -err_detect ignore_err -i "${inputPath}" ${trimArg}${qualityParams} -vf "${scaleFilter}${fpsFilter}" -pix_fmt yuv420p -c:a aac -b:a 128k -ar 44100 -ac 2 -movflags +faststart -y "${outputPath}" 2>&1`;

        return new Promise((resolve) => {
            const ffmpegProcess = exec(ffmpegCmd, { timeout: 900000, maxBuffer: 10 * 1024 * 1024 });
            let lastProgress = 0;

            if (!global.activeProcesses) global.activeProcesses = new Map();
            if (options.sender) global.activeProcesses.set(options.sender, ffmpegProcess);

            let ffmpegTail = '';
            ffmpegProcess.stdout.on('data', (data) => {
                ffmpegTail = (ffmpegTail + data.toString()).slice(-1500);
                if (options.sender && global.cancelledUsers?.has(options.sender)) {
                    ffmpegProcess.kill('SIGKILL');
                    return;
                }
                const timeMatch = data.toString().match(/time=(\d{2}):(\d{2}):(\d{2})\.(\d{2})/);
                if (timeMatch && totalDuration > 0) {
                    const currentTime = parseInt(timeMatch[1]) * 3600 + parseInt(timeMatch[2]) * 60 + parseInt(timeMatch[3]) + parseInt(timeMatch[4]) / 100;
                    const percent = Math.min(99, Math.round((currentTime / totalDuration) * 100));
                    if (percent > lastProgress && percent - lastProgress >= 5) {
                        lastProgress = percent;
                        if (onProgress) onProgress(percent);
                    }
                }
            });

            ffmpegProcess.on('close', (code) => {
                if (options.sender) global.activeProcesses.delete(options.sender);
                const isFileOk = fs.existsSync(outputPath) && fs.statSync(outputPath).size >= 1000 && isValidMP4File(outputPath);
                if (isFileOk) {
                    if (onProgress) onProgress(100);
                    resolve({ success: true, size: fs.statSync(outputPath).size, isRemux: false });
                } else {
                    resolve({ success: false, size: 0 });
                }
            });

            ffmpegProcess.on('error', () => resolve({ success: false, size: 0 }));
        });
    } catch (err) {
        return { success: false, size: 0 };
    }
}

const TEMP_DIR = path.join(__dirname, '../../temp');
if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
}

// SaveNow API
const SAVENOW_HOST = 'https://p.savenow.to';
let API_KEYS = [];
try {
    API_KEYS = ({ SAVENOW_API_KEYS: (process.env.SAVENOW_API_KEYS || '').split(',').map(s => s.trim()).filter(Boolean) }).SAVENOW_API_KEYS || [];
} catch (e) {
    console.error('[X] Gagal membaca keys.json:', e.message);
}
let currentKeyIndex = 0;

function getNextKey() {
    if (!API_KEYS.length) return null;
    const key = API_KEYS[currentKeyIndex];
    currentKeyIndex = (currentKeyIndex + 1) % API_KEYS.length;
    return key;
}

async function downloadViaSaveNow(xUrl, onProgress) {
    const apikey = getNextKey();
    if (!apikey) return null;
    try {
        const apiUrl = `${SAVENOW_HOST}/ajax/download.php?url=${encodeURIComponent(xUrl)}&format=720&apikey=${apikey}`;
        const response = await fetch(apiUrl, { signal: AbortSignal.timeout(20000) });
        
        if (response.status === 429) return null;
        if (!response.ok) return null;
        
        const data = await response.json();
        if (!data || !data.success) return null;
        
        if (data.download_url) {
            return { url: data.download_url, title: data.title || null };
        }
        
        if (data.id || data.progress_url) {
            const jobId = data.id || (data.progress_url ? data.progress_url.split('id=')[1] : null);
            if (!jobId) return null;
            
            for (let i = 0; i < 15; i++) {
                await sleep(2500);
                const progressResp = await fetch(`${SAVENOW_HOST}/ajax/progress.php?id=${jobId}`, { signal: AbortSignal.timeout(10000) });
                if (!progressResp.ok) continue;
                const progressData = await progressResp.json();
                if (!progressData) continue;

                if (progressData.download_url) {
                    return { url: progressData.download_url, title: data.title || null };
                }

                const statusText = String(progressData.text || '');
                const isJobFailed =
                    progressData.success === false ||
                    /fail|error|gagal|invalid|private|unavailable|not found/i.test(statusText) ||
                    (progressData.progress >= 1000 && !progressData.download_url);
                if (isJobFailed) {
                    return null;
                }
                
                if (progressData.progress !== undefined) {
                    const percent = Math.round(progressData.progress / 10);
                    if (onProgress) await onProgress(percent, statusText);
                }
            }
            return null;
        }
    } catch (e) {
        if (e.message === 'Dibatalkan') throw e;
        console.error(`[X] SaveNow error:`, e.message);
    }
    return null;
}

module.exports = {
    name: 'x',
    aliases: ['twitter', 'tw', 'xdl'],
    description: 'Download X/Twitter Video & Photo',
    async execute({ sock, from, args, msg, usedPrefix, sender }) {
        if (args.length === 0) {
            const helpText = `*X / Twitter Downloader (.x)*

*Penggunaan:*
• ${usedPrefix}x <link>
• ${usedPrefix}x <link> --downscale
• ${usedPrefix}x <link> --smallsize

*Contoh:*
• ${usedPrefix}x https://x.com/username/status/123456789`;
            await sock.sendMessage(from, { text: helpText }, { quoted: msg });
            return;
        }

        const urlArg = args.find(a => a.includes('x.com') || a.includes('twitter.com'));
        if (!urlArg) {
            await sock.sendMessage(from, { 
                text: `❌ Link tidak valid. Masukkan link X/Twitter yang valid.` 
            }, { quoted: msg });
            return;
        }
        const url = urlArg;
        const hasDownscale = args.some(arg => ['--downscale', '-downscale', '--down', '-down', '--compress', '-compress', '--sd', '-sd'].includes(arg.toLowerCase()));
        const hasSmallsize = args.some(arg => ['--smallsize', '-smallsize', '--small', '-small', '--mini', '-mini'].includes(arg.toLowerCase()));
        
        const fpsArg = args.find(a => a.startsWith('--fps='));
        const customFps = fpsArg ? parseInt(fpsArg.split('=')[1]) : null;
        const force60Fps = args.some(arg => ['-60fps', '--60fps', '-60', '--60', '-fps60', '--fps60'].includes(arg.toLowerCase()));

        const { pools } = require('../../lib/concurrency');
        if (pools.download.active === 0 && pools.download.queue.length === 0) {
            global.downloadCounter = 0;
        }
        global.downloadCounter = (global.downloadCounter || 0) + 1;
        const queueId = `#${global.downloadCounter}`;

        // ── CONCURRENCY CONTROL ──
        await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } });
        try {
            await runWithLimit('download', sender, async () => {
                await this._doDownload(sock, msg, from, url, { hasDownscale, hasSmallsize, customFps, force60Fps, queueId, sender });
            }, from);
        } catch (err) {
            if (err.message === 'Dibatalkan') {
                await sock.sendMessage(from, { react: { text: "🛑", key: msg.key } }).catch(() => {});
            } else if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
                const { getBotBusyMessage } = require('../../lib/concurrency');
                await sock.sendMessage(from, { 
                    text: getBotBusyMessage(err.message, usedPrefix)
                }, { quoted: msg });
            } else {
                await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
                await sock.sendMessage(from, { text: '❌ *Terjadi Kesalahan*' }, { quoted: msg });
            }
        }
    },

    async _doDownload(sock, msg, from, url, options = {}) {
        const { hasDownscale, hasSmallsize, customFps, queueId = '#X', sender } = options;
        let progressMsg;
        const timestamp = Date.now();
        const outputPath = path.join(TEMP_DIR, `x_${timestamp}.mp4`);
        
        try {
            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // 1. Initial animation mengikuti TikTok
            progressMsg = await sock.sendMessage(from, { 
                text: `[ID: ${queueId}] ⏳ *Memproses URL X/Twitter...*` 
            }, { quoted: msg });

            const tweetMatch = url.match(/status\/(\d+)/i);
            const tweetId = tweetMatch ? tweetMatch[1] : null;

            // 1. Fetch metadata via FxTwitter API
            let fxData = null;
            if (tweetId) {
                try {
                    const fxResp = await fetch(`https://api.fxtwitter.com/i/status/${tweetId}`, {
                        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
                        signal: AbortSignal.timeout(10000)
                    });
                    if (fxResp.ok) {
                        const json = await fxResp.json();
                        if (json.code === 200 && json.tweet) {
                            fxData = json.tweet;
                        }
                    }
                } catch (e) {
                    console.log('[X] fxtwitter error:', e.message);
                }
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // Tentukan Author Handle (format @handle persis TikTok)
            const authorHandle = fxData?.author?.screen_name 
                ? `@${fxData.author.screen_name.replace(/^@/, '')}` 
                : '@x';

            let rawCaption = (fxData?.text || '').trim();
            if (rawCaption.startsWith('http://') || rawCaption.startsWith('https://')) {
                rawCaption = '';
            }

            // ── 2. JIKA KONTENNYA ADALAH FOTO (Photos) ──
            const photos = fxData?.media?.photos || [];
            if (photos.length > 0) {
                if (photos.length > 1) {
                    await sock.sendMessage(from, { 
                        text: `[ID: ${queueId}] 📸 *Slideshow Terdeteksi*\nMengirim ${photos.length} gambar...`, 
                        edit: progressMsg.key 
                    });
                } else {
                    await sock.sendMessage(from, { 
                        text: `[ID: ${queueId}] 📥 *Mengunduh gambar...*`, 
                        edit: progressMsg.key 
                    });
                }

                const downloadedPhotos = [];
                let totalBytes = 0;

                for (let i = 0; i < photos.length; i++) {
                    if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                    const photoObj = photos[i];
                    const photoUrl = photoObj.url;
                    const photoTempPath = path.join(TEMP_DIR, `x_${timestamp}_${i}.jpg`);

                    try {
                        const imgResp = await fetch(photoUrl, {
                            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
                            signal: AbortSignal.timeout(30000)
                        });
                        if (!imgResp.ok) continue;
                        const imgBuf = Buffer.from(await imgResp.arrayBuffer());
                        fs.writeFileSync(photoTempPath, imgBuf);
                        totalBytes += fs.statSync(photoTempPath).size;
                        downloadedPhotos.push(photoTempPath);
                    } catch(e) {}
                }

                if (downloadedPhotos.length === 0) {
                    throw new Error('Gagal mengunduh foto dari tweet ini.');
                }

                const sizeText = formatSize(totalBytes);

                // Layout teks rapih persis format TikTok
                let photoText = '';
                if (downloadedPhotos.length > 1) {
                    const slideLines = [
                        '                *[ X / T W I T T E R ]*',
                        '',
                        `Author       : ${authorHandle}`,
                        `Type         : Slideshow`,
                        `Images       : ${downloadedPhotos.length}/${photos.length}`,
                        `Ukuran       : ${sizeText}`
                    ];
                    photoText = slideLines.join('\n');
                } else {
                    const photoLines = [
                        '                *[ X / T W I T T E R ]*',
                        '',
                        `Author       : ${authorHandle}`,
                        `Type         : Photo`,
                        `Ukuran       : ${sizeText}`
                    ];
                    photoText = photoLines.join('\n');
                }

                if (rawCaption) {
                    photoText += `\n\n*[ Caption ]*\n${rawCaption}`;
                }
                photoText += '\n\n> _*XezBOT*_';

                // Animasi Mengirim gambar
                await sock.sendMessage(from, { text: `[ID: ${queueId}] 🚀 *Mengirim gambar ke chat...*`, edit: progressMsg.key });

                // Hapus pesan progress sebelum kirim
                await sock.sendMessage(from, { delete: progressMsg.key });

                // WAJIB PISAH: Kirim teks rincian terlebih dahulu (quoted)
                await sock.sendMessage(from, { text: photoText }, { quoted: msg });

                // WAJIB PISAH: Kirim foto tanpa caption
                for (let i = 0; i < downloadedPhotos.length; i++) {
                    if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                    const photoTempPath = downloadedPhotos[i];
                    await sock.sendMessage(from, { image: { url: photoTempPath } }, { quoted: msg });
                    try { fs.unlinkSync(photoTempPath); } catch(e) {}

                    if (downloadedPhotos.length > 1 && i < downloadedPhotos.length - 1) {
                        await sleep(1500);
                    }
                }

                await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
                return;
            }

            // ── 3. JIKA KONTENNYA VIDEO: PRIORITASKAN DIRECT DOWNLOAD DARI FXTWITTER (Cepat, 1-2 detik) ──
            const fxVideos = fxData?.media?.videos || [];
            let downloadResult = null;

            if (fxVideos.length > 0) {
                // Pilih video dengan resolusi terbaik
                let bestVideo = fxVideos[0];
                for (const v of fxVideos) {
                    if ((v.width || 0) * (v.height || 0) > (bestVideo.width || 0) * (bestVideo.height || 0)) {
                        bestVideo = v;
                    }
                }

                await sock.sendMessage(from, { 
                    text: `[ID: ${queueId}] 📥 *Mengunduh video...*`, 
                    edit: progressMsg.key 
                });

                try {
                    const vidResp = await fetch(bestVideo.url, {
                        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
                        signal: AbortSignal.timeout(60000)
                    });
                    if (vidResp.ok) {
                        const vidBuf = Buffer.from(await vidResp.arrayBuffer());
                        if (vidBuf.length > 1000) {
                            fs.writeFileSync(outputPath, vidBuf);
                            downloadResult = { url: outputPath, directUrl: bestVideo.url, isLocal: true, author: authorHandle, caption: fxData.text || '' };
                        }
                    }
                } catch (e) {
                    console.log('[X] direct video download error:', e.message);
                }
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // ── 4. FALLBACK: Jika FxTwitter video tidak ada/gagal, coba yt-dlp ──
            if (!downloadResult) {
                await sock.sendMessage(from, { 
                    text: `[ID: ${queueId}] 📥 *Mengunduh video...*`, 
                    edit: progressMsg.key 
                });

                try {
                    const cookiesPath = path.join(__dirname, '../../cookies_x.txt');
                    const cookieModes = fs.existsSync(cookiesPath) ? ['', `--cookies "${cookiesPath}"`] : [''];

                    for (const cookiesFlag of cookieModes) {
                        if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                        try {
                            const ytdlpCmd = `${execPrefix}./yt-dlp --print "%(uploader)s|||%(description)s" --no-playlist --no-progress -f "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best" --merge-output-format mp4 ${cookiesFlag} -o "${outputPath}" "${url}"`;

                            if (!global.activeProcesses) global.activeProcesses = new Map();
                            const cp = exec(ytdlpCmd, { timeout: 45000 });
                            global.activeProcesses.set(sender, cp);

                            let stdoutAcc = '';
                            cp.stdout?.on('data', (d) => { stdoutAcc += d.toString(); });

                            await new Promise((resolve, reject) => {
                                cp.on('exit', (code) => {
                                    global.activeProcesses.delete(sender);
                                    if (code === 0) resolve();
                                    else reject(new Error(`yt-dlp exited with code ${code}`));
                                });
                                cp.on('error', (err) => {
                                    global.activeProcesses.delete(sender);
                                    reject(err);
                                });
                            });

                            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

                            if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 1000) {
                                let ytdlpAuthor = null;
                                let ytdlpCaption = null;
                                if (stdoutAcc.includes('|||')) {
                                    const parts = stdoutAcc.split('|||');
                                    ytdlpAuthor = parts[0]?.trim();
                                    ytdlpCaption = parts[1]?.trim();
                                }
                                downloadResult = { url: outputPath, isLocal: true, author: ytdlpAuthor || authorHandle, caption: ytdlpCaption || rawCaption };
                                break;
                            }
                        } catch (e) {
                            if (e.message === 'Dibatalkan') throw e;
                        }
                    }
                } catch (e) {
                    if (e.message === 'Dibatalkan') throw e;
                }
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // ── 5. FALLBACK TERAKHIR: SaveNow API ──
            if (!downloadResult) {
                let lastEditTime = 0;
                try {
                    const saveNowResult = await downloadViaSaveNow(url, async (percent, text) => {
                        if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                        if (Date.now() - lastEditTime < 3000) return;
                        lastEditTime = Date.now();
                        try {
                            await sock.sendMessage(from, { 
                                text: `[ID: ${queueId}] 📥 *Mengunduh video...*\n${createProgressBar(percent)}`, 
                                edit: progressMsg.key 
                            });
                        } catch(e) {}
                    });
                    
                    if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

                    if (!saveNowResult || !saveNowResult.url) {
                        throw new Error('Gagal mendapatkan URL download dari X/Twitter');
                    }
                    
                    const mediaResp = await fetch(saveNowResult.url, {
                        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
                        signal: AbortSignal.timeout(60000),
                    });
                    if (!mediaResp.ok) throw new Error(`Download gagal: ${mediaResp.status}`);
                    const buffer = Buffer.from(await mediaResp.arrayBuffer());
                    if (buffer.length < 1000) throw new Error('File terlalu kecil / corrupt');
                    
                    // Cek jika buffer ternyata gambar
                    if (isImageBuffer(buffer)) {
                        const photoTempPath = path.join(TEMP_DIR, `x_${timestamp}.jpg`);
                        fs.writeFileSync(photoTempPath, buffer);

                        const sizeText = formatSize(buffer.length);

                        const photoLines = [
                            '                *[ X / T W I T T E R ]*',
                            '',
                            `Author       : ${authorHandle}`,
                            `Type         : Photo`,
                            `Ukuran       : ${sizeText}`
                        ];
                        let photoText = photoLines.join('\n');
                        if (rawCaption) {
                            photoText += `\n\n*[ Caption ]*\n${rawCaption}`;
                        }
                        photoText += '\n\n> _*XezBOT*_';

                        await sock.sendMessage(from, { text: `[ID: ${queueId}] 🚀 *Mengirim gambar ke chat...*`, edit: progressMsg.key });
                        await sock.sendMessage(from, { delete: progressMsg.key });

                        // WAJIB PISAH
                        await sock.sendMessage(from, { text: photoText }, { quoted: msg });
                        await sock.sendMessage(from, { image: { url: photoTempPath } }, { quoted: msg });
                        try { fs.unlinkSync(photoTempPath); } catch(e) {}
                        await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
                        return;
                    }

                    fs.writeFileSync(outputPath, buffer);
                    downloadResult = { url: outputPath, directUrl: saveNowResult.url, title: saveNowResult.title, isLocal: true, author: authorHandle, caption: rawCaption };
                } catch (e) {
                    console.error('[X] SaveNow failed:', e.message);
                    if (e.message === 'Dibatalkan') throw e;
                    throw new Error('Gagal mengunduh dari X/Twitter menggunakan semua metode.');
                }
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
            if (!downloadResult || !fs.existsSync(outputPath)) throw new Error('Semua metode unduh gagal');

            const originalVideoSize = fs.statSync(outputPath).size;
            const sizeInfoTextRaw = formatSize(originalVideoSize);

            // Fetch info video
            const videoInfoRaw = await getVideoInfo(outputPath);
            const actualWidthRaw = videoInfoRaw.width || 0;
            const actualHeightRaw = videoInfoRaw.height || 0;
            const resolutionTextRaw = (actualWidthRaw && actualHeightRaw) ? `${actualWidthRaw}x${actualHeightRaw}` : 'Unknown';

            let fpsResRaw = null;
            try {
                fpsResRaw = await getVideoFPS(outputPath);
            } catch (e) {}
            const fpsTextRaw = fpsResRaw ? ` • 🎞️ ${fpsResRaw} FPS` : '';

            const rawDuration = videoInfoRaw.effectiveDuration || videoInfoRaw.duration || (bestVideo?.duration ? parseFloat(bestVideo.duration) : 0);
            const durTextRaw = rawDuration > 0 ? ` • ⏱️ \`${formatDuration(rawDuration)}\`` : '';

            // Tampilkan Info Video Asli (persis TikTok)
            const infoMsg = await sock.sendMessage(from, { 
                text: `ℹ️ *Info Video Asli*\n📐 Resolusi: \`${resolutionTextRaw}\`${fpsTextRaw}${durTextRaw}\n💾 Ukuran: \`${sizeInfoTextRaw}\`` 
            });

            const limitSize = 2000 * 1024 * 1024; // 2 GB
            if (originalVideoSize > limitSize && !hasDownscale) {
                await sock.sendMessage(from, {
                    text: `[ID: ${queueId}] ⚠️ *File Terlalu Besar*\n\nUkuran video asli adalah *${sizeInfoTextRaw}* (melebihi batas WA 2GB).\nVideo akan dikirim sebagai Dokumen agar tidak gagal.\n\n👍 = Lanjut kirim sbg Dokumen\n👎 = Batalkan proses`,
                    edit: progressMsg.key
                });

                if (!global.xReactSessions) global.xReactSessions = new Map();
                global.xReactSessions.set(progressMsg.key.id, {
                    from, originalMsgKey: msg.key, progressMsgKey: progressMsg.key, infoMsgKey: infoMsg.key,
                    outputPath, originalVideoSize, downloadResult, options, queueId, sender, fxData
                });

                setTimeout(() => {
                    if (global.xReactSessions?.has(progressMsg.key.id)) {
                        global.xReactSessions.delete(progressMsg.key.id);
                        try { if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath); } catch(e){}
                        sock.sendMessage(from, { text: `[ID: ${queueId}] ❌ *Waktu habis*. Konfirmasi dibatalkan.`, edit: progressMsg.key }).catch(()=>{});
                    }
                }, 5 * 60 * 1000);
                return;
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            if (hasDownscale && originalVideoSize > limitSize) {
                await sock.sendMessage(from, { text: `[ID: ${queueId}] ⚠️ *Ukuran video disesuaikan agar muat di WhatsApp...*`, edit: progressMsg.key });
                await sleep(2000);
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            await this.processXEncode({ sock, msg, from, progressMsgKey: progressMsg.key, infoMsgKey: infoMsg.key, outputPath, originalVideoSize, downloadResult, options, queueId, sender, fxData, videoInfoRaw });

        } catch (err) {
            console.error('X error:', err.message);
            await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            if (progressMsg) {
                if (global.cancelledUsers?.has(sender)) {
                    await sock.sendMessage(from, { text: '❌ *Proses Dibatalkan oleh Pengguna*', edit: progressMsg.key });
                } else {
                    await sock.sendMessage(from, { 
                        text: `❌ *Gagal mengunduh dari X/Twitter*\n_${err.message || 'Media tidak ditemukan atau link tidak valid.'}_`, 
                        edit: progressMsg.key 
                    });
                }
            }
        }
    },

    async processXEncode({ sock, msg, from, progressMsgKey, infoMsgKey, outputPath, originalVideoSize, downloadResult, options, queueId, sender, fxData, videoInfoRaw }) {
        try {
            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            const encodedPath = path.join(TEMP_DIR, `encoded_${path.basename(outputPath)}`);
            let lastEditTime = 0;
            let encodeResult = null;
            let wasOffloaded = false;

            // ── Coba Offload Render Video ke Instabox Cloud Worker ──
            if (downloadResult?.directUrl) {
                try {
                    await sock.sendMessage(from, { 
                        text: `[ID: ${queueId}] 🔄 *Merender video...*`, 
                        edit: progressMsgKey 
                    }).catch(() => {});

                    const workerRes = await instaboxClient.offloadMedia(downloadResult.directUrl, {
                        type: 'video',
                        force60Fps: options.force60Fps,
                        hasDownscale: options.hasDownscale,
                        hasSmallsize: options.hasSmallsize
                    });

                    if (workerRes && workerRes.fileUrl) {
                        const dlOk = await instaboxClient.downloadFile(workerRes.fileUrl, encodedPath, { sender });
                        if (dlOk && fs.existsSync(encodedPath) && fs.statSync(encodedPath).size >= 1000) {
                            encodeResult = { success: true, size: workerRes.size, isRemux: workerRes.isRemux };
                            wasOffloaded = true;
                            instaboxClient.deleteRemoteFile(workerRes.account?.worker_url, workerRes.filename);
                        }
                    }
                } catch (offloadErr) {
                    console.warn('[X-OFFLOAD] Instabox offload gagal, fallback ke ffmpeg lokal:', offloadErr.message);
                }
            }

            // Fallback ke ffmpeg lokal jika offload worker tidak tersedia / gagal
            if (!wasOffloaded) {
                encodeResult = await encodeVideo(outputPath, encodedPath, async (percent) => {
                    if (global.cancelledUsers?.has(sender)) return;
                    if (Date.now() - lastEditTime < 3000) return;
                    lastEditTime = Date.now();
                    try { 
                        await sock.sendMessage(from, { 
                            text: `[ID: ${queueId}] 🔄 *Merender video...*\n${createProgressBar(percent)}`, 
                            edit: progressMsgKey 
                        }); 
                    } catch (e) { }
                }, options);
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            let finalOutputPath = outputPath;
            let wasEncoded = false;

            if (encodeResult && encodeResult.success) {
                finalOutputPath = encodedPath;
                wasEncoded = !encodeResult.isRemux;
            }

            const finalStats = fs.statSync(finalOutputPath);
            const finalFileSize = finalStats.size;

            const videoInfo = await getVideoInfo(finalOutputPath);
            const actualWidth = videoInfo.width || videoInfoRaw?.width || 0;
            const actualHeight = videoInfo.height || videoInfoRaw?.height || 0;
            const resolutionText = (actualWidth && actualHeight) ? `${actualWidth}x${actualHeight}` : 'Unknown';

            let fpsOrig = null;
            try { fpsOrig = await getVideoFPS(outputPath); } catch(e){}
            let fpsFinal = null;
            try { fpsFinal = await getVideoFPS(finalOutputPath); } catch(e){}
            if (!fpsFinal) fpsFinal = fpsOrig || '30';
            if (!fpsOrig) fpsOrig = fpsFinal || '30';

            let fpsLine = `FPS Asli     : ${fpsOrig} FPS`;
            if (fpsOrig !== fpsFinal) {
                fpsLine = `FPS          : ${fpsOrig} ➔ ${fpsFinal} FPS`;
            }

            let sizeLine = `Ukuran Asli  : ${formatSize(originalVideoSize)}`;
            if (wasEncoded && finalFileSize > 0 && Math.abs(finalFileSize - originalVideoSize) > (originalVideoSize * 0.02)) {
                sizeLine = `Ukuran       : ${formatSize(originalVideoSize)} ➔ ${formatSize(finalFileSize)}`;
            }

            let resLine = `Resolution   : ${resolutionText}`;
            if (videoInfoRaw?.width && actualWidth && (actualWidth !== videoInfoRaw.width || actualHeight !== videoInfoRaw.height)) {
                resLine = `Resolution   : ${videoInfoRaw.width}x${videoInfoRaw.height} ➔ ${resolutionText}`;
            }

            let finalDuration = videoInfo.effectiveDuration || videoInfo.duration || videoInfoRaw?.duration || 0;
            let durationLine = finalDuration > 0 ? `Duration     : ${formatDuration(finalDuration)}` : null;

            const authorHandle = fxData?.author?.screen_name 
                ? `@${fxData.author.screen_name.replace(/^@/, '')}` 
                : (downloadResult.author ? `@${downloadResult.author.replace(/^@/, '')}` : '@x');

            let cleanCaption = (fxData?.text || downloadResult.caption || downloadResult.title || '').trim();
            if (cleanCaption.startsWith('http://') || cleanCaption.startsWith('https://')) {
                cleanCaption = '';
            }

            // Layout teks rapih persis format TikTok
            const metaLines = [
                '                *[ X / T W I T T E R ]*',
                '',
                `Author       : ${authorHandle}`,
                ...(durationLine ? [durationLine] : []),
                resLine,
                fpsLine,
                sizeLine
            ];

            let descText = metaLines.join('\n');
            if (cleanCaption) {
                descText += `\n\n*[ Caption ]*\n${cleanCaption}`;
            }
            descText += '\n\n> _*XezBOT*_';

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // Animasi Mengirim video
            await sock.sendMessage(from, { 
                text: `[ID: ${queueId}] 🚀 *Mengirim video ke chat...*`, 
                edit: progressMsgKey 
            });

            // Hapus pesan progress & info sebelum kirim teks & media
            await sock.sendMessage(from, { delete: progressMsgKey });
            try { if (infoMsgKey) await sock.sendMessage(from, { delete: infoMsgKey }); } catch(e) {}

            // WAJIB PISAH: Kirim teks deskripsi terlebih dahulu (quoted)
            await sock.sendMessage(from, { text: descText }, { quoted: msg });

            const WA_VIDEO_LIMIT = 2000 * 1024 * 1024; // 2 GB
            if (finalFileSize > WA_VIDEO_LIMIT) {
                await sock.sendMessage(from, {
                    document: { url: finalOutputPath },
                    mimetype: 'video/mp4',
                    fileName: `X_${Date.now()}.mp4`,
                }, { quoted: msg });
            } else {
                // WAJIB PISAH: Kirim video tanpa caption
                await sock.sendMessage(from, {
                    video: { url: finalOutputPath },
                    mimetype: 'video/mp4',
                    ...(videoInfo.width && { width: videoInfo.width }),
                    ...(videoInfo.height && { height: videoInfo.height }),
                    seconds: finalDuration > 0 ? Math.round(finalDuration) : undefined,
                    gifPlayback: false
                }, { quoted: msg });
            }

            await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
            try { fs.unlinkSync(outputPath); } catch(e) {}
            if (wasEncoded || finalOutputPath !== outputPath) { 
                try { if (fs.existsSync(finalOutputPath)) fs.unlinkSync(finalOutputPath); } catch(e) {} 
            }

        } catch (err) {
            console.error('X Encode error:', err.message);
            await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            if (global.cancelledUsers?.has(sender) || err.message === 'Dibatalkan') {
                await sock.sendMessage(from, { text: '❌ *Proses Dibatalkan oleh Pengguna*', edit: progressMsgKey });
            } else {
                await sock.sendMessage(from, { 
                    text: `❌ *Gagal memproses video X/Twitter*\n_${err.message || 'Terjadi kesalahan.'}_`, 
                    edit: progressMsgKey 
                });
            }
        }
    },

    async handleReaction({ sock, reactionMsg }) {
        const reactedMsgId = reactionMsg.key.id;
        const emoji = reactionMsg.text;

        const session = global.xReactSessions?.get(reactedMsgId);
        if (!session) return false;

        global.xReactSessions.delete(reactedMsgId);

        if (emoji === '👎') {
            try { if (fs.existsSync(session.outputPath)) fs.unlinkSync(session.outputPath); } catch (e) {}
            await sock.sendMessage(session.from, { react: { text: "❌", key: session.originalMsgKey } });
            await sock.sendMessage(session.from, { text: `[ID: ${session.queueId}] ❌ *Dibatalkan oleh user.*`, edit: session.progressMsgKey });
            return true;
        }

        if (emoji === '👍') {
            await runWithLimit('download', session.sender, async () => {
                await this.processXEncode({
                    sock,
                    msg: { key: session.originalMsgKey },
                    from: session.from,
                    progressMsgKey: session.progressMsgKey,
                    infoMsgKey: session.infoMsgKey,
                    outputPath: session.outputPath,
                    originalVideoSize: session.originalVideoSize,
                    downloadResult: session.downloadResult,
                    options: session.options,
                    queueId: session.queueId,
                    sender: session.sender,
                    fxData: session.fxData
                });
            });
            return true;
        }

        return false;
    }
};

