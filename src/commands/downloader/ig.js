const path = require('path');
const fs = require('fs');
const util = require('util');
const { exec, execSync } = require('child_process');
const execPromise = util.promisify(exec);
const cheerio = require('cheerio');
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

function isZipBuffer(buffer) {
    if (!buffer || buffer.length < 4) return false;
    return buffer[0] === 0x50 && buffer[1] === 0x4B && (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);
}

function extractZip(zipFilePath, destDir) {
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
    try {
        if (process.platform === 'win32') {
            execSync(`powershell -NoProfile -Command "Expand-Archive -Path '${zipFilePath}' -DestinationPath '${destDir}' -Force"`);
        } else {
            execSync(`python3 -c "import zipfile, sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])" "${zipFilePath}" "${destDir}"`);
        }
        return true;
    } catch (e) {
        console.error('[IG] Error extracting zip:', e.message);
        return false;
    }
}

function decodeHtmlEntities(str) {
    if (!str) return '';
    return str
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&#(\d+);/g, (_, dec) => {
            try { return String.fromCodePoint(parseInt(dec, 10)); } catch(e) { return ''; }
        })
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
            try { return String.fromCodePoint(parseInt(hex, 16)); } catch(e) { return ''; }
        });
}

function extractMetaTag(html, propertyName) {
    if (!html) return null;
    const m1 = html.match(new RegExp(`<meta[^>]*property=["']${propertyName}["'][^>]*content=["']([\\s\\S]*?)["']`, 'i'));
    if (m1 && m1[1]) return m1[1];
    const m2 = html.match(new RegExp(`<meta[^>]*content=["']([\\s\\S]*?)["'][^>]*property=["']${propertyName}["']`, 'i'));
    if (m2 && m2[1]) return m2[1];
    const m3 = html.match(new RegExp(`<meta[^>]*name=["']${propertyName}["'][^>]*content=["']([\\s\\S]*?)["']`, 'i'));
    if (m3 && m3[1]) return m3[1];
    return null;
}

function extractCaptionFromDesc(desc) {
    if (!desc) return null;
    const m = desc.match(/:\s*["“]([\s\S]*?)["”](?:\.|\s)*$/) || 
              desc.match(/:\s*["“]([\s\S]*)/);
    if (m && m[1]) {
        let cap = m[1].trim();
        cap = cap.replace(/["”](?:\.|\s)*$/, '').trim();
        return cap || null;
    }
    return null;
}

function extractAuthorFromMeta(desc, title) {
    if (desc) {
        const mUser = desc.match(/-\s*([a-zA-Z0-9._]+)\s+on\s+/) || 
                      desc.match(/(?:by|from)\s+([a-zA-Z0-9._]+)\s+on\s+/i);
        if (mUser) return mUser[1].trim();
    }
    if (title) {
        const mUser = title.match(/^([a-zA-Z0-9._]+)\s+on\s+Instagram/i);
        if (mUser) return mUser[1].trim();
    }
    return null;
}

function fetchInstagramHtml(igUrl) {
    let cleanUrl = igUrl.split('?')[0];
    if (!cleanUrl.endsWith('/')) cleanUrl += '/';
    const cmd = `curl -sL -A "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" --max-time 15 "${cleanUrl}"`;
    return execSync(cmd, { maxBuffer: 15 * 1024 * 1024 }).toString('utf8');
}

async function downloadMediaFile(mediaUrl, destPath) {
    const cmd = `curl -sL -A "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36" -e "https://www.instagram.com/" --max-time 60 "${mediaUrl}" -o "${destPath}"`;
    await execPromise(cmd);
    if (!fs.existsSync(destPath) || fs.statSync(destPath).size < 500) {
        throw new Error('Gagal mengunduh file media atau file korup');
    }
    return destPath;
}

function ensureJpg(imgPath) {
    try {
        const ext = path.extname(imgPath).toLowerCase();
        if (ext === '.jpg' || ext === '.jpeg') {
            return imgPath;
        }
        const converted = imgPath.replace(/\.[^.]+$/i, '') + '_c.jpg';
        execSync(`ffmpeg -i "${imgPath}" -vframes 1 -update 1 -q:v 2 "${converted}" -y`, { timeout: 10000 });
        if (fs.existsSync(converted) && fs.statSync(converted).size > 500) {
            try { fs.unlinkSync(imgPath); } catch(e){}
            return converted;
        }
    } catch(e) {}
    return imgPath;
}

function scrapeInstagram(igUrl) {
    const html = fetchInstagramHtml(igUrl);
    const $ = cheerio.load(html);

    const ogTitle = decodeHtmlEntities($('meta[property="og:title"]').attr('content') || $('meta[name="og:title"]').attr('content') || '');
    const ogDesc = decodeHtmlEntities($('meta[property="og:description"]').attr('content') || $('meta[name="og:description"]').attr('content') || '');
    const ogImage = decodeHtmlEntities($('meta[property="og:image"]').attr('content') || $('meta[name="og:image"]').attr('content') || '');
    const ogVideo = decodeHtmlEntities($('meta[property="og:video"]').attr('content') || $('meta[name="og:video"]').attr('content') || '');

    const metaAuthor = extractAuthorFromMeta(ogDesc, ogTitle);
    const metaCaption = extractCaptionFromDesc(ogDesc) || extractCaptionFromDesc(ogTitle);

    const mediaNodes = [];

    function searchObj(obj) {
        if (!obj || typeof obj !== 'object') return;
        if (obj.xig_polaris_media) {
            const m = obj.xig_polaris_media;
            if (m && m.if_not_gated_logged_out) {
                mediaNodes.push(m.if_not_gated_logged_out);
            } else if (m) {
                mediaNodes.push(m);
            }
        }
        if (obj.shortcode_media) mediaNodes.push(obj.shortcode_media);
        if (obj.xdt_shortcode_media) mediaNodes.push(obj.xdt_shortcode_media);

        if (Array.isArray(obj)) {
            for (const item of obj) searchObj(item);
        } else {
            for (const val of Object.values(obj)) searchObj(val);
        }
    }

    $('script[type="application/json"]').each((_, el) => {
        const text = $(el).text();
        if (text.includes('xig_polaris_media') || text.includes('shortcode_media') || text.includes('image_versions2') || text.includes('video_versions')) {
            try {
                const parsed = JSON.parse(text);
                searchObj(parsed);
            } catch(e) {}
        }
    });

    let primaryNode = mediaNodes.find(n => n && (n.carousel_media || n.video_versions || n.image_versions2 || n.edge_sidecar_to_children || n.display_url));
    if (!primaryNode && mediaNodes.length > 0) primaryNode = mediaNodes[0];

    let author = metaAuthor;
    let caption = metaCaption;

    if (primaryNode) {
        const u = primaryNode.user || primaryNode.owner;
        if (u && u.username) author = u.username;
        const cap = primaryNode.caption;
        if (typeof cap === 'string') caption = cap;
        else if (cap && cap.text) caption = cap.text;
        else if (primaryNode.edge_media_to_caption?.edges?.[0]?.node?.text) {
            caption = primaryNode.edge_media_to_caption.edges[0].node.text;
        }

        // 1. Carousel
        const carousel = primaryNode.carousel_media || primaryNode.edge_sidecar_to_children?.edges;
        if (carousel && carousel.length > 0) {
            const items = [];
            for (const c of carousel) {
                const node = c.node ? c.node : c;
                const isVideo = Boolean(node.video_versions?.length || node.video_url || node.is_video || node.media_type === 2);
                if (isVideo) {
                    const videoUrl = node.video_versions?.[0]?.url || node.video_url;
                    if (videoUrl) {
                        items.push({ type: 'video', url: videoUrl, width: node.original_width, height: node.original_height });
                        continue;
                    }
                }
                const imgCandidates = node.image_versions2?.candidates || [];
                const imgUrl = imgCandidates[0]?.url || node.display_url || node.display_uri;
                if (imgUrl) {
                    items.push({ type: 'image', url: imgUrl, width: node.original_width, height: node.original_height });
                }
            }
            if (items.length > 0) {
                return { type: 'carousel', items, author: author ? `@${author.replace(/^@/, '')}` : '@instagram', caption };
            }
        }

        // 2. Single Video
        const isVideo = Boolean(primaryNode.video_versions?.length || primaryNode.video_url || primaryNode.is_video || primaryNode.media_type === 2);
        if (isVideo) {
            const videoUrl = primaryNode.video_versions?.[0]?.url || primaryNode.video_url || ogVideo;
            if (videoUrl) {
                return { type: 'video', url: videoUrl, author: author ? `@${author.replace(/^@/, '')}` : '@instagram', caption, width: primaryNode.original_width, height: primaryNode.original_height };
            }
        }

        // 3. Single Photo
        const imgCandidates = primaryNode.image_versions2?.candidates || [];
        const imgUrl = imgCandidates[0]?.url || primaryNode.display_url || primaryNode.display_uri || ogImage;
        if (imgUrl) {
            return { type: 'photo', url: imgUrl, author: author ? `@${author.replace(/^@/, '')}` : '@instagram', caption, width: primaryNode.original_width, height: primaryNode.original_height };
        }
    }

    // Fallback using meta tags
    if (ogVideo) {
        return { type: 'video', url: ogVideo, author: author ? `@${author.replace(/^@/, '')}` : '@instagram', caption };
    }
    if (ogImage) {
        return { type: 'photo', url: ogImage, author: author ? `@${author.replace(/^@/, '')}` : '@instagram', caption };
    }

    throw new Error('Media Instagram tidak ditemukan');
}

async function fetchInstagramMeta(igUrl) {
    try {
        const cleanUrl = igUrl.split('?')[0];
        const res = await fetch(cleanUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.5'
            },
            signal: AbortSignal.timeout(6000)
        });
        if (!res.ok) return null;
        const html = await res.text();
        const rawDesc = extractMetaTag(html, 'og:description');
        const rawTitle = extractMetaTag(html, 'og:title');

        const desc = decodeHtmlEntities(rawDesc);
        const title = decodeHtmlEntities(rawTitle);

        const author = extractAuthorFromMeta(desc, title);
        const caption = extractCaptionFromDesc(desc) || extractCaptionFromDesc(title);

        return { author, caption };
    } catch(e) {
        return null;
    }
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
                console.warn('[IG-REMUX] Remux gagal, fallback ke transcode:', e.message?.slice(0, 100));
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

module.exports = {
    name: 'ig',
    aliases: ['instagram', 'igdl', 'reels'],
    description: 'Download Instagram Video, Reels & Photo',
    async execute({ sock, from, args, msg, usedPrefix, sender }) {
        if (args.length === 0) {
            const helpText = `*Instagram Downloader (.ig)*

*Penggunaan:*
• ${usedPrefix}ig <link>
• ${usedPrefix}ig <link> --downscale
• ${usedPrefix}ig <link> --smallsize

*Contoh:*
• ${usedPrefix}ig https://www.instagram.com/reel/Cxxxx/
• ${usedPrefix}ig https://www.instagram.com/p/Cxxxx/`;
            await sock.sendMessage(from, { text: helpText }, { quoted: msg });
            return;
        }

        const urlArg = args.find(a => a.includes('instagram.com') || a.includes('instagr.am'));
        if (!urlArg) {
            await sock.sendMessage(from, { 
                text: `❌ Link tidak valid. Masukkan link Instagram yang valid.` 
            }, { quoted: msg });
            return;
        }
        const url = urlArg;
        const hasDownscale = args.includes('--downscale');
        const hasSmallsize = args.includes('--smallsize');
        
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
                await this._doDownload(sock, msg, from, url, usedPrefix, { hasDownscale, hasSmallsize, queueId, customFps, force60Fps, sender });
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

    async _doDownload(sock, msg, from, url, usedPrefix, options = {}) {
        const { hasDownscale, hasSmallsize, queueId = '#IG', sender } = options;
        let progressMsg;

        try {
            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // 1. Initial animation mengikuti TikTok
            progressMsg = await sock.sendMessage(from, { 
                text: `[ID: ${queueId}] ⏳ *Memproses URL Instagram...*` 
            }, { quoted: msg });
            
            const timestamp = Date.now();
            const outputPath = path.join(TEMP_DIR, `ig_${timestamp}.mp4`);
            let downloadResult = null;

            // 1. Coba Scraper Instagram Langsung (Cepat, Akurat, Tanpa Ketergantungan API Pihak Ketiga)
            let scraped = null;
            try {
                scraped = scrapeInstagram(url);
            } catch (scrapeErr) {
                console.warn('[IG] Scrape langsung gagal:', scrapeErr.message);
            }

            if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');

            // KASUS A: CAROUSEL / SLIDESHOW
            if (scraped && scraped.type === 'carousel') {
                const items = scraped.items;
                await sock.sendMessage(from, { 
                    text: `[ID: ${queueId}] 📸 *Slideshow Terdeteksi*\nMengunduh ${items.length} media...`, 
                    edit: progressMsg.key 
                });

                const extractDir = path.join(TEMP_DIR, `ig_extract_${timestamp}`);
                if (!fs.existsSync(extractDir)) fs.mkdirSync(extractDir, { recursive: true });

                const mediaItems = [];
                for (let i = 0; i < items.length; i++) {
                    if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                    const it = items[i];
                    const ext = it.type === 'video' ? 'mp4' : 'jpg';
                    let filePath = path.join(extractDir, `media_${String(i).padStart(3, '0')}.${ext}`);
                    try {
                        await downloadMediaFile(it.url, filePath);
                        if (it.type === 'image') {
                            filePath = ensureJpg(filePath);
                        }
                        mediaItems.push({ type: it.type, path: filePath });
                    } catch(e) {
                        console.warn(`[IG] Gagal download item slide ${i}:`, e.message);
                    }
                }

                if (mediaItems.length === 0) {
                    try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch(e){}
                    throw new Error('Gagal mengunduh media dari slideshow Instagram.');
                }

                let totalBytes = 0;
                for (const item of mediaItems) {
                    try {
                        if (fs.existsSync(item.path)) totalBytes += fs.statSync(item.path).size;
                    } catch(e){}
                }
                const sizeText = formatSize(totalBytes);

                const authorHandle = scraped.author || '@instagram';
                let rawCaption = String(scraped.caption || '').trim();
                if (rawCaption.toLowerCase() === 'photos.zip' || rawCaption.toLowerCase() === 'photos' || /^https?:\/\/\S+$/i.test(rawCaption)) {
                    rawCaption = '';
                }

                const slideLines = [
                    '                *[ I N S T A G R A M ]*',
                    '',
                    `Author       : ${authorHandle}`,
                    `Type         : Slideshow`,
                    `Images       : ${mediaItems.length}/${mediaItems.length}`,
                    `Ukuran       : ${sizeText}`
                ];
                let slideText = slideLines.join('\n');
                if (rawCaption) {
                    slideText += `\n\n*[ Caption ]*\n${rawCaption}`;
                }
                slideText += '\n\n> _*XezBOT*_';

                await sock.sendMessage(from, { text: `[ID: ${queueId}] 🚀 *Mengirim media ke chat...*`, edit: progressMsg.key });
                await sock.sendMessage(from, { delete: progressMsg.key });

                await sock.sendMessage(from, { text: slideText }, { quoted: msg });

                for (let i = 0; i < mediaItems.length; i++) {
                    if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                    const item = mediaItems[i];
                    if (item.type === 'video') {
                        await sock.sendMessage(from, { video: { url: item.path } }, { quoted: msg });
                    } else {
                        await sock.sendMessage(from, { image: { url: item.path } }, { quoted: msg });
                    }
                    if (i < mediaItems.length - 1) {
                        await sleep(1500);
                    }
                }

                try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch(e){}
                await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
                return;
            }

            // KASUS B: SINGLE PHOTO
            if (scraped && scraped.type === 'photo') {
                await sock.sendMessage(from, { text: `[ID: ${queueId}] 📥 *Mengunduh foto...*`, edit: progressMsg.key });
                let photoTempPath = path.join(TEMP_DIR, `ig_${timestamp}.jpg`);
                await downloadMediaFile(scraped.url, photoTempPath);
                photoTempPath = ensureJpg(photoTempPath);

                const sizeText = formatSize(fs.statSync(photoTempPath).size);
                const authorHandle = scraped.author || '@instagram';
                let rawCaption = String(scraped.caption || '').trim();
                if (rawCaption.toLowerCase() === 'photos.zip' || rawCaption.toLowerCase() === 'photos' || /^https?:\/\/\S+$/i.test(rawCaption)) {
                    rawCaption = '';
                }

                const photoLines = [
                    '                *[ I N S T A G R A M ]*',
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

                await sock.sendMessage(from, { text: photoText }, { quoted: msg });
                await sock.sendMessage(from, { image: { url: photoTempPath } }, { quoted: msg });

                try { fs.unlinkSync(photoTempPath); } catch(e){}
                await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
                return;
            }

            // KASUS C: SINGLE VIDEO (dari Scraper atau yt-dlp)
            if (scraped && scraped.type === 'video') {
                try {
                    await sock.sendMessage(from, { text: `[ID: ${queueId}] 📥 *Mengunduh video Instagram...*`, edit: progressMsg.key });
                    await downloadMediaFile(scraped.url, outputPath);
                    if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 1000) {
                        downloadResult = { 
                            url: outputPath, 
                            directUrl: scraped.url, 
                            isLocal: true, 
                            author: scraped.author, 
                            caption: scraped.caption 
                        };
                    }
                } catch(dlErr) {
                    console.warn('[IG] Direct video download gagal, coba yt-dlp:', dlErr.message);
                }
            }

            // Fallback: yt-dlp (jika direct video gagal atau scraper gagal)
            if (!downloadResult) {
                try {
                    const cookiesPath = path.join(__dirname, '../../cookies_ig.txt');
                    const cookieModes = fs.existsSync(cookiesPath) ? ['', `--cookies "${cookiesPath}"`] : [''];

                    for (const cookiesFlag of cookieModes) {
                        if (global.cancelledUsers?.has(sender)) throw new Error('Dibatalkan');
                        try {
                            const cmd = `${execPrefix}./yt-dlp --print "%(uploader)s|||%(description)s" -f "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best" --no-playlist --merge-output-format mp4 ${cookiesFlag} -o "${outputPath}" "${url}"`;

                            if (!global.activeProcesses) global.activeProcesses = new Map();
                            const cp = exec(cmd, { timeout: 45000 });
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
                                downloadResult = { url: outputPath, isLocal: true, author: ytdlpAuthor, caption: ytdlpCaption };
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

            const rawDuration = videoInfoRaw.effectiveDuration || videoInfoRaw.duration || 0;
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

                if (!global.igReactSessions) global.igReactSessions = new Map();
                global.igReactSessions.set(progressMsg.key.id, {
                    from, originalMsgKey: msg.key, progressMsgKey: progressMsg.key, infoMsgKey: infoMsg.key,
                    outputPath, originalVideoSize, downloadResult, options, queueId, sender
                });

                setTimeout(() => {
                    if (global.igReactSessions?.has(progressMsg.key.id)) {
                        global.igReactSessions.delete(progressMsg.key.id);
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

            await this.processIGEncode({ sock, msg, from, progressMsgKey: progressMsg.key, infoMsgKey: infoMsg.key, outputPath, originalVideoSize, downloadResult, options, queueId, sender, videoInfoRaw, url, igMeta: { author: scraped?.author || downloadResult?.author, caption: scraped?.caption || downloadResult?.caption } });

        } catch (err) {
            console.error('IG error:', err.message);
            await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            if (progressMsg) {
                if (global.cancelledUsers?.has(sender)) {
                    await sock.sendMessage(from, { text: '❌ *Proses Dibatalkan oleh Pengguna*', edit: progressMsg.key });
                } else {
                    await sock.sendMessage(from, { 
                        text: `❌ *Gagal mengunduh dari Instagram*\n_${err.message || 'Media tidak ditemukan atau link tidak valid.'}_`, 
                        edit: progressMsg.key 
                    });
                }
            }
        }
    },

    async processIGEncode({ sock, msg, from, progressMsgKey, infoMsgKey, outputPath, originalVideoSize, downloadResult, options, queueId, sender, videoInfoRaw, url, igMeta }) {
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
                    console.warn('[IG-OFFLOAD] Instabox offload gagal, fallback ke ffmpeg lokal:', offloadErr.message);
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

            // Author formatting (prioritas igMeta asli)
            let authorHandle = '@instagram';
            if (igMeta && igMeta.author) {
                authorHandle = `@${igMeta.author.replace(/^@/, '')}`;
            } else {
                const urlUserMatch = url?.match(/instagram\.com\/([^/?#]+)\/(?:p|reel|reels|tv)\//i);
                if (urlUserMatch && !['p', 'reel', 'reels', 'tv', 'stories', 'share'].includes(urlUserMatch[1].toLowerCase())) {
                    authorHandle = `@${urlUserMatch[1].replace(/^@/, '')}`;
                } else if (downloadResult?.author && !downloadResult.author.toLowerCase().includes('instagram user') && !downloadResult.author.startsWith('http')) {
                    authorHandle = `@${downloadResult.author.replace(/^@/, '')}`;
                }
            }

            // Clean Caption
            let rawCaption = String(igMeta?.caption || downloadResult?.caption || downloadResult?.title || '').trim();
            if (
                rawCaption.toLowerCase() === 'photos.zip' ||
                rawCaption.toLowerCase() === 'photos' ||
                /^https?:\/\/\S+$/i.test(rawCaption)
            ) {
                rawCaption = '';
            }

            // Layout teks rapih persis format TikTok
            const metaLines = [
                '                *[ I N S T A G R A M ]*',
                '',
                `Author       : ${authorHandle}`,
                ...(durationLine ? [durationLine] : []),
                resLine,
                fpsLine,
                sizeLine
            ];

            let descText = metaLines.join('\n');
            if (rawCaption) {
                descText += `\n\n*[ Caption ]*\n${rawCaption}`;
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
                    fileName: `IG_${Date.now()}.mp4`,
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
            console.error('IG Encode error:', err.message);
            await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            if (global.cancelledUsers?.has(sender) || err.message === 'Dibatalkan') {
                await sock.sendMessage(from, { text: '❌ *Proses Dibatalkan oleh Pengguna*', edit: progressMsgKey });
            } else {
                await sock.sendMessage(from, { 
                    text: `❌ *Gagal memproses video IG*\n_${err.message || 'Terjadi kesalahan.'}_`, 
                    edit: progressMsgKey 
                });
            }
        }
    },

    async handleReaction({ sock, reactionMsg }) {
        const reactedMsgId = reactionMsg.key.id;
        const emoji = reactionMsg.text;

        const session = global.igReactSessions?.get(reactedMsgId);
        if (!session) return false;

        global.igReactSessions.delete(reactedMsgId);

        if (emoji === '👎') {
            try { if (fs.existsSync(session.outputPath)) fs.unlinkSync(session.outputPath); } catch (e) {}
            await sock.sendMessage(session.from, { react: { text: "❌", key: session.originalMsgKey } });
            await sock.sendMessage(session.from, { text: `[ID: ${session.queueId}] ❌ *Dibatalkan oleh user.*`, edit: session.progressMsgKey });
            return true;
        }

        if (emoji === '👍') {
            await runWithLimit('download', session.sender, async () => {
                await this.processIGEncode({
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
                    sender: session.sender
                });
            });
            return true;
        }

        return false;
    }
};

