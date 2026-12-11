'use strict';

const fs = require('fs');
const { enhance: enhanceImage } = require('../../lib/scrapers/scrape-remini');
const { enhance: enhanceVideo } = require('../../lib/scrapers/scrape-remini-video-hd');
const { extractMediaToTemp, runWithReact } = require('../../lib/scraperRunner');

module.exports = {
    name: 'remini',
    aliases: ['reminivid', 'hdvid'],
    description: 'Tingkatkan kualitas foto atau video (Remini / Remini Video HD)',
    category: 'tools',
    async execute({ sock, from, msg, args = [], usedPrefix = '.' }) {
        const argUrl = (args[0] || '').trim();
        const isUrl = /^https?:\/\//i.test(argUrl);

        await runWithReact(sock, from, msg, async ({ reply }) => {
            let media = null;
            try {
                if (!isUrl) {
                    media = await extractMediaToTemp(sock, from, msg, ['image', 'video', 'document']);
                }
                if (!media && !isUrl) {
                    return reply(`*Remini AI*\nReply/kirim foto atau video dengan \`${usedPrefix}remini\`, atau \`${usedPrefix}remini <url>\`.`);
                }

                const input = isUrl ? argUrl : media.filePath;
                const isVideo = isUrl
                    ? /\.(mp4|mov|mkv|webm)(\?|$)/i.test(argUrl)
                    : media.dlType === 'video' || (media.mimetype || '').startsWith('video/');

                const res = isVideo ? await enhanceVideo(input) : await enhanceImage(input);
                if (!res || !res.status) {
                    throw new Error(res?.error || res?.message || 'Remini gagal memproses media');
                }

                const outPath = res.enhanced_image || res.enhanced_video || res.output_path || res.outputPath || res.file;
                const outUrl = res.output_url || res.url;

                if (outPath && fs.existsSync(outPath)) {
                    const buf = fs.readFileSync(outPath);
                    if (isVideo) {
                        await sock.sendMessage(from, { video: buf, caption: '✅ *Remini Video HD*' }, { quoted: msg });
                    } else {
                        await sock.sendMessage(from, { image: buf, caption: '✅ *Remini HD*' }, { quoted: msg });
                    }
                    try { fs.unlinkSync(outPath); } catch {}
                } else if (outUrl) {
                    if (isVideo) {
                        await sock.sendMessage(from, { video: { url: outUrl }, caption: '✅ *Remini Video HD*' }, { quoted: msg });
                    } else {
                        await sock.sendMessage(from, { image: { url: outUrl }, caption: '✅ *Remini HD*' }, { quoted: msg });
                    }
                } else {
                    await reply(`✅ *Remini Selesai:*\n${JSON.stringify(res, null, 2).slice(0, 1000)}`);
                }
            } finally {
                if (media) media.cleanup();
            }
        });
    }
};

