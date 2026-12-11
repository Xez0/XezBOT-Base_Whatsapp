const googleTTS = require('google-tts-api');
const { exec } = require('child_process');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const TEMP_DIR = path.join(__dirname, '../../temp');
if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });

module.exports = {
    name: 'tts',
    description: 'Ubah teks menjadi pesan suara (Voice Note)',
    async execute({ sock, from, args, msg, usedPrefix }) {
        if (args.length === 0) {
            await sock.sendMessage(from, { text: `> ​​❌ *F O R M A T   S A L A H !*\n> \u200B\u200B_Contoh:_ \`${usedPrefix}tts Halo semuanya\`` });
            return;
        }

        const text = args.join(' ');
        
        // Limit ditingkatkan menjadi 1000 karakter
        if (text.length > 1000) {
            await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Teks terlalu panjang! Maksimal 1000 karakter._' });
            return;
        }

        const tmpFile = path.join(TEMP_DIR, `tts_${crypto.randomBytes(4).toString('hex')}.opus`);

        try {
            await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } });

            // Menggunakan getAllAudioUrls untuk handle teks > 200 karakter (otomatis split)
            const results = googleTTS.getAllAudioUrls(text, {
                lang: 'id',
                slow: false,
                host: 'https://translate.google.com',
            });

            // Siapkan perintah ffmpeg
            let command = '';
            if (results.length === 1) {
                // Kasus teks pendek (< 200 karakter)
                command = `ffmpeg -i "${results[0].url}" -c:a libopus -b:a 128k -vbr on -compression_level 10 -y "${tmpFile}"`;
            } else {
                // Kasus teks panjang: gabungkan multiple chunks
                const inputs = results.map(r => `-i "${r.url}"`).join(' ');
                const filter = results.map((_, i) => `[${i}:a]`).join('') + `concat=n=${results.length}:v=0:a=1[out]`;
                command = `ffmpeg ${inputs} -filter_complex "${filter}" -map "[out]" -c:a libopus -b:a 128k -vbr on -compression_level 10 -y "${tmpFile}"`;
            }
            
            await new Promise((resolve, reject) => {
                exec(command, (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });

            if (!fs.existsSync(tmpFile)) throw new Error('File hasil konversi tidak ditemukan');

            const buffer = fs.readFileSync(tmpFile);

            await sock.sendMessage(from, {
                audio: buffer,
                mimetype: 'audio/ogg; codecs=opus',
                ptt: true // Kirim sebagai Voice Note
            }, { quoted: msg });

            await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });

        } catch (err) {
            console.error('TTS error:', err);
            await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Gagal membuat pesan suara. Pastikan FFmpeg terinstall di server._' });
        } finally {
            // Hapus file sementara
            try { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); } catch (e) {}
        }
    }
};


