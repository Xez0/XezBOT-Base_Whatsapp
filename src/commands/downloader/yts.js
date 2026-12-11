const axios = require('axios');
const { sendList } = require('../../lib/interactive');

// Helper untuk mengambil resolusi video asli dari YouTube dengan aman
async function getYouTubeResolutions(url) {
    try {
        const parsedUrl = new URL(url);
        if (!['youtube.com', 'www.youtube.com', 'youtu.be', 'm.youtube.com', 'www.youtu.be'].includes(parsedUrl.hostname)) {
            throw new Error("Invalid hostname");
        }
    } catch (e) {
        // Jika format URL tidak valid, kembalikan resolusi default tanpa menjalanan process
        return ['144', '240', '360', '480', '720', '1080'];
    }

    // 1. Try yt-dlp first (Very accurate if installed on VPS)
    try {
        const { exec } = require('child_process');
        const util = require('util');
        const execPromise = util.promisify(exec);
        const { stdout } = await execPromise(`./yt-dlp -j "${url}"`);
        const data = JSON.parse(stdout);
        if (data.formats) {
            const formats = data.formats.filter(f => f.vcodec !== 'none' && f.height).map(f => f.height);
            const uniqueFormats = [...new Set(formats)];
            const finalQualities = uniqueFormats.map(Number).filter(n => !isNaN(n));
            if (finalQualities.length > 0) {
                return finalQualities.sort((a, b) => a - b).map(String);
            }
        }
    } catch (e) {
        // Fallback to next method
    }

    // 2. Try Axios with Mobile UA
    try {
        const response = await axios.get(url, {
            headers: { 
                'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1'
            },
            timeout: 3000
        });
        const match = response.data.match(/ytInitialPlayerResponse\s*=\s*({.+?});/);
        if (match) {
            const data = JSON.parse(match[1]);
            const formats = [...(data.streamingData?.formats || []), ...(data.streamingData?.adaptiveFormats || [])]
                .filter(f => f.qualityLabel)
                .map(f => f.qualityLabel);
            const uniqueFormats = [...new Set(formats)];
            const cleaned = uniqueFormats.map(q => q.replace(/p\d*$/, ''));
            const finalQualities = [...new Set(cleaned)].map(Number).filter(n => !isNaN(n));
            if (finalQualities.length > 0) {
                return finalQualities.sort((a, b) => a - b).map(String);
            }
        }
    } catch (e) {
        // API Blocked / Rate Limited
    }
    
    // 3. Ultimate Fallback (Semua resolusi standar)
    return ['144', '240', '360', '480', '720', '1080'];
}

module.exports = {
    name: 'yts',
    description: 'Cari video YouTube dan pilih metode download',
    async execute({ sock, from, args, msg, usedPrefix, pushName }) {
        if (args.length === 0) {
            await sock.sendMessage(from, { 
                text: `❌ Format salah!\nContoh: *${usedPrefix}yts lagu terbaru*` 
            }, { quoted: msg });
            return;
        }

        const query = args.join(' ');

        try {
            await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } });

            // Search YouTube via API
            let results = [];
            try {
                const response = await axios.get(`https://weeb-api.vercel.app/ytsearch?query=${encodeURIComponent(query)}`, { timeout: 15000 });
                if (response.data && Array.isArray(response.data)) {
                    results = response.data.slice(0, 10);
                } else if (response.data?.result && Array.isArray(response.data.result)) {
                    results = response.data.result.slice(0, 10);
                } else if (response.data?.data && Array.isArray(response.data.data)) {
                    results = response.data.data.slice(0, 10);
                }
            } catch (e) {
                console.log('YTS API failed:', e.message);
            }

            if (results.length === 0) {
                await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
                await sock.sendMessage(from, { 
                    text: `❌ Tidak ada hasil untuk: *${query}*` 
                }, { quoted: msg });
                return;
            }

            let bodyText = `> ​​🔍 *Y O U T U B E   S E A R C H*\n> \u200B\u200Bㅤ\n> \u200B\u200BMenampilkan hasil untuk: *${query}*\n> \u200B\u200Bㅤ\n`;
            
            // Fetch formats concurrently for speed
            const formatPromises = results.map(async (v) => {
                const url = v.url || v.link || (v.videoId ? `https://youtu.be/${v.videoId}` : '');
                v.availableFormats = await getYouTubeResolutions(url);
            });
            await Promise.all(formatPromises);

            results.forEach((v, i) => {
                const title = v.title || 'Unknown';
                const duration = v.timestamp || (v.duration ? v.duration.timestamp : 'Unknown');
                const views = v.views ? v.views.toLocaleString('id-ID') : 'Unknown';
                const channel = (v.author && v.author.name) ? v.author.name : 'Unknown';
                const url = v.url || v.link || (v.videoId ? `https://youtu.be/${v.videoId}` : '');
                
                bodyText += `> ​​*${i+1}. ${title}*\n`;
                bodyText += `> ​​👤 Channel: ${channel}\n`;
                bodyText += `> ​​⏱️ Durasi: ${duration}\n`;
                bodyText += `> ​​👀 Views: ${views}\n`;
                bodyText += `> ​​🔗 Link: ${url}\n`;
                bodyText += `> ​​ㅤ\n`;
            });
            
            bodyText += `> ​​Silakan klik tombol *Select Type* di bawah ini dan pilih opsi download sesuai dengan ukuran video yang diinginkan (dari yang terkecil hingga terbesar) atau Audio MP3.\n> \u200B\u200Bㅤ\n> \u200B\u200B_*XezBOT*_`;

            const sections = results.map((video, index) => {
                const title = video.title || 'Unknown';
                const url = video.url || video.link || (video.videoId ? `https://youtu.be/${video.videoId}` : '');
                
                // Section title limit is 24 chars
                let sectionTitle = `${index + 1}. ${title}`;
                if (sectionTitle.length > 24) {
                    sectionTitle = sectionTitle.substring(0, 21) + '...';
                }

                const availableFormats = video.availableFormats || ['360', '720'];
                const rows = [];
                
                availableFormats.forEach(fmt => {
                    let desc = 'Resolusi Video';
                    if (fmt === '144' || fmt === '240' || fmt === '360' || fmt === '480') desc = 'Ukuran Standard (SD)';
                    else if (fmt === '720') desc = 'Kualitas Tinggi (HD)';
                    else if (fmt === '1080') desc = 'Sangat Tajam (FHD)';
                    else if (parseInt(fmt) > 1080) desc = 'Kualitas Ultra HD';
                    
                    rows.push({
                        title: `🎥 ${fmt}p`,
                        description: desc,
                        id: `${usedPrefix}ytmp4 ${url} ${fmt}`
                    });
                });

                rows.push({
                    title: `🎵 Audio MP3`,
                    description: `Format Suara Saja`,
                    id: `${usedPrefix}ytmp3 ${url}`
                });

                return {
                    title: sectionTitle,
                    rows: rows
                };
            });

            await sendList(sock, from, {
                body: bodyText,
                footer: 'XezBOT • YouTube Downloader',
                buttonText: 'Select Type',
                sections: sections,
                quoted: msg
            });

            await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
        } catch (err) {
            console.error('YouTube Search error:', err);
            await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            await sock.sendMessage(from, { 
                text: '❌ Gagal mencari video YouTube. Coba lagi nanti.' 
            }, { quoted: msg });
        }
    }
};

