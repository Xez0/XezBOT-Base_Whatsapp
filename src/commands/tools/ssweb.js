const axios = require('axios');

const sswebCommand = {
    name: 'ssweb',
    description: 'Screenshot website',
    async execute({ sock, from, args, msg, usedPrefix }) {
        if (args.length === 0) {
            const usage = `*Screenshot Web (${usedPrefix}ssweb)*

*Penggunaan:*
• \`${usedPrefix}ssweb <url> [opsi]\`

*Opsi Device:*
• \`--desktop\` (Default)
• \`--mobile\`
• \`--tablet\`

*Opsi Theme:*
• \`--dark\` (Default)
• \`--light\`

*Opsi Lain:*
• \`--full\` (Fullpage Screenshot)

*Contoh:*
• \`${usedPrefix}ssweb https://google.com\`
• \`${usedPrefix}ssweb https://google.com --mobile --light\`
• \`${usedPrefix}ssweb https://github.com --full\``;

            return sock.sendMessage(from, { text: usage }, { quoted: msg });
        }

        let url = '';
        let device = 'desktop';
        let theme = 'dark';
        let fullPage = 'false';

        // Parse arguments
        for (const arg of args) {
            const lowerArg = arg.toLowerCase();
            if (['--mobile', '-mobile', 'mobile'].includes(lowerArg)) {
                device = 'mobile';
            } else if (['--tablet', '-tablet', 'tablet'].includes(lowerArg)) {
                device = 'tablet';
            } else if (['--desktop', '-desktop', 'desktop'].includes(lowerArg)) {
                device = 'desktop';
            } else if (['--light', '-light', 'light'].includes(lowerArg)) {
                theme = 'light';
            } else if (['--dark', '-dark', 'dark'].includes(lowerArg)) {
                theme = 'dark';
            } else if (['--full', '-full', 'full', '--fullpage'].includes(lowerArg)) {
                fullPage = 'true';
            } else if (!url && (arg.includes('.') || arg.includes('localhost'))) {
                url = arg.startsWith('http') ? arg : `https://${arg}`;
            }
        }

        if (!url) {
            return sock.sendMessage(from, { text: '❌ URL tidak valid.' }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

            // Cek status web
            let webStatus = 'Unknown';
            try {
                const check = await axios.get(url, { 
                    timeout: 5000, 
                    validateStatus: false,
                    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
                });
                
                const STATUS_MAP = {
                    200: 'OK',
                    301: 'Moved Permanently',
                    302: 'Found',
                    400: 'Bad Request',
                    401: 'Unauthorized',
                    403: 'Forbidden',
                    404: 'Not Found',
                    408: 'Request Timeout',
                    500: 'Internal Server Error',
                    502: 'Bad Gateway',
                    503: 'Service Unavailable',
                    504: 'Gateway Timeout'
                };
                
                const statusText = STATUS_MAP[check.status] || 'Unknown';
                webStatus = `${check.status} [${statusText}]`;
            } catch (err) {
                webStatus = 'Error/Offline';
            }

            const apiUrl = `https://api.siputzx.my.id/api/tools/ssweb?url=${encodeURIComponent(url)}&device=${device}&theme=${theme}&fullPage=${fullPage}`;
            
            const response = await axios.get(apiUrl, { responseType: 'arraybuffer' });
            
            await sock.sendMessage(from, {
                image: Buffer.from(response.data),
                caption: `*Screenshot Web Selesai*

• *URL:* ${url}
• *Status:* \`${webStatus}\`
• *Device:* \`${device}\`
• *Theme:* \`${theme}\`
• *FullPage:* \`${fullPage === 'true' ? 'Yes' : 'No'}\``
            }, { quoted: msg });

            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
        } catch (e) {
            console.error('SSWeb Error:', e);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
            await sock.sendMessage(from, { text: `❌ Terjadi kesalahan saat mengambil screenshot: ${e.message}` }, { quoted: msg });
        }
    }
};

module.exports = sswebCommand;

