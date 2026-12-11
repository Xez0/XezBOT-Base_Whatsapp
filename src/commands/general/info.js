const os = require('os');
const { initBaileys } = require('../../lib/baileys');

module.exports = {
    name: 'info',
    description: 'Informasi tentang bot',
    ownerOnly: true,
    async execute({ sock, from, config, msg }) {
        const fs = require('fs');
        const path = require('path');
        const uptimeFile = path.join(__dirname, '..', '..', 'temp', `uptime_${global.sessionName || 'bot'}.txt`);
        const systemBootTime = Date.now() - (os.uptime() * 1000);
        let startTime = Date.now() - (process.uptime() * 1000);
        
        if (fs.existsSync(uptimeFile)) {
            const saved = parseInt(fs.readFileSync(uptimeFile, 'utf8'), 10);
            if (!isNaN(saved)) {
                startTime = Math.min(startTime, saved);
            }
        }
        try { fs.writeFileSync(uptimeFile, startTime.toString()); } catch (e) {}

        const uptime = (Date.now() - startTime) / 1000;
        const hours = Math.floor(uptime / 3600);
        const minutes = Math.floor((uptime % 3600) / 60);
        const seconds = Math.floor(uptime % 60);

        const memUsage = process.memoryUsage();
        const totalMem = os.totalmem();
        const freeMem = os.freemem();

        const infoText = `*Bot Information*

• *Nama:* ${config.botName}
• *Status:* Online ✅
• *Uptime:* \`${hours}j ${minutes}m ${seconds}s\``.trim();

        try {
            const baileysPro = await initBaileys();
            const { generateTableContent } = baileysPro;

            if (generateTableContent) {
                const { message, messageId } = generateTableContent(
                    '💻 SERVER INFORMATION',
                    ['Resource', 'Value'],
                    [
                        ['OS', `${os.platform()} ${os.arch()}`],
                        ['CPU', `${os.cpus()[0]?.model || 'N/A'}`],
                        ['RAM', `${formatBytes(totalMem - freeMem)} / ${formatBytes(totalMem)}`],
                        ['Bot RAM', `${formatBytes(memUsage.heapUsed)}`]
                    ],
                    msg,
                    { 
                        headerText: infoText,
                        footer: `${config.botName}`
                    }
                );
                await sock.relayMessage(from, message, { messageId });
            } else {
                // Fallback manual table
                const table = `
+------------+------------------------+
| Resource   | Value                  |
+------------+------------------------+
| OS         | ${os.platform()} ${os.arch()} |
| CPU        | ${os.cpus()[0]?.model.substring(0, 15)}... |
| RAM        | ${formatBytes(totalMem - freeMem)} / ${formatBytes(totalMem)} |
| Bot RAM    | ${formatBytes(memUsage.heapUsed)} |
+------------+------------------------+`.trim();

                const finalMsg = `${infoText}\n\n\`\`\`${table}\`\`\`\n\n✧ ───────────────────── ✧`;
                await sock.sendMessage(from, { text: finalMsg }, { quoted: msg });
            }
        } catch (err) {
            console.error('[INFO] Error:', err);
            // Fallback total jika error
            await sock.sendMessage(from, { text: `${infoText}\n\n> \u200B\u200B❌ Gagal memuat tabel info server: ${err.message}` }, { quoted: msg });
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

