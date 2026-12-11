'use strict';

// Load .env manually if present without adding extra dependency
const fs = require('fs');
const path = require('path');
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
        const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
        if (match && !process.env[match[1]]) {
            process.env[match[1]] = (match[2] || '').replace(/^['"]|['"]$/g, '');
        }
    }
}

const ownerEnv = process.env.OWNER_NUMBERS || '628xxxxxxxxxx';

module.exports = {
    botName: process.env.BOT_NAME || 'Base XezBOT',
    prefixes: /^[.!/]/,
    ownerNumbers: ownerEnv.split(',').map(s => s.replace(/\D/g, '')).filter(Boolean),
    ownerName: process.env.OWNER_NAME || 'Owner',
    stickerPack: process.env.STICKER_PACK || 'Base XezBOT',
    stickerAuthor: process.env.STICKER_AUTHOR || 'XezBOT',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    timezone: process.env.TZ || 'Asia/Jakarta',
};
