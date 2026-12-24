'use strict';

const { collectSystemStats, formatBytes, formatDuration } = require('./info');

module.exports = {
    name: 'rss',
    aliases: ['ram', 'mem', 'memory'],
    description: 'Cek penggunaan memori RSS proses bot secara akurat (Owner Only)',
    ownerOnly: true,
    async execute({ sock, from, msg, config, args = [], usedPrefix = '.' }) {
        const sub = (args[0] || '').toLowerCase();
        if (['-h', '--help', 'help', '-?'].includes(sub)) {
            return sock.sendMessage(from, {
                text: `*[ CEK MEMORI RSS BOT ]*\nMenampilkan detail pemakaian RAM proses Node.js (RSS, Heap, External, ArrayBuffers) serta RAM container.\n\n• \`${usedPrefix}rss\` — Cek detail RSS & RAM (alias: \`.ram\`, \`.mem\`)`
            }, { quoted: msg });
        }

        const st = collectSystemStats();
        const { mem, cgroup, hostMem } = st;
        const containerLine = cgroup
            ? (cgroup.unlimited
                ? `${formatBytes(cgroup.used)} / Unlimited`
                : `${formatBytes(cgroup.used)} / ${formatBytes(cgroup.limit)}`)
            : `${formatBytes(hostMem.used)} / ${formatBytes(hostMem.total)}`;

        const text = [
            `📊 *MEMORY & RSS — ${config.botName}*`,
            '',
            `• *RSS (Resident):* \`${formatBytes(mem.rss)}\``,
            `• *Heap Used:* \`${formatBytes(mem.heapUsed)}\` / \`${formatBytes(mem.heapTotal)}\``,
            `• *External:* \`${formatBytes(mem.external)}\``,
            `• *ArrayBuffers:* \`${formatBytes(mem.arrayBuffers || 0)}\``,
            `• *Container RAM:* \`${containerLine}\``,
            `• *Host RAM:* \`${formatBytes(hostMem.used)}\` / \`${formatBytes(hostMem.total)}\``,
            `• *Uptime Bot:* \`${formatDuration(st.uptimeSec)}\``,
        ].join('\n');

        await sock.sendMessage(from, { text }, { quoted: msg });
    }
};
