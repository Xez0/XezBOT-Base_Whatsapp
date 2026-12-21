module.exports = {
    name: 'stub',
    aliases: ['stubreact'],
    ownerOnly: true,
    description: 'Mengatur auto-react pada pesan stub/notif grup. \nFormat: .stub on/off | .stub -<emoji>',
    async execute({ sock, from, msg, args, config }) {
        try {
            const fs = require('fs');
            const path = require('path');
            const stubConfigFile = path.join(__dirname, '../../../data/stubConfig.json');
            const saveStubConfig = () => {
                try {
                    const data = {
                        status: global.stubReactStatus,
                        emoji: global.stubReactEmoji
                    };
                    if (!fs.existsSync(path.join(__dirname, '../../../data'))) fs.mkdirSync(path.join(__dirname, '../../../data'), { recursive: true });
                    fs.writeFileSync(stubConfigFile, JSON.stringify(data));
                } catch (e) {}
            };

            if (!args[0]) {
                await sock.sendMessage(from, { text: `ℹ️ *Info Stub React*\nStatus: ${global.stubReactStatus ? 'ON' : 'OFF'}\nEmoji: ${global.stubReactEmoji}` }, { quoted: msg });
                return;
            }

            const cmd = args[0].toLowerCase();

            if (cmd === 'on') {
                global.stubReactStatus = true;
                saveStubConfig();
                await sock.sendMessage(from, { text: '✅ Auto-react notifikasi grup (stub) diaktifkan.' }, { quoted: msg });
            } else if (cmd === 'off') {
                global.stubReactStatus = false;
                saveStubConfig();
                await sock.sendMessage(from, { text: '❌ Auto-react notifikasi grup (stub) dinonaktifkan.' }, { quoted: msg });
            } else if (cmd.startsWith('-')) {
                const emoji = args[0].substring(1);
                if (!emoji) {
                    await sock.sendMessage(from, { text: '❌ Harap masukkan emoji setelah tanda min, contoh: .stub -👍' }, { quoted: msg });
                    return;
                }
                global.stubReactEmoji = emoji;
                saveStubConfig();
                await sock.sendMessage(from, { text: `✅ Emoji auto-react stub diubah menjadi: ${emoji}` }, { quoted: msg });
            } else {
                await sock.sendMessage(from, { text: '❌ Command tidak valid. Gunakan: .stub on/off atau .stub -<emoji>' }, { quoted: msg });
            }
        } catch (e) {
            console.error('[STUB] Error:', e);
            if (config && config.ownerNumbers && config.ownerNumbers.length > 0) {
                const ownerJid = config.ownerNumbers[0] + '@s.whatsapp.net';
                await sock.sendMessage(ownerJid, { text: `> ​​❌ Error di command .stub:\n${e.message}` });
            }
        }
    }
};

