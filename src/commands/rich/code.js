const { initBaileys } = require('../../lib/baileys');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');

module.exports = {
    name: 'code',
    aliases: [],
    description: 'Membuat tampilan code block dari teks (Public)',
    async execute({ sock, from, msg, args, usedPrefix, text }) {
        let language = 'text';
        let codeText = '';
        let detectedTitle = '';

        // Peta bahasa yang lebih lengkap dan distandarisasi
        const langMap = {
            'js': 'javascript', 'javascript': 'javascript', 'jsx': 'javascript',
            'ts': 'typescript', 'typescript': 'typescript', 'tsx': 'typescript',
            'py': 'python', 'python': 'python',
            'cpp': 'cpp', 'c++': 'cpp', 'c': 'c',
            'php': 'php', 'html': 'html', 'css': 'css',
            'json': 'json', 'xml': 'xml', 'yaml': 'yaml', 'yml': 'yaml',
            'java': 'java', 'rb': 'ruby', 'ruby': 'ruby',
            'go': 'go', 'rs': 'rust', 'rust': 'rust',
            'sql': 'sql', 'sh': 'bash', 'bash': 'bash', 'shell': 'bash',
            'cs': 'csharp', 'csharp': 'csharp',
            'swift': 'swift', 'kt': 'kotlin', 'kotlin': 'kotlin',
            'dart': 'dart', 'md': 'markdown', 'markdown': 'markdown',
            'lua': 'lua', 'docker': 'dockerfile', 'dockerfile': 'dockerfile',
            'vue': 'vue'
        };

        // Engine Penebak Bahasa berbasis Bobot Regex
        function guessLanguage(code) {
            const scores = {};
            const addScore = (lang, weight) => {
                scores[lang] = (scores[lang] || 0) + weight;
            };

            const heuristics = [
                // 1. JavaScript / TypeScript
                [/\b(const|let|var)\s+\w+\s*=\s*/, 'javascript', 1],
                [/\b(const|let|var)\s+\{[\s\S]*?\}\s*=\s*/, 'javascript', 3],
                [/\b(const|let|var)\s+\[[\s\S]*?\]\s*=\s*/, 'javascript', 3],
                [/\brequire\s*\(['"].*?['"]\)/, 'javascript', 4],
                [/\(\s*.*?\s*\)\s*=>\s*\{?/, 'javascript', 2],
                [/\bfunction\s+\w+\s*\(.*?\)\s*\{/, 'javascript', 3],
                [/\bconsole\.log\(/, 'javascript', 3],
                [/\bmodule\.exports\b/, 'javascript', 4],
                [/\bdocument\.(getElementById|querySelector)\b/, 'javascript', 3],
                [/\bimport\s+.*?from\s+['"].*?['"]/, 'javascript', 3], // JS Modern/TS
                
                // TypeScript Specifics
                [/\binterface\s+\w+\s*\{/, 'typescript', 4],
                [/\btype\s+\w+\s*=/, 'typescript', 4],
                [/:\s*(string|number|boolean|any|void)\b/, 'typescript', 3],
                [/\bas\s+(string|number|boolean|any)\b/, 'typescript', 3],

                // 2. Python
                [/\bdef\s+\w+\s*\(.*?\):/, 'python', 4],
                [/\bimport\s+(os|sys|re|json|math)\b/, 'python', 2],
                [/\bfrom\s+\w+\s+import\b/, 'python', 3],
                [/\belif\b/, 'python', 4],
                [/\bif\s+__name__\s*==\s*['"]__main__['"]\s*:/, 'python', 5],

                // 3. PHP
                [/<\?php/, 'php', 5],
                [/\$[a-zA-Z_\x7f-\xff][a-zA-Z0-9_\x7f-\xff]*\s*(?:=|->)/, 'php', 3],
                [/\becho\s+['"]/, 'php', 1],

                // 4. HTML & CSS
                [/<!DOCTYPE html>/i, 'html', 5],
                [/<\/?(html|head|body|div|span|script|style|a)[^>]*>/i, 'html', 3],
                [/[.#]?\w+\s*\{[^}]+(color|background|margin|padding|font-family)\s*:/, 'css', 3],
                [/!important\b/, 'css', 3],

                // 5. C & C++
                [/#include\s*<[a-zA-Z0-9_.]+>/, 'c', 2],
                [/\bprintf\s*\(/, 'c', 3],
                [/\bstd::(cout|endl|string|vector)\b/, 'cpp', 4],
                [/\using\s+namespace\s+std;/, 'cpp', 4],

                // 6. Java
                [/\bpublic\s+class\b/, 'java', 3],
                [/\bpublic\s+static\s+void\s+main\s*\(String\[\]\s+args\)/, 'java', 5],
                [/\bSystem\.out\.print(ln)?\(/, 'java', 4],

                // 7. C#
                [/\busing\s+System(\..*)?;/, 'csharp', 4],
                [/\bnamespace\s+\w+/, 'csharp', 2],
                [/\bConsole\.Write(Line)?\(/, 'csharp', 4],

                // 8. Go & Rust
                [/\bpackage\s+main\b/, 'go', 4],
                [/\bfunc\s+\w+\(/, 'go', 3],
                [/\bfmt\.Print(ln|f)?\(/, 'go', 4],
                [/\bfn\s+main\(\)/, 'rust', 4],
                [/\bprintln!\(/, 'rust', 4],
                [/\blet\s+mut\b/, 'rust', 4],

                // 9. SQL
                [/\bSELECT\s+.*?\s+FROM\b/i, 'sql', 4],
                [/\bINSERT\s+INTO\b/i, 'sql', 4],
                [/\bUPDATE\s+.*?\s+SET\b/i, 'sql', 4],
                [/\bDELETE\s+FROM\b/i, 'sql', 4],

                // 10. Bash / Shell
                [/^#!\/(bin|usr\/bin)\/(bash|sh|zsh)/, 'bash', 5],
                [/\bsudo\s+(apt|yum|pacman|systemctl)\b/, 'bash', 3],
                [/\becho\s+"?\$/, 'bash', 2],

                // 11. Swift, Kotlin, Dart
                [/\bfun\s+main\(\)/, 'kotlin', 4],
                [/\bvoid\s+main\(\)/, 'dart', 3],
                [/\bStatelessWidget\b|\bStatefulWidget\b/, 'dart', 4],
                [/\bimport\s+Foundation\b/, 'swift', 4],

                // 12. Markdown & Data (JSON/YAML)
                [/^#+\s+\w+/m, 'markdown', 2],
                [/\[.+\]\(https?:\/\/.+\)/, 'markdown', 3],
                [/^---\n/, 'yaml', 4],
                [/^\w+:\s+(?:\w+|"|'|\||>)/m, 'yaml', 2]
            ];

            // Pengecekan mutlak untuk JSON (Strict JSON test)
            const trimmedCode = code.trim();
            if ((trimmedCode.startsWith('{') && trimmedCode.endsWith('}')) || 
                (trimmedCode.startsWith('[') && trimmedCode.endsWith(']'))) {
                try {
                    JSON.parse(trimmedCode);
                    return 'json'; // Valid JSON
                } catch (e) {
                    // Abaikan jika bukan JSON valid, lanjut ke pengecekan reguler
                }
            }

            // Jalankan semua aturan Regex
            for (const [regex, lang, weight] of heuristics) {
                if (regex.test(code)) {
                    addScore(lang, weight);
                }
            }

            // Cari bahasa dengan skor paling tinggi
            let bestLang = 'text';
            let maxScore = 0;
            
            for (const [lang, score] of Object.entries(scores)) {
                if (score > maxScore) {
                    maxScore = score;
                    bestLang = lang;
                }
            }

            // Resolusi konflik internal JavaScript vs TypeScript
            if (bestLang === 'javascript' && scores['typescript'] > 0) {
                return 'typescript'; // Jika ada indikasi TS sedikit saja, jadikan TS
            }
            if (bestLang === 'c' && scores['cpp'] > 0) {
                return 'cpp'; // Jika ada fitur C++, timpa C
            }

            // Minimal butuh 2 poin untuk yakin, jika kurang berarti teks biasa
            return maxScore >= 2 ? bestLang : 'text';
        }

        // Parse custom language flag if any (e.g. --js, --py)
        let requestedLang = '';
        const firstArg = args[0]?.toLowerCase();
        if (firstArg && firstArg.startsWith('--')) {
            requestedLang = firstArg.slice(2);
        }

        // Check for quoted (replied) message
        const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
        let quotedMsg = contextInfo?.quotedMessage;

        if (quotedMsg) {
            if (quotedMsg.ephemeralMessage) quotedMsg = quotedMsg.ephemeralMessage.message;
            if (quotedMsg.viewOnceMessage) quotedMsg = quotedMsg.viewOnceMessage.message;
            if (quotedMsg.viewOnceMessageV2) quotedMsg = quotedMsg.viewOnceMessageV2.message;
            if (quotedMsg.documentWithCaptionMessage) quotedMsg = quotedMsg.documentWithCaptionMessage.message;
        }

        const docMsg = quotedMsg?.documentMessage;

        if (docMsg) {
            // ── QUOTED DOCUMENT BLOCK ──
            detectedTitle = docMsg.fileName || '';
            
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

            try {
                const quotedKey = {
                    remoteJid: from,
                    id: contextInfo.stanzaId,
                    participant: contextInfo.participant || msg.key.remoteJid
                };
                const mediaMsg = {
                    key: quotedKey,
                    message: { documentMessage: docMsg }
                };
                const buffer = await downloadMediaMessage(
                    mediaMsg,
                    'buffer',
                    {},
                    {
                        logger: console,
                        reuploadRequest: sock.updateMediaMessage
                    }
                );
                
                if (!buffer || buffer.length === 0) {
                    throw new Error('Dokumen kosong atau gagal diunduh.');
                }
                
                codeText = buffer.toString('utf-8');
                
                // Coba ambil ekstensi file
                const ext = detectedTitle.split('.').pop()?.toLowerCase();
                if (ext && langMap[ext]) {
                    language = langMap[ext];
                } else {
                    language = guessLanguage(codeText);
                }
            } catch (err) {
                console.error('[CODE] Failed to download document:', err);
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
                await sock.sendMessage(from, { text: `❌ Gagal memuat dokumen: ${err.message}` }, { quoted: msg });
                return;
            }
        } else if (quotedMsg) {
            // ── QUOTED TEXT/CONVERSATION BLOCK ──
            codeText = quotedMsg.conversation || quotedMsg.extendedTextMessage?.text || '';
            if (!codeText) {
                const mtype = Object.keys(quotedMsg).find(k => quotedMsg[k] && quotedMsg[k].caption);
                if (mtype) {
                    codeText = quotedMsg[mtype].caption;
                }
            }
            if (!codeText) {
                await sock.sendMessage(from, { text: '❌ Pesan yang dibalas tidak memiliki teks/konten kode!' }, { quoted: msg });
                return;
            }
            language = guessLanguage(codeText);
        } else {
            // ── DIRECT ARGUMENT BLOCK ──
            if (!args.length) {
                await sock.sendMessage(from, { 
                    text: `> ​​❌ Silakan masukkan teks atau kode setelah \`${usedPrefix}code\` atau reply pesan/dokumen yang berisi kode.\n> \u200B\u200BContoh: \`${usedPrefix}code console.log("Hello World")\`` 
                }, { quoted: msg });
                return;
            }

            if (requestedLang) {
                const flagIndex = text.indexOf(args[0]);
                codeText = text.slice(flagIndex + args[0].length).trim();
            } else {
                const commandPart = usedPrefix + 'code';
                codeText = text.slice(commandPart.length).trim();
            }
            language = guessLanguage(codeText);
        }

        // Override language if explicitly requested
        if (requestedLang) {
            language = requestedLang;
        }

        // ── DETEKSI JUDUL DARI KONTEN (JIKA BUKAN DOKUMEN) ──
        if (codeText && !docMsg) {
            const lines = codeText.split('\n');
            const firstLine = lines[0]?.trim();
            if (firstLine) {
                // 1. Coba deteksi file name (misal: // main.js, # app.py, /* index.js */)
                const fileCommentRegex = /^(?:\/\/\/|\/\/|#|--|\/\*)\s*(?:title:|filename:)?\s*([\w\s.-]+\.[a-zA-Z0-9]+)(?:\s*\*\/)?$/i;
                const fileMatch = firstLine.match(fileCommentRegex);
                if (fileMatch) {
                    detectedTitle = fileMatch[1].trim();
                    const ext = detectedTitle.split('.').pop()?.toLowerCase();
                    if (!requestedLang && ext && langMap[ext]) {
                        language = langMap[ext];
                    }
                } else {
                    // 2. Coba deteksi Label Title umum (misal: // Title: Hello World)
                    const titleCommentRegex = /^(?:\/\/\s*title:|\/\*\s*title:|#\s*title:)\s*(.+?)(?:\s*\*\/)?$/i;
                    const titleMatch = firstLine.match(titleCommentRegex);
                    if (titleMatch) {
                        detectedTitle = titleMatch[1].trim();
                    }
                }
            }
        }

        const resolvedLang = langMap[language] || language;

        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });
            
            const baileysPro = await initBaileys();
            const { generateCodeBlockContent } = baileysPro;

            let quotedContext = msg;
            if (quotedMsg) {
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
            }

            if (codeText.length > 10000) {
                const extMap = { javascript: 'js', python: 'py', json: 'json', html: 'html', css: 'css', bash: 'sh', typescript: 'ts' };
                const fileExt = extMap[resolvedLang] || 'txt';
                const fileName = `code_${Date.now().toString(36)}.${fileExt}`;
                await sock.sendMessage(from, {
                    document: Buffer.from(codeText, 'utf8'),
                    fileName,
                    mimetype: 'text/plain',
                    caption: `⚠️ *Kode melebihi batas 10.000 karakter* (${codeText.length.toLocaleString('id-ID')} karakter).\n> Dikirim via file dokumen untuk mencegah WhatsApp lag/crash.`
                }, { quoted: quotedContext });
                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
                return;
            }

            try {
                const { AIRich } = require('../../lib/MessageBuilder');
                const rich = new AIRich(sock)
                    .setTitle(detectedTitle || '')
                    .addCode(resolvedLang, codeText);

                await rich.send(from, { quoted: quotedContext, bypassDownload: true });
            } catch (builderErr) {
                // Fallback jika AIRich gagal
                const header = detectedTitle ? `💻 *${detectedTitle}* (${resolvedLang})\nㅤ\n` : '';
                const fallbackText = `${header}\`\`\`${resolvedLang}\n${codeText}\n\`\`\``;
                await sock.sendMessage(from, { text: fallbackText }, { quoted: msg });
            }
            
            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
        } catch (err) {
            console.error('[CODE] Error:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
            await sock.sendMessage(from, {
                text: `> ​​❌ *Gagal membuat code block*\n> \u200B\u200Bㅤ\n> \u200B\u200B_${err.message}_`
            }, { quoted: msg });
        }
    }
};
