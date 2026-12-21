/**
 * Command: .livelm (Live Location Message)
 * Fitur pengiriman pesan Live Location WhatsApp dengan koordinat preset/custom.
 * Default: Monas, Jakarta Pusat (Permanen / Tanpa batas waktu).
 */

const PRESETS = {
    monas: {
        name: 'Monas, Jakarta Pusat',
        lat: -6.175392,
        lng: 106.827153,
        caption: 'Monumen Nasional (Monas), Jakarta Pusat'
    },
    hi: {
        name: 'Bundaran HI, Jakarta Pusat',
        lat: -6.195000,
        lng: 106.823000,
        caption: 'Bundaran HI, Menteng, Jakarta Pusat'
    },
    gbk: {
        name: 'GBK Senayan, Jakarta',
        lat: -6.218500,
        lng: 106.801800,
        caption: 'Gelora Bung Karno, Senayan, Jakarta'
    },
    ikn: {
        name: 'Titik Nol Nusantara, IKN',
        lat: -0.974444,
        lng: 116.704944,
        caption: 'Titik Nol Nusantara, Ibu Kota Nusantara'
    },
    mekkah: {
        name: 'Masjidil Haram, Makkah',
        lat: 21.422510,
        lng: 39.826168,
        caption: 'Masjidil Haram, Makkah al-Mukarramah'
    },
    madinah: {
        name: 'Masjid Nabawi, Madinah',
        lat: 24.467217,
        lng: 39.611131,
        caption: 'Masjid Nabawi, Madinah al-Munawwarah'
    },
    tokyo: {
        name: 'Tokyo Tower, Jepang',
        lat: 35.658581,
        lng: 139.745438,
        caption: 'Tokyo Tower, Minato City, Tokyo'
    },
    eiffel: {
        name: 'Menara Eiffel, Paris',
        lat: 48.858370,
        lng: 2.294481,
        caption: 'Eiffel Tower, Champ de Mars, Paris'
    },
    borobudur: {
        name: 'Candi Borobudur, Magelang',
        lat: -7.607874,
        lng: 110.203751,
        caption: 'Candi Borobudur, Magelang, Jawa Tengah'
    },
    bali: {
        name: 'Pantai Kuta, Bali',
        lat: -8.718500,
        lng: 115.168600,
        caption: 'Pantai Kuta, Badung, Bali'
    },
    fuji: {
        name: 'Gunung Fuji, Jepang',
        lat: 35.360556,
        lng: 138.727778,
        caption: 'Gunung Fuji, Honshu, Jepang'
    }
};

function parseDuration(val) {
    if (!val) return 0; // 0 = Permanen ("Tanpa batas waktu")
    const str = String(val).trim().toLowerCase();
    if (str === 'unlimited' || str === '0' || str === 'max' || str === 'permanen' || str === 'forever' || str === 'tanpabatas') return 0;
    
    const match = str.match(/^(\d+(?:\.\d+)?)\s*([smhd])?$/);
    if (!match) {
        const num = parseInt(str, 10);
        return isNaN(num) ? 0 : num;
    }
    const amount = parseFloat(match[1]);
    const unit = match[2] || 's';
    switch (unit) {
        case 's': return Math.round(amount);
        case 'm': return Math.round(amount * 60);
        case 'h': return Math.round(amount * 3600);
        case 'd': return Math.round(amount * 86400);
        default: return Math.round(amount);
    }
}

function parseFlags(tokens) {
    const flags = {
        lat: null,
        lng: null,
        caption: null,
        duration: null,
        accuracy: null,
        speed: null,
        heading: null,
        preset: null,
        runDefault: false
    };

    let i = 0;
    while (i < tokens.length) {
        const token = tokens[i];
        const lower = token.toLowerCase();

        if (lower === '-run' || lower === '-default') {
            flags.runDefault = true;
            i++;
        } else if (lower === '-monas') {
            flags.preset = 'monas';
            i++;
        } else if (lower === '-permanen' || lower === '-forever' || lower === '-tanpabatas') {
            flags.duration = 'permanen';
            i++;
        } else if (lower === '-lat' || lower === '--lat') {
            flags.lat = tokens[i + 1];
            i += 2;
        } else if (lower === '-lng' || lower === '--lng' || lower === '-long' || lower === '--long') {
            flags.lng = tokens[i + 1];
            i += 2;
        } else if (lower === '-caption' || lower === '--caption' || lower === '-c' || lower === '-teks' || lower === '-t') {
            let captionParts = [];
            i++;
            while (i < tokens.length && !tokens[i].startsWith('-')) {
                captionParts.push(tokens[i]);
                i++;
            }
            flags.caption = captionParts.join(' ');
        } else if (lower === '-durasi' || lower === '--durasi' || lower === '-duration' || lower === '-d') {
            flags.duration = tokens[i + 1];
            i += 2;
        } else if (lower === '-accuracy' || lower === '--accuracy' || lower === '-acc') {
            flags.accuracy = tokens[i + 1];
            i += 2;
        } else if (lower === '-speed' || lower === '--speed' || lower === '-s') {
            flags.speed = tokens[i + 1];
            i += 2;
        } else if (lower === '-heading' || lower === '--heading' || lower === '-h') {
            flags.heading = tokens[i + 1];
            i += 2;
        } else if (lower === '-preset' || lower === '--preset' || lower === '-p') {
            flags.preset = tokens[i + 1]?.toLowerCase();
            i += 2;
        } else {
            if (i === 0 && PRESETS[lower]) {
                flags.preset = lower;
            }
            i++;
        }
    }

    return flags;
}

function buildHelpMenu(usedPrefix = '.') {
    const p = usedPrefix;
    const presetList = Object.entries(PRESETS)
        .map(([k, v]) => `• \`${k}\`` + ' '.repeat(Math.max(1, 10 - k.length)) + `: ${v.name}${k === 'monas' ? ' (Default)' : ''}`)
        .join('\n');

    const lines = [
        '*LIVE LOCATION MESSAGE*',
        '_Sistem transmisi kartu Live Location WhatsApp_',
        '',
        '*FORMAT PENGGUNAAN*',
        `• ${p}livelm -run`,
        `• ${p}livelm [preset]`,
        `• ${p}livelm [opsi...]`,
        '',
        '*PRESET LOKASI*',
        presetList,
        '',
        '*PARAMETER / FLAG*',
        '• `-lat`      : Latitude (-90 s/d 90)',
        '• `-lng`      : Longitude (-180 s/d 180)',
        '• `-c`        : Keterangan / caption lokasi',
        '• `-d`        : Masa aktif (default: permanen)',
        '                _Opsi: permanen, 15m, 1h, 8h, 24h_',
        '• `-acc`      : Akurasi GPS dalam meter (default: 10)',
        '• `-speed`    : Kecepatan gerakan m/s (default: 0)',
        '',
        '*CONTOH*',
        `• ${p}livelm -run`,
        `• ${p}livelm tokyo`,
        `• ${p}livelm -p ikn -c "Survey Lapangan" -d 2h`,
        `• ${p}livelm -lat -6.1754 -lng 106.8272 -c "Posko Utama" -d permanen`
    ];

    return lines.join('\n');
}

module.exports = {
    name: 'livelm',
    aliases: ['liveloc', 'llm', 'livelocation', 'livelive'],
    description: 'Kirim Live Location Message WhatsApp dengan opsi koordinat custom',
    async execute({ sock, from, msg, args, usedPrefix = '.' }) {
        // 1. Jika tanpa argumen atau minta help -> Tampilkan panduan lengkap (tanpa quoted)
        if (!args || args.length === 0 || args[0].toLowerCase() === 'help' || args[0].toLowerCase() === '-help' || args[0].toLowerCase() === '--help') {
            await sock.sendMessage(from, { text: buildHelpMenu(usedPrefix) });
            return;
        }

        const flags = parseFlags(args);

        // 2. Tentukan koordinat & data default (Monas)
        let lat = PRESETS.monas.lat;
        let lng = PRESETS.monas.lng;
        let caption = PRESETS.monas.caption;
        let duration = 0; // Default: 0 = Permanen ("Tanpa batas waktu")
        let accuracy = 10;
        let speed = 0;
        let heading = 0;

        // 3. Terapkan Preset jika ada
        if (flags.preset && PRESETS[flags.preset]) {
            const pr = PRESETS[flags.preset];
            lat = pr.lat;
            lng = pr.lng;
            caption = pr.caption;
        }

        // 4. Override dengan Flag Custom jika ditentukan user
        if (flags.lat !== null && !isNaN(parseFloat(flags.lat))) {
            lat = parseFloat(flags.lat);
        }
        if (flags.lng !== null && !isNaN(parseFloat(flags.lng))) {
            lng = parseFloat(flags.lng);
        }
        if (flags.caption !== null && flags.caption.trim().length > 0) {
            caption = flags.caption.trim();
        }
        if (flags.duration !== null) {
            duration = parseDuration(flags.duration);
        }
        if (flags.accuracy !== null && !isNaN(parseInt(flags.accuracy))) {
            accuracy = Math.max(0, parseInt(flags.accuracy, 10));
        }
        if (flags.speed !== null && !isNaN(parseFloat(flags.speed))) {
            speed = Math.max(0, parseFloat(flags.speed));
        }
        if (flags.heading !== null && !isNaN(parseInt(flags.heading))) {
            heading = parseInt(flags.heading, 10) % 360;
        }

        // 5. Validasi rentang koordinat dunia
        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            await sock.sendMessage(from, {
                text: `Koordinat tidak valid.\nLatitude harus antara -90 s/d 90, Longitude antara -180 s/d 180.\nInput: lat ${lat}, lng ${lng}`
            });
            return;
        }

        // 6. Bangun payload liveLocationMessage tanpa quoted context
        const payload = {
            liveLocationMessage: {
                degreesLatitude: lat,
                degreesLongitude: lng,
                accuracyInMeters: accuracy,
                speedInMps: speed,
                degreesClockwiseFromMagneticNorth: heading,
                caption: caption,
                sequenceNumber: Date.now(),
                timeOffset: duration
            }
        };

        try {
            // Kirim live location via relayMessage secara mandiri tanpa quoted
            await sock.relayMessage(from, payload, {});
        } catch (err) {
            console.error('[LIVELM] Gagal mengirim live location:', err);
            await sock.sendMessage(from, {
                text: `Gagal mengirim Live Location: ${err.message}`
            }).catch(() => {});
        }
    }
};

