const path = require('path');
const fs = require('fs');
const { exec, execSync, execFile } = require('child_process');
const { runWithLimit, getBotBusyMessage } = require('../../lib/concurrency');
const instaboxClient = require('../../lib/instaboxClient');

if (!global.downloadCounter) global.downloadCounter = 0;
if (!global.ytReactSessions) global.ytReactSessions = new Map();

const TEMP_DIR = path.join(__dirname, '../../temp');
if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });

// ========================================
//  SAVENOW API CONFIG
// ========================================
const SAVENOW_HOST = 'https://p.savenow.to';
let API_KEYS = [];
try {
    const keysConfig = ({ SAVENOW_API_KEYS: (process.env.SAVENOW_API_KEYS || '').split(',').map(s => s.trim()).filter(Boolean) });
    if (keysConfig.SAVENOW_API_KEYS && keysConfig.SAVENOW_API_KEYS.length > 0) {
        API_KEYS = keysConfig.SAVENOW_API_KEYS;
    }
} catch (e) {}

if (process.env.SAVENOW_API_KEYS) {
    try {
        API_KEYS = JSON.parse(process.env.SAVENOW_API_KEYS);
    } catch (e) {
        API_KEYS = process.env.SAVENOW_API_KEYS.split(',').map(k => k.trim());
    }
}

let currentKeyIndex = 0;
function getNextKey() {
    if (!API_KEYS || API_KEYS.length === 0) {
        throw new Error('Savenow API keys belum dikonfigurasi di keys.json');
    }
    const key = API_KEYS[currentKeyIndex];
    currentKeyIndex = (currentKeyIndex + 1) % API_KEYS.length;
    return key;
}

const VIDEO_QUALITIES = ['4320', '2160', '1440', '1080', '720', '480', '360', '240', '144', '4k', '8k'];

// Standar bitrate asli YouTube (Video) & Audio (128 kbps) untuk kalkulasi ukuran akurat
const BITRATES = {
    '1080': 185 * 1024, // ~1,500 kbps native YT 1080p
    '720': 100 * 1024,  // ~800 kbps native YT 720p
    '480': 55 * 1024,   // ~450 kbps native YT 480p
    '360': 32 * 1024,   // ~260 kbps native YT 360p
    '240': 18 * 1024,   // ~150 kbps native YT 240p
    '144': 10 * 1024    // ~80 kbps native YT 144p
};
const AUDIO_BYTE_RATE = 16 * 1024; // ~128 kbps native YT audio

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

function getResLabel(format) {
    const labels = {
        '8k': '8K (4320p)', '4k': '4K (2160p)', '4320': '4320p',
        '2160': '2160p', '1440': '1440p', '1080': '1080p',
        '720': '720p', '480': '480p', '360': '360p', '240': '240p', '144': '144p'
    };
    return labels[format] || `${format}p`;
}

function normalizeYouTubeUrl(url) {
    const m = String(url || '').match(/(?:\/shorts\/|youtu\.be\/|[?&]v=)([a-zA-Z0-9_-]{11})/);
    return m ? `https://www.youtube.com/watch?v=${m[1]}` : url;
}

function parseIsoDuration(iso) {
    const m = String(iso || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
    if (!m) return 0;
    return (parseInt(m[1] || 0) * 3600) + (parseInt(m[2] || 0) * 60) + parseInt(m[3] || 0);
}

async function fetchYouTubeMeta(url) {
    try {
        const cleanUrl = normalizeYouTubeUrl(url);
        const vidMatch = cleanUrl.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
        const htmlFetchUrl = (String(url).includes('/shorts/') && vidMatch)
            ? `https://www.youtube.com/shorts/${vidMatch[1]}`
            : cleanUrl;

        let title = '';
        let author = 'YouTube Creator';
        let duration = 0;

        // 1. Coba ambil dari oEmbed (selalu lolos di IP datacenter)
        try {
            const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(cleanUrl)}&format=json`;
            const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(4000) });
            if (res.ok) {
                const data = await res.json();
                title = data.title || '';
                author = data.author_name || 'YouTube Creator';
            }
        } catch(e) {}

        // 2. Ambil durasi & fallback title dari halaman YouTube (/shorts/ untuk Shorts agar bebas bot-check)
        try {
            const htmlRes = await fetch(htmlFetchUrl, {
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
                signal: AbortSignal.timeout(4000)
            });
            if (htmlRes.ok) {
                const html = await htmlRes.text();
                const mSec = html.match(/"lengthSeconds":"(\d+)"/) || html.match(/"approxDurationMs":"(\d+)"/);
                if (mSec) {
                    duration = mSec[0].includes('approxDurationMs') ? Math.round(parseInt(mSec[1]) / 1000) : parseInt(mSec[1]);
                } else {
                    const mIso = html.match(/itemprop="duration"[^>]*content="(PT[^"]+)"/i);
                    if (mIso) duration = parseIsoDuration(mIso[1]);
                }
                if (!title) {
                    const mTitle = html.match(/<title>(.*?)<\/title>/);
                    if (mTitle) title = mTitle[1].replace(' - YouTube', '').trim();
                }
            }
        } catch(e) {}

        return {
            title,
            author,
            duration
        };
    } catch(e) {}
    return { title: '', author: 'YouTube Creator', duration: 0 };
}

function parsePlayerResponseFormats(playerResp) {
    if (!playerResp || playerResp.playabilityStatus?.status !== 'OK') return null;
    const allFormats = [
        ...(playerResp.streamingData?.formats || []),
        ...(playerResp.streamingData?.adaptiveFormats || [])
    ];
    if (allFormats.length === 0) return null;

    const dur = parseInt(playerResp.videoDetails?.lengthSeconds || 0) || 0;
    const audioFormats = allFormats.filter(f => f.mimeType?.startsWith('audio/'));
    const stdAudio = audioFormats.find(f => f.itag === 140)
        || audioFormats.find(f => f.mimeType?.includes('mp4a'))
        || audioFormats[0];
    let audioSize = parseInt(stdAudio?.contentLength || 0) || 0;
    if (audioSize <= 0 && stdAudio?.bitrate && dur > 0) {
        audioSize = Math.round((stdAudio.bitrate / 8) * dur);
    }
    if (audioSize <= 0 && dur > 0) {
        audioSize = Math.round(dur * AUDIO_BYTE_RATE);
    }

    const candidateTiers = [1080, 720, 480, 360, 240, 144];
    const availableQualities = [];
    const getTier = (f) => {
        const ql = parseInt(String(f.qualityLabel || ''));
        if (ql > 0) return ql;
        if (f.width && f.height) return Math.min(f.width, f.height);
        return f.height || 0;
    };

    for (const tier of candidateTiers) {
        const prog = (playerResp.streamingData?.formats || []).find(f => getTier(f) === tier && (f.contentLength || f.bitrate));
        if (prog) {
            const sz = parseInt(prog.contentLength || 0) || (dur > 0 && prog.bitrate ? Math.round((prog.bitrate / 8) * dur) : 0);
            if (sz > 0) {
                availableQualities.push({
                    resolution: String(tier),
                    label: getResLabel(String(tier)),
                    size: sz,
                    sizeFormatted: formatSize(sz)
                });
                continue;
            }
        }

        const videoStreams = allFormats.filter(f => f.mimeType?.startsWith('video/') && getTier(f) === tier);
        if (videoStreams.length > 0) {
            const stdVideo = videoStreams.find(f => f.mimeType?.includes('video/mp4') && f.mimeType?.includes('avc1'))
                || videoStreams.find(f => f.mimeType?.includes('video/mp4'))
                || videoStreams[0];
            let vSize = parseInt(stdVideo.contentLength || 0) || 0;
            if (vSize <= 0 && stdVideo.bitrate && dur > 0) {
                vSize = Math.round((stdVideo.bitrate / 8) * dur);
            }
            const sz = vSize > 0 ? (vSize + audioSize) : (dur > 0 ? Math.round(dur * ((BITRATES[tier] || 50 * 1024) + AUDIO_BYTE_RATE)) : 0);
            availableQualities.push({
                resolution: String(tier),
                label: getResLabel(String(tier)),
                size: sz,
                sizeFormatted: sz > 0 ? formatSize(sz) : 'Auto'
            });
        }
    }

    if (availableQualities.length === 0) return null;
    return {
        title: playerResp.videoDetails?.title || '',
        author: playerResp.videoDetails?.author || 'YouTube Creator',
        duration: dur,
        audioSize,
        audioSizeFormatted: audioSize > 0 ? formatSize(audioSize) : 'Auto',
        qualities: availableQualities
    };
}

async function getYouTubeFormatInfo(url) {
    const cleanUrl = normalizeYouTubeUrl(url);
    const vidMatch = cleanUrl.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
    const htmlProbeUrl = (String(url).includes('/shorts/') && vidMatch)
        ? `https://www.youtube.com/shorts/${vidMatch[1]}`
        : cleanUrl;

    // 1a. Coba parse ytInitialPlayerResponse langsung dari HTML YouTube (akurat & lolos Shorts di VPS)
    try {
        const htmlRes = await fetch(htmlProbeUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                'Accept-Language': 'en-US,en;q=0.9'
            },
            signal: AbortSignal.timeout(6000)
        });
        if (htmlRes.ok) {
            const html = await htmlRes.text();
            const m = html.match(/var ytInitialPlayerResponse\s*=\s*(\{.+?\});/s) || html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});/s);
            if (m) {
                const parsed = parsePlayerResponseFormats(JSON.parse(m[1]));
                if (parsed) return parsed;
            }
        }
    } catch (e) {}

    const possibleCookies = [
        path.join(__dirname, '../../cookies.txt'),
        '/home/xez/botwaxez/cookies.txt'
    ];
    let cookiesPath = possibleCookies.find(p => fs.existsSync(p));

    const possibleYtDlp = [
        path.join(__dirname, '../../yt-dlp'),
        '/home/xez/botwaxez/yt-dlp',
        'yt-dlp'
    ];
    let ytdlpBin = possibleYtDlp.find(p => p === 'yt-dlp' || fs.existsSync(p)) || 'yt-dlp';

    const probePromise = new Promise((resolve) => {
        const args = ['--no-playlist', '--no-warnings', '--no-check-certificates', '--js-runtimes', 'node', '-j'];
        if (cookiesPath) args.push('--cookies', cookiesPath);
        args.push(cleanUrl);

        execFile(ytdlpBin, args, { maxBuffer: 20 * 1024 * 1024, timeout: 20000 }, (err, stdout) => {
            if (err || !stdout) return resolve(null);
            try {
                const data = JSON.parse(stdout);
                const formats = data.formats || [];
                const dur = data.duration || 0;

                // Filter format m3u8 (karena perkiraan bitrate sering bengkak/tidak akurat), storyboard & premium
                const cleanFormats = formats.filter(f => {
                    if (!f) return false;
                    if (f.protocol && f.protocol.includes('m3u8')) return false;
                    if (f.protocol === 'mhtml' || f.format_note === 'storyboard') return false;
                    if (f.format_note && /premium/i.test(f.format_note)) return false;
                    return true;
                });

                // Cari audio standar YouTube (prefer format 140 m4a 128k atau 251 opus ~128k-160k)
                let audioSize = 0;
                const audioFormats = cleanFormats.filter(f => f.vcodec === 'none' && f.acodec !== 'none');
                const stdAudio = audioFormats.find(f => f.format_id === '140' || (f.ext === 'm4a' && f.abr >= 96 && f.abr <= 160))
                    || audioFormats.find(f => f.abr >= 96 && f.abr <= 160)
                    || audioFormats[0];

                if (stdAudio) {
                    audioSize = stdAudio.filesize || stdAudio.filesize_approx || 0;
                }
                if (audioSize <= 0 && dur > 0) {
                    audioSize = Math.round(dur * AUDIO_BYTE_RATE);
                }

                const candidateTiers = [1080, 720, 480, 360, 240, 144];
                const availableQualities = [];
                const getYtDlpTier = (f) => {
                    const noteNum = parseInt(String(f.format_note || ''));
                    if (noteNum > 0) return noteNum;
                    if (f.width && f.height) return Math.min(f.width, f.height);
                    return f.height || 0;
                };

                for (const tier of candidateTiers) {
                    // Cek jika ada progressive format (audio + video gabung asli YouTube, cth: 720p/360p)
                    const prog = cleanFormats.find(f => getYtDlpTier(f) === tier && f.vcodec !== 'none' && f.acodec !== 'none' && (f.filesize || f.filesize_approx));
                    if (prog) {
                        const sz = prog.filesize || prog.filesize_approx;
                        availableQualities.push({
                            resolution: String(tier),
                            label: getResLabel(String(tier)),
                            size: sz,
                            sizeFormatted: formatSize(sz)
                        });
                        continue;
                    }

                    // Format DASH terpisah: cari stream video standar MP4 / H264 (atau AV01/VP9)
                    const videoStreams = cleanFormats.filter(f => getYtDlpTier(f) === tier && f.vcodec !== 'none');
                    if (videoStreams.length > 0) {
                        const stdVideo = videoStreams.find(f => f.ext === 'mp4' && f.vcodec.startsWith('avc1'))
                            || videoStreams.find(f => f.ext === 'mp4')
                            || videoStreams[0];

                        let vSize = stdVideo.filesize || stdVideo.filesize_approx || 0;
                        let sz = vSize > 0 ? (vSize + audioSize) : 0;
                        if (sz <= 0 && dur > 0) {
                            sz = Math.round(dur * ((BITRATES[tier] || 50 * 1024) + AUDIO_BYTE_RATE));
                        }
                        availableQualities.push({
                            resolution: String(tier),
                            label: getResLabel(String(tier)),
                            size: sz,
                            sizeFormatted: formatSize(sz)
                        });
                    }
                }

                resolve({
                    title: data.title || '',
                    author: data.uploader || data.channel || 'YouTube Creator',
                    duration: dur,
                    audioSize,
                    audioSizeFormatted: formatSize(audioSize),
                    qualities: availableQualities
                });
            } catch (e) {
                resolve(null);
            }
        });
    });

    const info = await probePromise;
    if (info && info.qualities && info.qualities.length > 0) {
        return info;
    }

    // 2. Fallback: Deteksi resolusi maksimum nyata via thumbnail YouTube & metadata
    const ytMeta = await fetchYouTubeMeta(url);
    const videoId = (cleanUrl.match(/[?&]v=([a-zA-Z0-9_-]+)/) || cleanUrl.match(/youtu\.be\/([a-zA-Z0-9_-]+)/) || cleanUrl.match(/\/shorts\/([a-zA-Z0-9_-]+)/))?.[1];
    
    let maxQualityFound = '720';
    if (videoId) {
        try {
            // maxresdefault (1080p / 720p HD)
            const headMax = await fetch(`https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`, { method: 'HEAD', signal: AbortSignal.timeout(3000) });
            if (headMax.status === 200) {
                maxQualityFound = '1080';
            } else {
                // sddefault (480p)
                const headSd = await fetch(`https://i.ytimg.com/vi/${videoId}/sddefault.jpg`, { method: 'HEAD', signal: AbortSignal.timeout(3000) });
                if (headSd.status === 200) {
                    maxQualityFound = '480';
                } else {
                    maxQualityFound = '360';
                }
            }
        } catch (e) {}
    }

    const dur = ytMeta.duration || 0;
    const estAudioSize = dur > 0 ? Math.round(dur * AUDIO_BYTE_RATE) : 0;

    // Bangun daftar resolusi yang BENAR-BENAR tersedia dengan estimasi ukuran yang akurat (jangan mengarang 180 detik jika durasi gagal diambil)
    const allPossible = [
        { res: '1080', label: '1080p (Full HD)', tierNum: 1080 },
        { res: '720', label: '720p (HD)', tierNum: 720 },
        { res: '480', label: '480p (SD)', tierNum: 480 },
        { res: '360', label: '360p (Hemat Kuota)', tierNum: 360 }
    ];

    const maxNum = parseInt(maxQualityFound) || 720;
    const realQualities = allPossible
        .filter(q => q.tierNum <= maxNum)
        .map(q => {
            const sz = dur > 0 ? Math.round(dur * ((BITRATES[q.res] || 45 * 1024) + AUDIO_BYTE_RATE)) : 0;
            return {
                resolution: q.res,
                label: q.label,
                size: sz,
                sizeFormatted: sz > 0 ? formatSize(sz) : 'Auto'
            };
        });

    return {
        title: ytMeta.title || 'YouTube Video',
        author: ytMeta.author || 'YouTube Creator',
        duration: dur,
        audioSize: estAudioSize,
        audioSizeFormatted: estAudioSize > 0 ? formatSize(estAudioSize) : 'Auto',
        qualities: realQualities
    };
}

function getVideoInfo(filepath) {
    return new Promise((resolve) => {
        const cmd = `ffprobe -v error -show_entries format=duration -show_entries stream=codec_type,codec_name,profile,pix_fmt,width,height,r_frame_rate,sample_rate,extradata_size -of json "${filepath}"`;
        exec(cmd, { timeout: 10000 }, (err, stdout) => {
            if (err || !stdout.trim()) return resolve({ width: 0, height: 0, duration: 0, fps: 30, videoCodec: '', videoProfile: '', videoPixFmt: '', videoExtradataSize: 0, audioCodec: '', audioProfile: '', audioSampleRate: 0, audioExtradataSize: 0 });
            try {
                const info = JSON.parse(stdout.trim());
                const vStream = info.streams?.find(s => s.codec_type === 'video' || s.width > 0);
                const aStream = info.streams?.find(s => s.codec_type === 'audio');
                const fDur = parseFloat(info.format?.duration) || 0;
                let fps = 30;
                if (vStream?.r_frame_rate) {
                    const parts = vStream.r_frame_rate.split('/');
                    if (parts.length === 2 && parseFloat(parts[1]) > 0) {
                        fps = Math.round(parseFloat(parts[0]) / parseFloat(parts[1]));
                    }
                }
                resolve({
                    width: parseInt(vStream?.width) || 0,
                    height: parseInt(vStream?.height) || 0,
                    duration: fDur,
                    fps,
                    videoCodec: vStream?.codec_name || '',
                    videoProfile: vStream?.profile || '',
                    videoPixFmt: vStream?.pix_fmt || '',
                    videoExtradataSize: parseInt(vStream?.extradata_size) || 0,
                    audioCodec: aStream?.codec_name || '',
                    audioProfile: aStream?.profile || '',
                    audioSampleRate: parseInt(aStream?.sample_rate) || 0,
                    audioExtradataSize: parseInt(aStream?.extradata_size) || 0
                });
            } catch (e) {
                resolve({ width: 0, height: 0, duration: 0, fps: 30, videoCodec: '', videoProfile: '', videoPixFmt: '', videoExtradataSize: 0, audioCodec: '', audioProfile: '', audioSampleRate: 0, audioExtradataSize: 0 });
            }
        });
    });
}

function getAudioInfo(filepath) {
    return new Promise((resolve) => {
        const cmd = `ffprobe -v error -show_entries format=duration -of json "${filepath}"`;
        exec(cmd, { timeout: 10000 }, (err, stdout) => {
            if (err || !stdout.trim()) return resolve({ duration: 0 });
            try {
                const info = JSON.parse(stdout.trim());
                resolve({ duration: parseFloat(info.format?.duration) || 0 });
            } catch (e) {
                resolve({ duration: 0 });
            }
        });
    });
}

// ========================================
//  SAVENOW API REQUEST & POLL
// ========================================
async function requestDownload(youtubeUrl, format) {
    let lastError = null;
    for (let attempt = 0; attempt < Math.min(3, API_KEYS.length); attempt++) {
        const apikey = getNextKey();
        const apiUrl = `${SAVENOW_HOST}/ajax/download.php?url=${encodeURIComponent(youtubeUrl)}&format=${format}&apikey=${apikey}`;
        try {
            const response = await fetch(apiUrl, { signal: AbortSignal.timeout(15000) });
            if (response.status === 429) {
                console.log(`[YT] Key ${apikey.substring(0,8)}... rate limited, trying next`);
                continue;
            }
            if (!response.ok) throw new Error(`API error: ${response.status}`);
            const data = await response.json();
            if ((data.success === false || data.success === 0) && (data.text || '').toLowerCase().includes('limit')) {
                console.log(`[YT] Key ${apikey.substring(0,8)}... limit reached, trying next`);
                continue;
            }
            return data;
        } catch (e) {
            lastError = e;
            console.error(`[YT] Key ${apikey.substring(0,8)}... error:`, e.message);
        }
    }
    throw lastError || new Error('Semua API key limit');
}

async function pollProgress(jobId, onProgress) {
    const maxAttempts = 120; // 120 * 3s = 360s (6 menit untuk video/audio panjang)
    for (let i = 0; i < maxAttempts; i++) {
        await sleep(3000);
        const apiUrl = `${SAVENOW_HOST}/ajax/progress.php?id=${jobId}`;
        try {
            const response = await fetch(apiUrl, { signal: AbortSignal.timeout(10000) });
            if (!response.ok) continue;
            const data = await response.json();
            if (!data) continue;
            if (data.download_url) {
                return data.download_url;
            }
            const statusText = String(data.text || data.message || '');
            const isJobFailed =
                data.success === false ||
                /fail|error|gagal|invalid|private|unavailable|not found|removed|copyright/i.test(statusText) ||
                (data.progress >= 1000 && !data.download_url);
            if (isJobFailed) {
                throw new Error(statusText || 'Processing failed');
            }
            if (data.progress !== undefined) {
                const percent = Math.min(99, Math.round(data.progress / 10));
                if (onProgress) await onProgress(percent, statusText);
            }
        } catch (e) {
            if (e.message && !e.message.includes('fetch')) throw e;
        }
    }
    throw new Error('Timeout: proses konversi di server API terlalu lama');
}

async function getDownloadUrl(youtubeUrl, format, onProgress) {
    const data = await requestDownload(youtubeUrl, format);
    if (data.success === false || data.success === 0) {
        throw new Error(data.text || data.message || 'Format tidak tersedia');
    }
    if (data.download_url) {
        return { url: data.download_url, title: data.title || null };
    }
    if (data.id || data.progress_url) {
        const jobId = data.id || (data.progress_url ? data.progress_url.split('id=')[1] : null);
        if (!jobId) throw new Error('Job ID tidak ditemukan');
        const downloadUrl = await pollProgress(jobId, onProgress);
        return { url: downloadUrl, title: data.title || null };
    }
    throw new Error('Response tidak valid dari server API');
}

// ========================================
//  DOWNLOAD VIDEO (API DRIVEN - NO CPU ENCODE)
// ========================================
async function downloadVideo(sock, from, msg, url, selectedQuality = '720', sender = null) {
    const { pools } = require('../../lib/concurrency');
    if (pools.download.active <= 1 && pools.download.queue.length === 0) {
        global.downloadCounter = 0;
    }
    global.downloadCounter = (global.downloadCounter || 0) + 1;
    const queueId = `#${global.downloadCounter}`;
    let progressMsg;

    try {
        if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

        await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } });

        progressMsg = await sock.sendMessage(from, { 
            text: `[ID: ${queueId}] ⏳ *Memproses URL YouTube...*` 
        }, { quoted: msg });

        const cleanUrl = normalizeYouTubeUrl(url);
        const ytMeta = await fetchYouTubeMeta(cleanUrl);

        const qualitiesToTry = selectedQuality ? [selectedQuality, '720', '480', '360'] : ['720', '480', '360'];
        const uniqueQualities = [...new Set(qualitiesToTry)];

        let downloadUrl = null;
        let title = ytMeta.title || 'YouTube Video';
        let usedQuality = selectedQuality || '720';
        let lastError = null;

        for (const quality of uniqueQualities) {
            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
            try {
                let lastEdit = 0;
                const result = await getDownloadUrl(cleanUrl, quality, async (percent, text) => {
                    if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                    if (Date.now() - lastEdit < 3000) return;
                    lastEdit = Date.now();
                    try {
                        await sock.sendMessage(from, { 
                            text: `[ID: ${queueId}] 📥 *Mengunduh video (SaveNow API)...*\n${createProgressBar(percent)}`, 
                            edit: progressMsg.key 
                        });
                    } catch(e) {}
                });

                downloadUrl = result.url;
                if (result.title) title = result.title;
                usedQuality = quality;
                break;
            } catch(e) {
                if (e.message === 'Dibatalkan' || global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                lastError = e;
                console.error(`[YT] Format ${quality} failed:`, e.message);
                if (/private|unavailable|not found|invalid/i.test(String(e.message || ''))) break;
            }
        }

        if (!downloadUrl) throw lastError || new Error('Gagal mendapatkan link download dari API');

        if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

        await sock.sendMessage(from, { 
            text: `[ID: ${queueId}] 📥 *Mengunduh file (${getResLabel(usedQuality)})...*`, 
            edit: progressMsg.key 
        });

        const timestamp = Date.now();
        const outputPath = path.join(TEMP_DIR, `yt_${timestamp}.mp4`);
        const faststartPath = path.join(TEMP_DIR, `yt_fast_${timestamp}.mp4`);
        let finalPath = outputPath;
        let wasOffloaded = false;

        // ── Coba Offload Download & Render Video ke Instabox Cloud Worker ──
        try {
            const workerRes = await instaboxClient.offloadMedia(downloadUrl, {
                type: 'video',
                format: 'mp4',
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
            });
            if (workerRes && workerRes.fileUrl) {
                const dlOk = await instaboxClient.downloadFile(workerRes.fileUrl, outputPath, { sender });
                if (dlOk && fs.existsSync(outputPath) && fs.statSync(outputPath).size >= 1000) {
                    wasOffloaded = true;
                    instaboxClient.deleteRemoteFile(workerRes.account?.worker_url, workerRes.filename);
                }
            }
        } catch (offloadErr) {
            console.warn('[YT-OFFLOAD] Instabox offload gagal, fallback ke download lokal:', offloadErr.message);
        }

        // Fallback download langsung ke VPS jika Instabox worker tidak tersedia / gagal
        if (!wasOffloaded) {
            const mediaResp = await fetch(downloadUrl, {
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
                signal: AbortSignal.timeout(600000)
            });
            if (!mediaResp.ok) throw new Error(`Download gagal: ${mediaResp.status}`);

            const fileStream = fs.createWriteStream(outputPath);
            const reader = mediaResp.body.getReader();
            while (true) {
                if (global.cancelledUsers?.has(sender)) {
                    reader.cancel();
                    fileStream.end();
                    throw new Error('Dibatalkan');
                }
                const { done, value } = await reader.read();
                if (done) break;
                fileStream.write(Buffer.from(value));
            }
            fileStream.end();
            await new Promise((resolve, reject) => {
                fileStream.on('finish', resolve);
                fileStream.on('error', reject);
            });
        }

        if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size < 1000) {
            throw new Error('File hasil download kosong atau corrupt');
        }

        // Probe stream mentah sebelum faststart:
        // - Video bukan H.264 / bukan yuv420p / profile aneh -> re-encode ke H.264 Main yuv420p
        // - Audio bukan AAC / sample rate > 48kHz / AAC profile=-1 atau extradata kosong -> re-encode ke AAC-LC 44.1kHz
        const rawProbe = await getVideoInfo(outputPath);
        const validVideoProfiles = new Set(['Baseline', 'Constrained Baseline', 'Main', 'High']);
        const needVideoFix = (rawProbe.videoCodec && rawProbe.videoCodec !== 'h264')
            || (rawProbe.videoPixFmt && rawProbe.videoPixFmt !== 'yuv420p')
            || (rawProbe.videoProfile && !validVideoProfiles.has(rawProbe.videoProfile))
            || !rawProbe.videoExtradataSize;
        const needAudioFix = rawProbe.audioSampleRate > 48000
            || (rawProbe.audioCodec && rawProbe.audioCodec !== 'aac')
            || (rawProbe.audioCodec === 'aac' && (!rawProbe.audioProfile || rawProbe.audioProfile === '-1' || rawProbe.audioProfile === 'unknown' || !rawProbe.audioExtradataSize));
        const videoArgs = needVideoFix ? '-c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p -profile:v main' : '-c:v copy';
        const audioArgs = needAudioFix ? '-c:a aac -ar 44100 -ac 2 -b:a 128k' : '-c:a copy';

        if (!wasOffloaded || needVideoFix || needAudioFix) {
            try {
                const origSize = fs.statSync(outputPath).size;
                const fastTimeout = Math.max(60000, Math.ceil(origSize / (1024 * 1024)) * 3000);
                execSync(`ffmpeg -loglevel error -i "${outputPath}" ${videoArgs} ${audioArgs} -movflags +faststart "${faststartPath}" -y`, { timeout: fastTimeout });
                if (fs.existsSync(faststartPath) && fs.statSync(faststartPath).size > 1000) {
                    try { fs.unlinkSync(outputPath); } catch (_) {}
                    finalPath = faststartPath;
                }
            } catch(e) {
                console.warn('[YT-FASTSTART] Faststart gagal atau timeout, menggunakan file asli:', e.message?.slice(0, 100));
            }
        }

        // Fast metadata check & pastikan video valid sebelum dikirim ke WhatsApp
        const vInfo = await getVideoInfo(finalPath);
        if (vInfo.width === 0 || vInfo.duration === 0) {
            throw new Error('File video dari server rusak atau tidak dapat diputar');
        }

        const finalSize = fs.statSync(finalPath).size;
        const sizeText = formatSize(finalSize);
        const channelName = ytMeta.author || 'YouTube Creator';
        const resolutionText = (vInfo.width && vInfo.height) ? `${vInfo.width}x${vInfo.height} (${getResLabel(usedQuality)})` : getResLabel(usedQuality);
        const fpsText = vInfo.fps ? ` • 🎞️ ${vInfo.fps} FPS` : '';
        const durText = vInfo.duration > 0 ? formatDuration(vInfo.duration) : null;

        // Layout teks rapih persis format TikTok / IG / X
        const metaLines = [
            '                *[ Y O U T U B E ]*',
            '',
            `Channel      : ${channelName}`,
            ...(durText ? [`Duration     : ${durText}`] : []),
            `Resolution   : ${resolutionText}${fpsText}`,
            `Ukuran       : ${sizeText}`
        ];
        let descText = metaLines.join('\n');
        if (title) {
            descText += `\n\n*[ Title ]*\n${title}`;
        }
        descText += '\n\n> _*XezBOT*_';

        if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

        // Animasi Mengirim video
        await sock.sendMessage(from, { 
            text: `[ID: ${queueId}] 🚀 *Mengirim video ke chat...*`, 
            edit: progressMsg.key 
        });

        // Hapus pesan progress
        await sock.sendMessage(from, { delete: progressMsg.key });

        // WAJIB PISAH: Kirim teks rincian terlebih dahulu (quoted)
        const descMsg = await sock.sendMessage(from, { text: descText }, { quoted: msg });

        // WAJIB PISAH: Kirim video tanpa caption persis seperti .tt (Inline first, fallback document)
        const sendWidth = (vInfo.width && vInfo.width > 0) ? vInfo.width : undefined;
        const sendHeight = (vInfo.height && vInfo.height > 0) ? vInfo.height : undefined;
        const cleanTitle = (title || 'YouTube_Video').replace(/[^\w\s-]/g, '').trim().substring(0, 60);

        let sentVideoMsg;
        try {
            sentVideoMsg = await sock.sendMessage(from, {
                video: { url: finalPath },
                mimetype: 'video/mp4',
                ...(sendWidth && { width: sendWidth }),
                ...(sendHeight && { height: sendHeight }),
                seconds: vInfo.duration > 0 ? Math.round(vInfo.duration) : undefined,
                gifPlayback: false
            }, { quoted: msg, skipAntiCrm: true, _antiCrmBypass: true });
        } catch (err) {
            console.warn('[YT-SEND] Gagal kirim video inline, mencoba fallback dokumen:', err.message);
            try {
                sentVideoMsg = await sock.sendMessage(from, {
                    document: { url: finalPath },
                    mimetype: 'video/mp4',
                    fileName: `${cleanTitle}.mp4`,
                    caption: descText
                }, { quoted: msg, skipAntiCrm: true, _antiCrmBypass: true });
            } catch (docErr) {
                throw docErr;
            }
        }

        await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });

        // Daftarkan sesi reaksi 👍 untuk unduh dokumen asli (berlaku 10 menit, persis seperti .tt)
        if (!global.ytReactSessions) global.ytReactSessions = new Map();

        const trackedIds = [
            sentVideoMsg?.key?.id,
            descMsg?.key?.id,
            msg.key?.id
        ].filter(Boolean);

        const sessionData = {
            isDocSession: true,
            isAudio: false,
            from,
            originalMsg: msg,
            originalMsgKey: msg.key,
            sentVideoMsg,
            videoFilepath: finalPath,
            channelName,
            title,
            queueId,
            expiresAt: Date.now() + 10 * 60 * 1000,
            trackedIds
        };

        for (const id of trackedIds) {
            global.ytReactSessions.set(id, sessionData);
        }

        const cleanupTimer = setTimeout(() => {
            for (const id of trackedIds) {
                if (global.ytReactSessions?.get(id) === sessionData) {
                    global.ytReactSessions.delete(id);
                }
            }
            try {
                if (fs.existsSync(finalPath)) {
                    fs.unlinkSync(finalPath);
                }
            } catch (e) {}
        }, 10 * 60 * 1000);
        sessionData.cleanupTimer = cleanupTimer;

    } catch(err) {
        console.error('YT Video error:', err.message);
        await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
        if (progressMsg) {
            if (global.cancelledUsers?.has(sender)) {
                await sock.sendMessage(from, { text: '❌ *Proses Dibatalkan oleh Pengguna*', edit: progressMsg.key });
            } else {
                await sock.sendMessage(from, { 
                    text: `❌ *Gagal mengunduh video YouTube*\n_${err.message || 'Terjadi kesalahan.'}_`, 
                    edit: progressMsg.key 
                });
            }
        }
    } finally {
        const { pools } = require('../../lib/concurrency');
        if (pools.download.active <= 1 && pools.download.queue.length === 0) {
            global.downloadCounter = 0;
        }
    }
}

// ========================================
//  DOWNLOAD AUDIO (API DRIVEN - NO CPU ENCODE)
// ========================================
async function downloadAudio(sock, from, msg, url, sender = null) {
    const { pools } = require('../../lib/concurrency');
    if (pools.download.active <= 1 && pools.download.queue.length === 0) {
        global.downloadCounter = 0;
    }
    global.downloadCounter = (global.downloadCounter || 0) + 1;
    const queueId = `#${global.downloadCounter}`;
    let progressMsg;

    try {
        if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

        await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } });

        progressMsg = await sock.sendMessage(from, { 
            text: `[ID: ${queueId}] ⏳ *Memproses URL YouTube...*` 
        }, { quoted: msg });

        const cleanUrl = normalizeYouTubeUrl(url);
        const ytMeta = await fetchYouTubeMeta(cleanUrl);

        let lastEdit = 0;
        const result = await getDownloadUrl(cleanUrl, 'mp3', async (percent, text) => {
            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
            if (Date.now() - lastEdit < 3000) return;
            lastEdit = Date.now();
            try {
                await sock.sendMessage(from, { 
                    text: `[ID: ${queueId}] 📥 *Mengekstrak audio (SaveNow API)...*\n${createProgressBar(percent)}`, 
                    edit: progressMsg.key 
                });
            } catch(e) {}
        });

        if (!result.url) throw new Error('Gagal mendapatkan link audio dari API');

        if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

        await sock.sendMessage(from, { 
            text: `[ID: ${queueId}] 📥 *Mengunduh file audio...*`, 
            edit: progressMsg.key 
        });

        const timestamp = Date.now();
        const outputPath = path.join(TEMP_DIR, `yta_${timestamp}.mp3`);

        // Download stream audio langsung (SaveNow sudah menyediakan MP3 siap pakai tanpa re-encode)
        const mediaResp = await fetch(result.url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            signal: AbortSignal.timeout(600000)
        });
        if (!mediaResp.ok) throw new Error(`Download gagal: ${mediaResp.status}`);

        const fileStream = fs.createWriteStream(outputPath);
        const reader = mediaResp.body.getReader();
        while (true) {
            if (global.cancelledUsers?.has(sender)) {
                reader.cancel();
                fileStream.end();
                throw new Error('Dibatalkan');
            }
            const { done, value } = await reader.read();
            if (done) break;
            fileStream.write(Buffer.from(value));
        }
        fileStream.end();
        await new Promise((resolve, reject) => {
            fileStream.on('finish', resolve);
            fileStream.on('error', reject);
        });

        if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size < 1000) {
            throw new Error('File audio kosong atau corrupt');
        }

        const aInfo = await getAudioInfo(outputPath);
        const finalSize = fs.statSync(outputPath).size;
        const sizeText = formatSize(finalSize);
        const channelName = ytMeta.author || 'YouTube Creator';
        const title = ytMeta.title || result.title || 'YouTube Audio';
        const durText = aInfo.duration > 0 ? formatDuration(aInfo.duration) : null;

        // Layout teks rapih persis format TikTok / IG / X
        const metaLines = [
            '                *[ Y O U T U B E ]*',
            '',
            `Channel      : ${channelName}`,
            `Type         : Audio (MP3)`,
            ...(durText ? [`Duration     : ${durText}`] : []),
            `Ukuran       : ${sizeText}`
        ];
        let descText = metaLines.join('\n');
        if (title) {
            descText += `\n\n*[ Title ]*\n${title}`;
        }
        descText += '\n\n> _*XezBOT*_';

        if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

        // Animasi Mengirim audio
        await sock.sendMessage(from, { 
            text: `[ID: ${queueId}] 🚀 *Mengirim audio ke chat...*`, 
            edit: progressMsg.key 
        });

        // Hapus pesan progress
        await sock.sendMessage(from, { delete: progressMsg.key });

        // WAJIB PISAH: Kirim teks rincian terlebih dahulu (quoted)
        const descMsg = await sock.sendMessage(from, { text: descText }, { quoted: msg });

        const cleanTitle = (title || 'YouTube_Audio').replace(/[^\w\s-]/g, '').trim().substring(0, 60);

        // WAJIB PISAH: Kirim audio tanpa caption persis seperti .tt
        let sentAudioMsg;
        try {
            sentAudioMsg = await sock.sendMessage(from, {
                audio: { url: outputPath },
                mimetype: 'audio/mpeg',
                ptt: false,
                fileName: `${cleanTitle}.mp3`
            }, { quoted: msg, skipAntiCrm: true, _antiCrmBypass: true });
        } catch (err) {
            console.warn('[YT-AUDIO-SEND] Gagal kirim audio inline, mencoba fallback dokumen:', err.message);
            try {
                sentAudioMsg = await sock.sendMessage(from, {
                    document: { url: outputPath },
                    mimetype: 'audio/mpeg',
                    fileName: `${cleanTitle}.mp3`,
                    caption: descText
                }, { quoted: msg, skipAntiCrm: true, _antiCrmBypass: true });
            } catch (docErr) {
                throw docErr;
            }
        }

        await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });

        // Daftarkan sesi reaksi 👍 untuk unduh dokumen audio (berlaku 10 menit, persis seperti .tt)
        if (!global.ytReactSessions) global.ytReactSessions = new Map();

        const trackedIds = [
            sentAudioMsg?.key?.id,
            descMsg?.key?.id,
            msg.key?.id
        ].filter(Boolean);

        const sessionData = {
            isDocSession: true,
            isAudio: true,
            from,
            originalMsg: msg,
            originalMsgKey: msg.key,
            sentVideoMsg: sentAudioMsg,
            videoFilepath: outputPath,
            channelName,
            title,
            queueId,
            expiresAt: Date.now() + 10 * 60 * 1000,
            trackedIds
        };

        for (const id of trackedIds) {
            global.ytReactSessions.set(id, sessionData);
        }

        const cleanupTimer = setTimeout(() => {
            for (const id of trackedIds) {
                if (global.ytReactSessions?.get(id) === sessionData) {
                    global.ytReactSessions.delete(id);
                }
            }
            try {
                if (fs.existsSync(outputPath)) {
                    fs.unlinkSync(outputPath);
                }
            } catch (e) {}
        }, 10 * 60 * 1000);
        sessionData.cleanupTimer = cleanupTimer;

    } catch(err) {
        console.error('YT Audio error:', err.message);
        await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
        if (progressMsg) {
            if (global.cancelledUsers?.has(sender)) {
                await sock.sendMessage(from, { text: '❌ *Proses Dibatalkan oleh Pengguna*', edit: progressMsg.key });
            } else {
                await sock.sendMessage(from, { 
                    text: `❌ *Gagal mengekstrak audio YouTube*\n_${err.message || 'Terjadi kesalahan.'}_`, 
                    edit: progressMsg.key 
                });
            }
        }
    } finally {
        const { pools } = require('../../lib/concurrency');
        if (pools.download.active <= 1 && pools.download.queue.length === 0) {
            global.downloadCounter = 0;
        }
    }
}

// ========================================
//  COMMAND MODULE EXPORT
// ========================================
module.exports = {
    name: 'yt',
    aliases: ['youtube', 'ytmp4', 'ytmp3', 'yta', 'ytv'],
    description: 'Download video/audio YouTube via API (cepat, ringan & hemat CPU)',
    async execute({ sock, from, args, msg, usedPrefix, sender, text }) {
        const commandName = text.slice(usedPrefix.length).trim().split(/\s+/)[0].toLowerCase();
        if (args.length === 0) {
            await sock.sendMessage(from, { 
                text: `❌ *Format Salah!*\n\nContoh penggunaan:\n• \`${usedPrefix}yt https://youtube.com/watch?v=...\`\n• \`${usedPrefix}ytmp4 https://youtube.com/watch?v=...\`\n• \`${usedPrefix}ytmp3 https://youtube.com/watch?v=...\`` 
            }, { quoted: msg });
            return;
        }

        // Subcommand: .yt quality <format> <url> (pilihan dari tombol Bottom Sheet)
        if (args[0] && args[0].toLowerCase() === 'quality') {
            const formatArg = (args[1] || '720').toLowerCase();
            const targetUrl = args[2];
            if (!targetUrl) return;
            try {
                if (['mp3', 'audio', 'sound'].includes(formatArg)) {
                    await runWithLimit('download', sender, () => downloadAudio(sock, from, msg, targetUrl, sender));
                } else {
                    await runWithLimit('download', sender, () => downloadVideo(sock, from, msg, targetUrl, formatArg, sender));
                }
            } catch (err) {
                if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
                    await sock.sendMessage(from, { text: getBotBusyMessage(err.message, usedPrefix) }, { quoted: msg });
                }
            }
            return;
        }

        const url = args[0];
        try {
            const parsedUrl = new URL(url);
            if (!['youtube.com', 'www.youtube.com', 'youtu.be', 'm.youtube.com', 'www.youtu.be'].includes(parsedUrl.hostname)) {
                throw new Error("Invalid hostname");
            }
        } catch (e) {
            await sock.sendMessage(from, { 
                text: '❌ *Link Tidak Valid!*\n_Pastikan link YouTube yang Anda masukkan benar._' 
            }, { quoted: msg });
            return;
        }

        // Perintah langsung video: ytmp4 / ytv
        if (commandName === 'ytmp4' || commandName === 'ytv') {
            const qualityArg = args[1] && VIDEO_QUALITIES.includes(args[1].toLowerCase()) ? args[1].toLowerCase() : '720';
            try {
                await runWithLimit('download', sender, () => downloadVideo(sock, from, msg, url, qualityArg, sender));
            } catch (err) {
                if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
                    await sock.sendMessage(from, { text: getBotBusyMessage(err.message, usedPrefix) }, { quoted: msg });
                }
            }
            return;
        }

        // Perintah langsung audio: ytmp3 / yta
        if (commandName === 'ytmp3' || commandName === 'yta') {
            try {
                await runWithLimit('download', sender, () => downloadAudio(sock, from, msg, url, sender));
            } catch (err) {
                if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
                    await sock.sendMessage(from, { text: getBotBusyMessage(err.message, usedPrefix) }, { quoted: msg });
                }
            }
            return;
        }

        // Argumen kedua spesifik kualitas atau format
        if (args[1]) {
            const lowerArg = args[1].toLowerCase();
            if (['mp3', 'audio', 'sound'].includes(lowerArg)) {
                try {
                    await runWithLimit('download', sender, () => downloadAudio(sock, from, msg, url, sender));
                } catch (err) {
                    if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
                        await sock.sendMessage(from, { text: getBotBusyMessage(err.message, usedPrefix) }, { quoted: msg });
                    }
                }
                return;
            } else if (VIDEO_QUALITIES.includes(lowerArg)) {
                try {
                    await runWithLimit('download', sender, () => downloadVideo(sock, from, msg, url, lowerArg, sender));
                } catch (err) {
                    if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
                        await sock.sendMessage(from, { text: getBotBusyMessage(err.message, usedPrefix) }, { quoted: msg });
                    }
                }
                return;
            }
        }

        // Tampilkan Menu Pilihan Resolusi Menggunakan Tombol Native Flow Bottom Sheet Drawer
        await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } });

        const info = await getYouTubeFormatInfo(url);
        const channelName = info.author || 'YouTube Creator';
        const title = info.title || 'YouTube Video';
        const durText = info.duration > 0 ? `Duration : ${formatDuration(info.duration)}\n` : '';

        // Urutkan resolusi dari yang tertinggi ke terendah secara konsisten
        const sortedQualities = [...(info.qualities || [])].sort((a, b) => parseInt(b.resolution) - parseInt(a.resolution));

        // Bangun daftar rincian format & ukuran (tampilkan ukuran hanya jika diketahui)
        const formatListLines = sortedQualities
            .map(q => q.size > 0 ? `• ${q.resolution}p : ${q.sizeFormatted}` : `• ${q.resolution}p`)
            .concat([info.audioSize > 0 ? `• Audio (MP3) : ${info.audioSizeFormatted}` : `• Audio (MP3)`])
            .join('\n');

        const bodyText = `                *[ Y O U T U B E ]*\n\n` +
                         `Channel  : ${channelName}\n` +
                         durText +
                         `Title    : ${title}\n\n` +
                         `*[ Format & Ukuran Tersedia ]*\n` +
                         `${formatListLines}\n\n` +
                         `_Silakan pilih resolusi video atau audio via tombol di bawah:_`;

        // Bangun tombol dinamis sesuai urutan resolusi murni tanpa tag rekomendasi
        const buttons = [];
        for (const q of sortedQualities) {
            const sizeStr = q.size > 0 ? ` • ${q.sizeFormatted}` : '';
            buttons.push({
                name: "quick_reply",
                buttonParamsJson: JSON.stringify({
                    display_text: `${q.resolution}p${sizeStr}`,
                    id: `${usedPrefix}yt quality ${q.resolution} ${url}`
                })
            });
        }

        // Tombol Audio MP3 di urutan terakhir
        const audioSizeStr = info.audioSize > 0 ? ` • ${info.audioSizeFormatted}` : '';
        buttons.push({
            name: "quick_reply",
            buttonParamsJson: JSON.stringify({
                display_text: `MP3 Audio${audioSizeStr}`,
                id: `${usedPrefix}yt quality mp3 ${url}`
            })
        });

        const bottomSheetMsg = {
            interactiveMessage: {
                body: {
                    text: bodyText
                },
                footer: {
                    text: "XezBOT"
                },
                nativeFlowMessage: {
                    buttons,
                    messageParamsJson: JSON.stringify({
                        bottom_sheet: {
                            in_thread_buttons_limit: 1,
                            button_title: "⚡ Pilih Resolusi Lainnya",
                            list_title: "Pilih Kualitas / Format"
                        }
                    })
                }
            }
        };

        const relayOptions = {
            additionalNodes: [{
                tag: "biz",
                attrs: {},
                content: [{
                    tag: "interactive",
                    attrs: { type: "native_flow", v: "1" },
                    content: [{ tag: "native_flow", attrs: { v: "9", name: "mixed" } }]
                }]
            }]
        };

        let messageId = (sock.generateMessageIDV2 && typeof sock.generateMessageIDV2 === 'function')
            ? sock.generateMessageIDV2(from)
            : ("YT-" + Date.now().toString(36).toUpperCase());

        try {
            await sock.relayMessage(from, bottomSheetMsg, {
                messageId,
                ...relayOptions
            });
            await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });

            // Simpan sesi reaksi juga sebagai fallback jika user mereaksi emoji
            const reactMap = {
                '🎵': 'mp3', '🎶': 'mp3', '🎧': 'mp3'
            };
            const numEmojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣'];
            sortedQualities.forEach((q, idx) => {
                if (idx < numEmojis.length) {
                    reactMap[numEmojis[idx]] = q.resolution;
                    reactMap[String(idx + 1)] = q.resolution;
                }
            });

            global.ytReactSessions.set(messageId, {
                url, sender, from, originalMsg: msg, timestamp: Date.now(),
                reactMap: reactMap
            });
            setTimeout(() => {
                global.ytReactSessions?.delete(messageId);
            }, 90000);
        } catch (err) {
            console.error('[YT] Error sending bottom sheet buttons:', err);
            // Fallback teks biasa jika relay error
            const fallbackText = [
                '                *[ Y O U T U B E ]*',
                '',
                `Channel      : ${channelName}`,
                `Title        : ${title}`,
                '',
                'Pilih kualitas dengan mereaksikan emoji:',
                ...(sortedQualities.map((q, i) => `${i + 1}️⃣  →  ${q.resolution}p (${q.sizeFormatted})`)),
                '🎵  →  Audio (MP3)'
            ].join('\n');
            const fallbackMsg = await sock.sendMessage(from, { text: fallbackText }, { quoted: msg });
            const fbReactMap = { '🎵': 'mp3' };
            sortedQualities.forEach((q, idx) => {
                const num = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'][idx];
                if (num) fbReactMap[num] = q.resolution;
            });
            global.ytReactSessions.set(fallbackMsg.key.id, {
                url, sender, from, originalMsg: msg, timestamp: Date.now(),
                reactMap: fbReactMap
            });
        }
    },

    async handleReaction({ sock, reactionMsg }) {
        const reactedMsgId = reactionMsg.key?.id;
        const emoji = reactionMsg.text;

        const session = global.ytReactSessions?.get(reactedMsgId);
        if (!session) return false;

        // 1. Cek apakah ini sesi pengunduhan dokumen (setelah video / audio terkirim persis seperti .tt)
        if (session.isDocSession) {
            const { from, originalMsg, originalMsgKey, videoFilepath, title, channelName, trackedIds, cleanupTimer, expiresAt, isAudio } = session;

            if (expiresAt && Date.now() > expiresAt) {
                for (const id of (trackedIds || [reactedMsgId])) {
                    global.ytReactSessions.delete(id);
                }
                if (cleanupTimer) clearTimeout(cleanupTimer);
                try { if (fs.existsSync(videoFilepath)) fs.unlinkSync(videoFilepath); } catch (e) {}
                await sock.sendMessage(from, { react: { text: "❌", key: reactionMsg.key } }).catch(() => {});
                await sock.sendMessage(from, { text: `❌ *Batas waktu pengunduhan dokumen telah berakhir (10 menit).*` }, { quoted: reactionMsg.key || originalMsgKey }).catch(() => {});
                return true;
            }

            const isThumbUp = ['👍', '👍🏻', '👍🏼', '👍🏽', '👍🏾', '👍🏿'].includes(emoji);
            if (isThumbUp) {
                if (session.docSending) return true;
                if (session.lastDocSent && Date.now() - session.lastDocSent < 5000) return true;
                session.docSending = true;

                await sock.sendMessage(from, { react: { text: "⏳", key: reactionMsg.key } }).catch(() => {});

                try {
                    if (!fs.existsSync(videoFilepath)) {
                        await sock.sendMessage(from, { react: { text: "❌", key: reactionMsg.key } }).catch(() => {});
                        await sock.sendMessage(from, { text: `❌ *File sudah tidak tersedia di server* (melebihi batas waktu 10 menit).` }, { quoted: originalMsg || originalMsgKey }).catch(() => {});
                        return true;
                    }

                    const finalFileSize = fs.statSync(videoFilepath).size;
                    const sizeInfoText = formatSize(finalFileSize);
                    const cleanTitle = (title || (isAudio ? 'YouTube_Audio' : 'YouTube_Video')).replace(/[^\w\s-]/g, '').trim().substring(0, 60);
                    const ext = isAudio ? 'mp3' : 'mp4';
                    const mime = isAudio ? 'audio/mpeg' : 'video/mp4';
                    const fileName = `${cleanTitle}.${ext}`;
                    const typeLabel = isAudio ? 'Audio (MP3)' : 'Video (MP4)';
                    const descText = `*YouTube (${typeLabel} Dokumen)*\n\n🎬 *${channelName || 'YouTube Creator'}*\n📝 ${title}\n💾 Ukuran: \`${sizeInfoText}\``;

                    const quoteTarget = session.sentVideoMsg || originalMsg || originalMsgKey;

                    await sock.sendMessage(from, {
                        document: { url: videoFilepath },
                        mimetype: mime,
                        fileName: fileName,
                        caption: descText
                    }, { quoted: quoteTarget, skipAntiCrm: true, _antiCrmBypass: true });

                    await sock.sendMessage(from, { react: { text: "✅", key: reactionMsg.key } }).catch(() => {});
                    session.lastDocSent = Date.now();
                } catch (err) {
                    console.error('[YT REACT DOC ERROR]', err);
                    await sock.sendMessage(from, { react: { text: "❌", key: reactionMsg.key } }).catch(() => {});
                    await sock.sendMessage(from, { text: `❌ *Gagal mengirim dokumen:* ${err.message}` }, { quoted: originalMsg || originalMsgKey }).catch(() => {});
                } finally {
                    session.docSending = false;
                }
                return true;
            }
            return false;
        }

        // 2. Pemilihan format via emoji menu
        global.ytReactSessions.delete(reactedMsgId);

        let format = null;
        if (session.reactMap) {
            format = session.reactMap[emoji];
            if (!format) {
                const cleanEmoji = emoji.replace(/[\uFE0F\u20E3]/g, '');
                format = session.reactMap[cleanEmoji] || session.reactMap[emoji];
            }
        }

        if (!format) return false;

        await sock.sendMessage(session.from, { react: { text: "⏳", key: session.originalMsg.key } });
        try {
            if (format === 'audio') {
                await runWithLimit('download', session.sender, () => downloadAudio(sock, session.from, session.originalMsg, session.url, session.sender));
            } else {
                await runWithLimit('download', session.sender, () => downloadVideo(sock, session.from, session.originalMsg, session.url, format, session.sender));
            }
        } catch (err) {
            if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
                await sock.sendMessage(session.from, { text: getBotBusyMessage(err.message, '.') }, { quoted: session.originalMsg });
            }
        }
        return true;
    },

    downloadVideo,
    downloadAudio
};

