'use strict';

const { convertViaApi, extractVideoId } = require('../../lib/scrapers/scrape-y2mate');
const { runWithReact } = require('../../lib/scraperRunner');

module.exports = {
    name: 'ytconv',
    aliases: ['convyt', 'y2mate'],
    description: 'Converter YouTube MP3/MP4 via y2mate.gs',
    category: 'downloader',
    async execute({ sock, from, msg, args = [], usedPrefix = '.' }) {
        const url = (args.find(a => /youtu/i.test(a)) || args[0] || '').trim();
        const fmtArg = (args.find(a => /^(mp3|mp4)$/i.test(a)) || 'mp3').toLowerCase();
        const videoId = extractVideoId(url);

        if (!url || !videoId) {
            return sock.sendMessage(from, {
                text: `*Converter YT MP3/MP4*\nGunakan: \`${usedPrefix}ytconv <url youtube> [mp3|mp4]\``
            }, { quoted: msg });
        }

        await runWithReact(sock, from, msg, async ({ reply }) => {
            const res = await convertViaApi(videoId, fmtArg);
            const dlUrl = res?.downloadUrl || res?.url || res?.dlink || res?.link || res?.download_url;
            const title = res?.title || videoId;
            if (!res || res.status === 'error' || !dlUrl) {
                throw new Error(res?.message || res?.error || 'Konversi YouTube gagal (upstream error)');
            }

            if (dlUrl && /^https?:\/\//i.test(dlUrl)) {
                if (fmtArg === 'mp3') {
                    await sock.sendMessage(from, {
                        audio: { url: dlUrl },
                        mimetype: 'audio/mpeg',
                        fileName: `${title.replace(/[^a-zA-Z0-9._-]/g, '_')}.mp3`
                    }, { quoted: msg }).catch(() => {});
                } else {
                    await sock.sendMessage(from, {
                        video: { url: dlUrl },
                        caption: `✅ *YT Converter (${fmtArg.toUpperCase()})*\n• *Judul:* ${title}`
                    }, { quoted: msg }).catch(() => {});
                }
            }

            await reply(
                `*[ Y T  C O N V E R T E R ]*\n` +
                `• *Video ID:* ${videoId}\n` +
                `• *Format:* ${fmtArg.toUpperCase()}\n` +
                `• *Judul:* ${title}\n` +
                `• *Link:* ${dlUrl || JSON.stringify(res).slice(0, 600)}`
            );
        });
    }
};

