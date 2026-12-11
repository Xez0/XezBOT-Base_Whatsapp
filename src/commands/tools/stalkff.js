'use strict';

const { scrapeFFStalk } = require('../../lib/scrapers/scrape-ffstalk');
const { runWithReact } = require('../../lib/scraperRunner');

module.exports = {
    name: 'stalkff',
    aliases: ['ffstalk'],
    description: 'Stalk akun Free Fire berdasarkan UID',
    category: 'tools',
    async execute({ sock, from, msg, args = [], usedPrefix = '.' }) {
        const uid = (args[0] || '').trim();
        if (!uid) {
            return sock.sendMessage(from, {
                text: `*Stalk Free Fire*\nGunakan: \`${usedPrefix}stalkff <uid>\`\nContoh: \`${usedPrefix}stalkff 123456789\``
            }, { quoted: msg });
        }

        await runWithReact(sock, from, msg, async ({ reply }) => {
            const res = await scrapeFFStalk(uid);
            if (!res || res.status === 'error') {
                throw new Error(res?.error?.message || res?.message || 'Akun Free Fire tidak ditemukan');
            }
            const acc = res.data?.account_info || res.account || res.basicInfo || res.data?.account || res.data || res;
            const guild = res.data?.guild_info || res.data?.clan_info || res.guild || res.clanBasicInfo || res.data?.guild || {};
            const lines = [
                `*[ F R E E  F I R E  S T A L K ]*`,
                `• *Nickname:* ${acc.nickname || acc.name || '-'}`,
                `• *UID:* ${acc.uid || acc.accountId || uid}`,
                `• *Level:* ${acc.level ?? '-'}`,
                `• *Region:* ${acc.region || '-'}`,
                `• *Likes:* ${acc.likes ?? acc.liked ?? '-'}`,
                ...(acc.signature ? [`• *Bio:* ${acc.signature}`] : []),
                ...(guild.name || guild.clanName ? [`• *Guild:* ${guild.name || guild.clanName}`] : [])
            ];
            await reply(lines.join('\n'));
        });
    }
};

