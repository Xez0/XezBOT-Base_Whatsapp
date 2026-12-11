'use strict';

const fs = require('fs');
const { runScraperCli, cleanupDir, extractMediaToTemp, runWithReact } = require('../../lib/scraperRunner');

module.exports = {
    name: 'unblur',
    aliases: ['unblurai'],
    description: 'Memperjelas gambar buram dengan UnblurImage AI (2K/4K/8K)',
    category: 'tools',
    async execute({ sock, from, msg, args = [], usedPrefix = '.' }) {
        const resArg = (args.find(a => /^(2K|4K|8K)$/i.test(a)) || '2K').toUpperCase();

        await runWithReact(sock, from, msg, async ({ reply }) => {
            const media = await extractMediaToTemp(sock, from, msg, ['image', 'document']);
            if (!media) {
                return reply(`*Unblur AI*\nReply/kirim foto dengan \`${usedPrefix}unblur [2K|4K|8K]\`.`);
            }
            let cliRes = null;
            try {
                cliRes = await runScraperCli('scrape-unblurimg.js', [media.filePath, resArg, '--out', '.'], 120000);
                const out = cliRes.data;
                const hasil = out?.Hasil || {};
                if (!hasil.success || !hasil.file_lokal || !fs.existsSync(hasil.file_lokal)) {
                    throw new Error(hasil.got_error || out?.Status?.message || 'Unblur AI gagal memproses gambar');
                }
                const buf = fs.readFileSync(hasil.file_lokal);
                await sock.sendMessage(from, {
                    image: buf,
                    caption: `✅ *Unblur AI (${resArg})*\n⏱️ *Waktu:* ${out['Processing Time'] || '-'}`
                }, { quoted: msg });
            } finally {
                media.cleanup();
                if (cliRes) cleanupDir(cliRes.workDir);
            }
        });
    }
};

