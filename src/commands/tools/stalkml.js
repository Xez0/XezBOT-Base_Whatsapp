'use strict';

const axios = require('axios');
const { scrapeStalkML } = require('../../lib/scrapers/scrape-stalkml');
const { runWithReact } = require('../../lib/scraperRunner');
const {
    resolveZoneDeep,
    estimateAccountEra,
    auditAccountSecurity,
    calculateWinRateAdvanced,
    projectRankReset,
    getHeroDraftStrategy
} = require('../../lib/mlbbPro');

function countryFlag(code) {
    const c = String(code || '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(c)) return '';
    return String.fromCodePoint(...[...c].map(ch => 127397 + ch.charCodeAt(0)));
}

async function fetchSmileOneMeta(userId, zoneId) {
    if (!userId || !zoneId) return null;
    try {
        const res = await axios.post(
            'https://www.smile.one/merchant/mobilelegends/checkrole',
            new URLSearchParams({
                user_id: String(userId),
                zone_id: String(zoneId),
                pid: '26',
                checkrole: '1'
            }).toString(),
            {
                timeout: 8000,
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
                    'Origin': 'https://www.smile.one',
                    'Referer': 'https://www.smile.one/'
                }
            }
        );
        if (res.data?.code !== 200) return null;
        return {
            username: res.data.username ? String(res.data.username).replace(/^\0+/, '').trim() : null,
            pricingZone: res.data.zone ?? 0,
            currencyMultiplier: res.data.change_price ?? 1.0,
            use: res.data.use ?? '-',
            type: res.data.type ?? '-'
        };
    } catch {
        return null;
    }
}

async function fetchMobapayDetails(userId, zoneId) {
    if (!userId || !zoneId) return null;
    try {
        const res = await axios.get('https://api.mobapay.com/api/app_shop', {
            params: {
                app_id: '100000',
                country: 'ID',
                language: 'en',
                user_id: String(userId),
                server_id: String(zoneId)
            },
            timeout: 8000,
            headers: { 'User-Agent': 'Mozilla/5.0' }
        });
        const data = res.data?.data;
        if (!data || data.user_info?.code !== 0) return null;

        const shelves = Array.isArray(data.shop_info?.shelf_location) ? data.shop_info.shelf_location : [];
        const doubleShelf = shelves.find(s => /first\s*recharge|double/i.test(s?.title || '')) || shelves[0];
        const firstRecharge = (doubleShelf?.goods || []).map(g => ({
            title: g.title,
            available: !g.goods_limit?.reached_limit
        }));

        const goodList = Array.isArray(data.shop_info?.good_list) ? data.shop_info.good_list : [];
        const bundles = ['Weekly Diamond Pass', 'Weekly Elite Bundle', 'Monthly Epic Bundle']
            .map(name => {
                const found = goodList.find(g => String(g.title || '').toLowerCase() === name.toLowerCase());
                if (!found) return null;
                return {
                    title: found.title,
                    available: !found.goods_limit?.reached_limit
                };
            })
            .filter(Boolean);

        return {
            userName: data.user_info?.user_name || null,
            firstRecharge,
            bundles
        };
    } catch {
        return null;
    }
}

module.exports = {
    name: 'stalkml',
    aliases: ['mlstalk'],
    description: 'Stalk akun Mobile Legends lengkap langsung dengan User ID & Zone ID',
    category: 'tools',
    async execute({ sock, from, msg, args = [], usedPrefix = '.' }) {
        const sub = String(args[0] || '').toLowerCase();
        const input = args.join(' ').trim();

        if (!input) {
            return sock.sendMessage(from, {
                text:
                    `*MLBB Stalker Pro (${usedPrefix}stalkml)*\n\n` +
                    `Gunakan: \`${usedPrefix}stalkml <user_id> <zone_id>\`\n` +
                    `Contoh: \`${usedPrefix}stalkml 842096319 12344\``
            }, { quoted: msg });
        }

        await runWithReact(sock, from, msg, async ({ reply }) => {
            if (sub === 'wr' || sub === 'winrate') {
                const wr = calculateWinRateAdvanced(args[1], args[2], args[3], args[4] || 5);
                const lines = [
                    `*[ M L B B  W I N  R A T E  P L A N N E R ]*`,
                    `• *Match Saat Ini:* ${wr.totalMatches} (${wr.currentWins}W - ${wr.currentLosses}L)`,
                    `• *WR Sekarang:* ${wr.currentWinRate} → *Target:* ${wr.targetWinRate}`,
                    `• *Winstreak 100% Dibutuhkan:* ${wr.consecutiveWinsRequired} win beruntun (total ${wr.newTotalMatchesIfAchieved} match)`
                ];
                if (wr.maxLossesBeforeDropping > 0) {
                    lines.push(`• *Toleransi Lose:* ${wr.maxLossesBeforeDropping} lose sebelum turun di bawah ${wr.targetWinRate}`);
                }
                if (wr.realisticGrindScenarios?.length) {
                    lines.push('', `📊 *Simulasi Pace Realistis:*`);
                    for (const s of wr.realisticGrindScenarios) {
                        lines.push(`• *${s.grindPaceWinRate}:* ${s.totalGamesNeeded} game (${s.winRecord}) • ${s.daysAtCurrentPace}`);
                    }
                }
                await reply(lines.join('\n'));
                return;
            }

            if (sub === 'reset' || sub === 'rank') {
                const rankQuery = args.slice(1).join(' ') || 'Mythical Glory';
                const r = projectRankReset(rankQuery);
                await reply(
                    `*[ M L B B  S E A S O N  R E S E T ]*\n` +
                    `• *Rank Saat Ini:* ${r.currentTier}\n` +
                    `• *Turun ke:* ${r.projectedResetTier}\n` +
                    `• *Hadiah Season:* ${r.seasonBP.toLocaleString('id-ID')} BP & ${r.seasonTickets.toLocaleString('id-ID')} Tickets`
                );
                return;
            }

            if (sub === 'counter' || sub === 'hero') {
                const heroQuery = args.slice(1).join(' ');
                if (!heroQuery) throw new Error(`Masukkan nama hero. Contoh: \`${usedPrefix}stalkml counter fanny\``);
                const h = getHeroDraftStrategy(heroQuery);
                if (h.success) {
                    await reply(
                        `*[ M L B B  H E R O  C O U N T E R ]*\n` +
                        `• *Hero:* ${h.hero} (${h.role} • ${h.lane})\n` +
                        `• *Tier Meta:* ${h.metaTier}\n` +
                        `• *Hard Counter:* ${h.hardCounters.join(', ')}\n` +
                        `• *Item Counter:* ${h.mandatoryItemCounters.join(', ')}\n` +
                        `• *Taktik:* ${h.counterPlayTactics}`
                    );
                } else {
                    await reply(
                        `*[ M L B B  H E R O  C O U N T E R ]*\n` +
                        `Hero *${h.hero}* belum ada di database spesifik.\n\n` +
                        `*Aturan Umum:*\n` +
                        h.universalCounterRules.map(u => `• ${u}`).join('\n')
                    );
                }
                return;
            }

            if (sub === 'zone' || sub === 'server') {
                const zId = args[1];
                if (!zId) throw new Error(`Masukkan Zone ID. Contoh: \`${usedPrefix}stalkml zone 12344\``);
                const z = resolveZoneDeep(zId);
                await reply(
                    `*[ M L B B  S E R V E R  H U B ]*\n` +
                    `• *Zone ID:* \`${z.zoneId}\`\n` +
                    `• *Region:* ${z.region}\n` +
                    `• *Primary Hub:* ${z.hub}\n` +
                    `• *Cluster Node:* ${z.clusterNode}\n` +
                    `• *Generasi Server:* ${z.generation}\n` +
                    `• *Estimasi Ping:* ${z.expectedPingMs}`
                );
                return;
            }

            const res = await scrapeStalkML(input);
            if (!res || res.status === 'error' || res.status === 'failed') {
                throw new Error(res?.error?.message || res?.message || 'Akun ML tidak ditemukan');
            }

            const d = res.account || res.data || res;
            const userId = d.id || d.user_id || d.userId || '-';
            const zoneId = d.zone || d.zone_id || d.zoneId || d.server || '-';
            const [moba, smile] = await Promise.all([
                fetchMobapayDetails(userId, zoneId),
                fetchSmileOneMeta(userId, zoneId)
            ]);

            const nickname = d.nickname || d.username || moba?.userName || smile?.username || '-';
            const cName = d.country || d.country_name || '-';
            const cCode = d.country_code || '-';
            const flag = countryFlag(cCode);

            const serverMeta = resolveZoneDeep(zoneId);
            const eraMeta = estimateAccountEra(userId, zoneId);
            const auditMeta = auditAccountSecurity(userId, zoneId, serverMeta);

            const lines = [
                `*[ M L B B  S T A L K E R  P R O ]*`,
                ``,
                `👤 *Profil Akun:*`,
                `• *Nickname:* ${nickname}`,
                `• *Panjang Nick / Simbol:* ${nickname.length} karakter (${/[^\w\s]/u.test(nickname) ? 'Ada simbol khusus' : 'Normal'})`,
                `• *User ID:* \`${userId}\``,
                `• *Zone / Server:* \`${zoneId}\``,
                `• *Region / Negara:* ${flag ? `${flag} ` : ''}${cName} (${cCode})`,
                `• *Status:* ${d.verified ? 'Terverifikasi ✅' : 'Ditemukan'}`,
                ``,
                `🕰️ *Estimasi Era & Riwayat Akun:*`,
                `• *Tahun Registrasi:* ${eraMeta.year} (~${eraMeta.ageYears} tahun)`,
                `• *Era Season:* ${eraMeta.era}`,
                `• *Tier Veteran:* ${eraMeta.veteranTier}`,
                `• *Profil Spender:* ${eraMeta.whalingTier}`,
                ``,
                `🌐 *Analisis Server Hub:*`,
                `• *Region Cluster:* ${serverMeta.region}`,
                `• *Primary Hub:* ${serverMeta.hub}`,
                `• *Cakupan Negara:* ${serverMeta.countries.join(', ')}`,
                `• *Cluster Node:* ${serverMeta.clusterNode}`,
                `• *Generasi Server:* ${serverMeta.generation}`,
                `• *Estimasi Ping:* ${serverMeta.expectedPingMs}`
            ];

            if (smile) {
                lines.push(
                    ``,
                    `💳 *Gateway Meta (Smile.One):*`,
                    `• *Pricing Zone:* ${smile.pricingZone}`,
                    `• *Rate Multiplier:* ${smile.currencyMultiplier}x`,
                    `• *Account Type:* ${smile.type} (${smile.use})`
                );
            }

            lines.push(
                ``,
                `🛡️ *Audit Keamanan JB:*`,
                `• *Skor Keamanan:* ${auditMeta.score}/100 (${auditMeta.riskLevel})`,
                `• *Peringatan:* ${auditMeta.warnings.join(' | ')}`,
                `• *Rekomendasi:*`,
                ...auditMeta.recommendations.map(r => `  - ${r}`)
            );

            if (moba?.firstRecharge?.length) {
                lines.push('', `💎 *Bonus First Recharge (2x Diamond):*`);
                for (const item of moba.firstRecharge) {
                    lines.push(`• *${item.title}:* ${item.available ? 'Tersedia ✅' : 'Terpakai ❌'}`);
                }
            }

            if (moba?.bundles?.length) {
                lines.push('', `🎟️ *Status Pass & Bundle:*`);
                for (const b of moba.bundles) {
                    lines.push(`• *${b.title}:* ${b.available ? 'Tersedia ✅' : 'Limit ❌'}`);
                }
            }

            await reply(lines.join('\n'));
        });
    }
};

