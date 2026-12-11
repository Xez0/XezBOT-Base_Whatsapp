'use strict';

const { runScraperCli, cleanupDir, runWithReact } = require('../../lib/scraperRunner');

module.exports = {
    name: 'aio',
    aliases: ['aiodl'],
    description: 'All In One Downloader (TikTok, IG, FB, YT, Pinterest, Threads, Dailymotion)',
    category: 'downloader',
    async execute({ sock, from, msg, args = [], usedPrefix = '.' }) {
        const url = (args[0] || '').trim();
        if (!url || !/^https?:\/\//i.test(url)) {
            return sock.sendMessage(from, {
                text: `*AIO Downloader*\nGunakan: \`${usedPrefix}aio <url>\``
            }, { quoted: msg });
        }

        await runWithReact(sock, from, msg, async ({ reply }) => {
            const res = await runScraperCli('scrape-aio3.mjs', [url], 90000);
            try {
                const payload = res.data;
                if (!payload || !payload.success) {
                    throw new Error(payload?.error?.message || 'Gagal mengambil data dari AIO');
                }
                const d = payload.data || {};
                const medias = Array.isArray(d.medias) ? d.medias : (Array.isArray(d.links) ? d.links : []);
                const lines = [
                    `*[ A I O  D O W N L O A D E R ]*`,
                    `• *Platform:* ${payload.platform || '-'}`,
                    ...(d.title ? [`• *Judul:* ${d.title}`] : []),
                    ...(d.author ? [`• *Author:* ${d.author}`] : []),
                    ''
                ];
                if (medias.length) {
                    lines.push('*Link Unduhan:*');
                    medias.slice(0, 6).forEach((m, i) => {
                        const q = m.quality || m.resolution || m.type || m.ext || `Item ${i + 1}`;
                        const u = m.url || m.link || m.src;
                        if (u) lines.push(`${i + 1}. *${q}:* ${u}`);
                    });
                } else {
                    lines.push(JSON.stringify(d, null, 2).slice(0, 1500));
                }
                await reply(lines.join('\n'));
            } finally {
                cleanupDir(res.workDir);
            }
        });
    }
};

