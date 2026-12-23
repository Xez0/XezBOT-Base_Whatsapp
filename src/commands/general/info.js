'use strict';

const os = require('os');
const fs = require('fs');
const path = require('path');
const { createRich } = require('../../lib/richTemplate');

module.exports = {
    name: 'info',
    description: 'Informasi tentang bot & server',
    ownerOnly: true,
    async execute({ sock, from, config, msg, args = [], usedPrefix = '.' }) {
        const sub = (args[0] || '').toLowerCase();
        if (['-h', '--help', 'help', '-?'].includes(sub)) {
            return sock.sendMessage(from, {
                text: `*[ INFO BOT & SERVER ]*\nMenampilkan status bot, uptime, dan resource server.\n\n• \`${usedPrefix}info\` — Lihat info bot & server (Owner Only)`
            }, { quoted: msg });
        }

        const uptimeFile = path.join(__dirname, '..', '..', 'temp', `uptime_${global.sessionName || 'bot'}.txt`);
        let startTime = Date.now() - (process.uptime() * 1000);

        if (fs.existsSync(uptimeFile)) {
            const saved = parseInt(fs.readFileSync(uptimeFile, 'utf8'), 10);
            if (!isNaN(saved)) startTime = Math.min(startTime, saved);
        }
        try { fs.writeFileSync(uptimeFile, startTime.toString()); } catch {}

        const uptime = (Date.now() - startTime) / 1000;
        const hours = Math.floor(uptime / 3600);
        const minutes = Math.floor((uptime % 3600) / 60);
        const seconds = Math.floor(uptime % 60);

        const memUsage = process.memoryUsage();
        const totalMem = os.totalmem();
        const freeMem = os.freemem();

        const infoText = [
            '### Bot Information',
            `• *Nama:* ${config.botName}`,
            '• *Status:* Online ✅',
            `• *Uptime:* \`${hours}j ${minutes}m ${seconds}s\``,
        ].join('\n');

        const rows = [
            ['Resource', 'Value'],
            ['OS', `${os.platform()} ${os.arch()}`],
            ['CPU', `${(os.cpus()[0]?.model || 'N/A').slice(0, 32)}`],
            ['RAM', `${formatBytes(totalMem - freeMem)} / ${formatBytes(totalMem)}`],
            ['Bot RAM', `${formatBytes(memUsage.heapUsed)}`],
        ];

        try {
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
                `• *Uptime:* \`${hours}j ${minutes}m ${seconds}s\``,
                '',
                '*Server Information*',
                `• *OS:* ${os.platform()} ${os.arch()}`,
                `• *RAM:* ${formatBytes(totalMem - freeMem)} / ${formatBytes(totalMem)}`,
                `• *Bot RAM:* ${formatBytes(memUsage.heapUsed)}`,
            ].join('\n');
            await sock.sendMessage(from, { text: fallback }, { quoted: msg });
        }
    }
};

function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}
