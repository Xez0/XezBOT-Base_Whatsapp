'use strict';

const fs = require('fs');
const path = require('path');
const { sendButtons } = require('../../lib/interactive');

const IGNORED_DIRS = new Set([
    'node_modules',
    'local_modules',
    '.git',
    '.agents',
    '.freebuff',
    '.vscode',
    '.workbuddy-ai',
    '.x11media',
    'scratch',
    'scratch_alimd',
    'scratch_meowcaller',
    'temp',
    'temp_baileys',
    'auth_session',
    'chrome_profile',
    'lottie_unzipped',
    'mystery_lottie',
    '__pycache__',
    'APK WHATSAPP',
    'DEBUG'
]);

let _cachedCmdFileMap = null;
let _cachedCmdFileMapTime = 0;

/**
 * Bangun peta nama command / alias -> file absolut di src/commands/
 */
function getCommandFileMap() {
    const now = Date.now();
    if (_cachedCmdFileMap && (now - _cachedCmdFileMapTime < 30000)) {
        return _cachedCmdFileMap;
    }

    const map = new Map();
    const commandsDir = __dirname;
    const handlerPath = path.join(commandsDir, 'handler.js');

    // 1. Parse handler.js secara statik (menangkap semua alias di `const commands = { ... }`)
    try {
        if (fs.existsSync(handlerPath)) {
            const content = fs.readFileSync(handlerPath, 'utf8');
            const varToFile = new Map();

            // Tangkap: const xxx = require('./yyy') atau const { a, b: c } = require('./yyy')
            const reqRegex = /const\s+(\{[\s\S]*?\}|[a-zA-Z0-9_$]+)\s*=\s*require\(\s*['"]\.\/([^'"]+)['"]\s*\)/g;
            let m;
            while ((m = reqRegex.exec(content)) !== null) {
                const varPart = m[1].trim();
                const relReq = m[2].trim();
                const resolvedFile = path.resolve(commandsDir, relReq.endsWith('.js') ? relReq : `${relReq}.js`);
                if (!fs.existsSync(resolvedFile)) continue;

                if (varPart.startsWith('{') && varPart.endsWith('}')) {
                    const inner = varPart.slice(1, -1);
                    for (const token of inner.split(',')) {
                        const cleanToken = token.trim();
                        if (!cleanToken) continue;
                        const parts = cleanToken.split(':').map(s => s.trim());
                        const localName = parts[1] || parts[0];
                        if (localName) varToFile.set(localName, resolvedFile);
                    }
                } else {
                    varToFile.set(varPart, resolvedFile);
                }
            }

            // Tangkap isi blok `const commands = { ... };`
            const cmdBlockMatch = content.match(/const\s+commands\s*=\s*\{([\s\S]*?)\n\};/);
            if (cmdBlockMatch) {
                const block = cmdBlockMatch[1];
                // 'cmd': require('./file')
                const directReqRegex = /['"]([^'"]+)['"]\s*:\s*require\(\s*['"]\.\/([^'"]+)['"]\s*\)/g;
                while ((m = directReqRegex.exec(block)) !== null) {
                    const cmdKey = m[1].trim().toLowerCase();
                    const relReq = m[2].trim();
                    const resolvedFile = path.resolve(commandsDir, relReq.endsWith('.js') ? relReq : `${relReq}.js`);
                    if (fs.existsSync(resolvedFile)) {
                        map.set(cmdKey, resolvedFile);
                    }
                }
                // 'cmd': varName
                const varRefRegex = /['"]([^'"]+)['"]\s*:\s*([a-zA-Z0-9_$]+)/g;
                while ((m = varRefRegex.exec(block)) !== null) {
                    const cmdKey = m[1].trim().toLowerCase();
                    const varName = m[2].trim();
                    if (varToFile.has(varName)) {
                        map.set(cmdKey, varToFile.get(varName));
                    }
                }
            }
        }
    } catch (_) {}

    // 2. Scan file di src/commands/, Original/, dan Custom/ untuk name & aliases
    const subDirs = ['', 'Original', 'Custom'];
    for (const sub of subDirs) {
        const dirPath = sub ? path.join(commandsDir, sub) : commandsDir;
        if (!fs.existsSync(dirPath)) continue;
        let files = [];
        try { files = fs.readdirSync(dirPath); } catch (_) { continue; }
        for (const f of files) {
            if (!f.endsWith('.js') || f === 'handler.js' || f === 'handler_debug.js') continue;
            const fullPath = path.join(dirPath, f);
            try {
                const src = fs.readFileSync(fullPath, 'utf8');
                const nameMatch = src.match(/\bname\s*:\s*['"]([^'"]+)['"]/);
                if (nameMatch && nameMatch[1]) {
                    const k = nameMatch[1].trim().toLowerCase();
                    if (!map.has(k)) map.set(k, fullPath);
                }
                const aliasesMatch = src.match(/\baliases\s*:\s*\[([\s\S]*?)\]/);
                if (aliasesMatch && aliasesMatch[1]) {
                    const strRegex = /['"]([^'"]+)['"]/g;
                    let am;
                    while ((am = strRegex.exec(aliasesMatch[1])) !== null) {
                        const al = am[1].trim().toLowerCase();
                        if (al && !map.has(al)) map.set(al, fullPath);
                    }
                }
            } catch (_) {}
        }
    }

    _cachedCmdFileMap = map;
    _cachedCmdFileMapTime = now;
    return map;
}

function collectProjectFiles(rootDir, includeData = false) {
    const allFiles = [];
    function walk(dir, depth = 0) {
        if (depth > 6) return;
        let entries;
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
        for (const entry of entries) {
            const name = entry.name;
            if (IGNORED_DIRS.has(name)) continue;
            if (!includeData && name === 'data' && depth === 0) continue;
            if (name.startsWith('.') && name !== '.env' && name !== '.gitignore') continue;
            const full = path.join(dir, name);
            if (entry.isDirectory()) {
                walk(full, depth + 1);
            } else if (entry.isFile()) {
                const rel = path.relative(rootDir, full).replace(/\\/g, '/');
                allFiles.push({ full, rel, name });
            }
        }
    }
    walk(rootDir);
    return allFiles;
}

function findProjectFile(query) {
    if (!query) return null;
    let cleanQuery = query.trim().replace(/^['"`]+|['"`]+$/g, '').replace(/\\/g, '/').replace(/^\.\//, '');
    if (!cleanQuery) return null;

    const rootDir = process.cwd();
    const prefixes = ['', 'src/commands/', 'src/commands/Original/', 'src/commands/Custom/', 'src/lib/', 'src/services/', 'src/'];

    // 1. Direct exact path check (prioritas tertinggi)
    for (const prefix of prefixes) {
        const p1 = path.join(rootDir, prefix, cleanQuery);
        if (fs.existsSync(p1) && fs.statSync(p1).isFile()) {
            try { return fs.realpathSync.native(p1); } catch (_) { return path.resolve(p1); }
        }
        if (!path.extname(cleanQuery)) {
            const p2 = path.join(rootDir, prefix, cleanQuery + '.js');
            if (fs.existsSync(p2) && fs.statSync(p2).isFile()) {
                try { return fs.realpathSync.native(p2); } catch (_) { return path.resolve(p2); }
            }
        }
    }

    const includeData = cleanQuery.toLowerCase().startsWith('data/');
    const allFiles = collectProjectFiles(rootDir, includeData);

    const qExt = path.extname(cleanQuery);
    const qHasExt = Boolean(qExt);
    const qWithJs = qHasExt ? cleanQuery : `${cleanQuery}.js`;
    const qBase = path.basename(cleanQuery);
    const qBaseLower = qBase.toLowerCase();
    const qBaseWithJs = path.basename(qWithJs);
    const qBaseWithJsLower = qBaseWithJs.toLowerCase();
    const qStem = qHasExt ? path.basename(qBase, qExt) : qBase;
    const qStemLower = qStem.toLowerCase();
    const qDir = path.dirname(cleanQuery) === '.' ? '' : path.dirname(cleanQuery).toLowerCase();
    const qAlphaNum = qStemLower.replace(/[^a-z0-9]/g, '');

    // 2. Score all files across the project (HANYA file yang benar-benar cocok nama/stem/path)
    const scored = [];
    for (const f of allFiles) {
        let score = 0;
        const fRelLower = f.rel.toLowerCase();
        const fNameLower = f.name.toLowerCase();
        const fExt = path.extname(f.name).toLowerCase();
        const fStem = fExt ? path.basename(f.name, path.extname(f.name)) : f.name;
        const fStemLower = fStem.toLowerCase();
        const fAlphaNum = fStemLower.replace(/[^a-z0-9]/g, '');

        if (qDir && !fRelLower.includes(qDir)) continue;

        // Jika user secara eksplisit menulis ekstensi (mis. .json / .py / .js), jangan cocokkan ke file berekstensi beda
        if (qHasExt && fExt !== qExt.toLowerCase()) continue;

        // Exact relative path match
        if (f.rel === cleanQuery || f.rel === qWithJs) score += 1000;
        else if (fRelLower === cleanQuery.toLowerCase() || fRelLower === qWithJs.toLowerCase()) score += 800;

        // Exact filename match
        if (f.name === qBase || f.name === qBaseWithJs) score += 600;
        else if (fStem === qStem) score += 550;
        else if (fNameLower === qBaseLower || fNameLower === qBaseWithJsLower) score += 450;
        else if (fStemLower === qStemLower) score += 350;
        else if (qAlphaNum.length >= 2 && fAlphaNum === qAlphaNum) score += 200;

        // PENTING: Bonus kemiripan huruf besar/kecil & prioritas folder HANYA ditambahkan jika score > 0!
        if (score > 0) {
            let caseBonus = 0;
            for (let i = 0; i < Math.min(qBase.length, f.name.length); i++) {
                if (qBase[i] === f.name[i]) caseBonus += 5;
            }
            score += caseBonus;

            if (fRelLower.startsWith('src/commands/')) score += 40;
            else if (fRelLower.startsWith('src/lib/')) score += 30;
            else if (fRelLower.startsWith('src/services/')) score += 25;
            else if (fRelLower.startsWith('src/')) score += 20;

            scored.push({ file: f.full, rel: f.rel, score });
        }
    }

    if (scored.length > 0) {
        scored.sort((a, b) => b.score - a.score);
        return scored[0].file;
    }

    // 3. Fallback: Cek apakah query adalah nama command atau alias (contoh: `.sf tomp3.js` -> `src/commands/caudio.js`)
    if (!qDir || qDir === 'src/commands' || qDir === 'commands') {
        const cmdLookupKey = qStemLower.replace(/^\./, '');
        const cmdMap = getCommandFileMap();
        if (cmdMap.has(cmdLookupKey)) {
            const cmdFile = cmdMap.get(cmdLookupKey);
            if (fs.existsSync(cmdFile) && fs.statSync(cmdFile).isFile()) {
                return path.resolve(cmdFile);
            }
        }
    }

    return null;
}

/**
 * Cari saran file/command terdekat jika file tidak ditemukan
 */
function getSuggestions(query, limit = 5) {
    if (!query) return [];
    const clean = query.trim().toLowerCase().replace(/^\./, '').replace(/\.js$/i, '');
    if (!clean) return [];

    const suggestions = new Set();
    const rootDir = process.cwd();
    const allFiles = collectProjectFiles(rootDir, false);

    for (const f of allFiles) {
        const nameLower = f.name.toLowerCase();
        const stemLower = nameLower.replace(/\.[^.]+$/, '');
        if (stemLower.includes(clean) || clean.includes(stemLower)) {
            suggestions.add(f.rel.startsWith('src/commands/') ? f.name : f.rel);
            if (suggestions.size >= limit) break;
        }
    }

    if (suggestions.size < limit) {
        const cmdMap = getCommandFileMap();
        for (const [cmdName, fileFull] of cmdMap.entries()) {
            if (cmdName.includes(clean) || clean.includes(cmdName)) {
                suggestions.add(`${cmdName} (${path.basename(fileFull)})`);
                if (suggestions.size >= limit) break;
            }
        }
    }

    return [...suggestions].slice(0, limit);
}

const formatWaSize = (b) => {
    if (b < 1000) return `${b} B`;
    if (b < 1000 * 1000) return `${(b / 1000).toFixed(1).replace('.', ',')} kB`;
    if (b < 1000 * 1000 * 1000) return `${(b / (1000 * 1000)).toFixed(1).replace('.', ',')} MB`;
    return `${(b / (1000 * 1000 * 1000)).toFixed(1).replace('.', ',')} GB`;
};

const mimeMap = {
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.cjs': 'text/javascript',
    '.ts': 'text/plain',
    '.py': 'text/x-python',
    '.sh': 'text/x-sh',
    '.md': 'text/markdown',
    '.html': 'text/html',
    '.css': 'text/css',
    '.json': 'application/json',
    '.txt': 'text/plain',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.mp3': 'audio/mp4',
    '.ogg': 'audio/ogg',
    '.pdf': 'application/pdf',
    '.zip': 'application/zip'
};

if (!global._sfSessions) global._sfSessions = new Map();
if (!global._sfConsumedTokens) global._sfConsumedTokens = new Map();

function clearSession(session) {
    if (!global._sfSessions) return;
    if (!session) {
        global._sfSessions.clear();
        delete global._sfLastSession;
        return;
    }
    for (const [k, v] of global._sfSessions.entries()) {
        if (v && (v.token === session.token || v === session)) {
            global._sfSessions.delete(k);
        }
    }
    if (global._sfLastSession && (global._sfLastSession.token === session.token || global._sfLastSession === session)) {
        delete global._sfLastSession;
    }
}

function consumeSessionToken(session, decision) {
    if (!session) return;
    if (session.token) {
        global._sfConsumedTokens.set(session.token, {
            decision,
            fileName: session.fileName,
            timestamp: Date.now()
        });
        if (global._sfConsumedTokens.size > 200) {
            const oldestKey = global._sfConsumedTokens.keys().next().value;
            if (oldestKey) global._sfConsumedTokens.delete(oldestKey);
        }
    }
    clearSession(session);
}

function getSessionFor(sender, from, token) {
    const now = Date.now();

    // 1. Jika ada token eksplisit (dari tombol), wajib cocokkan token tersebut
    if (token) {
        if (global._sfSessions) {
            const byToken = global._sfSessions.get(`token:${token}`);
            if (byToken) return byToken;
            for (const [, s] of global._sfSessions.entries()) {
                if (s && s.token === token) return s;
            }
        }
        if (global._sfLastSession && global._sfLastSession.token === token) {
            return global._sfLastSession;
        }
        return null;
    }

    if (!global._sfSessions || !global._sfSessions.size) return null;

    // 2. Cocokkan sesi pada chat yang SAMA (from) terlebih dahulu agar tidak nyasar antar grup/chat
    if (from && global._sfSessions.has(from)) {
        const s = global._sfSessions.get(from);
        if (s && (!s.expiresAt || now <= s.expiresAt)) return s;
    }

    for (const [, sess] of global._sfSessions.entries()) {
        if (sess && sess.from === from && (!sess.expiresAt || now <= sess.expiresAt)) {
            return sess;
        }
    }

    // 3. Fallback ke sender hanya jika di chat yang sama atau tidak ada info from
    if (sender && global._sfSessions.has(sender)) {
        const s = global._sfSessions.get(sender);
        if (s && (!from || s.from === from) && (!s.expiresAt || now <= s.expiresAt)) return s;
    }

    return null;
}

async function handleReply({ sock, from, sender, text, msg, isOwner }) {
    if (!isOwner) return false;
    if (!global._sfSessions || !global._sfSessions.size) return false;

    const clean = (text || '').trim().toLowerCase();
    const isYes = ['ya', 'yes', 'y', 'iya', 'kirim'].includes(clean);
    const isNo = ['tidak', 'no', 'n', 'batal', 'cancel', 'ga', 'gak'].includes(clean);

    if (!isYes && !isNo) return false;

    const session = getSessionFor(sender, from);
    if (!session) return false;

    if (session.expiresAt && Date.now() > session.expiresAt) {
        clearSession(session);
        await sock.sendMessage(from, { text: '⚠️ *Sesi konfirmasi pengiriman file sudah kadaluarsa.*' }, { quoted: msg, isOwner: true });
        return true;
    }

    consumeSessionToken(session, isYes ? 'yes' : 'no');

    if (isNo) {
        await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
        await sock.sendMessage(from, { text: '❌ *Pengiriman file dibatalkan.*' }, { quoted: msg, isOwner: true });
        return true;
    }

    if (isYes) {
        if (!fs.existsSync(session.filePath) || !fs.statSync(session.filePath).isFile()) {
            await sock.sendMessage(from, { text: `❌ File \`${session.fileName}\` sudah tidak ada di server!` }, { quoted: msg, isOwner: true });
            return true;
        }

        await sock.sendMessage(from, { react: { text: '📄', key: msg.key } }).catch(() => {});
        try {
            await sock.sendMessage(from, {
                document: fs.readFileSync(session.filePath),
                fileName: session.fileName,
                mimetype: session.mimetype,
                caption: `📄 *File:* \`${session.fileName}\` (${session.sizeFormatted})\n📁 *Path:* \`${session.relPath}\``
            }, { quoted: msg, isOwner: true });
            console.log(`[SF] File ${session.fileName} successfully sent via text reply to ${from}`);
        } catch (sendErr) {
            console.error('[SF ERROR] Failed to send document via text reply:', sendErr);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim dokumen: ${sendErr.message || sendErr}` }, { quoted: msg, isOwner: true });
        }
        return true;
    }

    return false;
}

module.exports = {
    name: 'sf',
    aliases: ['sendfile', 'getf', 'file'],
    ownerOnly: true,
    description: 'Kirim file dari server bot dengan konfirmasi Ya/Tidak (Owner Only)',
    findProjectFile,
    getCommandFileMap,
    handleReply,
    async execute({ sock, from, msg, args = [], isOwner, isGcTrust, sender }) {
        if (!isOwner && !isGcTrust) return;

        const subCmd = (args[0] || '').toLowerCase();

        // Subcommand konfirmasi dari tombol atau chat: .sf confirm yes/no [token] atau .sf yes/no/ya/tidak
        if (['confirm', 'yes', 'no', 'ya', 'tidak', 'batal'].includes(subCmd)) {
            let action = (args[1] || '').toLowerCase();
            let token = args[2] || null;
            if (!action) {
                if (subCmd === 'yes' || subCmd === 'ya') action = 'yes';
                if (subCmd === 'no' || subCmd === 'tidak' || subCmd === 'batal') action = 'no';
            } else if (!['yes', 'no', 'ya', 'tidak', 'batal'].includes(action)) {
                token = action;
                action = (subCmd === 'yes' || subCmd === 'ya') ? 'yes' : ((subCmd === 'no' || subCmd === 'tidak' || subCmd === 'batal') ? 'no' : '');
            }

            console.log(`[SF] Handling confirmation action: "${action}" (token: ${token}) from ${from}`);

            // Cek apakah token ini sudah pernah diklik / diproses sebelumnya
            if (token && global._sfConsumedTokens && global._sfConsumedTokens.has(token)) {
                const prev = global._sfConsumedTokens.get(token);
                const prevLabel = prev.decision === 'yes' ? `Sudah dikirim (\`${prev.fileName}\`)` : 'Sudah dibatalkan';
                return sock.sendMessage(from, {
                    text: `ℹ️ *Sesi konfirmasi ini sudah selesai sebelumnya:* ${prevLabel}.`
                }, { quoted: msg });
            }

            const session = getSessionFor(sender, from, token);

            if (!session) {
                console.log('[SF] Sesi konfirmasi tidak ditemukan di memory.');
                return sock.sendMessage(from, { text: '⚠️ *Sesi konfirmasi tidak ditemukan atau sudah kadaluarsa.*' }, { quoted: msg });
            }

            if (session.expiresAt && Date.now() > session.expiresAt) {
                clearSession(session);
                return sock.sendMessage(from, { text: '⚠️ *Sesi konfirmasi sudah kadaluarsa.* Silakan ulangi perintah `.sf`.' }, { quoted: msg });
            }

            consumeSessionToken(session, (action === 'yes' || action === 'ya') ? 'yes' : 'no');

            if (action === 'no' || action === 'tidak' || action === 'batal') {
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                return sock.sendMessage(from, { text: '❌ *Pengiriman file dibatalkan.*' }, { quoted: msg });
            }

            if (action === 'yes' || action === 'ya') {
                if (!fs.existsSync(session.filePath) || !fs.statSync(session.filePath).isFile()) {
                    return sock.sendMessage(from, { text: `❌ File \`${session.fileName}\` sudah tidak ada di server!` }, { quoted: msg });
                }

                await sock.sendMessage(from, { react: { text: '📄', key: msg.key } }).catch(() => {});
                try {
                    await sock.sendMessage(from, {
                        document: fs.readFileSync(session.filePath),
                        fileName: session.fileName,
                        mimetype: session.mimetype,
                        caption: `📄 *File:* \`${session.fileName}\` (${session.sizeFormatted})\n📁 *Path:* \`${session.relPath}\``
                    }, { quoted: msg });
                    console.log(`[SF] File ${session.fileName} successfully sent to ${from}`);
                } catch (sendErr) {
                    console.error('[SF ERROR] Failed to send document:', sendErr);
                    await sock.sendMessage(from, { text: `❌ Gagal mengirim dokumen: ${sendErr.message || sendErr}` }, { quoted: msg });
                }
                return;
            }
            return;
        }

        const autoConfirm = args.some(a => /^(?:-y|--yes|--force|-f)$/i.test(a));
        const filteredTargetArgs = args.filter(a => !/^(?:-y|--yes|--force|-f)$/i.test(a));
        const target = filteredTargetArgs.join(' ').trim();

        if (!target) {
            return sock.sendMessage(from, { 
                text: '❌ *Format Salah!*\n\n💡 *Gunakan:*\n• `.sf <nama_file / nama_command>` -> Konfirmasi kirim file ke WhatsApp\n• `.sf <nama_file> -y` -> Langsung kirim tanpa konfirmasi\n• Untuk simpan/buat file dari kode gunakan: `.cf <nama_file>`\n\n*Contoh:*\n• `.sf tomp3.js` (otomatis mendeteksi `caudio.js`)\n• `.sf sBPR-2`\n• `.sf tes-sbpr-2 -y`' 
            }, { quoted: msg });
        }

        const resolved = findProjectFile(target);

        // ── MODE SEND FILE: Konfirmasi Ya / Tidak ──
        if (!resolved || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
            const suggestions = getSuggestions(target);
            const suggestText = suggestions.length > 0
                ? `\n\n🔍 *Mungkin maksud Anda:*\n${suggestions.map(s => `• \`${s}\``).join('\n')}`
                : '';
            return sock.sendMessage(from, { 
                text: `❌ File atau command \`${target}\` tidak ditemukan di server!${suggestText}\n\n💡 _Tips: Bisa tulis nama file seperti \`.sf caudio.js\`, nama command seperti \`.sf tomp3\`, atau path seperti \`.sf src/index.js\`_` 
            }, { quoted: msg });
        }

        const fileName = path.basename(resolved);
        const ext = path.extname(resolved).toLowerCase();
        const mimetype = mimeMap[ext] || 'application/octet-stream';
        const bytes = fs.statSync(resolved).size;
        const sizeFormatted = formatWaSize(bytes);
        const relPath = path.relative(process.cwd(), resolved).replace(/\\/g, '/');

        const cleanTargetStem = path.basename(target).replace(/^\./, '').replace(/\.[^.]+$/, '').toLowerCase();
        const resolvedStem = fileName.replace(/\.[^.]+$/, '').toLowerCase();
        const isAliasMatch = cleanTargetStem && cleanTargetStem !== resolvedStem;
        const aliasInfoLine = isAliasMatch ? `\n• *Command:* \`.${cleanTargetStem}\` → \`${fileName}\`` : '';

        // Jika user memakai flag -y, langsung kirim tanpa konfirmasi
        if (autoConfirm) {
            await sock.sendMessage(from, { react: { text: '📄', key: msg.key } }).catch(() => {});
            try {
                await sock.sendMessage(from, {
                    document: fs.readFileSync(resolved),
                    fileName,
                    mimetype,
                    caption: `📄 *File:* \`${fileName}\` (${sizeFormatted})${isAliasMatch ? `\n🔗 *Command:* \`.${cleanTargetStem}\`` : ''}\n📁 *Path:* \`${relPath}\``
                }, { quoted: msg });
                console.log(`[SF] File ${fileName} successfully sent immediately via -y to ${from}`);
            } catch (sendErr) {
                console.error('[SF ERROR] Failed to send document:', sendErr);
                await sock.sendMessage(from, { text: `❌ Gagal mengirim dokumen: ${sendErr.message || sendErr}` }, { quoted: msg });
            }
            return;
        }

        // Hapus sesi lama di chat yang sama sebelum membuat sesi baru
        const prevSession = getSessionFor(sender, from);
        if (prevSession) clearSession(prevSession);

        // Simpan sesi konfirmasi
        const sessionToken = Math.random().toString(36).substring(2, 8);
        const now = Date.now();
        const sessionData = {
            token: sessionToken,
            filePath: resolved,
            fileName,
            relPath,
            sizeFormatted,
            mimetype,
            sender,
            from,
            timestamp: now,
            expiresAt: now + 120000
        };

        global._sfSessions.set(`token:${sessionToken}`, sessionData);
        if (from) global._sfSessions.set(from, sessionData);
        if (sender) global._sfSessions.set(sender, sessionData);
        global._sfLastSession = sessionData;

        // Auto expire setelah 2 menit
        setTimeout(() => {
            const cur = global._sfSessions?.get(`token:${sessionToken}`);
            if (cur && cur.token === sessionToken) {
                clearSession(cur);
            }
        }, 120000);

        const confirmText = 
`📄 *K O N F I R M A S I   K I R I M   F I L E*

Apakah Anda yakin ingin mengirim file berikut?

• *File:* \`${fileName}\`${aliasInfoLine}
• *Ukuran:* \`${sizeFormatted}\`
• *Path:* \`${relPath}\`

💡 _Tekan tombol di bawah atau ketik *Ya* / *Tidak*._`.trim();

        const buttons = [
            {
                type: 'quick_reply',
                display_text: '✅ Ya',
                id: `.sf confirm yes ${sessionToken}`
            },
            {
                type: 'quick_reply',
                display_text: '❌ Tidak',
                id: `.sf confirm no ${sessionToken}`
            }
        ];

        try {
            await sendButtons(sock, from, {
                body: confirmText,
                footer: 'XezBOT • Send File Confirmation',
                buttons,
                quoted: msg
            });
        } catch (err) {
            console.error('[SF] sendButtons error, fallback to text:', err.message);
            await sock.sendMessage(from, {
                text: `${confirmText}\n\n• Ketik \`.sf yes\` untuk kirim\n• Ketik \`.sf no\` untuk batal`
            }, { quoted: msg });
        }
    }
};

