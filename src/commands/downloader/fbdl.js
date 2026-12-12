const path = require('path');
const fs = require('fs');
const util = require('util');
const { exec } = require('child_process');
const execPromise = util.promisify(exec);
const { runWithLimit } = require('../../lib/concurrency');
const instaboxClient = require('../../lib/instaboxClient');

const execPrefix = process.platform === 'win32' ? '' : 'exec nice -n 15 ';

if (!global.downloadCounter) global.downloadCounter = 0;

function getVideoInfo(filepath) {
    return new Promise((resolve) => {
        const cmd = `ffprobe -v error -select_streams v:0 -show_entries format=duration -show_entries stream=width,height,codec_name -of json "${filepath}"`;
        exec(cmd, { timeout: 10000 }, (err, stdout) => {
            if (err || !stdout.trim()) return resolve({ width: 0, height: 0, codec: 'unknown', duration: 0 });
            try {
                const info = JSON.parse(stdout.trim());
                resolve({
                    codec: (info.streams?.[0]?.codec_name || 'unknown').toLowerCase(),
                    width: parseInt(info.streams?.[0]?.width) || 0,
                    height: parseInt(info.streams?.[0]?.height) || 0,
                    duration: parseFloat(info.format?.duration) || 0
                });
            } catch (e) { resolve({ width: 0, height: 0, codec: 'unknown', duration: 0 }); }
        });
    });
}

async function getVideoFPS(filePath) {
    try {
        const { stdout } = await execPromise(`ffprobe -v error -select_streams v -of default=noprint_wrappers=1:nokey=1 -show_entries stream=r_frame_rate "${filePath}"`, { timeout: 10000 });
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
            const { stderr } = await execPromise(`ffmpeg -i "${filePath}" 2>&1`, { timeout: 10000 });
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

async function encodeVideo(inputPath, outputPath, onProgress, options = {}) {
    const { hasDownscale, hasSmallsize } = options;
    try {
        // 1. Detect Frame Rate, Codec & Duration
        const probeCmd = `ffprobe -v error -show_entries format=duration -show_entries stream=codec_name,r_frame_rate -of json "${inputPath}"`;
        const { stdout: probeStdout } = await execPromise(probeCmd);
        const info = JSON.parse(probeStdout.trim());
        
        let totalDuration = parseFloat(info.format?.duration) || 0;
        let detectedFps = 30; // Default fallback
        const videoStream = info.streams?.[0] || {};
        const codec = (videoStream.codec_name || '').toLowerCase();
        
        const fpsRes = await getVideoFPS(inputPath);
        if (fpsRes) detectedFps = parseFloat(fpsRes);

        const originalSizeBytes = fs.statSync(inputPath).size;

        const force60Fps = options.force60Fps;
        const shouldCap60 = force60Fps && detectedFps > 60;
        // Skip slow re-encode jika format sudah kompatibel WA dan tidak diminta transform
        const noTransformRequested = !hasDownscale && !hasSmallsize && !options.customFps && !shouldCap60;
        if (noTransformRequested && codec === 'h264' && originalSizeBytes <= 2000 * 1024 * 1024) {
            const fastCmd = `${execPrefix}ffmpeg -i "${inputPath}" -c copy -movflags +faststart -y "${outputPath}" 2>&1`;
            try {
                await execPromise(fastCmd, { timeout: 20000 });
                if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 1000) {
                    if (onProgress) onProgress(100);
                    return { success: true, size: fs.statSync(outputPath).size, isRemux: true };
                }
            } catch (e) {}
        }

        // Skip encoding jika ukuran sudah di bawah 60MB DAN FPS di bawah 60 (untuk --downscale)
        if (hasDownscale && originalSizeBytes <= 60 * 1024 * 1024 && detectedFps <= 60) {
            fs.copyFileSync(inputPath, outputPath);
            return { success: true, size: originalSizeBytes };
        }

        // 2. Tentukan Profile & Level H.264
        let h264Profile = 'baseline';
        let h264Level = '3.0';

        if (detectedFps > 60) {
            h264Profile = 'high';
            h264Level = '5.1';
        } else if (detectedFps > 30) {
            h264Profile = 'high';
            h264Level = '4.2';
        }

        // 3. Hitung Parameter Kualitas (Bitrate)
        let qualityParams = '';
        if (hasSmallsize) {
            const targetSizeBytes = 14 * 1024 * 1024;
            const exactTotalBitrate = (targetSizeBytes * 8) / totalDuration;
            const targetAudioBitrate = 128000; 
            const containerOverhead = 15000;   
            
            let targetVideoBitrate = exactTotalBitrate - targetAudioBitrate - containerOverhead;
            if (targetVideoBitrate < 100000) targetVideoBitrate = 100000;

            let targetVBitrateK = Math.floor(targetVideoBitrate / 1000);
            qualityParams = `-b:v ${targetVBitrateK}k -minrate ${targetVBitrateK}k -maxrate ${targetVBitrateK}k -bufsize ${targetVBitrateK*2}k`;
        } else if (hasDownscale) {
            if (originalSizeBytes <= 60 * 1024 * 1024) {
                qualityParams = `-crf 23`;
            } else {
                const targetSizeBytes = 60 * 1024 * 1024;
                const exactTotalBitrate = (targetSizeBytes * 8) / totalDuration;
                const targetAudioBitrate = 128000; 
                const containerOverhead = 15000;   
                
                let targetVideoBitrate = exactTotalBitrate - targetAudioBitrate - containerOverhead;
                if (targetVideoBitrate < 100000) targetVideoBitrate = 100000;

                let targetVBitrateK = Math.floor(targetVideoBitrate / 1000);
                qualityParams = `-b:v ${targetVBitrateK}k -minrate ${targetVBitrateK}k -maxrate ${targetVBitrateK}k -bufsize ${targetVBitrateK * 2}k`;
            }
        } else if (originalSizeBytes <= 6 * 1024 * 1024) {
            qualityParams = `-crf 20`; 
        } else {
            const exactTotalBitrate = (originalSizeBytes * 8) / totalDuration;
            const targetAudioBitrate = 128000; 
            const containerOverhead = 15000;   
            
            let targetVideoBitrate = exactTotalBitrate - targetAudioBitrate - containerOverhead;
            if (targetVideoBitrate < 100000) targetVideoBitrate = exactTotalBitrate;

            let targetVBitrateK = Math.floor(targetVideoBitrate / 1000);
            qualityParams = `-b:v ${targetVBitrateK}k -minrate ${targetVBitrateK}k -maxrate ${targetVBitrateK}k -bufsize ${targetVBitrateK*2}k`;
        }

        // 4. Bangun Command FFmpeg
        let scaleFilter = 'scale=trunc(iw/2)*2:trunc(ih/2)*2';

        let outputFps = Math.round(detectedFps);
        if (options.customFps) outputFps = options.customFps;
        else if (shouldCap60) outputFps = 60;

        const ffmpegCmd = `${execPrefix}ffmpeg -threads 3 -i "${inputPath}" \
-c:v libx264 \
-profile:v ${h264Profile} \
-level ${h264Level} \
-fps_mode cfr \
-vf "${scaleFilter},fps=fps=${outputFps}" \
-pix_fmt yuv420p \
${qualityParams} \
-preset fast \
-c:a aac -b:a 128k -ac 2 \
-movflags +faststart \
-y "${outputPath}" 2>&1`;
        
        return new Promise((resolve) => {
            const ffmpegProcess = exec(ffmpegCmd, { timeout: 300000, maxBuffer: 10 * 1024 * 1024 });
            let lastProgress = 0;
            
            if (!global.activeProcesses) global.activeProcesses = new Map();
            if (options.sender) global.activeProcesses.set(options.sender, ffmpegProcess);
            
            ffmpegProcess.stdout.on('data', (data) => {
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
                if (code === 0 && fs.existsSync(outputPath)) {
                    if (onProgress) onProgress(100);
                    resolve({ success: true, size: fs.statSync(outputPath).size });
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

// ========================================
//  SaveNow API
// ========================================
const SAVENOW_HOST = 'https://p.savenow.to';
let API_KEYS = [];
try {
    const keysConfig = ({ SAVENOW_API_KEYS: (process.env.SAVENOW_API_KEYS || '').split(',').map(s => s.trim()).filter(Boolean) });
    API_KEYS = keysConfig.SAVENOW_API_KEYS || [];
} catch (e) {
    console.error('[FB] Gagal membaca keys.json:', e.message);
}

let currentKeyIndex = 0;

function getNextKey() {
    if (!API_KEYS || API_KEYS.length === 0) return null;
    const key = API_KEYS[currentKeyIndex];
    currentKeyIndex = (currentKeyIndex + 1) % API_KEYS.length;
    return key;
}

function cleanRedirectUrl(urlStr) {
    if (!urlStr) return '';
    return urlStr
        .replace(/\\u0025/g, '%')
        .replace(/\\u002f/gi, '/')
        .replace(/\\u0026/gi, '&')
        .replace(/\\\//g, '/')
        .replace(/\\/g, '')
        .replace(/&amp;/gi, '&');
}

function decodeVideoUrl(rawUrl) {
    if (!rawUrl) return null;
    return rawUrl
        .replace(/\\\//g, '/')
        .replace(/\\u0026/gi, '&')
        .replace(/\\u0025/g, '%')
        .replace(/\\u002f/gi, '/')
        .replace(/&amp;/gi, '&')
        .replace(/\\/g, '');
}

function formatDuration(sec) {
    if (!sec || isNaN(sec) || sec <= 0) return null;
    const s = Math.round(sec);
    const m = Math.floor(s / 60);
    const remS = s % 60;
    return `${String(m).padStart(2, '0')}:${String(remS).padStart(2, '0')}`;
}

function extractFbCaptionAndAuthor(ogTitle, ogDesc, html = '', currentUrl = '') {
    const isGeneric = (str) => {
        if (!str) return true;
        const s = str.trim().toLowerCase();
        return (
            s === 'facebook' ||
            s === 'log in to facebook' ||
            s === 'masuk ke facebook' ||
            s === 'log in or sign up to view' ||
            s === 'facebook - log in or sign up' ||
            s === 'facebook – log in or sign up' ||
            s === 'watch' ||
            s === 'reel' ||
            s === 'reels' ||
            s === 'video' ||
            s.startsWith('http://') ||
            s.startsWith('https://') ||
            s.startsWith('log in') ||
            s.startsWith('masuk') ||
            s.startsWith('see posts, photos and more on facebook')
        );
    };

    let title = (ogTitle || '').trim();
    let desc = (ogDesc || '').trim();

    // Clean Facebook branding at end of title (e.g. "... | Facebook")
    const hadFbSuffix = /\s+[|•—]\s+Facebook$/i.test(title);
    title = title.replace(/\s+[|•—]\s+Facebook$/i, '').trim();

    if (isGeneric(title)) title = '';
    if (isGeneric(desc)) desc = '';

    // GraphQL author & message text extraction (akurat untuk postingan grup / beranda / foto)
    let gqlAuthor = '';
    if (html) {
        const owningProfileMatch =
            html.match(/"owning_profile":\{"__typename":"(?:User|Page)","name":"((?:\\.|[^"\\])+)"/) ||
            html.match(/"actors":\[\{"__typename":"(?:User|Page)",(?:"id":"[^"]+",)?"name":"((?:\\.|[^"\\])+)"/);
        if (owningProfileMatch && owningProfileMatch[1]) {
            try { gqlAuthor = JSON.parse(`"${owningProfileMatch[1]}"`).trim(); } catch (_) {}
        }
    }

    let gqlText = null;
    if (html) {
        const msgTextMatch =
            html.match(/"message":\{"text":"((?:\\.|[^"\\])*)"/) ||
            html.match(/"creation_story":\{[^{}]*"message":\{"text":"((?:\\.|[^"\\])*)"/);
        if (msgTextMatch && msgTextMatch[1] !== undefined) {
            try { gqlText = JSON.parse(`"${msgTextMatch[1]}"`).trim(); } catch (_) {}
        }
    }

    // Jika postingan grup (/groups/) tanpa ogDesc dan tanpa gqlText, maka ogTitle hanyalah nama grup!
    const isGroupUrl = /\/groups\//i.test(currentUrl);
    if (isGroupUrl && !desc && !gqlText && hadFbSuffix) {
        title = '';
    }

    // Reels boilerplate in desc
    const reelsBoilerplateRegex = /^[\d.,\sKkMmBbrbjt]+(?:views|tayangan|likes|suka|comments|komentar|shares|dibagikan)[^:]*(?:Facebook Reels|Reels Facebook)[^:]*:\s*(.*)/is;
    const reelsMatch = desc.match(reelsBoilerplateRegex);
    if (reelsMatch && reelsMatch[1]) {
        desc = reelsMatch[1].trim();
    } else if (/^[\d.,\sKkMmBbrbjt]+(?:views|tayangan|likes|suka|comments|komentar|shares|dibagikan).*(?:Facebook Reels|Reels Facebook)/i.test(desc)) {
        const beforeStats = desc.split(/[\d.,\sKkMmBbrbjt]+(?:views|tayangan|ditonton|reactions|reaksi|likes|suka)/i)[0].trim().replace(/\.$/, '').trim();
        desc = beforeStats;
    }

    // Clean og:title stats prefix: "161K views · 3K reactions | " or "34 reactions | "
    const titleStatsPrefixRegex = /^(?:[\d.,\sKkMmBbrbjt]+(?:views|tayangan|ditonton|reactions|reaksi|likes|suka|comments|komentar|shares|dibagikan)[\s·•|\-—]*)+/i;
    title = title.replace(titleStatsPrefixRegex, '').trim();

    // Clean trailing author: e.g. "Title | By PageName" or "Title | PageName"
    let author = '';
    const authorSplit = title.split(/\s+[|•—]\s+/);
    if (authorSplit.length > 1) {
        const potentialAuthor = authorSplit[authorSplit.length - 1].trim();
        if (potentialAuthor.length > 0 && potentialAuthor.length < 50 && !isGeneric(potentialAuthor)) {
            author = potentialAuthor.replace(/^By\s+/i, '').trim();
            title = authorSplit.slice(0, -1).join(' | ').trim();
        }
    }

    if (!author && gqlAuthor && !isGeneric(gqlAuthor)) {
        author = gqlAuthor;
    }

    // Secondary check for author in description if title had none
    if (!author && ogDesc) {
        const descAuthorMatch = ogDesc.match(/(?:By|by|dari)\s+([A-Za-z0-9_.\s]+?)(?:\s+[|•—]|\.|$)/i) ||
                                ogDesc.match(/([A-Za-z0-9_.\s]+)\s*·\s*Original audio/i) ||
                                ogDesc.match(/Facebook Reels from ([^:]+):/i);
        if (descAuthorMatch && descAuthorMatch[1]) {
            const cand = descAuthorMatch[1].trim();
            if (!isGeneric(cand) && cand.length < 50) {
                author = cand;
            }
        }
    }

    let caption = '';
    if (gqlText !== null && gqlText.length > 0) {
        caption = gqlText;
    } else if (title && desc) {
        const cleanT = title.replace(/\s+/g, ' ').toLowerCase();
        const cleanD = desc.replace(/\s+/g, ' ').toLowerCase();
        if (cleanT.includes(cleanD)) {
            caption = title;
        } else if (cleanD.includes(cleanT)) {
            caption = desc;
        } else {
            caption = desc;
        }
    } else if (desc) {
        caption = desc;
    } else if (title) {
        caption = title;
    }

    return { caption: caption.trim(), author: author.trim() };
}

async function downloadViaSaveNow(fbUrl, onProgress) {
    if (!API_KEYS || API_KEYS.length === 0) return null;
    const axios = require('axios');
    let realAttempts = 0;
    for (let attempt = 0; attempt < API_KEYS.length && realAttempts < 3; attempt++) {
        const apikey = getNextKey();
        try {
            const apiUrl = `${SAVENOW_HOST}/ajax/download.php?url=${encodeURIComponent(fbUrl)}&format=720&apikey=${apikey}`;
            const response = await axios.get(apiUrl, { timeout: 15000, validateStatus: (s) => s < 500 });
            if (response.status === 401 || response.status === 403 || response.status === 429) continue;
            if (response.status >= 400) continue;

            const data = response.data;
            if (!data || data.success === false || data.success === 0) {
                const errText = String(data?.text || data?.message || '').toLowerCase();
                if (errText.includes('limit') || errText.includes('key') || errText.includes('quota')) continue;
                return null;
            }

            realAttempts++;
            if (data.download_url) {
                return { url: data.download_url, title: data.title || null };
            }

            const jobId = data.id || (data.progress_url ? data.progress_url.split('id=')[1] : null);
            if (!jobId) return null;

            let stuckCount = 0;
            for (let i = 0; i < 24; i++) {
                await sleep(2500);
                const progressResp = await axios.get(`${SAVENOW_HOST}/ajax/progress.php?id=${jobId}`, { timeout: 10000 });
                const progressData = progressResp.data;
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
                    const percent = Math.min(95, Math.round(progressData.progress / 10));
                    if (onProgress) await onProgress(percent, statusText || 'Memproses video...');

                    if (progressData.progress === 950) {
                        stuckCount++;
                        if (stuckCount >= 10) return null;
                    } else {
                        stuckCount = 0;
                    }
                }
            }
            return null;
        } catch (e) {
            if (e.message === 'Dibatalkan') throw e;
            console.error(`[FB] SaveNow error:`, e.message);
        }
    }
    return null;
}

function decodeSnapSavePayload(raw) {
    if (!raw || typeof raw !== 'string') return '';
    const vm = require('vm');
    let resultHtml = '';
    const noop = () => {};
    const elStub = {
        set innerHTML(v) {
            if (typeof v === 'string' && v.length > resultHtml.length) resultHtml = v;
        },
        get innerHTML() { return resultHtml; },
        classList: { add: noop, remove: noop },
        reset: noop,
        remove: noop,
        style: {}
    };
    const ctx = {
        window: { location: { hostname: 'snapsave.app' } },
        document: {
            getElementById: () => elStub,
            querySelector: () => elStub,
            querySelectorAll: () => [],
            scrollingElement: {},
            documentElement: {}
        },
        gtag: noop,
        getPosition: () => ({ y: 0 }),
        animate: noop,
        showAd: noop,
        Math, String, Array, Number, parseInt, decodeURIComponent, encodeURIComponent,
        eval: (code) => vm.runInNewContext(code, ctx, { timeout: 1000 })
    };
    try {
        vm.runInNewContext(raw, ctx, { timeout: 1000 });
    } catch (_) {}
    return resultHtml;
}

function inspectDownloadToken(href) {
    try {
        const tokenMatch = href.match(/[?&]token=([^&]+)/);
        if (!tokenMatch) return null;
        const parts = tokenMatch[1].split('.');
        if (parts.length < 2) return null;
        return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    } catch (_) {
        return null;
    }
}

function parseDownloaderHtmlLinks(html, blockedHost) {
    const cheerio = require('cheerio');
    const $ = cheerio.load(html || '');
    const candidates = [];
    const seen = new Set();

    $('a[href]').each((_, el) => {
        const href = ($(el).attr('href') || '').trim();
        if (!href.startsWith('http') || seen.has(href)) return;
        if (blockedHost && href.includes(blockedHost) && !href.includes('rapidcdn') && !href.includes('snapcdn')) return;

        const text = $(el).text().trim();
        const title = $(el).attr('title') || '';
        const meta = `${text} ${title}`.toLowerCase();
        if (/\b(?:mp3|audio)\b/.test(meta)) return;

        const tokenInfo = inspectDownloadToken(href);
        const targetHint = `${tokenInfo?.filename || ''} ${tokenInfo?.url || ''} ${href}`.toLowerCase();
        const isPhoto = /\.(?:jpe?g|png|webp)(?:[?#]|$)/i.test(targetHint) || /\b(?:photo|image)\b/.test(meta);
        const isHD = /\b(?:hd|720p?|1080p?)\b/i.test(`${meta} ${tokenInfo?.filename || ''}`);

        seen.add(href);
        candidates.push({ url: href, isImage: isPhoto, isHD });
    });

    return candidates;
}

async function downloadViaSnapSave(fbUrl) {
    const axios = require('axios');
    try {
        const r = await axios.post(
            'https://snapsave.app/action.php?lang=en',
            new URLSearchParams({ url: fbUrl }).toString(),
            {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                    'Origin': 'https://snapsave.app',
                    'Referer': 'https://snapsave.app/'
                },
                timeout: 15000,
                validateStatus: (s) => s < 500
            }
        );
        const html = decodeSnapSavePayload(r.data);
        if (!html) {
            console.log(`[FB] SnapSave empty decode for ${fbUrl} (status ${r.status})`);
            return null;
        }
        if (/error:|private|not supported/i.test(html) && !html.includes('rapidcdn') && !html.includes('fbcdn.net')) {
            console.log(`[FB] SnapSave rejected ${fbUrl}: ${html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140)}`);
            return null;
        }
        const candidates = parseDownloaderHtmlLinks(html, 'snapsave.app');
        if (candidates.length === 0) {
            console.log(`[FB] SnapSave no links for ${fbUrl}: ${html.slice(0, 180)}`);
            return null;
        }
        const videos = candidates.filter(c => !c.isImage);
        if (videos.length > 0) {
            const best = videos.find(c => c.isHD) || videos[0];
            return { url: best.url, isImage: false, quality: best.isHD ? 'HD' : 'SD' };
        }
        return { urls: candidates.map(c => c.url), url: candidates[0].url, isImage: true };
    } catch (e) {
        console.error('[FB] SnapSave error:', e.message);
        return null;
    }
}

async function downloadViaFbDownloader(fbUrl) {
    const axios = require('axios');
    try {
        const r = await axios.post(
            'https://fbdownloader.to/api/ajaxSearch',
            new URLSearchParams({ q: fbUrl, lang: 'en' }).toString(),
            {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                    'Origin': 'https://fbdownloader.to',
                    'Referer': 'https://fbdownloader.to/'
                },
                timeout: 15000,
                validateStatus: (s) => s < 500
            }
        );
        if (!r.data || r.data.status !== 'ok' || !r.data.data) {
            console.log(`[FB] FbDownloader rejected ${fbUrl}: ${JSON.stringify(r.data || {}).slice(0, 160)}`);
            return null;
        }
        const candidates = parseDownloaderHtmlLinks(r.data.data, 'fbdownloader.to');
        if (candidates.length === 0) {
            console.log(`[FB] FbDownloader no links for ${fbUrl}: ${String(r.data.data).slice(0, 160)}`);
            return null;
        }
        const videos = candidates.filter(c => !c.isImage);
        if (videos.length > 0) {
            const best = videos.find(c => c.isHD) || videos[0];
            return { url: best.url, isImage: false, quality: best.isHD ? 'HD' : 'SD' };
        }
        return { urls: candidates.map(c => c.url), url: candidates[0].url, isImage: true };
    } catch (e) {
        console.error('[FB] FbDownloader error:', e.message);
        return null;
    }
}

async function downloadViaYtDlp(fbUrl, outputPath, sender) {
    try {
        const cmd = `${execPrefix}./yt-dlp --no-playlist --no-warnings -f "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best" --merge-output-format mp4 -o "${outputPath}" "${fbUrl}"`;
        if (!global.activeProcesses) global.activeProcesses = new Map();
        const cp = exec(cmd, { timeout: 60000 });
        if (sender) global.activeProcesses.set(sender, cp);

        await new Promise((resolve, reject) => {
            cp.on('exit', (code) => {
                if (sender) global.activeProcesses.delete(sender);
                if (code === 0) resolve();
                else reject(new Error(`yt-dlp exited with code ${code}`));
            });
            cp.on('error', (err) => {
                if (sender) global.activeProcesses.delete(sender);
                reject(err);
            });
        });

        if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 1000) {
            return true;
        }
    } catch (e) {
        if (e.message === 'Dibatalkan') throw e;
    }
    return false;
}

async function getFbVideo(fbUrl, forcePhoto, onProgress) {
    const axios = require('axios');
    const cheerio = require('cheerio');
    
    let currentUrl = fbUrl;
    let html = '';
    let redirectsFollowed = 0;

    const extractLoginNextUrl = (u) => {
        try {
            const parsed = new URL(u);
            if (/^\/login/i.test(parsed.pathname)) {
                const next = parsed.searchParams.get('next');
                if (next && /facebook\.com/i.test(next) && !/\/login/i.test(next)) {
                    return next;
                }
                return null;
            }
        } catch (_) {}
        return u;
    };
    
    try {
        while (redirectsFollowed < 4) {
            const resp = await axios.get(currentUrl, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15',
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.5'
                },
                timeout: 15000
            });
            html = resp.data || '';

            const httpFinalUrl = resp.request?.res?.responseUrl;
            if (httpFinalUrl && httpFinalUrl !== currentUrl) {
                const unwrapped = extractLoginNextUrl(httpFinalUrl);
                if (!unwrapped) break;
                currentUrl = unwrapped;
            }
            
            let redirectUrl = null;
            const replaceMatch = html.match(/window\.location\.replace\("([^"]+)"\)/);
            if (replaceMatch) {
                redirectUrl = cleanRedirectUrl(replaceMatch[1]);
            } else {
                const $ = cheerio.load(html);
                const refreshMeta = $('meta[http-equiv="refresh"]');
                if (refreshMeta.length > 0) {
                    const content = refreshMeta.attr('content');
                    const refreshMatch = content ? content.match(/;\s*url=(.+)$/i) : null;
                    if (refreshMatch) {
                        redirectUrl = cleanRedirectUrl(refreshMatch[1].trim());
                    }
                }
            }
            
            if (redirectUrl && redirectUrl !== currentUrl) {
                const unwrapped = extractLoginNextUrl(redirectUrl);
                if (!unwrapped) break;
                if (/\/login/i.test(redirectUrl) && unwrapped !== currentUrl) {
                    currentUrl = unwrapped;
                    break;
                }
                currentUrl = unwrapped;
                redirectsFollowed++;
            } else {
                break;
            }
        }
    } catch (e) {
        console.log('[FB] Cek meta/redirect error:', e.message);
    }

    const $ = cheerio.load(html || '');
    
    const ogTitle = $('meta[property="og:title"]').attr('content') || '';
    const ogDesc = $('meta[property="og:description"]').attr('content') || '';
    const ogUrl = $('meta[property="og:url"]').attr('content') || '';
    const ogVideo = $('meta[property="og:video"]').attr('content') || $('meta[property="og:video:url"]').attr('content') || '';

    const metaData = extractFbCaptionAndAuthor(ogTitle, ogDesc, html, currentUrl);
    const fbCaption = metaData.caption;
    const fbAuthor = metaData.author;

    // Ekstrak Target ID dari URL yang sudah di-resolve atau og:url agar tidak salah mengambil video/foto lain di beranda
    const idMatch =
        currentUrl.match(/\/(?:reel|videos|posts|permalink|stories)\/(?:[^/]+\/)?(\d+)/i) ||
        currentUrl.match(/[?&](?:v|fbid)=(\d+)/i) ||
        ogUrl.match(/\/(?:reel|videos|posts|permalink|stories)\/(?:[^/]+\/)?(\d+)/i) ||
        ogUrl.match(/\/(\d+)\/?$/);
    const targetId = idMatch ? idMatch[1] : null;

    // 1. Scan kandidat video di GraphQL HTML dan cocokkan dengan targetId
    const videoCandidates = [];
    if (html) {
        const vidRegex = /"(?:video_id|id)":"(\d+)"|"(browser_native_hd_url|playable_url_quality_hd|browser_native_sd_url|playable_url)":"([^"]+)"/g;
        let vm;
        let currentVidId = null;
        while ((vm = vidRegex.exec(html)) !== null) {
            if (vm[1]) {
                currentVidId = vm[1];
            } else if (vm[2] && vm[3] && vm[3] !== 'null') {
                const vUrl = decodeVideoUrl(vm[3]);
                if (vUrl && vUrl.startsWith('http')) {
                    const isHD = vm[2].includes('hd');
                    videoCandidates.push({
                        videoId: currentVidId,
                        matchesTarget: Boolean(targetId && currentVidId === targetId),
                        isHD,
                        url: vUrl
                    });
                }
            }
        }
    }

    const bestVideo =
        videoCandidates.find(c => c.matchesTarget && c.isHD) ||
        videoCandidates.find(c => c.matchesTarget && !c.isHD) ||
        videoCandidates.find(c => c.isHD) ||
        videoCandidates[0] ||
        (ogVideo && ogVideo.startsWith('http') ? { url: ogVideo, isHD: false, matchesTarget: true } : null);

    // 2. Ekstrak foto asli milik postingan dari struktur GraphQL ("photo_image":{"uri":"..."})
    //    Jangan pernah melakukan regex liar ke seluruh fbcdn.net di HTML karena akan ikut mengambil banner grup/iklan/komentar!
    const postImages = [];
    const seenFilenames = new Set();
    const addPhoto = (rawImgUrl) => {
        if (!rawImgUrl) return;
        const imgUrl = cleanRedirectUrl(rawImgUrl);
        if (!imgUrl.startsWith('http') || imgUrl.includes('safe_image.php')) return;
        const isProfileOrCover =
            /\/t[0-9.-]+-1\//.test(imgUrl) ||
            /[?&]stp=c\d+/i.test(imgUrl) ||
            imgUrl.includes('/p50x50/') ||
            imgUrl.includes('/p100x100/') ||
            imgUrl.includes('/p75x75/') ||
            imgUrl.includes('/rsrc.php') ||
            imgUrl.includes('/t39.1997-');
        if (isProfileOrCover) return;
        const filename = imgUrl.split('/').pop().split('?')[0];
        if (seenFilenames.has(filename)) return;
        seenFilenames.add(filename);
        postImages.push(imgUrl);
    };

    if (html) {
        const photoImgRegex = /"photo_image":\{"uri":"([^"]+)"/g;
        let pm;
        while ((pm = photoImgRegex.exec(html)) !== null) {
            addPhoto(pm[1]);
        }
    }

    const isExplicitPhotoUrl =
        /facebook\.com\/(?:share\/p\/|photo(?:\.php|\/)|.*\/photos\/)/i.test(fbUrl) ||
        /facebook\.com\/(?:share\/p\/|photo(?:\.php|\/)|.*\/photos\/)/i.test(currentUrl);
    const isExplicitVideoUrl =
        /facebook\.com\/(?:reel|videos|watch|share\/[vr])|fb\.watch/i.test(fbUrl) ||
        /facebook\.com\/(?:reel|videos|watch|share\/[vr])|fb\.watch/i.test(currentUrl);
    const isStoryUrl =
        /facebook\.com\/(?:stories|share\/s)\b/i.test(fbUrl) ||
        /facebook\.com\/(?:stories|share\/s)\b/i.test(currentUrl);

    if (isStoryUrl && postImages.length === 0 && html) {
        const storyImgRegex = /"image":\{"uri":"([^"]+)"/g;
        let sm;
        while ((sm = storyImgRegex.exec(html)) !== null) {
            addPhoto(sm[1]);
        }
    }

    // Fallback ke og:image HANYA jika belum ada photo_image dari GraphQL dan bukan halaman login
    const isLoginWall = /^log in or sign up/i.test(ogTitle.trim());
    if (postImages.length === 0 && !isLoginWall) {
        $('meta[property="og:image"]').each((i, el) => {
            addPhoto($(el).attr('content'));
        });
    }

    const normalizeFbUrl = (u) => {
        if (!u) return u;
        return u.replace(/^https?:\/\/(?:m|mbasic|web)\.facebook\.com/i, 'https://www.facebook.com');
    };
    const candidateUrls = Array.from(new Set([
        normalizeFbUrl(currentUrl),
        normalizeFbUrl(fbUrl)
    ].filter(u => u && !/facebook\.com\/login/i.test(u))));

    const tryExternalDownloaders = async (preferThirdPartyFirst) => {
        const runners = preferThirdPartyFirst
            ? [
                async (u) => await downloadViaSnapSave(u),
                async (u) => await downloadViaFbDownloader(u),
                async (u) => await downloadViaSaveNow(u, onProgress)
            ]
            : [
                async (u) => await downloadViaSaveNow(u, onProgress),
                async (u) => await downloadViaSnapSave(u),
                async (u) => await downloadViaFbDownloader(u)
            ];

        for (const run of runners) {
            for (const targetUrl of candidateUrls) {
                try {
                    const res = await run(targetUrl);
                    if (res && (res.url || (res.urls && res.urls.length > 0))) {
                        const resCaption = fbCaption || (res.title && !res.title.startsWith('http') ? res.title : '');
                        const isImg = Boolean(res.isImage) && !isExplicitVideoUrl;
                        return {
                            ...(isImg ? { urls: res.urls || [res.url] } : {}),
                            url: res.url,
                            resolvedUrl: currentUrl,
                            caption: resCaption,
                            author: fbAuthor,
                            title: resCaption,
                            isImage: isImg,
                            quality: res.quality || 'HD'
                        };
                    }
                } catch (e) {
                    if (e.message === 'Dibatalkan') throw e;
                }
            }
        }
        return null;
    };

    // Klasifikasi akurat: JANGAN gunakan og:type karena Facebook menaruh og:type="video.other" pada postingan foto biasa!
    const isVideoPost = !forcePhoto && (Boolean(bestVideo) || (isExplicitVideoUrl && postImages.length === 0));

    // A. JIKA VIDEO POST
    if (isVideoPost) {
        // Method 1: Direct CDN URL dari GraphQL HTML (Tercepat & Pasti Sesuai Target Video ID)
        if (bestVideo && bestVideo.url) {
            return {
                url: bestVideo.url,
                resolvedUrl: currentUrl,
                caption: fbCaption,
                author: fbAuthor,
                title: fbCaption,
                isImage: false,
                quality: bestVideo.isHD ? 'HD' : 'SD'
            };
        }

        // Method 2: SaveNow -> SnapSave -> FbDownloader
        const extRes = await tryExternalDownloaders(false);
        if (extRes) return extRes;

        // Method 3: Tandai agar _doDownload mencoba yt-dlp langsung ke file lokal
        return {
            url: null,
            useYtDlp: true,
            resolvedUrl: currentUrl,
            caption: fbCaption,
            author: fbAuthor,
            title: fbCaption,
            isImage: false,
            quality: 'HD'
        };
    }

    // B. JIKA FOTO POST (atau forcePhoto TRUE)
    if (postImages.length > 0) {
        let audioInfo = null;
        if (!forcePhoto && html) {
            const audioUrlMatch =
                html.match(/"story_media_metadata":\{"audio_url":"([^"]+)"/) ||
                html.match(/"audio_url":"([^"]+)"/) ||
                html.match(/"audio_encodings":\[\{"url":"([^"]+)"/);
            if (audioUrlMatch && audioUrlMatch[1]) {
                const decodedAudioUrl = decodeVideoUrl(audioUrlMatch[1]);
                if (decodedAudioUrl && decodedAudioUrl.startsWith('http')) {
                    const startMsMatch = html.match(/"start_time_in_ms":(\d+)/);
                    const durMsMatch = html.match(/"duration_in_ms":(\d+)/);
                    const artistMatch =
                        html.match(/"artist_name":"((?:\\.|[^"\\])+)"/) ||
                        html.match(/"display_artist":\{"text":"((?:\\.|[^"\\])+)"/);
                    const songMatch =
                        html.match(/"song_title":"((?:\\.|[^"\\])+)"/) ||
                        html.match(/"display_title":\{"text":"((?:\\.|[^"\\])+)"/);
                    let artist = '';
                    let song = '';
                    try { if (artistMatch?.[1]) artist = JSON.parse(`"${artistMatch[1]}"`).trim(); } catch (_) {}
                    try { if (songMatch?.[1]) song = JSON.parse(`"${songMatch[1]}"`).trim(); } catch (_) {}
                    audioInfo = {
                        url: decodedAudioUrl,
                        startTimeMs: startMsMatch ? parseInt(startMsMatch[1], 10) : 0,
                        durationMs: durMsMatch ? parseInt(durMsMatch[1], 10) : 30000,
                        artist,
                        song,
                        musicTitle: [artist, song].filter(Boolean).join(' - ') || song || artist || 'Original Audio'
                    };
                }
            }
        }

        return {
            urls: postImages,
            url: postImages[0],
            resolvedUrl: currentUrl,
            caption: fbCaption,
            author: fbAuthor,
            title: fbCaption,
            isImage: true,
            audioInfo
        };
    }

    // C. JIKA STORY / SHARE / LOGIN-WALLED LINK (HTML kosong/login wall tanpa bestVideo & tanpa postImages)
    if (isStoryUrl || !isExplicitPhotoUrl) {
        console.log(`[FB] Fallback external untuk fbUrl=${fbUrl} currentUrl=${currentUrl} isStoryUrl=${isStoryUrl}`);
        const extRes = await tryExternalDownloaders(isStoryUrl);
        if (extRes) return extRes;
    }

    throw new Error('Gagal mengambil media dari Facebook. Pastikan link bersifat publik dan valid.');
}

module.exports = {
    name: 'fb',
    aliases: ['fbdl', 'facebook'],
    description: 'Download video & foto dari Facebook',
    async execute({ sock, from, args, msg, usedPrefix, sender }) {
        if (args.length === 0) {
            const helpText = `*Facebook Downloader (.fb)*

*Penggunaan:*
• ${usedPrefix}fb <link>
• ${usedPrefix}fb <link> --foto
• ${usedPrefix}fb <link> --downscale
• ${usedPrefix}fb <link> --smallsize

*Contoh:*
• ${usedPrefix}fb https://www.facebook.com/share/r/xxxxx/
• ${usedPrefix}fb https://www.facebook.com/share/p/xxxxx/`;
            await sock.sendMessage(from, { text: helpText }, { quoted: msg });
            return;
        }

        const subCmd = (args[0] || '').toLowerCase();
        if (['confirm', 'img', 'vid', 'image', 'video', 'foto'].includes(subCmd)) {
            return await this.handleAudioConfirm({ sock, from, args, msg, usedPrefix, sender });
        }

        const urlArg = args.find(a => a.includes('facebook.com') || a.includes('fb.watch'));
        if (!urlArg) {
            await sock.sendMessage(from, { 
                text: `❌ Link tidak valid. Masukkan link Facebook yang valid.` 
            }, { quoted: msg });
            return;
        }
        const url = urlArg;
        const hasDownscale = args.some(arg => ['--downscale', '-downscale', '--down', '-down', '--compress', '-compress', '--sd', '-sd'].includes(arg.toLowerCase()));
        const hasSmallsize = args.some(arg => ['--smallsize', '-smallsize', '--small', '-small', '--mini', '-mini'].includes(arg.toLowerCase()));
        const forcePhoto = args.some(arg => ['--foto', '--photo', '--image', '-foto'].includes(arg.toLowerCase()));
        const force60Fps = args.some(arg => ['-60fps', '--60fps', '-60', '--60', '-fps60', '--fps60'].includes(arg.toLowerCase()));
        const fpsArg = args.find(a => a.startsWith('--fps='));
        let customFps = null;
        if (fpsArg) {
            const parsed = parseFloat(fpsArg.split('=')[1]);
            if (!isNaN(parsed) && parsed > 0) customFps = parsed;
        }

        const { pools, getBotBusyMessage } = require('../../lib/concurrency');
        if (pools.download.active === 0 && pools.download.queue.length === 0) {
            global.downloadCounter = 0;
        }
        global.downloadCounter = (global.downloadCounter || 0) + 1;
        const queueId = `#${global.downloadCounter}`;

        // ── CONCURRENCY CONTROL ──
        await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } });
        try {
            await runWithLimit('download', sender, async () => {
                await this._doDownload(sock, msg, from, url, { hasDownscale, hasSmallsize, forcePhoto, customFps, force60Fps, queueId, sender });
            }, from);
        } catch (err) {
            if (err.message === 'Dibatalkan') {
                await sock.sendMessage(from, { react: { text: "🛑", key: msg.key } }).catch(() => {});
            } else if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
                await sock.sendMessage(from, { text: getBotBusyMessage(err.message, usedPrefix) }, { quoted: msg });
            } else {
                await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            }
        }
    },

    async _doDownload(sock, msg, from, url, options = {}) {
        const { hasDownscale, hasSmallsize, forcePhoto, queueId = '#1', sender } = options;
        let progressMsg;
        try {
            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // 1. Initial animation persis mengikuti TikTok (.tt)
            progressMsg = await sock.sendMessage(from, { 
                text: `[ID: ${queueId}] ⏳ *Memproses URL Facebook...*` 
            }, { quoted: msg });
            
            let lastGetEdit = 0;
            const downloadResult = await getFbVideo(url, forcePhoto, async (percent) => {
                if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                if (Date.now() - lastGetEdit < 3000) return;
                lastGetEdit = Date.now();
                try {
                    await sock.sendMessage(from, { 
                        text: `[ID: ${queueId}] 📥 *Mengunduh video...*\n${createProgressBar(percent)}`, 
                        edit: progressMsg.key 
                    });
                } catch(e) {}
            });

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            if (!downloadResult || (!downloadResult.url && !downloadResult.useYtDlp)) {
                throw new Error('Gagal mendapatkan URL download dari Facebook.');
            }

            const isImage = downloadResult.isImage;
            const timestamp = Date.now();
            const axios = require('axios');

            // ── HANDLE FOTO / SLIDESHOW (Desain & alur persis .tt / .ig / .x) ──
            if (isImage) {
                const urls = downloadResult.urls || [downloadResult.url];
                const authorName = downloadResult.author || 'Facebook User';
                const rawCaption = (downloadResult.caption || '').trim();

                if (urls.length > 1) {
                    await sock.sendMessage(from, { 
                        text: `[ID: ${queueId}] 📸 *Slideshow Terdeteksi*\nMengirim ${urls.length} gambar...`, 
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

                for (let i = 0; i < urls.length; i++) {
                    if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                    const imgUrl = urls[i];
                    const outPath = path.join(TEMP_DIR, `fb_${timestamp}_${i}.jpg`);
                    try {
                        const writer = fs.createWriteStream(outPath);
                        const mediaResp = await axios({
                            url: imgUrl,
                            method: 'GET',
                            responseType: 'stream',
                            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
                            timeout: 60000
                        });

                        mediaResp.data.pipe(writer);
                        await new Promise((resolve, reject) => {
                            writer.on('finish', resolve);
                            writer.on('error', reject);
                            mediaResp.data.on('error', (err) => {
                                writer.destroy();
                                reject(err);
                            });
                        });

                        if (fs.existsSync(outPath) && fs.statSync(outPath).size > 500) {
                            totalBytes += fs.statSync(outPath).size;
                            downloadedPhotos.push(outPath);
                        }
                    } catch (e) {
                        try { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); } catch (_) {}
                    }
                }

                if (downloadedPhotos.length === 0) {
                    throw new Error('Gagal mengunduh foto dari postingan Facebook ini.');
                }

                const sizeText = formatSize(totalBytes);
                let photoText = '';
                if (downloadedPhotos.length > 1) {
                    const slideLines = [
                        '                *[ F A C E B O O K ]*',
                        '',
                        `Author       : ${authorName}`,
                        `Type         : Slideshow`,
                        `Images       : ${downloadedPhotos.length}/${urls.length}`,
                        `Ukuran       : ${sizeText}`
                    ];
                    photoText = slideLines.join('\n');
                } else {
                    const photoLines = [
                        '                *[ F A C E B O O K ]*',
                        '',
                        `Author       : ${authorName}`,
                        `Type         : Photo`,
                        `Ukuran       : ${sizeText}`
                    ];
                    photoText = photoLines.join('\n');
                }

                if (rawCaption) {
                    photoText += `\n\n*[ Caption ]*\n${rawCaption}`;
                }
                photoText += '\n\n> _*XezBOT*_';

                // ── CEK APAKAH POSTINGAN FOTO MEMILIKI SUARA / AUDIO LATAR (HANYA JIKA 1 FOTO) ──
                if (downloadedPhotos.length === 1 && downloadResult.audioInfo && downloadResult.audioInfo.url && !forcePhoto) {
                    const audioPath = path.join(TEMP_DIR, `fb_audio_${timestamp}.m4a`);
                    let audioDownloaded = false;
                    try {
                        await sock.sendMessage(from, {
                            text: `[ID: ${queueId}] 🎵 *Audio terdeteksi pada gambar, mengunduh suara...*`,
                            edit: progressMsg.key
                        });
                        const audioWriter = fs.createWriteStream(audioPath);
                        const audioResp = await axios({
                            url: downloadResult.audioInfo.url,
                            method: 'GET',
                            responseType: 'stream',
                            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
                            timeout: 60000
                        });
                        audioResp.data.pipe(audioWriter);
                        await new Promise((resolve, reject) => {
                            audioWriter.on('finish', resolve);
                            audioWriter.on('error', reject);
                            audioResp.data.on('error', (err) => {
                                audioWriter.destroy();
                                reject(err);
                            });
                        });
                        if (fs.existsSync(audioPath) && fs.statSync(audioPath).size > 1000) {
                            audioDownloaded = true;
                        }
                    } catch (audioErr) {
                        try { if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath); } catch (_) {}
                    }

                    if (audioDownloaded) {
                        if (!global._fbAudioSessions) global._fbAudioSessions = new Map();
                        if (!global._fbConsumedTokens) global._fbConsumedTokens = new Map();

                        const sessionToken = Math.random().toString(36).substring(2, 8);
                        const now = Date.now();
                        const sessionData = {
                            token: sessionToken,
                            from,
                            sender,
                            msg,
                            queueId,
                            downloadedPhotos,
                            totalBytes,
                            sizeText,
                            photoText,
                            audioPath,
                            audioInfo: downloadResult.audioInfo,
                            authorName,
                            rawCaption,
                            urlsCount: urls.length,
                            options,
                            createdAt: now,
                            expiresAt: now + 10 * 60 * 1000
                        };

                        global._fbAudioSessions.set(`token:${sessionToken}`, sessionData);
                        if (from) global._fbAudioSessions.set(from, sessionData);
                        if (sender) global._fbAudioSessions.set(sender, sessionData);

                        setTimeout(() => {
                            const cur = global._fbAudioSessions?.get(`token:${sessionToken}`);
                            if (cur && cur.token === sessionToken) {
                                global._fbAudioSessions.delete(`token:${sessionToken}`);
                                if (from && global._fbAudioSessions.get(from)?.token === sessionToken) global._fbAudioSessions.delete(from);
                                if (sender && global._fbAudioSessions.get(sender)?.token === sessionToken) global._fbAudioSessions.delete(sender);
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

                        const musicLabel = downloadResult.audioInfo.musicTitle || 'Original Audio';
                        const clipDurSec = Math.round((downloadResult.audioInfo.durationMs || 30000) / 1000);
                        const typeLabel = downloadedPhotos.length > 1 ? `Slideshow (${downloadedPhotos.length} Foto)` : 'Photo';

                        const confirmBody = [
                            '                *[ F A C E B O O K ]*',
                            '',
                            `Author       : ${authorName}`,
                            `Type         : ${typeLabel} + Audio`,
                            `Music        : ${musicLabel}`,
                            `Duration     : ${formatDuration(clipDurSec) || '00:30'}`,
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
                            .addButton('🖼️ Gambar', `.fb confirm img ${sessionToken}`)
                            .addButton('🎬 Video', `.fb confirm vid ${sessionToken}`);
                        if (thumbBuf) {
                            btnV2.setRawThumbnail(thumbBuf);
                        }
                        await btnV2.send(from, { quoted: msg });
                        return;
                    }
                }

                await sock.sendMessage(from, { text: `[ID: ${queueId}] 🚀 *Mengirim gambar ke chat...*`, edit: progressMsg.key });
                await sock.sendMessage(from, { delete: progressMsg.key });

                // WAJIB PISAH (persis .tt / .ig / .x): Kirim rincian teks terlebih dahulu (quoted)
                await sock.sendMessage(from, { text: photoText }, { quoted: msg });

                // Kirim setiap foto tanpa caption
                for (let i = 0; i < downloadedPhotos.length; i++) {
                    if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                    const photoPath = downloadedPhotos[i];
                    await sock.sendMessage(from, { image: { url: photoPath } }, { quoted: msg });
                    try { fs.unlinkSync(photoPath); } catch (e) {}

                    if (downloadedPhotos.length > 1 && i < downloadedPhotos.length - 1) {
                        await sleep(1500);
                    }
                }

                await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
                return;
            }

            // ── HANDLE VIDEO (Desain & alur persis .tt) ──
            const outputPath = path.join(TEMP_DIR, `fb_${timestamp}.mp4`);

            await sock.sendMessage(from, { 
                text: `[ID: ${queueId}] 📥 *Mengunduh video...*\n${createProgressBar(0)}`, 
                edit: progressMsg.key 
            });

            if (downloadResult.useYtDlp) {
                const ok = await downloadViaYtDlp(downloadResult.resolvedUrl || url, outputPath, sender);
                if (!ok) {
                    throw new Error('Gagal mengekstrak video dari Facebook. Video mungkin bersifat privat atau link tidak valid.');
                }
            } else {
                const writer = fs.createWriteStream(outputPath);
                const mediaResp = await axios({
                    url: downloadResult.url,
                    method: 'GET',
                    responseType: 'stream',
                    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
                    timeout: 180000
                });

                const totalLength = parseInt(mediaResp.headers['content-length'] || '0', 10);
                let downloadedBytes = 0;
                let lastDlEditTime = Date.now();

                mediaResp.data.on('data', (chunk) => {
                    downloadedBytes += chunk.length;
                    if (totalLength > 0 && Date.now() - lastDlEditTime >= 3000) {
                        lastDlEditTime = Date.now();
                        const pct = Math.min(99, Math.round((downloadedBytes / totalLength) * 100));
                        sock.sendMessage(from, {
                            text: `[ID: ${queueId}] 📥 *Mengunduh video...*\n${createProgressBar(pct)}`,
                            edit: progressMsg.key
                        }).catch(() => {});
                    }
                });

                mediaResp.data.pipe(writer);
                await new Promise((resolve, reject) => {
                    writer.on('finish', resolve);
                    writer.on('error', reject);
                    mediaResp.data.on('error', (err) => {
                        writer.destroy();
                        reject(err);
                    });
                });
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size < 1000) {
                throw new Error('File video terlalu kecil atau gagal diunduh');
            }

            const originalVideoSize = fs.statSync(outputPath).size;
            const sizeText = formatSize(originalVideoSize);

            // Fetch info video asli (persis .tt)
            const videoInfoRaw = await getVideoInfo(outputPath);
            const resolutionTextRaw = (videoInfoRaw.width && videoInfoRaw.height) ? `${videoInfoRaw.width}x${videoInfoRaw.height}` : 'Unknown';
            let fpsResRaw = null;
            try {
                fpsResRaw = await getVideoFPS(outputPath);
            } catch (e) {}
            const fpsTextRaw = fpsResRaw ? ` • 🎞️ ${fpsResRaw} FPS` : '';
            const rawDuration = videoInfoRaw.duration || 0;
            const durTextRaw = rawDuration > 0 ? ` • ⏱️ \`${formatDuration(rawDuration)}\`` : '';

            const infoMsg = await sock.sendMessage(from, { 
                text: `ℹ️ *Info Video Asli*\n📐 Resolusi: \`${resolutionTextRaw}\`${fpsTextRaw}${durTextRaw}\n💾 Ukuran: \`${sizeText}\`` 
            });

            const limitSize = 2000 * 1024 * 1024; // 2 GB
            if (originalVideoSize > limitSize && !hasDownscale) {
                await sock.sendMessage(from, {
                    text: `[ID: ${queueId}] ⚠️ *File Terlalu Besar*\n\nUkuran video asli adalah *${sizeText}* (melebihi batas WA 2GB).\nVideo akan dikirim sebagai Dokumen agar tidak gagal.\n\n👍 = Lanjut kirim sbg Dokumen\n👎 = Batalkan proses`,
                    edit: progressMsg.key
                });

                if (!global.fbReactSessions) global.fbReactSessions = new Map();
                global.fbReactSessions.set(progressMsg.key.id, {
                    from, originalMsgKey: msg.key, progressMsgKey: progressMsg.key, infoMsgKey: infoMsg.key,
                    outputPath, originalVideoSize, downloadResult, options, queueId, sender, videoInfoRaw
                });

                setTimeout(() => {
                    if (global.fbReactSessions?.has(progressMsg.key.id)) {
                        global.fbReactSessions.delete(progressMsg.key.id);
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

            await module.exports.processFBEncode({
                sock, msg, from,
                progressMsgKey: progressMsg.key,
                infoMsgKey: infoMsg.key,
                outputPath, originalVideoSize, downloadResult, options, queueId, sender, videoInfoRaw
            });

        } catch (err) {
            console.error('FB error:', err.message);
            await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            if (progressMsg) {
                if (global.cancelledUsers?.has(sender) || err.message === 'Dibatalkan') {
                    await sock.sendMessage(from, { text: `[ID: ${queueId}] ❌ *Proses Dibatalkan oleh Pengguna*`, edit: progressMsg.key });
                } else {
                    await sock.sendMessage(from, { 
                        text: `[ID: ${queueId}] ❌ *Gagal mengunduh dari Facebook*\n_${err.message || 'Video mungkin private, atau link tidak valid.'}_`, 
                        edit: progressMsg.key 
                    });
                }
            }
        }
    },

    async processFBEncode({ sock, msg, from, progressMsgKey, infoMsgKey, outputPath, originalVideoSize, downloadResult, options, queueId, sender, videoInfoRaw }) {
        try {
            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            const encodedPath = path.join(TEMP_DIR, `encoded_${path.basename(outputPath)}`);
            let lastEditTime = 0;
            let encodeResult = null;
            let wasOffloaded = false;

            // ── Coba Offload Render Video ke Instabox Cloud Worker ──
            if (downloadResult?.url) {
                try {
                    await sock.sendMessage(from, { 
                        text: `[ID: ${queueId}] 🔄 *Merender video...*`, 
                        edit: progressMsgKey 
                    }).catch(() => {});

                    const workerRes = await instaboxClient.offloadMedia(downloadResult.url, {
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
                    console.warn('[FB-OFFLOAD] Instabox offload gagal, fallback ke ffmpeg lokal:', offloadErr.message);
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
                    } catch (e) {}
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
            try { fpsOrig = await getVideoFPS(outputPath); } catch (e) {}
            let fpsFinal = null;
            try { fpsFinal = await getVideoFPS(finalOutputPath); } catch (e) {}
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

            const finalDuration = videoInfo.duration || videoInfoRaw?.duration || 0;
            const durationLine = finalDuration > 0 ? `Duration     : ${formatDuration(finalDuration)}` : null;

            const authorName = downloadResult.author || 'Facebook User';

            const metaLines = [
                '                *[ F A C E B O O K ]*',
                '',
                `Author       : ${authorName}`,
                ...(durationLine ? [durationLine] : []),
                resLine,
                fpsLine,
                sizeLine
            ];

            let descText = metaLines.join('\n');
            const fbCaption = (downloadResult.caption || '').trim();
            if (fbCaption) {
                descText += `\n\n*[ Caption ]*\n${fbCaption}`;
            }
            descText += '\n\n> _*XezBOT*_';

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // Animasi Mengirim video ke chat (persis .tt)
            await sock.sendMessage(from, { 
                text: `[ID: ${queueId}] 🚀 *Mengirim video ke chat...*`, 
                edit: progressMsgKey 
            });

            await sock.sendMessage(from, { delete: progressMsgKey });
            try { if (infoMsgKey) await sock.sendMessage(from, { delete: infoMsgKey }); } catch(e) {}
            await sock.sendMessage(from, { text: descText }, { quoted: msg });

            const WA_VIDEO_LIMIT = 2000 * 1024 * 1024; // 2 GB
            if (finalFileSize > WA_VIDEO_LIMIT) {
                await sock.sendMessage(from, {
                    document: { url: finalOutputPath },
                    mimetype: 'video/mp4',
                    fileName: `FB_${Date.now()}.mp4`,
                }, { quoted: msg });
            } else {
                await sock.sendMessage(from, {
                    video: { url: finalOutputPath },
                    mimetype: 'video/mp4',
                    ...(actualWidth && { width: actualWidth }),
                    ...(actualHeight && { height: actualHeight }),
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
            console.error('FB Encode error:', err.message);
            await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            if (global.cancelledUsers?.has(sender) || err.message === 'Dibatalkan') {
                await sock.sendMessage(from, { text: `[ID: ${queueId}] ❌ *Proses Dibatalkan oleh Pengguna*`, edit: progressMsgKey });
            } else {
                await sock.sendMessage(from, { 
                    text: `[ID: ${queueId}] ❌ *Gagal memproses video Facebook*\n_${err.message || 'Terjadi kesalahan.'}_`, 
                    edit: progressMsgKey 
                });
            }
        }
    },

    async handleAudioConfirm({ sock, from, args, msg, usedPrefix, sender }) {
        const subCmd = (args[0] || '').toLowerCase();
        let action = '';
        let token = null;

        if (subCmd === 'confirm') {
            action = (args[1] || '').toLowerCase();
            token = args[2] || null;
        } else {
            action = subCmd;
            token = args[1] || null;
        }

        const isImg = ['img', 'image', 'foto', 'photo', 'gambar'].includes(action);
        const isVid = ['vid', 'video', 'render'].includes(action);
        if (!isImg && !isVid) return;

        if (token && global._fbConsumedTokens && global._fbConsumedTokens.has(token)) {
            const prev = global._fbConsumedTokens.get(token);
            const prevLabel = prev.action === 'img' ? 'Gambar Saja' : 'Render Video';
            await sock.sendMessage(from, {
                text: `ℹ️ *Sesi konfirmasi ini sudah selesai diproses sebelumnya (${prevLabel}).*`
            }, { quoted: msg });
            return;
        }

        let session = null;
        if (global._fbAudioSessions) {
            if (token && global._fbAudioSessions.has(`token:${token}`)) {
                session = global._fbAudioSessions.get(`token:${token}`);
            } else if (!token && from && global._fbAudioSessions.has(from)) {
                session = global._fbAudioSessions.get(from);
            } else if (!token && sender && global._fbAudioSessions.has(sender)) {
                session = global._fbAudioSessions.get(sender);
            }
        }

        if (!session || (session.expiresAt && Date.now() > session.expiresAt)) {
            await sock.sendMessage(from, {
                text: '⚠️ *Sesi konfirmasi tidak ditemukan atau sudah kadaluarsa.* Silakan ulangi perintah `.fb <link>`.'
            }, { quoted: msg });
            return;
        }

        // Tandai token telah digunakan dan hapus dari active session map
        if (session.token) {
            if (!global._fbConsumedTokens) global._fbConsumedTokens = new Map();
            global._fbConsumedTokens.set(session.token, {
                action: isImg ? 'img' : 'vid',
                timestamp: Date.now()
            });
            if (global._fbConsumedTokens.size > 200) {
                const oldestKey = global._fbConsumedTokens.keys().next().value;
                if (oldestKey) global._fbConsumedTokens.delete(oldestKey);
            }
            global._fbAudioSessions.delete(`token:${session.token}`);
        }
        if (session.from && global._fbAudioSessions?.get(session.from)?.token === session.token) {
            global._fbAudioSessions.delete(session.from);
        }
        if (session.sender && global._fbAudioSessions?.get(session.sender)?.token === session.token) {
            global._fbAudioSessions.delete(session.sender);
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
                        await sock.sendMessage(from, { image: { url: photoPath } }, { quoted: quotedTarget });
                        try { fs.unlinkSync(photoPath); } catch (_) {}
                    }
                    if (session.downloadedPhotos.length > 1 && i < session.downloadedPhotos.length - 1) {
                        await sleep(1500);
                    }
                }
                await sock.sendMessage(from, { react: { text: "✅", key: quotedTarget.key } }).catch(() => {});
            } catch (err) {
                console.error('[FB] Send image-only error:', err.message);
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
        const { queueId = '#1', sender, downloadedPhotos, audioPath, audioInfo, authorName, rawCaption } = session;
        let progressMsg = null;
        let concatListPath = null;
        const renderedPath = path.join(TEMP_DIR, `fb_render_${Date.now()}.mp4`);

        try {
            progressMsg = await sock.sendMessage(from, {
                text: `[ID: ${queueId}] 🔄 *Merender video...*\n${createProgressBar(0)}`
            }, { quoted: quotedTarget });

            let audioTotalDur = 0;
            try {
                const { stdout } = await execPromise(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${audioPath}"`, { timeout: 10000 });
                audioTotalDur = parseFloat(stdout.trim()) || 0;
            } catch (_) {}

            let startSec = (audioInfo?.startTimeMs || 0) / 1000;
            let clipDur = (audioInfo?.durationMs || 30000) / 1000;
            if (audioTotalDur > 0) {
                if (startSec >= audioTotalDur) startSec = 0;
                if (startSec + clipDur > audioTotalDur) {
                    clipDur = Math.max(1, audioTotalDur - startSec);
                }
            }
            if (clipDur <= 0 || isNaN(clipDur)) clipDur = 30;

            let ffmpegCmd = '';
            if (downloadedPhotos.length === 1) {
                ffmpegCmd = `${execPrefix}ffmpeg -threads 3 -loop 1 -framerate 30 -i "${downloadedPhotos[0]}" -ss ${startSec.toFixed(3)} -t ${clipDur.toFixed(3)} -i "${audioPath}" -c:v libx264 -tune stillimage -profile:v high -level 4.0 -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30" -crf 20 -preset veryfast -c:a aac -b:a 192k -ac 2 -t ${clipDur.toFixed(3)} -shortest -movflags +faststart -y "${renderedPath}" 2>&1`;
            } else {
                concatListPath = path.join(TEMP_DIR, `fb_concat_${Date.now()}.txt`);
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

                ffmpegCmd = `${execPrefix}ffmpeg -threads 3 -f concat -safe 0 -i "${concatListPath}" -ss ${startSec.toFixed(3)} -t ${clipDur.toFixed(3)} -i "${audioPath}" -c:v libx264 -profile:v high -level 4.0 -pix_fmt yuv420p -vf "scale=1080:1350:force_original_aspect_ratio=decrease,pad=1080:1350:(ow-iw)/2:(oh-ih)/2,fps=30" -crf 20 -preset veryfast -c:a aac -b:a 192k -ac 2 -t ${clipDur.toFixed(3)} -shortest -movflags +faststart -y "${renderedPath}" 2>&1`;
            }

            let lastEditTime = 0;
            const renderOk = await new Promise((resolve) => {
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
                '                *[ F A C E B O O K ]*',
                '',
                `Author       : ${authorName || 'Facebook User'}`,
                `Music        : ${audioInfo?.musicTitle || 'Original Audio'}`,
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
            console.error('[FB] Render photo+audio error:', err.message);
            await sock.sendMessage(from, { react: { text: "❌", key: quotedTarget.key } }).catch(() => {});
            if (progressMsg) {
                if ((sender && global.cancelledUsers?.has(sender)) || err.message === 'Dibatalkan') {
                    await sock.sendMessage(from, { text: `[ID: ${queueId}] ❌ *Proses Dibatalkan oleh Pengguna*`, edit: progressMsg.key });
                } else {
                    await sock.sendMessage(from, {
                        text: `[ID: ${queueId}] ❌ *Gagal merender video Facebook*\n_${err.message || 'Terjadi kesalahan.'}_`,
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
        const reactedMsgId = reactionMsg.key.id;
        const emoji = reactionMsg.text;

        const session = global.fbReactSessions?.get(reactedMsgId);
        if (!session) return false;

        global.fbReactSessions.delete(reactedMsgId);

        if (emoji === '👎') {
            try { if (fs.existsSync(session.outputPath)) fs.unlinkSync(session.outputPath); } catch (e) {}
            await sock.sendMessage(session.from, { react: { text: "❌", key: session.originalMsgKey } });
            await sock.sendMessage(session.from, { text: `[ID: ${session.queueId}] ❌ *Dibatalkan oleh user.*`, edit: session.progressMsgKey });
            return true;
        }

        if (emoji === '👍') {
            await runWithLimit('download', session.sender, async () => {
                await this.processFBEncode({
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
                    videoInfoRaw: session.videoInfoRaw
                });
            }, session.from);
            return true;
        }

        return false;
    }
};

