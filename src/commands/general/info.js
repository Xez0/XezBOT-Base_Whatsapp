'use strict';

const os = require('os');
const fs = require('fs');

function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    return `${(bytes / Math.pow(k, i)).toFixed(i >= 2 ? 2 : 1)} ${sizes[i]}`;
}

function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return d > 0 ? `${d}h ${h}j ${m}m ${r}d` : `${h}j ${m}m ${r}d`;
}

function readNum(filePath) {
    try {
        const raw = fs.readFileSync(filePath, 'utf8').trim();
        if (!raw || raw === 'max') return null;
        const n = Number(raw);
        return Number.isFinite(n) ? n : null;
    } catch {
        return null;
    }
}

function readMemInfoLinux() {
    try {
        const txt = fs.readFileSync('/proc/meminfo', 'utf8');
        const pick = (key) => {
            const m = txt.match(new RegExp(`^${key}:\\s+(\\d+)\\s+kB`, 'm'));
            return m ? Number(m[1]) * 1024 : null;
        };
        const total = pick('MemTotal');
        const avail = pick('MemAvailable');
        if (total && avail !== null) return { total, used: Math.max(0, total - avail), free: avail };
    } catch {}
    const total = os.totalmem();
    const free = os.freemem();
    return { total, used: Math.max(0, total - free), free };
}

function readCgroupMem(hostTotal) {
    // cgroup v2
    let used = readNum('/sys/fs/cgroup/memory.current');
    let limit = readNum('/sys/fs/cgroup/memory.max');
    // cgroup v1 fallback
    if (used === null) used = readNum('/sys/fs/cgroup/memory/memory.usage_in_bytes');
    if (limit === null) limit = readNum('/sys/fs/cgroup/memory/memory.limit_in_bytes');
    if (used === null) return null;
    const unlimited = limit === null || limit <= 0 || limit >= hostTotal * 0.99 || limit > 1e15;
    return { used, limit: unlimited ? null : limit, unlimited };
}

function readDiskInfo() {
    try {
        if (typeof fs.statfsSync === 'function') {
            const st = fs.statfsSync(process.cwd());
            const total = st.blocks * st.bsize;
            const free = st.bavail * st.bsize;
            return { total, used: Math.max(0, total - free), free };
        }
    } catch {}
    return null;
}

function collectSystemStats() {
    const mem = process.memoryUsage();
    const hostMem = readMemInfoLinux();
    const cgroup = readCgroupMem(hostMem.total);
    const cpus = os.cpus() || [];
    const cpuModel = (cpus[0]?.model || 'N/A').replace(/\s+/g, ' ').trim();
    const load1 = os.loadavg?.()[0] ?? 0;
    const disk = readDiskInfo();

    return {
        uptimeSec: process.uptime(),
        sysUptimeSec: os.uptime(),
        nodeVersion: process.version,
        platform: `${os.platform()} ${os.arch()}`,
        cpuModel,
        cpuCores: cpus.length || 1,
        load1,
        mem,
        hostMem,
        cgroup,
        disk,
    };
}

module.exports = {
    name: 'info',
    description: 'Informasi akurat tentang bot & server',
    ownerOnly: true,
    collectSystemStats,
    formatBytes,
    formatDuration,
    async execute({ sock, from, config, msg, args = [], usedPrefix = '.' }) {
        const sub = (args[0] || '').toLowerCase();
        if (['-h', '--help', 'help', '-?'].includes(sub)) {
            return sock.sendMessage(from, {
                text: `*[ INFO BOT & SERVER ]*\nMenampilkan status bot, uptime akurat, RSS, dan resource container/server.\n\n• \`${usedPrefix}info\` — Lihat info bot & server (Owner Only)`
            }, { quoted: msg });
        }

        const st = collectSystemStats();
        const ramText = st.cgroup
            ? (st.cgroup.unlimited
                ? `${formatBytes(st.cgroup.used)} / Unlimited`
                : `${formatBytes(st.cgroup.used)} / ${formatBytes(st.cgroup.limit)}`)
            : `${formatBytes(st.hostMem.used)} / ${formatBytes(st.hostMem.total)}`;

        const infoText = [
            '### Bot Information',
            `• *Nama:* ${config.botName}`,
            '• *Status:* Online ✅',
            `• *Uptime Bot:* \`${formatDuration(st.uptimeSec)}\``,
            `• *Node.js:* \`${st.nodeVersion}\``,
        ].join('\n');

        const rows = [
            ['Metric', 'Value'],
            ['OS', st.platform],
            ['CPU', `${st.cpuModel.slice(0, 26)} (${st.cpuCores}c, load ${st.load1.toFixed(2)})`],
            ['Bot RSS', formatBytes(st.mem.rss)],
            ['Bot Heap', `${formatBytes(st.mem.heapUsed)} / ${formatBytes(st.mem.heapTotal)}`],
            ['Container RAM', ramText],
            ['Host RAM', `${formatBytes(st.hostMem.used)} / ${formatBytes(st.hostMem.total)}`],
        ];
        if (st.disk) {
            rows.push(['Disk', `${formatBytes(st.disk.used)} / ${formatBytes(st.disk.total)}`]);
        }

        try {
            const { createRich } = require('../../lib/richTemplate');
            await createRich(sock, { title: `💻 ${config.botName}` })
                .addText(infoText)
                .addTable(rows)
                .send(from);
        } catch (err) {
            console.error('[INFO] Error:', err);
            const fallback = [
                `*Bot Information*`,
                `• *Nama:* ${config.botName}`,
                `• *Status:* Online ✅`,
                `• *Uptime Bot:* \`${formatDuration(st.uptimeSec)}\``,
                `• *Node.js:* \`${st.nodeVersion}\``,
                '',
                '*Server Information*',
                ...rows.slice(1).map(([k, v]) => `• *${k}:* ${v}`),
            ].join('\n');
            await sock.sendMessage(from, { text: fallback }, { quoted: msg });
        }
    }
};
