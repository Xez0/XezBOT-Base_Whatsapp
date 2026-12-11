'use strict';

const { runScraperCli, cleanupDir, runWithReact } = require('../../lib/scraperRunner');

module.exports = {
    name: 'mediafire',
    aliases: ['mfdl'],
    description: 'Ambil info dan direct download link MediaFire',
    category: 'downloader',
    async execute({ sock, from, msg, args = [], usedPrefix = '.' }) {
        const url = (args[0] || '').trim();
        if (!url || !/mediafire\.com/i.test(url)) {
            return sock.sendMessage(from, {
                text: `*MediaFire Downloader*\nGunakan: \`${usedPrefix}mediafire <url mediafire>\``
            }, { quoted: msg });
        }

        await runWithReact(sock, from, msg, async ({ reply }) => {
            const res = await runScraperCli('scrape-mediafiredl.js', [url, '--no-download'], 60000);
            try {
                const list = Array.isArray(res.data) ? res.data : [res.data];
                const item = list[0];
                if (!item || item.error) {
                    throw new Error(item?.error || 'Gagal mengambil info MediaFire');
                }
                const dl = item.downloadUrl || item.directUrl || item.url;
                const lines = [
                    `*[ M E D I A F I R E ]*`,
                    `• *Nama:* ${item.filename || item.name || '-'}`,
                    `• *Ukuran:* ${item.sizeText || item.size || '-'}`,
                    `• *Direct Link:* ${dl || '-'}`
                ];
                await reply(lines.join('\n'));
            } finally {
                cleanupDir(res.workDir);
            }
        });
    }
};

