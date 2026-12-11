module.exports = {
    name: 'ping',
    description: 'Cek apakah bot hidup',
    async execute({ sock, from }) {
        const start = Date.now();
        await sock.sendMessage(from, { text: '🏓 _*Menghitung ping...*_' });
        const end = Date.now();

        await sock.sendMessage(from, {
            text: `🏓 *Pong!*

• *Speed:* \`${end - start}ms\`
• *Status:* Aktif & normal ✅`
        });
    }
};

