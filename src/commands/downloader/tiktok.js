const axios = require('axios');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { exec } = require('child_process');
const util = require('util');
const { pipeline } = require('stream/promises');
const execPromise = util.promisify(exec);
const { runWithLimit } = require('../../lib/concurrency');
const instaboxClient = require('../../lib/instaboxClient');
const { getUserTemplate, sendTikTokRichCard, createTikTokThinkingTracker } = require('../../lib/tiktokTemplates');

const execPrefix = process.platform === 'win32' ? '' : 'exec nice -n 15 ';

if (!global.downloadCounter) global.downloadCounter = 0;

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function getVideoFPS(filePath) {
    try {
        const { stdout } = await execPromise(`ffprobe -v error -select_streams v -of default=noprint_wrappers=1:nokey=1 -show_entries stream=r_frame_rate "${filePath}"`);
        if (stdout) {
            const parts = stdout.trim().split('/');
            if (parts.length === 2) {
                const fps = parseFloat(parts[0]) / parseFloat(parts[1]);
                return fps.toFixed(1).replace('.0', '');
            } else if (parts.length === 1) {
                return parseFloat(parts[0]).toFixed(1).replace('.0', '');
            }
        }
    } catch (e) {
        try {
            const { stderr } = await execPromise(`ffmpeg -i "${filePath}" 2>&1`);
            const match = stderr.match(/(\d+(?:\.\d+)?)\s*fps/i);
            if (match) return match[1];
        } catch (err) {
            if (err.stderr || err.stdout) {
                const out = err.stderr || err.stdout;
                const match = out.match(/(\d+(?:\.\d+)?)\s*fps/i);
                if (match) return match[1];
            }
        }
    }
    return null;
}

// Ensure temp directory exists
const TEMP_DIR = path.join(__dirname, '../../temp');
if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
}

// ========================================
//  CONSTANTS & CONFIG
// ========================================
const TIKWM_BASE = 'https://www.tikwm.com';
const REQUEST_TIMEOUT = 60000; 

const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': 'https://www.tikwm.com/',
    'Origin': 'https://www.tikwm.com'
};

const DOWNLOAD_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    'Referer': 'https://www.tikwm.com/',
    'Accept': '*/*'
};

const MP4_SIGNATURES = [Buffer.from([0x66, 0x74, 0x79, 0x70])];

// Sumber di bawah ambang ini (kbps) di-encode dengan CRF, bukan bitrate-matching
const LOW_BITRATE_SRC_K = 15000;
const LOW_BITRATE_CRF = 18;

// ========================================
//  INSTABOX MULTI-TIER WORKERS CONFIGURATION
// ========================================
let INSTABOX_ACCOUNTS = [
    {
        id: 1,
        name: 'xez',
        apiKey: 'ibk_ihyebh2rvoolxgtw6fhjjowq3fa4umqnm5skdmlx324wg7rsfjxq',
        machineId: 'm_agqybr25vlffgldki2ni75ou2q',
        workerUrl: 'https://8080-agqybr25vlffgldki2ni75ou2q.instabox.tech'
    },
    {
        id: 2,
        name: 'xez2',
        apiKey: 'ibk_cap3fcylowu5vu4swjwqrklemn6oe4jr5rur7ts332tpemdmvpgq',
        machineId: 'm_agqyb27wxhubcrciurgmlbms5u',
        workerUrl: 'https://8080-agqyb27wxhubcrciurgmlbms5u.instabox.tech'
    }
];
let INSTABOX_API_BASE = 'https://api.instabox.sh';

try {
    const ibConfigFile = path.join(__dirname, '..', '..', 'data', 'instabox.json');
    if (fs.existsSync(ibConfigFile)) {
        const rawIb = JSON.parse(fs.readFileSync(ibConfigFile, 'utf8'));
        INSTABOX_API_BASE = rawIb.api_base_url || INSTABOX_API_BASE;
        if (Array.isArray(rawIb.accounts) && rawIb.accounts.length > 0) {
            INSTABOX_ACCOUNTS = rawIb.accounts.map(a => ({
                id: a.id,
                name: a.name,
                apiKey: a.api_key,
                machineId: a.machine_id,
                workerUrl: a.worker_url
            }));
        }
    }
} catch (_) {}

async function ensureMachineActive(acc) {
    if (!acc.workerUrl) return false;
    try {
        const ping = await fetch(`${acc.workerUrl}/health`, { signal: AbortSignal.timeout(2500) });
        if (ping.ok) return true;
    } catch (_) {}

    try {
        console.log(`[INSTABOX-WORKER] Machine #${acc.id} (${acc.name}) suspended, mencoba resume...`);
        const resumeRes = await fetch(`${INSTABOX_API_BASE}/v1/machines/${acc.machineId}/resume`, {
            method: 'POST',
            headers: {
                'X-API-Key': acc.apiKey,
                'Idempotency-Key': `resume_${acc.id}_${Date.now()}`
            }
        });
        if (!resumeRes.ok) return false;

        for (let i = 0; i < 5; i++) {
            await sleep(2000);
            try {
                const check = await fetch(`${acc.workerUrl}/health`, { signal: AbortSignal.timeout(2000) });
                if (check.ok) return true;
            } catch (_) {}
        }
    } catch (e) {
        console.warn(`[INSTABOX-WORKER] Resume error pada Machine #${acc.id}:`, e.message);
    }
    return false;
}

async function fetchFromWorker(acc, url, options = {}, extra = {}) {
    const isReady = await ensureMachineActive(acc);
    if (!isReady) throw new Error(`Instabox Machine #${acc.id} (${acc.name}) tidak aktif`);

    const res = await fetch(`${acc.workerUrl}/api/process-tiktok`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            url,
            directUrl: extra.directUrl,
            metadata: extra.metadata,
            options: {
                force60Fps: options.force60Fps,
                hasDownscale: options.hasDownscale,
                hasSmallsize: options.hasSmallsize
            }
        }),
        signal: AbortSignal.timeout(300000)
    });

    if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Worker #${acc.id} HTTP ${res.status}: ${txt}`);
    }

    const data = await res.json();
    if (!data.success) {
        throw new Error(data.error || `Worker #${acc.id} gagal memproses video`);
    }
    return data;
}

// ========================================
//  HELPER FUNCTIONS
// ========================================
function formatSize(bytes) {
    if (!bytes || isNaN(bytes)) return 'Unknown';
    if (bytes < 1000) return `${bytes} B`;
    if (bytes < 1000 * 1000) return `${(bytes / 1000).toFixed(1)} KB`;
    return `${(bytes / (1000 * 1000)).toFixed(1)} MB`;
}

function formatDuration(seconds) {
    if (!seconds || isNaN(seconds) || seconds <= 0) return '00:00';
    const s = Math.round(seconds);
    const m = Math.floor(s / 60);
    const remSec = s % 60;
    if (m >= 60) {
        const h = Math.floor(m / 60);
        const remMin = m % 60;
        return `${h}:${remMin.toString().padStart(2, '0')}:${remSec.toString().padStart(2, '0')}`;
    }
    return `${m.toString().padStart(2, '0')}:${remSec.toString().padStart(2, '0')}`;
}

function normalizeUrl(url) {
    if (!url) return null;
    if (url.startsWith('//')) return 'https:' + url;
    if (url.startsWith('/')) return TIKWM_BASE + url;
    return url;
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
        // Periksa apakah terdapat tanda ftyp pada 16 byte pertama
        return buf.includes(Buffer.from([0x66, 0x74, 0x79, 0x70]));
    } catch (e) {
        return false;
    }
}

function createProgressBar(percent, width = 20) {
    const p = Math.min(100, Math.max(0, Math.round(percent)));
    const filled = Math.round(width * p / 100);
    const empty = width - filled;
    return `[${'█'.repeat(filled)}${'░'.repeat(empty)}] ${p}%`;
}

// ========================================
//  API: FETCH TIKTOK METADATA
// ========================================
async function fetchTikTokData(url) {
    for (let attempt = 1; attempt <= 2; attempt++) {
        try {
            // Prioritaskan POST form-urlencoded agar mendapatkan direct CDN URL (kecepatan maksimal & direct cover tanpa blokir 403)
            let response = await axios.post(`${TIKWM_BASE}/api/`, `url=${encodeURIComponent(url)}&hd=1`, {
                headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded' },
                timeout: REQUEST_TIMEOUT
            });
            if (response.data?.code === 0 && response.data.data) return response.data.data;

            // Fallback GET
            response = await axios.get(`${TIKWM_BASE}/api/`, {
                params: { url, count: 12, cursor: 0, web: 1, hd: 1 },
                headers: HEADERS, timeout: REQUEST_TIMEOUT
            });
            if (response.data?.code === 0 && response.data.data) return response.data.data;
        } catch (_) {}

        if (attempt < 2) {
            await sleep(1200);
        }
    }
    return null;
}

async function downloadFile(url, retries = 2, minSize = 100) {
    const normalizedUrl = normalizeUrl(url);
    if (!normalizedUrl) return null;

    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            const response = await axios.get(normalizedUrl, {
                responseType: 'arraybuffer', headers: DOWNLOAD_HEADERS, timeout: REQUEST_TIMEOUT
            });
            const buffer = Buffer.from(response.data);
            if (buffer.length >= minSize) return buffer;
        } catch (err) {
            if (attempt === retries) return null;
            await new Promise(r => setTimeout(r, 1000 * attempt));
        }
    }
    return null;
}

async function downloadFileToDisk(url, filepath, retries = 2, onProgress = null, options = {}) {
    const normalizedUrl = normalizeUrl(url);
    if (!normalizedUrl) return null;

    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            if (options.sender && global.cancelledUsers?.has(options.sender)) {
                throw new Error('Dibatalkan');
            }

            const response = await axios({
                method: 'GET', url: normalizedUrl, responseType: 'stream',
                headers: DOWNLOAD_HEADERS, timeout: options.timeout || Math.max(REQUEST_TIMEOUT, 300000)
            });

            const totalBytes = parseInt(response.headers['content-length'] || '0', 10);
            let receivedBytes = 0;
            const writer = fs.createWriteStream(filepath);

            response.data.on('data', (chunk) => {
                if (options.sender && global.cancelledUsers?.has(options.sender)) {
                    response.data.destroy(new Error('Cancelled by user'));
                    return;
                }
                receivedBytes += chunk.length;
                if (onProgress && totalBytes > 0) {
                    onProgress(Math.round((receivedBytes / totalBytes) * 100), receivedBytes, totalBytes);
                }
            });

            await pipeline(response.data, writer);

            const stats = fs.statSync(filepath);
            // Validasi integritas: pastikan ukuran file di disk utuh (tidak terpotong)
            if (totalBytes > 0 && stats.size < totalBytes) {
                throw new Error(`Incomplete download: received ${stats.size} of ${totalBytes} bytes`);
            }

            if (stats.size >= 1000) {
                if (onProgress) onProgress(100, stats.size, stats.size);
                return filepath;
            }
            if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
        } catch (err) {
            if (fs.existsSync(filepath)) {
                try { fs.unlinkSync(filepath); } catch (e) {}
            }
            if (options.sender && global.cancelledUsers?.has(options.sender)) {
                throw new Error('Dibatalkan');
            }
            if (attempt === retries) return null;
            await new Promise(r => setTimeout(r, 1500 * attempt));
        }
    }
    return null;
}

async function downloadVideo(ttData, onProgress = null, options = {}) {
    const filename = `tiktok_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.mp4`;
    const filepath = path.join(TEMP_DIR, filename);

    const sources = [
        { url: normalizeUrl(ttData.hdplay), isHD: true },
        { url: normalizeUrl(ttData.play), isHD: false },
        { url: normalizeUrl(ttData.wmplay), isHD: false }
    ];

    for (const source of sources) {
        if (options.sender && global.cancelledUsers?.has(options.sender)) {
            throw new Error('Dibatalkan');
        }
        if (!source.url) continue;
        const resultPath = await downloadFileToDisk(source.url, filepath, 2, onProgress, options);
        if (resultPath && isValidMP4File(resultPath)) {
            return { filepath: resultPath, isHD: source.isHD, size: fs.statSync(resultPath).size };
        }
    }
    return null;
}

function getVideoInfo(filepath) {
    return new Promise((resolve) => {
        // Ambil info lengkap stream visual & audio: width, height, codec, pix_fmt, r_frame_rate, duration, rotation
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
                if (isNaN(fps) || fps <= 0 || fps > 240) fps = 30;

                const vDur = parseFloat(vStream?.duration) || 0;
                const aDur = parseFloat(aStream?.duration) || 0;
                const fDur = parseFloat(info.format?.duration) || 0;

                // Deteksi durasi efektif & anomaly mismatch (contoh: video 200s padahal audio hanya 20s karena ghost packets)
                // Jangan trim jika durasi audio sangat pendek (< 3s) agar video normal tidak terpotong jadi 1 detik
                let effDur = 0;
                let needsTrim = false;
                if (vDur > 0 && aDur > 0) {
                    if (vDur > aDur * 2 && vDur > 45 && aDur >= 3) {
                        effDur = aDur;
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

                // Deteksi rotasi tampilan (portrait TikTok yang disimpan landscape dgn rotation matrix)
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
                    audioCodec: (aStream?.codec_name || '').toLowerCase(),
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
                    fps,
                    fpsStr: fps.toFixed(1).replace('.0', '')
                });
            } catch (e) {
                resolve({ width: 0, height: 0, rawWidth: 0, rawHeight: 0, rotation: 0, hasRotation: false, codec: 'unknown', audioCodec: '', pix_fmt: '', duration: 0, fps: 30, fpsStr: '30', videoDuration: 0, audioDuration: 0, effectiveDuration: 0, needsTrim: false });
            }
        });
    });
}

// ========================================
//  FFMPEG SMART ENCODE & FAST REMUX
// ========================================
async function encodeVideo(inputPath, outputPath, onProgress, options = {}) {
    const { hasDownscale, hasSmallsize, force60Fps } = options;
    try {
        const info = (options.videoInfo && options.videoInfo.width > 0) ? options.videoInfo : await getVideoInfo(inputPath);
        const totalDuration = info.effectiveDuration || info.duration || 0;
        let detectedFps = info.fps || 30;

        if (!info.fpsStr) {
            const fpsRes = await getVideoFPS(inputPath);
            if (fpsRes && !isNaN(parseFloat(fpsRes))) detectedFps = parseFloat(fpsRes);
        }

        const originalSizeBytes = fs.statSync(inputPath).size;
        const actualWidth = info.width || 0;
        const actualHeight = info.height || 0;
        const codec = info.codec;
        const pixFmt = info.pix_fmt;

        const isAlreadyH264 = codec === 'h264';
        // yuv420p & yuvj420p bisa langsung masuk PATH A (yuvj420p dinormalisasi via bitstream filter tanpa re-encode)
        const isCompatiblePixFmt = pixFmt === 'yuv420p' || pixFmt === 'yuvj420p';
        
        // HANYA turunkan ke 60 FPS jika opsi force60Fps aktif DAN fps video asli memang di atas 60.
        // Jika aslinya <= 60 (misal 30 fps), tidak akan dinaikkan ke 60.
        const shouldCap60 = force60Fps && detectedFps > 60;
        const isSafeFps = !shouldCap60;
        // Argumen trim jika ada anomali mismatch durasi antara video & audio stream
        const trimArg = (info.needsTrim && info.effectiveDuration > 0) ? `-t ${info.effectiveDuration.toFixed(2)} ` : '';

        // ── PATH A: SMART FAST REMUX (Kualitas 100% Asli Kristal HD, Tanpa Re-encode, 0% CPU, Anti-Burik) ──
        // PENTING: Remux menjaga 100% kualitas asli (resolusi, fps, bitrate) tanpa re-encode.
        // WhatsApp MMS document endpoint mendukung upload hingga 2GB untuk inline video.
        if (isAlreadyH264 && isCompatiblePixFmt && isSafeFps && !hasDownscale && !hasSmallsize && !info.hasRotation) {
            try {
                const vBsfArg = pixFmt === 'yuvj420p' ? '-bsf:v h264_metadata=video_full_range_flag=0 ' : '';
                const aCodecArg = (!info.audioCodec || info.audioCodec === 'aac' || info.audioCodec === 'mp3')
                    ? '-c:a copy'
                    : '-c:a aac -b:a 192k -ar 44100 -ac 2';
                const remuxCmd = `${execPrefix}ffmpeg -loglevel error -err_detect ignore_err -i "${inputPath}" ${trimArg}-map 0:v:0 -map 0:a:0? -c:v copy ${vBsfArg}${aCodecArg} -avoid_negative_ts make_zero -movflags +faststart -y "${outputPath}" 2>&1`;
                // Timeout dinamis: min 5 menit, +3 detik per MB agar file besar tidak timeout
                const remuxTimeout = Math.max(300000, Math.ceil(originalSizeBytes / (1024 * 1024)) * 3000);
                const remuxRes = await execPromise(remuxCmd, { timeout: remuxTimeout, maxBuffer: 50 * 1024 * 1024 });
                const remuxOut = (remuxRes?.stdout || '') + ' ' + (remuxRes?.stderr || '') + ' ' + (typeof remuxRes === 'string' ? remuxRes : '');
                const hasCorruptBitstream = /(Invalid NAL|Error splitting|missing picture|co located POCs|non monotonically|corrupt)/i.test(remuxOut);

                if (hasCorruptBitstream) {
                    console.warn('[TIKTOK-REMUX] Bitstream korup terdeteksi (Invalid NAL/DTS), fallback ke re-encode x264...');
                    if (fs.existsSync(outputPath)) {
                        try { fs.unlinkSync(outputPath); } catch (err) {}
                    }
                } else if (fs.existsSync(outputPath) && fs.statSync(outputPath).size >= 1000 && isValidMP4File(outputPath)) {
                    if (onProgress) onProgress(100);
                    return { success: true, size: fs.statSync(outputPath).size, isRemux: true };
                }
            } catch (e) {
                console.warn('[TIKTOK-REMUX] Remux gagal, fallback ke transcode:', e.message?.slice(0, 100));
                if (fs.existsSync(outputPath)) {
                    try { fs.unlinkSync(outputPath); } catch (err) {}
                }
            }
        }

        // ── PATH B: HIGH QUALITY H.264 TRANSCODE (Dipakai jika ada rotasi, HEVC/H.265, VP9/AV1, downscale, atau -60fps) ──
        let outputFps = shouldCap60 ? 60 : Math.round(detectedFps);
        if (outputFps <= 0) outputFps = 30;

        // Profile High; biarkan x264 memilih level otomatis jika > 1920px (mis. Level 5.2 untuk 4K 60fps)
        const maxDim = Math.max(actualWidth, actualHeight);
        const h264Profile = 'high';
        const levelArg = (maxDim <= 1920 && outputFps <= 60) ? ` -level:v ${outputFps > 30 || maxDim >= 1920 ? '4.2' : '4.0'}` : '';

        // Hitung durasi akurat (mendukung video pendek < 3 detik agar bitrate tidak anjlok)
        const durCandidates = [info.effectiveDuration, info.videoDuration, info.duration, totalDuration].filter(d => d && d > 0.1 && isFinite(d));
        const reliableDuration = durCandidates.length > 0 ? Math.min(...durCandidates) : 5;

        let qualityParams = '';
        let audioParams = '-c:a aac -b:a 128k -ar 44100 -ac 2';
        if (hasSmallsize) {
            // Target ~14MB untuk hemat memori
            let targetVideoBitrate = totalDuration > 0
                ? Math.max(150000, Math.floor(((14 * 1024 * 1024 * 8) / totalDuration) - 143000))
                : 800000;
            let targetVBitrateK = Math.floor(targetVideoBitrate / 1000);
            qualityParams = `-c:v libx264 -profile:v ${h264Profile}${levelArg} -crf 26 -maxrate ${Math.round(targetVBitrateK * 1.5)}k -bufsize ${targetVBitrateK * 3}k -preset superfast -x264-params no-mbtree=1:rc-lookahead=0:sync-lookahead=0:ref=1`;
        } else if (hasDownscale) {
            if (originalSizeBytes > 98 * 1024 * 1024) {
                // Target ~90MB agar muat di bawah 100MB
                let targetVideoBitrate = totalDuration > 0
                    ? Math.max(500000, Math.floor(((90 * 1024 * 1024 * 8) / totalDuration) - 143000))
                    : 2000000;
                let targetVBitrateK = Math.floor(targetVideoBitrate / 1000);
                qualityParams = `-c:v libx264 -profile:v ${h264Profile}${levelArg} -crf 22 -maxrate ${Math.round(targetVBitrateK * 1.3)}k -bufsize ${targetVBitrateK * 2}k -preset superfast -x264-params no-mbtree=1:rc-lookahead=0:sync-lookahead=0:ref=1`;
            } else {
                qualityParams = `-c:v libx264 -profile:v ${h264Profile}${levelArg} -crf 20 -preset superfast -x264-params no-mbtree=1:rc-lookahead=0:sync-lookahead=0:ref=1 -maxrate 6000k -bufsize 12000k`;
            }
        } else {
            // Mode Default: Bitrate-Matched (>= Ukuran Asli) & Kualitas Kristal HD:
            // Target bitrate diset ~1.05x dari bitrate total asli dengan minrate/maxrate terarah
            // agar ukuran file output TIDAK PERNAH menyusut di bawah ukuran asli, mempertahankan kejernihan maksimal (H.264 High Profile).
            const origTotalBitrateK = Math.max(300, Math.floor(((originalSizeBytes * 8) / reliableDuration) / 1000));
            if (origTotalBitrateK < LOW_BITRATE_SRC_K) {
                // Sumber bitrate rendah (umumnya HEVC TikTok ~0.6-5 Mbps): H.264 butuh bitrate jauh lebih besar
                // dari HEVC untuk kualitas setara, jadi mencocokkan bitrate asli membuat hasil burik
                // (diukur SSIM 0.95 vs 0.99 dengan CRF). Pakai CRF dengan plafon longgar.
                const crfMaxK = Math.max(12000, origTotalBitrateK * 8);
                qualityParams = `-c:v libx264 -profile:v ${h264Profile}${levelArg} -crf ${LOW_BITRATE_CRF} -preset veryfast -maxrate ${crfMaxK}k -bufsize ${crfMaxK * 2}k`;
            } else {
                const targetVBitrateK = Math.min(12000, Math.round(origTotalBitrateK * 1.05));
                const minVBitrateK = Math.round(targetVBitrateK * 0.90);
                const maxVBitrateK = Math.round(targetVBitrateK * 1.15);
                const bufsizeK = Math.round(targetVBitrateK * 2);
                qualityParams = `-c:v libx264 -profile:v ${h264Profile}${levelArg} -b:v ${targetVBitrateK}k -minrate ${minVBitrateK}k -maxrate ${maxVBitrateK}k -bufsize ${bufsizeK}k -preset superfast -x264-params no-mbtree=1:rc-lookahead=0:sync-lookahead=0:ref=1`;
            }
            audioParams = (!info.needsTrim && info.audioCodec === 'aac')
                ? '-c:a copy'
                : '-af "channelmap=channel_layout=stereo" -c:a aac -b:a 192k -ar 44100 -ac 2';
        }

        // Jika melebihi standar 4K UHD (2160x3840 portrait / 3840x2160 landscape), pas-kan ke 4K via cover+crop agar bisa diputar di WA
        const isPortraitSrc = actualHeight > actualWidth;
        const exceeds4K = isPortraitSrc ? (actualWidth > 2160 || actualHeight > 3840) : (actualWidth > 3840 || actualHeight > 2160);
        const scaleFilter = exceeds4K
            ? (isPortraitSrc
                ? 'scale=2160:3840:force_original_aspect_ratio=increase,crop=2160:3840'
                : 'scale=3840:2160:force_original_aspect_ratio=increase,crop=3840:2160')
            : 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
        const fpsFilter = (outputFps && Math.abs(detectedFps - outputFps) > 0.5) ? `,fps=${outputFps}` : '';
        const ffmpegCmd = `${execPrefix}ffmpeg -loglevel warning -stats -threads 2 -err_detect ignore_err -i "${inputPath}" ${trimArg}${qualityParams} -vf "${scaleFilter}${fpsFilter}" -pix_fmt yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 -bsf:v filter_units=remove_types=6 ${audioParams} -movflags +faststart -y "${outputPath}" 2>&1`;
        console.log(`[TIKTOK-ENCODE] src=${formatSize(originalSizeBytes)} dur=${(reliableDuration || totalDuration).toFixed(1)}s fps=${outputFps} rot=${info.rotation || 0} args=${qualityParams}`);

        return new Promise((resolve) => {
            const ffmpegProcess = exec(ffmpegCmd, { timeout: 900000, maxBuffer: 50 * 1024 * 1024 });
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
                const isFileOk = code === 0 && fs.existsSync(outputPath) && fs.statSync(outputPath).size >= 1000 && isValidMP4File(outputPath);
                if (isFileOk) {
                    if (onProgress) onProgress(100);
                    resolve({ success: true, size: fs.statSync(outputPath).size, isRemux: false });
                } else {
                    if (fs.existsSync(outputPath)) {
                        try { fs.unlinkSync(outputPath); } catch (_) {}
                    }
                    console.error(`[TIKTOK-ENCODE] transcode GAGAL code=${code}: ${ffmpegTail.slice(-600)}`);
                    resolve({ success: false, size: 0 });
                }
            });

            ffmpegProcess.on('error', (e) => { console.error('[TIKTOK-ENCODE] spawn error:', e?.message); resolve({ success: false, size: 0 }); });
        });
    } catch (err) {
        console.error('[TIKTOK-ENCODE] encodeVideo exception:', err?.message || err);
        return { success: false, size: 0 };
    }
}

// ========================================
//  COMMAND HANDLER
// ========================================
module.exports = {
    name: 'tt',
    aliases: ['tiktok', 'ttdl', 'tiktokdl', 'ttif', 'ttinfofile'],
    description: 'Download video/foto TikTok tanpa watermark (Smart Encode + Always HD)',

    async execute({ sock, msg, from, sender, args, usedPrefix, commandName = '' }) {
        // Cek sub-command -if / -infofile / if / infofile
        const isInfoFile = (commandName === 'ttif' || commandName === 'ttinfofile' || commandName === 'tt-if' || commandName === 'tt-infofile') ||
            args.some(a => ['-if', '--if', '-infofile', '--infofile', 'infofile', 'if', '-info', '--info'].includes(String(a).toLowerCase()));

        if (isInfoFile) {
            return await this.handleInfoFile({ sock, msg, from, sender, args, usedPrefix });
        }

        const subCmd = (args[0] || '').toLowerCase();
        if (['-desain', '--desain', 'desain', '-design', '--design', 'design', '-template', '--template', 'template', '-theme', '--theme', 'theme'].includes(subCmd)) {
            return await require('./ttdesain').execute({ sock, msg, from, sender, args: args.slice(1), usedPrefix });
        }
        if (['confirm', 'img', 'vid', 'image', 'video', 'foto'].includes(subCmd)) {
            return await this.handleAudioConfirm({ sock, from, args, msg, usedPrefix, sender });
        }

        const isHelp = args.some(a => ['-h', '--help', '-help', 'help', '-?'].includes(String(a).toLowerCase()));
        if (isHelp) {
            const helpText = `*TikTok Downloader (.tt)*

*Penggunaan:*
• ${usedPrefix}tt <link>
• ${usedPrefix}tt -if <link> (atau ${usedPrefix}tt -infofile <link>)
• ${usedPrefix}tt <link> --downscale
• ${usedPrefix}tt <link> --smallsize
• ${usedPrefix}tt <link> --foto
• ${usedPrefix}tt <link> -60fps
• ${usedPrefix}tt -desain (pengaturan & preview desain output)

*Contoh:*
• ${usedPrefix}tt https://vt.tiktok.com/ZSjXxx/
• ${usedPrefix}tt -if https://vt.tiktok.com/ZSjXxx/
• ${usedPrefix}tt -infofile https://vt.tiktok.com/ZSjXxx/
• ${usedPrefix}tt https://vt.tiktok.com/ZSjXxx/ --downscale
• ${usedPrefix}tt https://vt.tiktok.com/ZSjXxx/ --smallsize
• ${usedPrefix}tt https://vt.tiktok.com/ZSjXxx/ --foto
• ${usedPrefix}tt https://vt.tiktok.com/ZSjXxx/ -60fps

*Opsi:*
• -if / -infofile : Cek ukuran size, FPS, resolusi, dan info video TikTok
• --downscale     : Kompresi resolusi/bitrate video
• --smallsize     : Kompresi hemat kuota/penyimpanan
• --foto          : Unduh foto saja (abaikan audio jika ada)
• -60fps          : Paksa turunkan ke 60 FPS (hanya jika video asli > 60 FPS)

*Catatan:*
• React 👍 pada video untuk kirim sebagai dokumen (berlaku 10 menit).
• Ketik ${usedPrefix}cancel untuk membatalkan proses unduhan.`;

            await sock.sendMessage(from, { text: helpText }, { quoted: msg });
            return;
        }

        if (args.length === 0) {
            await sock.sendMessage(from, { 
                text: `*Penggunaan:* \`${usedPrefix}tt <link>\`\nKetik \`${usedPrefix}tt -h\` untuk bantuan.` 
            }, { quoted: msg });
            return;
        }

        const urlIndex = args.findIndex(a => a.toLowerCase().includes('tiktok.com'));
        if (urlIndex === -1) {
            await sock.sendMessage(from, { 
                text: `❌ Link tidak valid. Masukkan link TikTok atau ketik \`${usedPrefix}tt -h\` untuk bantuan.` 
            }, { quoted: msg });
            return;
        }
        const url = args[urlIndex];
        
        const hasDownscale = args.some(arg => ['--downscale', '-downscale', '--down', '-down', '--compress', '-compress', '--sd', '-sd'].includes(arg.toLowerCase()));
        const hasSmallsize = args.some(arg => ['--smallsize', '-smallsize', '--small', '-small', '--mini', '-mini'].includes(arg.toLowerCase()));
        const forcePhoto = args.some(arg => ['--foto', '--photo', '--image', '-foto', '--gambar', '-gambar'].includes(arg.toLowerCase()));
        const force60Fps = args.some(arg => ['-60fps', '--60fps', '-60', '--60', '-fps60', '--fps60'].includes(arg.toLowerCase()));

        const { pools, getBotBusyMessage } = require('../../lib/concurrency');
        if (pools.download.active === 0 && pools.download.queue.length === 0) {
            global.downloadCounter = 0;
        }
        global.downloadCounter = (global.downloadCounter || 0) + 1;
        const queueId = `#${global.downloadCounter}`;

        if (msg && !msg.message) msg.message = { conversation: '' };

        // ── CONCURRENCY CONTROL ──
        if (msg?.key) await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } });
        try {
            await runWithLimit('download', sender, async () => {
                await this._doDownload(sock, msg, from, url, { hasDownscale, hasSmallsize, forcePhoto, force60Fps, queueId, sender });
            }, from);
        } catch (err) {
            if (err.message === 'Dibatalkan') {
                await sock.sendMessage(from, { react: { text: "🛑", key: msg.key } }).catch(() => {});
            } else if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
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
        const { hasDownscale, hasSmallsize, forcePhoto, force60Fps, queueId = '#TT', sender } = options;

        let progressMsg;
        let tracker = null;
        try {
            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            if (getUserTemplate(sender) === 'v3') {
                tracker = await createTikTokThinkingTracker(sock, msg, from, sender, url, { queueId, hasDownscale, hasSmallsize, forcePhoto, force60Fps });
                progressMsg = { key: tracker.msgKey };
            } else {
                progressMsg = await sock.sendMessage(from, { text: `[ID: ${queueId}] ⏳ *Memproses URL TikTok...*` }, { quoted: msg });
            }

            const tMetaStart = Date.now();
            if (tracker) await tracker.setPhase('Mengambil metadata video...');
            const ttData = await fetchTikTokData(url);
            
            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            if (!ttData || (!ttData.hdplay && !ttData.play && (!ttData.images || ttData.images.length === 0))) {
                await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
                if (tracker) return await tracker.fail('❌ *Gagal mengambil data TikTok*');
                return await sock.sendMessage(from, { text: '❌ *Gagal mengambil data TikTok*', edit: progressMsg.key });
            }

            const title = ttData.title || 'TikTok Video';
            const author = ttData.author?.nickname || ttData.author?.unique_id || 'Unknown';
            const sdUrl = normalizeUrl(ttData.play) || normalizeUrl(ttData.hdplay);

            if (tracker) {
                const rawHandle = ttData.author?.unique_id ? ttData.author.unique_id.replace(/^@/, '') : '';
                const aHandle = rawHandle ? `@${rawHandle}` : `@${ttData.author?.nickname || 'tiktok'}`;
                const rawCap = String(ttData.title || ttData.content_desc || '').trim();
                const avatarUrl = normalizeUrl(ttData.author?.avatar);
                const coverUrl = normalizeUrl(ttData.cover || ttData.origin_cover || ttData.ai_dynamic_cover);
                tracker.addStep('Pengambilan Metadata Konten', `Data konten berhasil diambil dalam ${Date.now() - tMetaStart} ms.`);
                tracker.addStep('Ekstraksi Informasi Author', [
                    `Username: ${aHandle}`,
                    `Nickname: ${ttData.author?.nickname || '-'}`
                ], {
                    ...(rawHandle ? { sources: [{ url: `https://www.tiktok.com/@${rawHandle}`, title: `${aHandle} — TikTok`, favicon_url: 'https://www.tiktok.com/favicon.ico' }] } : {}),
                    ...(avatarUrl ? { images: [{ url: avatarUrl, name: 'avatar.jpg', width: 400, height: 400 }] } : {})
                });
                tracker.addStep('Ekstraksi Informasi Konten', [
                    `ID Konten: ${ttData.id || '-'}`,
                    `Durasi (data awal): ${ttData.duration || 0}s`,
                    `Panjang caption: ${rawCap.length} karakter`
                ], {
                    sources: [{ url, title: rawCap ? rawCap.slice(0, 60) : `TikTok ${ttData.id || ''}`.trim(), favicon_url: 'https://www.tiktok.com/favicon.ico' }],
                    ...(coverUrl ? { images: [{ url: coverUrl, name: 'cover.jpg', width: 720, height: 1280 }] } : {})
                });
                tracker.addStep('Ekstraksi Informasi Audio', [`Judul audio: ${ttData.music_info?.title || 'Original Sound'}`, `Durasi audio: ${ttData.music_info?.duration || ttData.duration || 0}s`]);
                tracker.addStep('Pengecekan Ketersediaan Stream', [
                    `Stream HD (tanpa watermark): ${ttData.hdplay ? 'Tersedia' : 'Tidak tersedia'}`,
                    `Stream Standard (tanpa watermark): ${ttData.play ? 'Tersedia' : 'Tidak tersedia'}`,
                    `Stream dengan watermark: ${ttData.wmplay ? 'Tersedia (cadangan)' : 'Tidak tersedia'}`
                ]);
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // --- Handle Slideshow / Photos ---
            if (ttData.images?.length > 0) {
                const maxImages = ttData.images.length;
                await sock.sendMessage(from, { text: `[ID: ${queueId}] 📸 *Slideshow Terdeteksi*\nMengunduh ${maxImages} foto...`, edit: progressMsg.key });
                
                const timestamp = Date.now();
                const downloadedPhotos = [];
                let totalBytes = 0;

                for (let i = 0; i < maxImages; i++) {
                    if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                    const photoPath = path.join(TEMP_DIR, `tt_photo_${timestamp}_${i}.jpg`);
                    const ok = await downloadFileToDisk(ttData.images[i], photoPath, 2, null, { sender });
                    if (ok && fs.existsSync(photoPath)) {
                        downloadedPhotos.push(photoPath);
                        totalBytes += fs.statSync(photoPath).size;
                    }
                }

                if (downloadedPhotos.length === 0) {
                    await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
                    return await sock.sendMessage(from, { text: '❌ *Gagal mengunduh foto TikTok*', edit: progressMsg.key });
                }

                if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

                const authorHandle = ttData.author?.unique_id 
                    ? `@${ttData.author.unique_id.replace(/^@/, '')}` 
                    : (author.startsWith('@') ? author : `@${author}`);
                const sizeText = formatSize(totalBytes);
                const rawCaption = String(ttData.title || ttData.content_desc || '').trim();

                let photoText = '';
                if (downloadedPhotos.length > 1) {
                    const slideLines = [
                        '                *[ T I K T O K ]*',
                        '',
                        `Author       : ${authorHandle}`,
                        `Type         : Slideshow`,
                        `Images       : ${downloadedPhotos.length}/${maxImages}`,
                        `Ukuran       : ${sizeText}`
                    ];
                    photoText = slideLines.join('\n');
                } else {
                    const photoLines = [
                        '                *[ T I K T O K ]*',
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

                // ── CEK APAKAH MEMILIKI AUDIO / MUSIK (HANYA JIKA 1 FOTO) ──
                if (downloadedPhotos.length === 1 && !forcePhoto) {
                    const musicUrl = normalizeUrl(ttData.music) || normalizeUrl(ttData.music_info?.play);
                    if (musicUrl) {
                        const audioPath = path.join(TEMP_DIR, `tt_audio_${timestamp}.mp3`);
                    let audioDownloaded = false;
                    try {
                        await sock.sendMessage(from, {
                            text: `[ID: ${queueId}] 🎵 *Audio terdeteksi pada gambar, mengunduh suara...*`,
                            edit: progressMsg.key
                        });
                        const ok = await downloadFileToDisk(musicUrl, audioPath, 2, null, { sender });
                        if (ok && fs.existsSync(audioPath) && fs.statSync(audioPath).size > 1000) {
                            audioDownloaded = true;
                        }
                    } catch (audioErr) {
                        try { if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath); } catch (_) {}
                    }

                    if (audioDownloaded) {
                        if (!global._ttAudioSessions) global._ttAudioSessions = new Map();
                        if (!global._ttConsumedTokens) global._ttConsumedTokens = new Map();

                        const sessionToken = Math.random().toString(36).substring(2, 8);
                        const now = Date.now();

                        let audioDuration = 0;
                        try {
                            const { stdout } = await execPromise(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${audioPath}"`, { timeout: 10000 });
                            audioDuration = parseFloat(stdout.trim()) || 0;
                        } catch (_) {}
                        if (!audioDuration || audioDuration <= 0) {
                            audioDuration = parseFloat(ttData.music_info?.duration || ttData.duration || 30);
                        }

                        const musicTitle = ttData.music_info?.title 
                            ? `${ttData.music_info.title}${ttData.music_info.author ? ` - ${ttData.music_info.author}` : ''}`
                            : (ttData.music_info?.album || 'Original Sound');

                        const sessionData = {
                            token: sessionToken,
                            from,
                            sender,
                            msg,
                            queueId,
                            photoUrls: (ttData.images || []).map(normalizeUrl),
                            audioUrl: musicUrl,
                            downloadedPhotos,
                            totalBytes,
                            sizeText,
                            photoText,
                            audioPath,
                            audioDuration,
                            musicTitle,
                            authorHandle,
                            rawCaption,
                            urlsCount: maxImages,
                            options,
                            createdAt: now,
                            expiresAt: now + 10 * 60 * 1000
                        };

                        global._ttAudioSessions.set(`token:${sessionToken}`, sessionData);
                        if (from) global._ttAudioSessions.set(from, sessionData);
                        if (sender) global._ttAudioSessions.set(sender, sessionData);

                        setTimeout(() => {
                            const cur = global._ttAudioSessions?.get(`token:${sessionToken}`);
                            if (cur && cur.token === sessionToken) {
                                global._ttAudioSessions.delete(`token:${sessionToken}`);
                                if (from && global._ttAudioSessions.get(from)?.token === sessionToken) global._ttAudioSessions.delete(from);
                                if (sender && global._ttAudioSessions.get(sender)?.token === sessionToken) global._ttAudioSessions.delete(sender);
                                for (const p of cur.downloadedPhotos || []) {
                                    try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch (_) {}
                                }
                                try { if (cur.audioPath && fs.existsSync(cur.audioPath)) fs.unlinkSync(cur.audioPath); } catch (_) {}
                            }
                        }, 10 * 60 * 1000);

                        let thumbBuf = null;
                        try {
                            // Thumbnail 300x300 tanpa crop: gambar utuh (fit: inside) di tengah kanvas latar blur
                            const sharp = require('sharp');
                            const bg = await sharp(downloadedPhotos[0])
                                .resize(300, 300, { fit: 'cover' })
                                .blur(20)
                                .toBuffer();
                            const fg = await sharp(downloadedPhotos[0])
                                .resize(280, 280, { fit: 'inside' })
                                .toBuffer();
                            thumbBuf = await sharp(bg)
                                .composite([{ input: fg, gravity: 'centre' }])
                                .jpeg({ quality: 80 })
                                .toBuffer();
                        } catch (_) {}

                        await sock.sendMessage(from, { delete: progressMsg.key }).catch(() => {});

                        const typeLabel = downloadedPhotos.length > 1 ? `Slideshow (${downloadedPhotos.length} Foto)` : 'Photo';

                        const confirmBody = [
                            '                *[ T I K T O K ]*',
                            '',
                            `Author       : ${authorHandle}`,
                            `Type         : ${typeLabel} + Audio`,
                            `Music        : ${musicTitle}`,
                            `Duration     : ${formatDuration(audioDuration) || '00:30'}`,
                            `Ukuran Foto  : ${sizeText}`,
                            ...(rawCaption ? ['', '*[ Caption ]*', rawCaption] : []),
                            '',
                            '> 🎵 Terdeteksi gambar dengan audio.',
                            ''
                        ].join('\n');

                        const { ButtonV2 } = require('../../lib/MessageBuilder');
                        const btnV2 = new ButtonV2(sock)
                            .setTitle('')
                            .setSubtitle('')
                            .setBody(confirmBody)
                            .setFooter('Pilih: 🖼️ Gambar (foto saja) atau 🎬 Video (render audio)')
                            .addButton('🖼️ Gambar', `.tt confirm img ${sessionToken}`)
                            .addButton('🎬 Video', `.tt confirm vid ${sessionToken}`);
                        if (thumbBuf) {
                            btnV2.setRawThumbnail(thumbBuf);
                        }
                        await btnV2.send(from, { quoted: msg });
                        return;
                    }
                }
            }

                // Jika tidak ada audio atau dipaksa foto (--foto)
                await sock.sendMessage(from, { text: `[ID: ${queueId}] 🚀 *Mengirim gambar ke chat...*`, edit: progressMsg.key });
                await sock.sendMessage(from, { delete: progressMsg.key });

                // Kirim rincian teks terlebih dahulu (quoted)
                await sock.sendMessage(from, { text: photoText }, { quoted: msg });

                // Kirim setiap foto tanpa caption
                for (let i = 0; i < downloadedPhotos.length; i++) {
                    if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                    const photoPath = downloadedPhotos[i];
                    await sock.sendMessage(from, { image: { url: photoPath } }, { quoted: msg, skipAntiCrm: true, _antiCrmBypass: true });
                    try { fs.unlinkSync(photoPath); } catch (e) {}

                    if (downloadedPhotos.length > 1 && i < downloadedPhotos.length - 1) {
                        await sleep(1500);
                    }
                }

                await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
                return;
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // --- Handle Video ---
            let offloadSuccess = false;
            let videoFilepath = null;
            let originalVideoSize = 0;
            let finalFilepath = null;
            let wasEncoded = false;
            let actualWidthRaw = 0;
            let actualHeightRaw = 0;
            let resolutionTextRaw = 'Unknown';
            let fpsResRaw = null;
            let fpsTextRaw = '';
            let rawDuration = 0;
            let durTextRaw = '';
            let sizeInfoTextRaw = '';
            let infoMsg = null;
            let encodeResult = null;
            let isHD = true;
            let videoInfoRaw = null;

            if (!forcePhoto) {
                const extraPayload = {
                    directUrl: ttData.hdplay || ttData.play,
                    metadata: {
                        author: ttData.author?.unique_id || 'TikTok',
                        nickname: ttData.author?.nickname || 'TikTok User',
                        title: ttData.title || ''
                    }
                };

                try {
                    if (tracker) {
                        await tracker.setPhase('Mengunduh video HD tanpa watermark...');
                    } else {
                        await sock.sendMessage(from, {
                            text: `[ID: ${queueId}] 📥 *Mengunduh video...*`,
                            edit: progressMsg.key
                        }).catch(() => {});
                    }

                    const workerRes = await instaboxClient.offloadTikTokVideo(url, options, extraPayload);
                    if (workerRes && workerRes.fileUrl) {
                        const localWorkerFile = path.join(TEMP_DIR, workerRes.filename);
                        if (tracker) {
                            await tracker.setPhase('Mengonversi & mengoptimalkan video...');
                        } else {
                            await sock.sendMessage(from, {
                                text: `[ID: ${queueId}] 🔄 *Merender video...*`,
                                edit: progressMsg.key
                            }).catch(() => {});
                        }

                        const dlOk = await instaboxClient.downloadFile(workerRes.fileUrl, localWorkerFile, { sender });
                        if (dlOk && fs.existsSync(localWorkerFile) && fs.statSync(localWorkerFile).size >= 1000) {
                            videoFilepath = localWorkerFile;
                            finalFilepath = localWorkerFile;
                            originalVideoSize = workerRes.size;
                            actualWidthRaw = workerRes.metadata?.width || 0;
                            actualHeightRaw = workerRes.metadata?.height || 0;
                            resolutionTextRaw = (actualWidthRaw && actualHeightRaw) ? `${actualWidthRaw}x${actualHeightRaw}` : 'Unknown';
                            fpsResRaw = workerRes.metadata?.fps ? String(workerRes.metadata.fps) : '30';
                            fpsTextRaw = fpsResRaw ? ` • 🎞️ ${fpsResRaw} FPS` : '';
                            rawDuration = workerRes.metadata?.duration || 0;
                            durTextRaw = rawDuration > 0 ? ` • ⏱️ \`${formatDuration(rawDuration)}\`` : '';
                            sizeInfoTextRaw = formatSize(originalVideoSize);
                            wasEncoded = !workerRes.isRemux;
                            encodeResult = { success: true, isRemux: workerRes.isRemux, size: workerRes.size };
                            videoInfoRaw = { width: actualWidthRaw, height: actualHeightRaw, fpsStr: fpsResRaw, duration: rawDuration, effectiveDuration: rawDuration };
                            offloadSuccess = true;

                            if (tracker) {
                                tracker.addStep('Pemeriksaan Spesifikasi Video Asli', [
                                    `Resolusi asli: ${resolutionTextRaw}`,
                                    `FPS asli: ${fpsResRaw} FPS`,
                                    `Durasi: ${formatDuration(rawDuration)}`,
                                    `Ukuran asli: ${sizeInfoTextRaw}`
                                ]);
                            } else {
                                if (tracker) {
                    tracker.addStep('Pemeriksaan Spesifikasi Video Asli', [
                        `Resolusi asli: ${resolutionTextRaw}`,
                        `FPS asli: ${fpsResRaw || '30'} FPS`,
                        `Durasi: ${formatDuration(rawDuration)}`,
                        `Ukuran asli: ${sizeInfoTextRaw}`
                    ]);
                    await tracker.setPhase('Memeriksa spesifikasi video...');
                } else {
                    infoMsg = await sock.sendMessage(from, { text: `ℹ️ *Info Video Asli*\n📐 Resolusi: \`${resolutionTextRaw}\`${fpsTextRaw}${durTextRaw}\n💾 Ukuran: \`${sizeInfoTextRaw}\`` });
                }
                            }

                            instaboxClient.deleteRemoteFile(workerRes.account?.worker_url, workerRes.filename);
                        }
                    }
                } catch (workerErr) {
                    console.warn('[TIKTOK-OFFLOAD] Error during instabox offload:', workerErr.message);
                }
            }

            if (!offloadSuccess) {
                // --- Fallback ke Download & Encode Lokal di VPS ---
                let lastDlEditTime = 0;
                let videoResult = await downloadVideo(ttData, async (percent, received, total) => {
                    if (global.cancelledUsers?.has(sender)) return;
                    if (Date.now() - lastDlEditTime < 3000) return; // ── ANTI-BAN: Min 3s between edits
                    lastDlEditTime = Date.now();
                    try {
                        if (tracker) {
                            await tracker.setPhase(`Mengunduh video... ${percent}%`);
                        } else {
                            await sock.sendMessage(from, { text: `[ID: ${queueId}] 📥 *Mengunduh video...*\n${createProgressBar(percent)}`, edit: progressMsg.key });
                        }
                    } catch (e) { }
                }, options);

                if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

                if (!videoResult) {
                    await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
                    if (tracker) return await tracker.fail('❌ *Gagal mengunduh video*');
                    return await sock.sendMessage(from, { text: '❌ *Gagal mengunduh video*', edit: progressMsg.key });
                }

                videoFilepath = videoResult.filepath;
                isHD = videoResult.isHD;
                originalVideoSize = videoResult.size;
                finalFilepath = videoFilepath;

                if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

                // --- TAMPILKAN INFO PRE-RENDER (pesan terpisah) ---
                videoInfoRaw = await getVideoInfo(videoFilepath);
                actualWidthRaw = videoInfoRaw.width || 0;
                actualHeightRaw = videoInfoRaw.height || 0;
                resolutionTextRaw = (actualWidthRaw && actualHeightRaw) ? `${actualWidthRaw}x${actualHeightRaw}` : 'Unknown';

                fpsResRaw = videoInfoRaw.fpsStr || null;
                if (!fpsResRaw) {
                    try {
                        fpsResRaw = await getVideoFPS(videoFilepath);
                    } catch (e) {}
                }
                fpsTextRaw = fpsResRaw ? ` • 🎞️ ${fpsResRaw} FPS` : '';

                rawDuration = videoInfoRaw.effectiveDuration || videoInfoRaw.duration || (ttData.music_info?.duration ? parseFloat(ttData.music_info.duration) : 0) || (ttData.duration ? parseFloat(ttData.duration) : 0);
                durTextRaw = rawDuration > 0 ? ` • ⏱️ \`${formatDuration(rawDuration)}\`` : '';
                sizeInfoTextRaw = formatSize(originalVideoSize);

                if (tracker) {
                    tracker.addStep('Pemeriksaan Spesifikasi Video Asli', [
                        `Resolusi asli: ${resolutionTextRaw}`,
                        `FPS asli: ${fpsResRaw || '30'} FPS`,
                        `Durasi: ${formatDuration(rawDuration)}`,
                        `Ukuran asli: ${sizeInfoTextRaw}`
                    ]);
                    await tracker.setPhase('Memeriksa spesifikasi video...');
                } else {
                    infoMsg = await sock.sendMessage(from, { text: `ℹ️ *Info Video Asli*\n📐 Resolusi: \`${resolutionTextRaw}\`${fpsTextRaw}${durTextRaw}\n💾 Ukuran: \`${sizeInfoTextRaw}\`` });
                }

                if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

                // --- LARGE FILE HANDLING (>2000MB / Limit WA 2GB) ---
                const limitSize = 2000 * 1024 * 1024; // 2000 MB (~2 GB)
                if (originalVideoSize > limitSize && !hasDownscale) {
                    const sizeStr = formatSize(originalVideoSize);
                    const warningMsg = await sock.sendMessage(from, {
                        text: `[ID: ${queueId}] ⚠️ *File Terlalu Besar*\n\nUkuran video asli adalah *${sizeStr}* (melebihi batas maksimal WhatsApp 2GB).\nVideo akan dikirim sebagai Dokumen agar kualitas tetap maksimal dan tidak gagal.\n\n👍 = Lanjut kirim sbg Dokumen\n👎 = Batalkan proses`,
                        edit: progressMsg.key
                    });

                    if (!global.ttReactSessions) global.ttReactSessions = new Map();
                    
                    const warnSession = {
                        from,
                        originalMsg: msg,
                        originalMsgKey: msg.key,
                        progressMsgKey: progressMsg.key,
                        videoFilepath,
                        originalVideoSize,
                        author,
                        title,
                        queueId,
                        isWarningPrompt: true,
                        expiresAt: Date.now() + 10 * 60 * 1000,
                        trackedIds: [progressMsg.key.id, msg.key.id]
                    };

                    for (const id of warnSession.trackedIds) {
                        global.ttReactSessions.set(id, warnSession);
                    }

                    const warnCleanupTimer = setTimeout(() => {
                        for (const id of warnSession.trackedIds) {
                            if (global.ttReactSessions?.get(id) === warnSession) {
                                global.ttReactSessions.delete(id);
                            }
                        }
                        try { if (fs.existsSync(videoFilepath)) fs.unlinkSync(videoFilepath); } catch(e){}
                        sock.sendMessage(from, { text: `[ID: ${queueId}] ❌ *Waktu habis*. Konfirmasi dibatalkan.`, edit: progressMsg.key }).catch(()=>{});
                    }, 10 * 60 * 1000);

                    warnSession.cleanupTimer = warnCleanupTimer;
                    return;
                }
                
                if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

                if (hasDownscale && originalVideoSize > limitSize) {
                    await sock.sendMessage(from, { text: `[ID: ${queueId}] ⚠️ *Ukuran video disesuaikan agar muat di WhatsApp...*`, edit: progressMsg.key });
                    await new Promise(r => setTimeout(r, 2000));
                }

                if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

                // ==========================================
                // LOGIKA ENCODE & REMUX LOKAL
                // ==========================================
                const encodedPath = path.join(TEMP_DIR, `encoded_${path.basename(videoFilepath)}`);
                let lastEditTime = 0;

                if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

                encodeResult = await encodeVideo(videoFilepath, encodedPath, async (percent) => {
                    if (global.cancelledUsers?.has(sender)) return;
                    if (Date.now() - lastEditTime < 3000) return;
                    lastEditTime = Date.now();
                    try {
                        if (tracker) {
                            await tracker.setPhase(`Mengonversi & mengoptimalkan video... ${percent}%`);
                        } else {
                            await sock.sendMessage(from, { text: `[ID: ${queueId}] 🔄 *Merender video...*\n${createProgressBar(percent)}`, edit: progressMsg.key });
                        }
                    } catch (e) { }
                }, { ...options, videoInfo: videoInfoRaw });

                if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

                if (encodeResult && encodeResult.success) {
                    finalFilepath = encodedPath;
                    wasEncoded = !encodeResult.isRemux;
                } else {
                    finalFilepath = videoFilepath;
                }
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // Biarkan Baileys mengekstrak micro-thumbnail asli langsung dari stream video MP4
            // agar aspek rasio & warna 100% cocok dengan player WhatsApp Android (mencegah thumbnail blank)
            let finalThumbnailBuffer = undefined;

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // Ambil Info Resolusi Akhir dari File yang Akan Dikirim (reuse videoInfoRaw jika remux)
            const videoInfo = (encodeResult?.isRemux && videoInfoRaw?.width > 0) ? videoInfoRaw : await getVideoInfo(finalFilepath);
            const actualWidth = videoInfo.width || actualWidthRaw || 0;
            const actualHeight = videoInfo.height || actualHeightRaw || 0;
            const resolutionText = (actualWidth && actualHeight) ? `${actualWidth}x${actualHeight}` : resolutionTextRaw;

            // Ambil Ukuran Final
            const finalFileSize = fs.statSync(finalFilepath).size;

            // Durasi akhir yang akurat
            let finalDuration = videoInfo.effectiveDuration || videoInfo.duration || 0;
            if ((!finalDuration || finalDuration <= 0) && ttData.music_info?.duration > 0) {
                finalDuration = parseFloat(ttData.music_info.duration);
            } else if ((!finalDuration || finalDuration <= 0) && ttData.duration > 0) {
                const rawDur = parseFloat(ttData.duration);
                if (rawDur > 0 && rawDur < 1800) finalDuration = rawDur;
            }
            if ((!finalDuration || finalDuration <= 0) && rawDuration > 0) {
                finalDuration = rawDuration;
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            if (tracker) {
                await tracker.setPhase('Menyusun hasil akhir...');
            } else {
                await sock.sendMessage(from, { text: `[ID: ${queueId}] 🚀 *Mengirim video ke chat...*`, edit: progressMsg.key });
            }

            let fpsOrig = fpsResRaw;
            let fpsFinal = videoInfo.fpsStr || null;
            if (!fpsFinal && finalFilepath && finalFilepath !== videoFilepath && fs.existsSync(finalFilepath)) {
                try {
                    fpsFinal = await getVideoFPS(finalFilepath);
                } catch (e) {}
            }
            if (!fpsFinal) fpsFinal = fpsOrig;
            if (!fpsOrig) fpsOrig = fpsFinal || '30';
            if (!fpsFinal) fpsFinal = fpsOrig || '30';

            let fpsLine = `FPS Asli     : ${fpsOrig} FPS`;
            if (fpsOrig !== fpsFinal) {
                fpsLine = `FPS          : ${fpsOrig} ➔ ${fpsFinal} FPS`;
            }

            let sizeLine = `Ukuran Asli  : ${formatSize(finalFileSize || originalVideoSize)}`;
            if (finalFileSize > 0 && Math.abs(finalFileSize - originalVideoSize) > (originalVideoSize * 0.02)) {
                sizeLine = `Ukuran       : ${formatSize(originalVideoSize)} ➔ ${formatSize(finalFileSize)}`;
            }

            let resLine = `Resolution   : ${resolutionText}`;
            if (actualWidthRaw && actualWidth && (actualWidth !== actualWidthRaw || actualHeight !== actualHeightRaw)) {
                resLine = `Resolution   : ${resolutionTextRaw} ➔ ${resolutionText}`;
            }

            const authorHandle = ttData.author?.unique_id 
                ? `@${ttData.author.unique_id.replace(/^@/, '')}` 
                : (author.startsWith('@') ? author : `@${author}`);

            const cleanTitle = (title || '').trim();

            const metaLines = [
                '                *[ T I K T O K ]*',
                '',
                `Author       : ${authorHandle}`,
                `Duration     : ${formatDuration(finalDuration)}`,
                resLine,
                fpsLine,
                sizeLine
            ];

            let descText = metaLines.join('\n');
            const rawCaption = String(ttData.title || ttData.content_desc || '');
            if (rawCaption.trim()) {
                descText += `\n\n*[ Caption ]*\n${rawCaption}`;
            }
            descText += '\n\n> _*XezBOT*_';

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            let descMsg;
            if (tracker) {
                const fpsChanged = fpsOrig !== fpsFinal;
                const sizeChanged = finalFileSize > 0 && Math.abs(finalFileSize - originalVideoSize) > (originalVideoSize * 0.02);
                const resChanged = !!(actualWidthRaw && actualWidth && (actualWidth !== actualWidthRaw || actualHeight !== actualHeightRaw));
                const cardMeta = {
                    author: authorHandle,
                    nickname: ttData.author?.nickname || '-',
                    duration: formatDuration(finalDuration),
                    resLabel: 'Resolution',
                    resValue: resChanged ? `${resolutionTextRaw} → ${resolutionText}` : resolutionText,
                    fpsLabel: fpsChanged ? 'FPS' : 'FPS Asli',
                    fpsValue: fpsChanged ? `${fpsOrig} → ${fpsFinal} FPS` : `${fpsOrig} FPS`,
                    sizeLabel: sizeChanged ? 'Ukuran' : 'Ukuran Asli',
                    sizeValue: sizeChanged ? `${formatSize(originalVideoSize)} → ${formatSize(finalFileSize)}` : formatSize(finalFileSize || originalVideoSize)
                };
                tracker.addStep('Verifikasi Spesifikasi Video Final', [
                    `Resolusi final: ${resolutionText}`,
                    `FPS final: ${fpsFinal} FPS`,
                    `Durasi final: ${formatDuration(finalDuration)}`,
                    `Ukuran final: ${formatSize(finalFileSize || originalVideoSize)}`
                ]);
                tracker.addStep('Penyusunan Ringkasan Output', rawCaption.trim()
                    ? `Teks hasil disusun lengkap; caption ${rawCaption.trim().length} karakter ditampilkan penuh dengan tombol Copy.`
                    : 'Teks hasil disusun lengkap (video tanpa caption).');
                await tracker.finish(cardMeta, rawCaption.trim());
                descMsg = { key: tracker.msgKey };
            } else {
                await sock.sendMessage(from, { delete: progressMsg.key });
                try { await sock.sendMessage(from, { delete: infoMsg.key }); } catch(e) {}
                descMsg = await sock.sendMessage(from, { text: descText }, { quoted: msg });
            }

            // Gunakan dimensi asli video (Anti-Distorsi / Mencegah Player WA Crash)
            const sendWidth = actualWidth > 0 ? actualWidth : undefined;
            const sendHeight = actualHeight > 0 ? actualHeight : undefined;

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            let sentVideoMsg;
            const largeVideoUploader = async (encFilePath, opts) => {
                const isLarge = fs.existsSync(encFilePath) && fs.statSync(encFilePath).size > 95 * 1024 * 1024;
                const targetOpts = (isLarge && opts && opts.mediaType === 'video') ? { ...opts, mediaType: 'document' } : opts;
                return await sock.waUploadToServer(encFilePath, targetOpts);
            };

            const tSendVideo = Date.now();
            try {
                sentVideoMsg = await sock.sendMessage(from, {
                    video: { url: finalFilepath }, 
                    mimetype: 'video/mp4',
                    ...(sendWidth && { width: sendWidth }),
                    ...(sendHeight && { height: sendHeight }),
                    seconds: finalDuration > 0 ? Math.round(finalDuration) : undefined,
                    gifPlayback: false
                }, { 
                    quoted: msg, 
                    upload: largeVideoUploader,
                    mediaUploadTimeoutMs: 180000,
                    skipAntiCrm: true, 
                    _antiCrmBypass: true 
                });
            } catch (err) {
                console.warn('[TIKTOK-SEND] Gagal kirim video inline:', err.message);
                console.warn('[TIKTOK-SEND] Fallback ke dokumen...');
                try {
                    sentVideoMsg = await sock.sendMessage(from, {
                        document: { url: finalFilepath },
                        mimetype: 'video/mp4',
                        fileName: `TikTok_${Date.now()}.mp4`,
                        caption: descText
                    }, { quoted: msg, skipAntiCrm: true, _antiCrmBypass: true });
                } catch (docErr) {
                    await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
                    if (tracker) {
                        await tracker.fail('❌ *Gagal mengirim video*\nFile mungkin terlalu besar untuk limit WhatsApp.');
                    } else {
                        await sock.sendMessage(from, { text: '❌ *Gagal mengirim video*\nFile mungkin terlalu besar untuk limit WhatsApp.', edit: progressMsg.key });
                    }
                    try { if (fs.existsSync(videoFilepath)) fs.unlinkSync(videoFilepath); } catch (e) {}
                    try { if (fs.existsSync(finalFilepath)) fs.unlinkSync(finalFilepath); } catch (e) {}
                    return;
                }
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            if (tracker) {
                await tracker.updatePostSend(Date.now() - tSendVideo, resolutionText, formatDuration(finalDuration), formatSize(finalFileSize || originalVideoSize));
            }



            await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });

            // File untuk opsi dokumen (prioritas videoFilepath resolusi asli)
            const docFilepath = fs.existsSync(videoFilepath) ? videoFilepath : finalFilepath;
            if (wasEncoded && finalFilepath !== docFilepath) {
                try { if (fs.existsSync(finalFilepath)) fs.unlinkSync(finalFilepath); } catch (e) {}
            }

            // Daftarkan sesi reaksi 👍 (berlaku 10 menit)
            if (!global.ttReactSessions) global.ttReactSessions = new Map();

            const trackedIds = [
                sentVideoMsg?.key?.id,
                descMsg?.key?.id,
                msg.key?.id
            ].filter(Boolean);

            const sessionData = {
                from,
                originalMsg: msg,
                originalMsgKey: msg.key,
                sentVideoMsg,
                videoFilepath: docFilepath,
                author,
                title,
                queueId,
                expiresAt: Date.now() + 10 * 60 * 1000,
                trackedIds
            };

            for (const id of trackedIds) {
                global.ttReactSessions.set(id, sessionData);
            }

            // Bersihkan file dan sesi otomatis setelah 10 menit
            const cleanupTimer = setTimeout(() => {
                for (const id of trackedIds) {
                    if (global.ttReactSessions?.get(id) === sessionData) {
                        global.ttReactSessions.delete(id);
                    }
                }
                try {
                    if (fs.existsSync(docFilepath)) {
                        fs.unlinkSync(docFilepath);
                    }
                } catch (e) {}
            }, 10 * 60 * 1000);

            sessionData.cleanupTimer = cleanupTimer;

        } catch (err) {
            console.error('[TIKTOK COMMAND ERROR]', err);
            await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            
            // Check if error is due to cancellation
            if (options?.sender && global.cancelledUsers?.has(options.sender)) {
                if (tracker) await tracker.fail(`[ID: ${queueId}] ❌ *Proses Dibatalkan oleh Pengguna*`);
                else if (progressMsg) await sock.sendMessage(from, { text: `[ID: ${queueId}] ❌ *Proses Dibatalkan oleh Pengguna*`, edit: progressMsg.key }).catch(()=>{});
            } else {
                if (tracker) await tracker.fail(`[ID: ${queueId}] ❌ *Terjadi Kesalahan Server*\n\n_Detail: ${err.message}_`);
                else if (progressMsg) await sock.sendMessage(from, { text: `[ID: ${queueId}] ❌ *Terjadi Kesalahan Server*\n\n_Detail: ${err.message}_`, edit: progressMsg.key }).catch(()=>{});
            }
        }
    },

    async handleAudioConfirm({ sock, from, args, msg, usedPrefix, sender }) {
        const subCmd = (args[0] || '').toLowerCase();
        let choice = '';
        let token = '';

        if (subCmd === 'confirm') {
            choice = (args[1] || '').toLowerCase();
            token = args[2] || '';
        } else {
            choice = subCmd;
            token = args[1] || '';
        }

        const isImg = ['img', 'image', 'foto', 'gambar'].includes(choice);
        const isVid = ['vid', 'video', 'render'].includes(choice);

        if (!isImg && !isVid) {
            await sock.sendMessage(from, {
                text: `⚠️ *Pilihan tidak valid.* Gunakan tombol pada pesan konfirmasi atau ketik:\n• \`${usedPrefix}tt confirm img\` (untuk gambar saja)\n• \`${usedPrefix}tt confirm vid\` (untuk render video + audio)`
            }, { quoted: msg });
            return;
        }

        // Cek apakah token sudah pernah diproses sebelumnya (mencegah klik ganda)
        if (token && global._ttConsumedTokens?.has(token)) {
            return;
        }

        let session = null;
        if (global._ttAudioSessions) {
            if (token && global._ttAudioSessions.has(`token:${token}`)) {
                session = global._ttAudioSessions.get(`token:${token}`);
            } else if (!token && from && global._ttAudioSessions.has(from)) {
                session = global._ttAudioSessions.get(from);
            } else if (!token && sender && global._ttAudioSessions.has(sender)) {
                session = global._ttAudioSessions.get(sender);
            }
        }

        if (!session || (session.expiresAt && Date.now() > session.expiresAt)) {
            await sock.sendMessage(from, {
                text: '⚠️ *Sesi konfirmasi tidak ditemukan atau sudah kadaluarsa.* Silakan ulangi perintah `.tt <link>`.'
            }, { quoted: msg });
            return;
        }

        // Tandai token telah digunakan dan hapus dari active session map
        if (session.token) {
            if (!global._ttConsumedTokens) global._ttConsumedTokens = new Map();
            global._ttConsumedTokens.set(session.token, {
                action: isImg ? 'img' : 'vid',
                timestamp: Date.now()
            });
            if (global._ttConsumedTokens.size > 200) {
                const oldestKey = global._ttConsumedTokens.keys().next().value;
                if (oldestKey) global._ttConsumedTokens.delete(oldestKey);
            }
            global._ttAudioSessions.delete(`token:${session.token}`);
        }
        if (session.from && global._ttAudioSessions?.get(session.from)?.token === session.token) {
            global._ttAudioSessions.delete(session.from);
        }
        if (session.sender && global._ttAudioSessions?.get(session.sender)?.token === session.token) {
            global._ttAudioSessions.delete(session.sender);
        }

        const quotedTarget = session.msg || msg;

        // ── OPSI 1: GAMBAR SAJA ──
        if (isImg) {
            try {
                if (session.audioPath && fs.existsSync(session.audioPath)) {
                    fs.unlinkSync(session.audioPath);
                }
            } catch (_) {}

            try {
                await sock.sendMessage(from, { text: session.photoText }, { quoted: quotedTarget });
                for (let i = 0; i < session.downloadedPhotos.length; i++) {
                    const photoPath = session.downloadedPhotos[i];
                    if (fs.existsSync(photoPath)) {
                        await sock.sendMessage(from, { image: { url: photoPath } }, { quoted: quotedTarget, skipAntiCrm: true, _antiCrmBypass: true });
                        try { fs.unlinkSync(photoPath); } catch (_) {}
                    }
                    if (session.downloadedPhotos.length > 1 && i < session.downloadedPhotos.length - 1) {
                        await sleep(1500);
                    }
                }
                await sock.sendMessage(from, { react: { text: "✅", key: quotedTarget.key } }).catch(() => {});
            } catch (err) {
                console.error('[TT] Send image-only error:', err.message);
                await sock.sendMessage(from, { text: `❌ *Gagal mengirim gambar:* ${err.message}` }, { quoted: quotedTarget });
            }
            return;
        }

        // ── OPSI 2: RENDER GAMBAR + AUDIO JADI VIDEO ──
        if (isVid) {
            try {
                await runWithLimit('download', session.sender || sender, async () => {
                    await this.renderPhotoWithAudio({ sock, from, session, quotedTarget });
                }, from);
            } catch (err) {
                for (const p of session.downloadedPhotos || []) {
                    try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch (_) {}
                }
                try { if (session.audioPath && fs.existsSync(session.audioPath)) fs.unlinkSync(session.audioPath); } catch (_) {}
                await sock.sendMessage(from, { react: { text: "❌", key: quotedTarget.key } }).catch(() => {});
            }
        }
    },

    async renderPhotoWithAudio({ sock, from, session, quotedTarget }) {
        const { queueId = '#TT', sender, downloadedPhotos, audioPath, audioDuration, musicTitle, authorHandle, rawCaption } = session;
        let progressMsg = null;
        let concatListPath = null;
        const renderedPath = path.join(TEMP_DIR, `tt_render_${Date.now()}.mp4`);

        try {
            progressMsg = await sock.sendMessage(from, {
                text: `[ID: ${queueId}] 🔄 *Merender video...*\n${createProgressBar(0)}`
            }, { quoted: quotedTarget });

            let clipDur = audioDuration || 30;
            let audioTotalDur = 0;
            try {
                const { stdout } = await execPromise(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${audioPath}"`, { timeout: 10000 });
                audioTotalDur = parseFloat(stdout.trim()) || 0;
            } catch (_) {}

            if (audioTotalDur > 0) {
                clipDur = Math.min(clipDur, audioTotalDur);
            }
            if (clipDur <= 0 || isNaN(clipDur)) clipDur = 30;

            let renderOk = false;

            // ── Coba Offload Render Slideshow ke Instabox Cloud Worker ──
            if (session.photoUrls && session.photoUrls.length > 0) {
                try {
                    await sock.sendMessage(from, {
                        text: `[ID: ${queueId}] 🔄 *Merender video...*`,
                        edit: progressMsg.key
                    }).catch(() => {});

                    const slideRes = await instaboxClient.offloadSlideshow(session.photoUrls, session.audioUrl, {
                        duration: clipDur
                    });

                    if (slideRes && slideRes.fileUrl) {
                        const dlOk = await instaboxClient.downloadFile(slideRes.fileUrl, renderedPath, { sender });
                        if (dlOk && fs.existsSync(renderedPath) && fs.statSync(renderedPath).size >= 1000) {
                            renderOk = true;
                            instaboxClient.deleteRemoteFile(slideRes.account?.worker_url, slideRes.filename);
                        }
                    }
                } catch (slideErr) {
                    console.warn('[TIKTOK-SLIDESHOW-OFFLOAD] Gagal offload slideshow ke Instabox, fallback ke ffmpeg lokal:', slideErr.message);
                }
            }

            // Fallback ke ffmpeg lokal jika offload worker tidak tersedia / gagal
            if (!renderOk) {
                let ffmpegCmd = '';
                if (downloadedPhotos.length === 1) {
                    ffmpegCmd = `${execPrefix}ffmpeg -threads 3 -loop 1 -framerate 30 -i "${downloadedPhotos[0]}" -t ${clipDur.toFixed(3)} -i "${audioPath}" -c:v libx264 -tune stillimage -profile:v high -level 4.0 -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30" -crf 20 -preset veryfast -c:a aac -b:a 192k -ac 2 -t ${clipDur.toFixed(3)} -shortest -movflags +faststart -y "${renderedPath}" 2>&1`;
                } else {
                    concatListPath = path.join(TEMP_DIR, `tt_concat_${Date.now()}.txt`);
                    const perPhotoDur = Math.max(1.5, clipDur / downloadedPhotos.length);
                    const listLines = [];
                    for (const p of downloadedPhotos) {
                        const safePath = p.replace(/\\/g, '/').replace(/'/g, "'\\''");
                        listLines.push(`file '${safePath}'`);
                        listLines.push(`duration ${perPhotoDur.toFixed(3)}`);
                    }
                    const lastSafe = downloadedPhotos[downloadedPhotos.length - 1].replace(/\\/g, '/').replace(/'/g, "'\\''");
                    listLines.push(`file '${lastSafe}'`);
                    fs.writeFileSync(concatListPath, listLines.join('\n'), 'utf8');

                    ffmpegCmd = `${execPrefix}ffmpeg -threads 3 -f concat -safe 0 -i "${concatListPath}" -t ${clipDur.toFixed(3)} -i "${audioPath}" -c:v libx264 -profile:v high -level 4.0 -pix_fmt yuv420p -vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=30" -crf 20 -preset veryfast -c:a aac -b:a 192k -ac 2 -t ${clipDur.toFixed(3)} -shortest -movflags +faststart -y "${renderedPath}" 2>&1`;
                }

                let lastEditTime = 0;
                renderOk = await new Promise((resolve) => {
                    const ffmpegProcess = exec(ffmpegCmd, { timeout: 180000, maxBuffer: 10 * 1024 * 1024 });
                    let lastProgress = 0;
                    if (!global.activeProcesses) global.activeProcesses = new Map();
                    if (sender) global.activeProcesses.set(sender, ffmpegProcess);

                    ffmpegProcess.stdout.on('data', (data) => {
                        if (sender && global.cancelledUsers?.has(sender)) {
                            ffmpegProcess.kill('SIGKILL');
                            return;
                        }
                        const timeMatch = data.toString().match(/time=(\d{2}):(\d{2}):(\d{2})\.(\d{2})/);
                        if (timeMatch && clipDur > 0) {
                            const currentTime = parseInt(timeMatch[1]) * 3600 + parseInt(timeMatch[2]) * 60 + parseInt(timeMatch[3]) + parseInt(timeMatch[4]) / 100;
                            const percent = Math.min(99, Math.round((currentTime / clipDur) * 100));
                            if (percent > lastProgress && percent - lastProgress >= 5 && Date.now() - lastEditTime >= 3000) {
                                lastProgress = percent;
                                lastEditTime = Date.now();
                                sock.sendMessage(from, {
                                    text: `[ID: ${queueId}] 🔄 *Merender video...*\n${createProgressBar(percent)}`,
                                    edit: progressMsg.key
                                }).catch(() => {});
                            }
                        }
                    });

                    ffmpegProcess.on('close', (code) => {
                        if (sender) global.activeProcesses.delete(sender);
                        resolve(code === 0 && fs.existsSync(renderedPath) && fs.statSync(renderedPath).size > 1000);
                    });
                    ffmpegProcess.on('error', () => {
                        if (sender) global.activeProcesses.delete(sender);
                        resolve(false);
                    });
                });
            }

            if (sender && global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
            if (!renderOk) throw new Error('Gagal merender gambar dan audio menjadi video.');

            const finalFileSize = fs.statSync(renderedPath).size;
            const videoInfo = await getVideoInfo(renderedPath);
            const actualWidth = videoInfo.width || 0;
            const actualHeight = videoInfo.height || 0;
            const resolutionText = (actualWidth && actualHeight) ? `${actualWidth}x${actualHeight}` : 'Unknown';
            const finalDuration = videoInfo.duration || clipDur;
            const durationLine = finalDuration > 0 ? `Duration     : ${formatDuration(finalDuration)}` : null;

            const metaLines = [
                '                *[ T I K T O K ]*',
                '',
                `Author       : ${authorHandle || 'TikTok User'}`,
                `Music        : ${musicTitle || 'Original Sound'}`,
                ...(durationLine ? [durationLine] : []),
                `Resolution   : ${resolutionText}`,
                `FPS Asli     : 30 FPS`,
                `Ukuran       : ${formatSize(finalFileSize)}`
            ];

            let descText = metaLines.join('\n');
            if (rawCaption) {
                descText += `\n\n*[ Caption ]*\n${rawCaption}`;
            }
            descText += '\n\n> _*XezBOT*_';

            await sock.sendMessage(from, {
                text: `[ID: ${queueId}] 🚀 *Mengirim video ke chat...*`,
                edit: progressMsg.key
            });
            await sock.sendMessage(from, { delete: progressMsg.key });
            await sock.sendMessage(from, { text: descText }, { quoted: quotedTarget });

            await sock.sendMessage(from, {
                video: { url: renderedPath },
                mimetype: 'video/mp4',
                ...(actualWidth && { width: actualWidth }),
                ...(actualHeight && { height: actualHeight }),
                seconds: finalDuration > 0 ? Math.round(finalDuration) : undefined,
                gifPlayback: false
            }, { quoted: quotedTarget });

            await sock.sendMessage(from, { react: { text: "✅", key: quotedTarget.key } }).catch(() => {});
        } catch (err) {
            console.error('[TT] Render photo+audio error:', err.message);
            await sock.sendMessage(from, { react: { text: "❌", key: quotedTarget.key } }).catch(() => {});
            if (progressMsg) {
                if ((sender && global.cancelledUsers?.has(sender)) || err.message === 'Dibatalkan') {
                    await sock.sendMessage(from, { text: `[ID: ${queueId}] ❌ *Proses Dibatalkan oleh Pengguna*`, edit: progressMsg.key });
                } else {
                    await sock.sendMessage(from, {
                        text: `[ID: ${queueId}] ❌ *Gagal merender video TikTok*\n_${err.message || 'Terjadi kesalahan.'}_`,
                        edit: progressMsg.key
                    });
                }
            }
        } finally {
            for (const p of downloadedPhotos || []) {
                try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch (_) {}
            }
            try { if (audioPath && fs.existsSync(audioPath)) fs.unlinkSync(audioPath); } catch (_) {}
            try { if (concatListPath && fs.existsSync(concatListPath)) fs.unlinkSync(concatListPath); } catch (_) {}
            try { if (fs.existsSync(renderedPath)) fs.unlinkSync(renderedPath); } catch (_) {}
        }
    },

    async handleReaction({ sock, reactionMsg }) {
        const reactedMsgId = reactionMsg.key?.id;
        const emoji = reactionMsg.text;
        
        const session = global.ttReactSessions?.get(reactedMsgId);
        if (!session) return; 

        const { from, originalMsg, originalMsgKey, progressMsgKey, videoFilepath, author, title, queueId, isWarningPrompt, trackedIds, cleanupTimer, expiresAt } = session;

        // Cek batas kadaluarsa (10 menit)
        if (expiresAt && Date.now() > expiresAt) {
            for (const id of (trackedIds || [reactedMsgId])) {
                global.ttReactSessions.delete(id);
            }
            if (cleanupTimer) clearTimeout(cleanupTimer);
            try { if (fs.existsSync(videoFilepath)) fs.unlinkSync(videoFilepath); } catch (e) {}
            await sock.sendMessage(from, { react: { text: "❌", key: reactionMsg.key } }).catch(() => {});
            await sock.sendMessage(from, { text: `❌ *Batas waktu pengunduhan dokumen telah berakhir (10 menit).*` }, { quoted: reactionMsg.key || originalMsgKey }).catch(() => {});
            return;
        }

        const isThumbUp = ['👍', '👍🏻', '👍🏼', '👍🏽', '👍🏾', '👍🏿'].includes(emoji);
        const isThumbDown = ['👎', '👎🏻', '👎🏼', '👎🏽', '👎🏾', '👎🏿'].includes(emoji);

        if (isThumbUp) {
            // Anti-spam debounce jika di-react berulang kali
            if (session.docSending) return;
            if (session.lastDocSent && Date.now() - session.lastDocSent < 5000) return;
            session.docSending = true;

            await sock.sendMessage(from, { react: { text: "⏳", key: reactionMsg.key } }).catch(() => {});

            try {
                if (!fs.existsSync(videoFilepath)) {
                    await sock.sendMessage(from, { react: { text: "❌", key: reactionMsg.key } }).catch(() => {});
                    await sock.sendMessage(from, { text: `❌ *File sudah tidak tersedia di server* (melebihi batas waktu 10 menit).` }, { quoted: originalMsg || originalMsgKey }).catch(() => {});
                    return;
                }

                const finalFileSize = fs.statSync(videoFilepath).size;
                const sizeInfoText = formatSize(finalFileSize);
                const cleanAuthor = (author || 'TikTok').replace(/[\\/:*?"<>|]/g, '_');
                const cleanTitle = (title || 'Video').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40).trim();
                const fileName = `TikTok_${cleanAuthor}_${cleanTitle || 'video'}.mp4`;

                const descText = `*TikTok (Dokumen)*\n\n🎬 *${author}*\n📝 ${title}\n💾 Ukuran: \`${sizeInfoText}\``;

                if (isWarningPrompt && progressMsgKey) {
                    await sock.sendMessage(from, { text: `[ID: ${queueId}] 🚀 *Mengirim file sebagai dokumen...*`, edit: progressMsgKey }).catch(() => {});
                }

                const quoteTarget = session.sentVideoMsg || originalMsg || originalMsgKey;

                await sock.sendMessage(from, {
                    document: { url: videoFilepath },
                    mimetype: 'video/mp4',
                    fileName: fileName,
                    caption: descText
                }, { quoted: quoteTarget, skipAntiCrm: true, _antiCrmBypass: true });

                await sock.sendMessage(from, { react: { text: "✅", key: reactionMsg.key } }).catch(() => {});

                if (isWarningPrompt && progressMsgKey) {
                    await sock.sendMessage(from, { delete: progressMsgKey }).catch(() => {});
                }

                session.lastDocSent = Date.now();
            } catch (err) {
                console.error('[TIKTOK REACT ERROR]', err);
                await sock.sendMessage(from, { react: { text: "❌", key: reactionMsg.key } }).catch(() => {});
                await sock.sendMessage(from, { text: `❌ *Gagal mengirim dokumen:* ${err.message}` }, { quoted: originalMsg || originalMsgKey }).catch(() => {});
            } finally {
                session.docSending = false;
            }
        } else if (isThumbDown && isWarningPrompt) {
            for (const id of (trackedIds || [reactedMsgId])) {
                global.ttReactSessions.delete(id);
            }
            if (cleanupTimer) clearTimeout(cleanupTimer);
            try {
                if (progressMsgKey) {
                    await sock.sendMessage(from, { text: `[ID: ${queueId}] ❌ *Proses dibatalkan oleh pengguna.*`, edit: progressMsgKey }).catch(() => {});
                }
                if (fs.existsSync(videoFilepath)) fs.unlinkSync(videoFilepath);
            } catch (e) {}
        }
    },

    async handleInfoFile({ sock, msg, from, sender, args, usedPrefix }) {
        const cleanArgs = (args || []).filter(a => !['-if', '--if', '-infofile', '--infofile', 'infofile', 'if', '-info', '--info'].includes(String(a).toLowerCase()));
        let url = cleanArgs.find(a => String(a).toLowerCase().includes('tiktok.com'));

        if (!url) {
            const qm = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
            const qText = qm?.conversation || qm?.extendedTextMessage?.text || qm?.imageMessage?.caption || qm?.videoMessage?.caption || '';
            const match = qText.match(/https?:\/\/[^\s]*tiktok\.com[^\s]*/i);
            if (match) url = match[0];
        }

        if (!url) {
            return await sock.sendMessage(from, {
                text: `❌ *Link TikTok tidak ditemukan!*\n\n*Penggunaan:*\n• \`${usedPrefix}tt -if <link>\`\n• \`${usedPrefix}tt -infofile <link>\`\n_(Atau reply pesan yang berisi link TikTok lalu ketik \`${usedPrefix}tt -if\`)_\n\n*Contoh:*\n• \`${usedPrefix}tt -if https://vt.tiktok.com/ZSjX.../\``
            }, { quoted: msg });
        }

        url = url.trim();
        if (msg?.key) await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } }).catch(() => {});

        let progressMsg;
        try {
            progressMsg = await sock.sendMessage(from, { text: '🔍 *Memeriksa info file TikTok...*' }, { quoted: msg });
        } catch (_) {}

        try {
            const ttData = await fetchTikTokData(url);
            if (!ttData || (!ttData.hdplay && !ttData.play && (!ttData.images || ttData.images.length === 0))) {
                if (msg?.key) await sock.sendMessage(from, { react: { text: "❌", key: msg.key } }).catch(() => {});
                const failText = '❌ *Gagal mengambil data TikTok*. Pastikan video bersifat publik dan link masih aktif.';
                if (progressMsg?.key) {
                    return await sock.sendMessage(from, { text: failText, edit: progressMsg.key });
                } else {
                    return await sock.sendMessage(from, { text: failText }, { quoted: msg });
                }
            }

            const username = ttData.author?.unique_id ? `@${ttData.author.unique_id.replace(/^@/, '')}` : (ttData.author?.id ? `@${ttData.author.id}` : '-');
            const nickname = ttData.author?.nickname || ttData.author?.unique_id || '-';
            const caption = String(ttData.title || ttData.content_desc || '-').trim();

            let sizeStr = 'Unknown';
            let fpsStr = 'Unknown';
            let resStr = null;
            let durStr = null;

            if (ttData.images && ttData.images.length > 0) {
                sizeStr = `${ttData.images.length} Foto (Slideshow)`;
                fpsStr = 'N/A (Slideshow Foto)';
            } else {
                const rawSize = ttData.hd_size || ttData.size || 0;
                if (ttData.hd_size && ttData.size && ttData.hd_size !== ttData.size) {
                    sizeStr = `${formatSize(ttData.hd_size)} (HD) / ${formatSize(ttData.size)} (SD)`;
                } else if (rawSize > 0) {
                    sizeStr = formatSize(rawSize);
                }

                if (ttData.duration) {
                    durStr = formatDuration(ttData.duration);
                }

                const videoUrl = normalizeUrl(ttData.hdplay || ttData.play);
                if (videoUrl) {
                    try {
                        const probeCmd = `ffprobe -v error -user_agent "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" -select_streams v:0 -show_entries stream=r_frame_rate,avg_frame_rate,width,height -of json "${videoUrl}"`;
                        const { stdout } = await execPromise(probeCmd, { timeout: 12000 });
                        if (stdout && stdout.trim()) {
                            const probeOut = JSON.parse(stdout.trim());
                            const stream = probeOut.streams?.[0];
                            if (stream) {
                                if (stream.width && stream.height) resStr = `${stream.width}x${stream.height}`;
                                const rate = stream.r_frame_rate || stream.avg_frame_rate;
                                if (rate) {
                                    const parts = rate.split('/');
                                    let num = parts.length === 2 && parseFloat(parts[1]) > 0 ? (parseFloat(parts[0]) / parseFloat(parts[1])) : parseFloat(rate);
                                    if (!isNaN(num) && num > 0) fpsStr = `${num.toFixed(num % 1 === 0 ? 0 : 2)} FPS`;
                                }
                            }
                        }
                    } catch (probeErr) {
                        try {
                            const chunkResp = await axios.get(videoUrl, {
                                headers: { 'Range': 'bytes=0-524288', 'User-Agent': 'Mozilla/5.0' },
                                responseType: 'arraybuffer',
                                timeout: 10000
                            });
                            const tmpChunkPath = path.join(TEMP_DIR, `probe_${Date.now()}_${Math.random().toString(36).substring(2, 6)}.mp4`);
                            fs.writeFileSync(tmpChunkPath, chunkResp.data);
                            const probeCmd2 = `ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate,avg_frame_rate,width,height -of json "${tmpChunkPath}"`;
                            const { stdout: stdout2 } = await execPromise(probeCmd2, { timeout: 8000 });
                            if (stdout2 && stdout2.trim()) {
                                const probeOut2 = JSON.parse(stdout2.trim());
                                const stream2 = probeOut2.streams?.[0];
                                if (stream2) {
                                    if (stream2.width && stream2.height) resStr = `${stream2.width}x${stream2.height}`;
                                    const rate2 = stream2.r_frame_rate || stream2.avg_frame_rate;
                                    if (rate2) {
                                        const parts2 = rate2.split('/');
                                        let num2 = parts2.length === 2 && parseFloat(parts2[1]) > 0 ? (parseFloat(parts2[0]) / parseFloat(parts2[1])) : parseFloat(rate2);
                                        if (!isNaN(num2) && num2 > 0) fpsStr = `${num2.toFixed(num2 % 1 === 0 ? 0 : 2)} FPS`;
                                    }
                                }
                            }
                            if (fs.existsSync(tmpChunkPath)) fs.unlinkSync(tmpChunkPath);
                        } catch (_) {}
                    }
                }
            }

            const lines = [
                '*[ T I K T O K  I N F O  F I L E ]*',
                '',
                `• *Username:* ${username}`,
                `• *Nickname:* ${nickname}`,
                `• *Size Video:* ${sizeStr}`,
                `• *FPS:* ${fpsStr}`
            ];
            if (resStr) lines.push(`• *Resolusi:* ${resStr}`);
            if (durStr) lines.push(`• *Durasi:* ${durStr}`);
            lines.push('', '*Caption:*', caption);

            const resultText = lines.join('\n');

            if (progressMsg?.key) {
                try {
                    await sock.sendMessage(from, { text: resultText, edit: progressMsg.key });
                } catch (_) {
                    await sock.sendMessage(from, { text: resultText }, { quoted: msg });
                }
            } else {
                await sock.sendMessage(from, { text: resultText }, { quoted: msg });
            }

            if (msg?.key) await sock.sendMessage(from, { react: { text: "✅", key: msg.key } }).catch(() => {});
        } catch (err) {
            console.error('[TIKTOK INFOFILE ERROR]', err);
            if (msg?.key) await sock.sendMessage(from, { react: { text: "❌", key: msg.key } }).catch(() => {});
            const errText = `❌ *Terjadi kesalahan saat memeriksa info file:* ${err.message}`;
            if (progressMsg?.key) {
                await sock.sendMessage(from, { text: errText, edit: progressMsg.key }).catch(() => {});
            } else {
                await sock.sendMessage(from, { text: errText }, { quoted: msg }).catch(() => {});
            }
        }
    },
    fetchTikTokData,
    downloadVideo,
    getVideoInfo
};
