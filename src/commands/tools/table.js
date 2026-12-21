function getCleanText(m){if(!m)return '';let r=m.ephemeralMessage?.message||m.viewOnceMessage?.message||m.viewOnceMessageV2?.message||m.documentWithCaptionMessage?.message||m;return typeof r==='string'?r:(r.conversation||r.extendedTextMessage?.text||r.imageMessage?.caption||r.videoMessage?.caption||'');}

module.exports = {
    name: 'table',
    aliases: ['t', 'tbl', 'table2', 't2', 'tbl2'],
    description: 'Membuat tabel interaktif cantik dari data teks (Public)',
    async execute({ sock, from, args, msg, text, usedPrefix }) {
        let isV2 = false;
        let commandNameUsed = '';
        
        if (text && usedPrefix) {
            const textAfterPrefix = text.slice(usedPrefix.length).trimStart().toLowerCase();
            
            // Cek varian V2 dahulu karena substring-nya lebih panjang
            if (textAfterPrefix.startsWith('table2')) {
                commandNameUsed = 'table2';
                isV2 = true;
            } else if (textAfterPrefix.startsWith('tbl2')) {
                commandNameUsed = 'tbl2';
                isV2 = true;
            } else if (textAfterPrefix.startsWith('t2')) {
                commandNameUsed = 't2';
                isV2 = true;
            }
            // Cek varian V1
            else if (textAfterPrefix.startsWith('table')) {
                commandNameUsed = 'table';
                isV2 = false;
            } else if (textAfterPrefix.startsWith('tbl')) {
                commandNameUsed = 'tbl';
                isV2 = false;
            } else if (textAfterPrefix.startsWith('t')) {
                commandNameUsed = 't';
                isV2 = false;
            }
        }

        let tableInput = '';

        // Ambil info quote jika user sedang me-reply pesan seseorang
        const quotedMsg = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        let quotedContext = undefined;

        if (quotedMsg) {
            // Cek jika yang di-reply adalah pesan yang dihapus (protocolMessage)
            const realQuoted = quotedMsg.ephemeralMessage?.message 
                || quotedMsg.viewOnceMessage?.message 
                || quotedMsg.viewOnceMessageV2?.message 
                || quotedMsg.documentWithCaptionMessage?.message 
                || quotedMsg;
            if (realQuoted.protocolMessage) {
                await sock.sendMessage(from, { text: '⚠️ Tidak dapat memproses atau me-reply pesan yang sudah dihapus!' }, { quoted: msg });
                return;
            }

            // Konstruksi quoted context langsung ke pesan asal yang di-reply (agar aman jika command .t didelete)
            const ctxInfo = msg?.message?.extendedTextMessage?.contextInfo;
            if (ctxInfo && ctxInfo.stanzaId) {
                quotedContext = {
                    key: {
                        remoteJid: from,
                        fromMe: ctxInfo.participant === sock.user?.id,
                        id: ctxInfo.stanzaId,
                        participant: ctxInfo.participant
                    },
                    message: ctxInfo.quotedMessage
                };
            }

            // Jika me-reply, ambil teks dari pesan yang di-reply
            const cleanText = getCleanText(quotedMsg);
            if (cleanText) {
                tableInput = cleanText.trim();
            }
        } else {
            // Jika tidak me-reply, gunakan command message asli sebagai quoted context untuk Bot 1 (botNumber !== '2')
            if (global.botNumber !== '2') {
                quotedContext = msg;
            }
        }

        // Jika tidak me-reply atau pesan reply tidak ada teks, ambil dari parameter command
        if (!tableInput) {
            if (commandNameUsed) {
                const commandPartLength = usedPrefix.length + text.slice(usedPrefix.length).toLowerCase().indexOf(commandNameUsed) + commandNameUsed.length;
                tableInput = text.slice(commandPartLength).replace(/^\s/, '').trim();
            } else {
                tableInput = args.join(' ').trim();
            }
        }

        if (!tableInput) {
            await sock.sendMessage(from, {
                text: `*Table Generator (${usedPrefix}table)*\n\n` +
                      `*Penggunaan:*\n` +
                      `Masukkan baris data yang dipisahkan dengan tanda \`|\` (pipa), \`;\` (titik koma), atau \`,\` (koma).\n\n` +
                      `*Contoh V1 (${usedPrefix}t / ${usedPrefix}table):*\n` +
                      `\`\`\`${usedPrefix}t Daftar Nilai\n` +
                      `Nama | Nilai | Kelas\n` +
                      `Budi | 90 | 12A\n` +
                      `Andi | 85 | 12B\`\`\`\n\n` +
                      `*Contoh V2 (${usedPrefix}t2 / ${usedPrefix}table2):*\n` +
                      `\`\`\`${usedPrefix}t2 Daftar Nilai\n` +
                      `Nama | Nilai | Kelas\n` +
                      `Budi | 90 | 12A\n` +
                      `Andi | 85 | 12B\`\`\`\n\n` +
                      `*Tips:*\n` +
                      `• Anda juga bisa me-reply pesan berisi data tabel, lalu cukup ketik \`${usedPrefix}t\` atau \`${usedPrefix}t2\`.`
            }, { quoted: msg });
            return;
        }

        // Jalankan pemrosesan baris demi baris
        const lines = tableInput.split(/\r?\n/).map(line => line.trim()).filter(line => line.length > 0);

        if (lines.length === 0) {
            await sock.sendMessage(from, { text: '⚠️ Tidak ada data baris yang valid untuk dijadikan tabel!' }, { quoted: msg });
            return;
        }

        // Deteksi delimiter secara dinamis dari baris pertama yang memiliki pembatas
        let delimiter = '|';
        const delimiterCandidates = ['|', ';', ','];
        
        // Cari baris pertama yang mengandung salah satu delimiter candidate
        const lineWithDelim = lines.find(line => delimiterCandidates.some(d => line.includes(d)));
        if (lineWithDelim) {
            for (const d of delimiterCandidates) {
                if (lineWithDelim.includes(d)) {
                    delimiter = d;
                    break;
                }
            }
        }

        // Deteksi apakah baris pertama adalah judul kustom (jika baris pertama tidak punya delimiter tapi baris kedua punya)
        let hasCustomTitle = false;
        let tableTitle = '';
        
        if (lines.length > 1 && !lines[0].includes(delimiter) && lines[1].includes(delimiter)) {
            hasCustomTitle = true;
            tableTitle = lines[0];
        }

        const dataLines = hasCustomTitle ? lines.slice(1) : lines;

        // Parsing baris menjadi kolom-kolom
        const rows = dataLines.map(line => line.split(delimiter).map(cell => cell.trim()));

        // Cari jumlah kolom maksimum
        const maxCols = Math.max(...rows.map(row => row.length));

        // Normalisasi panjang kolom tiap baris
        const normalizedRows = rows.map(row => {
            const newRow = [...row];
            while (newRow.length < maxCols) {
                newRow.push('');
            }
            return newRow;
        });

        // Hitung lebar maksimum tiap kolom (untuk fallback ASCII)
        const colWidths = Array(maxCols).fill(0);
        for (let col = 0; col < maxCols; col++) {
            let maxLen = 0;
            for (let row = 0; row < normalizedRows.length; row++) {
                const cell = normalizedRows[row][col];
                maxLen = Math.max(maxLen, cell.length);
            }
            colWidths[col] = Math.max(maxLen, 1);
        }

        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

            const { initBaileys } = require('../../lib/baileys');
            const baileysPro = await initBaileys().catch(() => null);

            let sent = false;

            // Jika user memilih format V2 (t2, table2, tbl2) dan didukung library
            if (isV2 && baileysPro && baileysPro.generateTableContentV2) {
                // V2: Format array -> [Title, Header, ...Rows]
                const tableData = [
                    tableTitle || 'Tabel',
                    normalizedRows[0].join(' | '),
                    ...normalizedRows.slice(1).map(row => row.join(' | '))
                ];

                const { message, messageId } = baileysPro.generateTableContentV2(tableData, quotedContext, {
                    headerText: '📊 Tabel Data',
                    footer: 'Generated by XezBOT'
                });
                await sock.relayMessage(from, message, { messageId });
                sent = true;
            } 
            // Jika user memilih format V1 (t, table, tbl) dan didukung library
            else if (!isV2 && baileysPro && baileysPro.generateTableContent) {
                // V1: generateTableContent(title, headers, rows, msg, opts)
                const title = tableTitle || 'Tabel';
                const headers = normalizedRows[0];
                const dataRows = normalizedRows.slice(1);

                const { message, messageId } = baileysPro.generateTableContent(
                    title,
                    headers,
                    dataRows,
                    quotedContext,
                    {
                        headerText: '📊 Tabel Data',
                        footer: 'Generated by XezBOT'
                    }
                );
                await sock.relayMessage(from, message, { messageId });
                sent = true;
            }

            // Fallback ke ASCII jika rich table tidak terkirim atau library tidak didukung
            if (!sent) {
                let tableStr = '┌' + colWidths.map(w => '─'.repeat(w + 2)).join('┬') + '┐\n';

                for (let r = 0; r < normalizedRows.length; r++) {
                    const row = normalizedRows[r];
                    const rowStr = '│' + row.map((cell, colIndex) => {
                        const padLen = colWidths[colIndex] - cell.length;
                        return ' ' + cell + ' '.repeat(padLen) + ' ';
                    }).join('│') + '│\n';
                    
                    tableStr += rowStr;
                    
                    // Separator setelah header
                    if (r === 0 && normalizedRows.length > 1) {
                        tableStr += '├' + colWidths.map(w => '─'.repeat(w + 2)).join('┼') + '┤\n';
                    }
                }

                tableStr += '└' + colWidths.map(w => '─'.repeat(w + 2)).join('┴') + '┘';

                const outputText = `📊 *${tableTitle || 'Tabel Data'}*:\nㅤ\n\`\`\`\n${tableStr}\n\`\`\`\nㅤ\n_Powered by XezBOT_`;

                await sock.sendMessage(from, { text: outputText }, { quoted: quotedContext });
            }

            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
        } catch (err) {
            console.error('[TABLE] Error:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
            await sock.sendMessage(from, {
                text: `❌ Gagal membuat tabel: ${err.message}`
            }, { quoted: msg });
        }
    }
};

