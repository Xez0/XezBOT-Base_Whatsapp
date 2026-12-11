/**
 * PDF Maker — XezBOT
 * 
 * Mode Instan:  .pdf (reply gambar) → langsung jadi PDF 1 halaman
 * Mode Multi:   .pdf start → mulai sesi → kirim gambar → .pdf done → compile
 * 
 * Dependency: pdfkit (npm install pdfkit --legacy-peer-deps)
 */
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { runWithLimit } = require('../../lib/concurrency');

const TEMP_DIR = path.join(__dirname, '../../temp');
if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });

// ========================================
//  SESSION STORAGE
// ========================================
if (!global.pdfSessions) global.pdfSessions = new Map();

const MAX_PAGES = 30;
const SESSION_TIMEOUT = 5 * 60 * 1000; // 5 menit

// Helper untuk normalisasi JID menjadi nomor telepon saja
const getSenderNumber = (jid) => jid ? jid.split('@')[0].split(':')[0] : '';

// Helper untuk unwrap pesan terbungkus (ephemeral, view-once, dll)
function getRealMessage(message) {
    if (!message) return null;
    if (message.ephemeralMessage) return getRealMessage(message.ephemeralMessage.message);
    if (message.viewOnceMessage) return getRealMessage(message.viewOnceMessage.message);
    if (message.viewOnceMessageV2) return getRealMessage(message.viewOnceMessageV2.message);
    if (message.documentWithCaptionMessage) return getRealMessage(message.documentWithCaptionMessage.message);
    return message;
}

// ========================================
//  HELPERS
// ========================================

/**
 * Download gambar dari pesan (langsung atau reply).
 */
async function downloadImage(msg, imageMessage, quotedMsg) {
    const realMsg = getRealMessage(msg.message);
    const mediaMsg = (imageMessage === realMsg?.imageMessage)
        ? msg
        : { ...msg, message: { imageMessage: quotedMsg?.imageMessage || imageMessage } };
    return await downloadMediaMessage(mediaMsg, 'buffer', {});
}

/**
 * Generate PDF dari array path file gambar menggunakan pdfkit.
 * Membaca langsung dari disk (sangat hemat RAM).
 */
async function generatePdf(imagePaths, title) {
    let PDFDocument;
    try {
        PDFDocument = require('pdfkit');
    } catch {
        throw new Error('Module "pdfkit" belum terinstall. Jalankan: npm install pdfkit --legacy-peer-deps');
    }

    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ autoFirstPage: false, margin: 0 });
        const buffers = [];
        doc.on('data', chunk => buffers.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', reject);

        const A4_W = 595.28;
        const A4_H = 841.89;
        let addedPages = 0;

        for (const imgPath of imagePaths) {
            try {
                if (!fs.existsSync(imgPath)) continue;
                const img = doc.openImage(imgPath);
                
                // Hitung posisi gambar agar terpusat di halaman A4
                const ratio = Math.min(A4_W / img.width, A4_H / img.height);
                const scaledW = img.width * ratio;
                const scaledH = img.height * ratio;
                const x = (A4_W - scaledW) / 2;
                const y = (A4_H - scaledH) / 2;

                doc.addPage({ size: [A4_W, A4_H], margin: 0 });
                doc.image(img, x, y, { width: scaledW, height: scaledH });
                addedPages++;
            } catch (err) {
                console.error('[PDF] Error menambahkan gambar ke PDF:', err.message);
            }
        }

        if (addedPages === 0) {
            reject(new Error('Tidak ada gambar yang berhasil ditambahkan ke PDF'));
            return;
        }

        doc.end();
    });
}

/**
 * Bersihkan sesi PDF user dan berkas sementara di disk.
 */
function cleanupSession(sender) {
    const senderNumber = getSenderNumber(sender);
    const session = global.pdfSessions.get(senderNumber);
    if (session) {
        if (session.timeout) clearTimeout(session.timeout);
        
        try {
            if (session.dir && fs.existsSync(session.dir)) {
                const files = fs.readdirSync(session.dir);
                for (const file of files) {
                    const filePath = path.join(session.dir, file);
                    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
                }
                fs.rmdirSync(session.dir);
                console.log(`[PDF] Sesi folder dihapus: ${session.dir}`);
            }
        } catch (e) {
            console.error('[PDF] Error membersihkan folder sesi:', e.message);
        }
        
        global.pdfSessions.delete(senderNumber);
    }
}

/**
 * Set (atau reset) auto-timeout untuk sesi PDF.
 */
function resetSessionTimeout(sender, from, sock) {
    const senderNumber = getSenderNumber(sender);
    const session = global.pdfSessions.get(senderNumber);
    if (!session) return;

    if (session.timeout) clearTimeout(session.timeout);

    session.timeout = setTimeout(() => {
        if (global.pdfSessions.has(senderNumber)) {
            cleanupSession(senderNumber);
            sock.sendMessage(from, {
                text: `> ​​⏳ *S E S I   E X P I R E D*\n> \u200B\u200B_Sesi PDF otomatis dibatalkan karena tidak ada aktivitas selama 5 menit._`
            }).catch(() => {});
        }
    }, SESSION_TIMEOUT);
}

// ========================================
//  COMMAND
// ========================================
module.exports = {
    name: 'pdf',
    description: 'Buat PDF dari gambar (instan atau multi-halaman)',

    async execute({ sock, from, msg, args, usedPrefix, sender }) {
        const sub = (args[0] || '').toLowerCase();
        const realMsg = getRealMessage(msg.message);
        const quotedMsg = getRealMessage(realMsg?.extendedTextMessage?.contextInfo?.quotedMessage);
        const imageMessage = realMsg?.imageMessage || quotedMsg?.imageMessage;
        const senderNumber = getSenderNumber(sender);

        // Ambil judul dari argumen (abaikan sub-command keywords)
        const keywords = ['start', 'mulai', 'done', 'selesai', 'cancel', 'batal'];
        const title = args.filter(a => !keywords.includes(a.toLowerCase())).join(' ').trim();

        // ══════════════════════════════════════════
        //  .pdf done / .pdf selesai → Compile PDF
        // ══════════════════════════════════════════
        if (sub === 'done' || sub === 'selesai') {
            const session = global.pdfSessions.get(senderNumber);
            if (!session) {
                await sock.sendMessage(from, {
                    text: `> ​​❌ _Tidak ada sesi PDF aktif._\n> \u200B\u200B_Mulai dengan_ \`${usedPrefix}pdf start\``
                }, { quoted: msg });
                return;
            }

            if (session.pages.length === 0) {
                await sock.sendMessage(from, {
                    text: `> ​​❌ _Sesi PDF kosong. Tambahkan gambar dulu dengan mengirim/reply gambar ke bot._`
                }, { quoted: msg });
                return;
            }

            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

            try {
                await runWithLimit('encode', sender, async () => {
                    // Tunggu hingga semua halaman yang tidak gagal selesai diunduh (max 10 detik)
                    let waitAttempts = 0;
                    while (session.pages.some(p => !p.ready && !p.failed) && waitAttempts < 20) {
                        await new Promise(r => setTimeout(r, 500));
                        waitAttempts++;
                    }

                    // Hanya gunakan halaman yang berhasil diunduh (ready === true)
                    const activePages = session.pages.filter(p => p.ready && !p.failed);
                    if (activePages.length === 0) {
                        throw new Error('Tidak ada gambar yang berhasil diunduh untuk PDF ini');
                    }

                    const progressMsg = await sock.sendMessage(from, {
                        text: `> ​​⏳ *Membuat PDF ${activePages.length} halaman...*`
                    }, { quoted: msg });

                    const paths = activePages.map(p => p.path);
                    const pdfBuffer = await generatePdf(paths, session.title);
                    const fileName = `${session.title || 'XezBOT_PDF'}.pdf`;

                    let jpegThumbnail;
                    let thumbnailWidth = 0;
                    let thumbnailHeight = 0;
                    try {
                        const Jimp = require('jimp');
                        const img = await Jimp.read(paths[0]);
                        img.cover(300, 300).quality(50); // Resize and crop to exactly 300x300 for mobile compatibility
                        thumbnailWidth = 300;
                        thumbnailHeight = 300;
                        jpegThumbnail = await img.getBufferAsync(Jimp.MIME_JPEG);
                    } catch (e) {
                        console.error('[PDF] Thumbnail error:', e);
                    }

                    const sendOptions = {
                        document: pdfBuffer,
                        mimetype: 'application/pdf',
                        fileName: fileName,
                        pageCount: activePages.length,
                        caption: `✅ *P D F   B E R H A S I L !*\nㅤ\n📄 *File:* ${fileName}\n📑 *Halaman:* ${activePages.length}\nㅤ\n_Powered by XezBOT_`
                    };
                    
                    if (jpegThumbnail) {
                        sendOptions.jpegThumbnail = jpegThumbnail;
                        sendOptions.thumbnailWidth = thumbnailWidth;
                        sendOptions.thumbnailHeight = thumbnailHeight;
                    }

                    await sock.sendMessage(from, sendOptions, { quoted: msg });

                    await sock.sendMessage(from, { text: '> ✅ *Selesai!*', edit: progressMsg.key });
                    await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
                });
            } catch (err) {
                console.error('[PDF] Compile error:', err);
                await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
                if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
                    await sock.sendMessage(from, { text: `> ​​⏳ *B O T   S I B U K*\n> \u200B\u200B_${err.message}_` }, { quoted: msg });
                } else {
                    await sock.sendMessage(from, { text: `> ​​❌ *G A G A L*\n> \u200B\u200B_Gagal membuat PDF: ${err.message}_` }, { quoted: msg });
                }
            } finally {
                cleanupSession(senderNumber);
            }
            return;
        }

        // ══════════════════════════════════════════
        //  .pdf cancel / .pdf batal → Cancel Session
        // ══════════════════════════════════════════
        if (sub === 'cancel' || sub === 'batal') {
            const session = global.pdfSessions.get(senderNumber);
            if (!session) {
                await sock.sendMessage(from, {
                    text: `> ​​ℹ️ _Tidak ada sesi PDF aktif untuk dibatalkan._`
                }, { quoted: msg });
                return;
            }
            cleanupSession(senderNumber);
            await sock.sendMessage(from, {
                text: `> ​​🗑️ *S E S I   D I B A T A L K A N*\n> \u200B\u200B_Sesi PDF telah dihapus._`
            }, { quoted: msg });
            return;
        }

        // ══════════════════════════════════════════
        //  .pdf start → Start Multi-Page Session
        // ══════════════════════════════════════════
        if (sub === 'start' || sub === 'mulai') {
            cleanupSession(senderNumber);

            const sessionUuid = crypto.randomBytes(4).toString('hex');
            const sessionDir = path.join(TEMP_DIR, `pdf_${senderNumber}_${sessionUuid}`);
            if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

            const session = {
                from,
                dir: sessionDir,
                pages: [],
                title: title || 'XezBOT_PDF',
                lastActivity: Date.now(),
                timeout: null
            };

            // Jika user juga reply gambar, tambahkan sebagai halaman pertama
            if (imageMessage) {
                const pagePath = path.join(sessionDir, `page_${msg.key.id}.bin`);
                const pageObj = { path: pagePath, msgId: msg.key.id, ready: false };
                session.pages.push(pageObj);

                // Download in background
                downloadImage(msg, imageMessage, quotedMsg).then(buffer => {
                    if (buffer && buffer.length > 100) {
                        fs.writeFileSync(pagePath, buffer);
                        pageObj.ready = true;
                        sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
                    } else {
                        pageObj.failed = true;
                        sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                    }
                }).catch(e => {
                    console.error('[PDF] Error download halaman pertama:', e.message);
                    pageObj.failed = true;
                    sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                });
            }

            global.pdfSessions.set(senderNumber, session);
            resetSessionTimeout(senderNumber, from, sock);

            const pageInfo = session.pages.length > 0
                ? `\n> \u200B\u200B✅ _Halaman 1 sudah ditambahkan!_`
                : '';

            await sock.sendMessage(from, {
                text: `> ​​📚 *S E S I   P D F   D I M U L A I*\n> \u200B\u200Bㅤ\n> \u200B\u200B📝 *Judul:* ${session.title}${pageInfo}\n> \u200B\u200Bㅤ\n> \u200B\u200B_Kirim gambar langsung (tanpa prefix) untuk menambah halaman (maks ${MAX_PAGES})._\n> \u200B\u200B_Setiap gambar yang sukses akan mendapatkan reaksi ✅ dari bot._\n> \u200B\u200Bㅤ\n> \u200B\u200B\`• ${usedPrefix}pdf done\` ➔ Buat PDF\n> \u200B\u200B\`• ${usedPrefix}pdf cancel\` ➔ Batalkan\n> \u200B\u200B\`• React ❌\` pada gambar ➔ Hapus halaman tersebut\n> \u200B\u200Bㅤ\n> \u200B\u200B⏳ _Sesi otomatis expired setelah 5 menit._`
            }, { quoted: msg });

            if (imageMessage) {
                await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });
            }
            return;
        }

        // ══════════════════════════════════════════
        //  Active session + image → Add Page
        // ══════════════════════════════════════════
        const session = global.pdfSessions.get(senderNumber);

        if (session && imageMessage) {
            if (session.pages.length >= MAX_PAGES) {
                await sock.sendMessage(from, {
                    text: `> ​​⚠️ _Batas maksimal ${MAX_PAGES} halaman tercapai._\n> \u200B\u200B_Ketik_ \`${usedPrefix}pdf done\` _untuk membuat PDF._`
                }, { quoted: msg });
                return;
            }

            const pagePath = path.join(session.dir, `page_${msg.key.id}.bin`);
            const pageObj = { path: pagePath, msgId: msg.key.id, ready: false };
            session.pages.push(pageObj);
            session.lastActivity = Date.now();
            resetSessionTimeout(senderNumber, from, sock);

            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

            // Download in background
            downloadImage(msg, imageMessage, quotedMsg).then(buffer => {
                if (buffer && buffer.length > 100) {
                    fs.writeFileSync(pagePath, buffer);
                    pageObj.ready = true;
                    sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
                } else {
                    pageObj.failed = true;
                    sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                }
            }).catch(err => {
                console.error('[PDF] Error menambahkan halaman:', err);
                pageObj.failed = true;
                sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            });
            return;
        }

        // ══════════════════════════════════════════
        //  Active session + no image → Show Status
        // ══════════════════════════════════════════
        if (session && !imageMessage) {
            await sock.sendMessage(from, {
                text: `> ​​📄 *S E S I   P D F   A K T I F*\n> \u200B\u200Bㅤ\n> \u200B\u200B📝 *Judul:* ${session.title}\n> \u200B\u200B📑 *Halaman:* ${session.pages.length}/${MAX_PAGES}\n> \u200B\u200Bㅤ\n> \u200B\u200B_Kirim gambar langsung (tanpa prefix) untuk menambah halaman._\n> \u200B\u200B\`• ${usedPrefix}pdf done\` ➔ Buat PDF\n> \u200B\u200B\`• ${usedPrefix}pdf cancel\` ➔ Batalkan`
            }, { quoted: msg });
            return;
        }

        // ══════════════════════════════════════════
        //  No session + no image → Show Usage
        // ══════════════════════════════════════════
        if (!imageMessage) {
            await sock.sendMessage(from, {
                text: `> ​​📄 *P D F   M A K E R*\n> \u200B\u200Bㅤ\n> \u200B\u200B┌─── 📋 *Mode Instan*\n> \u200B\u200B│ Reply gambar dengan \`${usedPrefix}pdf\`\n> \u200B\u200B│ → Langsung jadi PDF 1 halaman\n> \u200B\u200B└───\n> \u200B\u200Bㅤ\n> \u200B\u200B┌─── 📚 *Mode Multi-Halaman*\n> \u200B\u200B│ \`${usedPrefix}pdf start\` → Mulai sesi\n> \u200B\u200B│ Kirim gambar langsung → Tambah\n> \u200B\u200B│ \`${usedPrefix}pdf done\` → Buat PDF\n> \u200B\u200B│ \`${usedPrefix}pdf cancel\` → Batalkan\n> \u200B\u200B└───\n> \u200B\u200Bㅤ\n> \u200B\u200B_Maks ${MAX_PAGES} halaman per PDF._`
            }, { quoted: msg });
            return;
        }

        // ══════════════════════════════════════════
        //  No session + image → Instant Single Page
        // ══════════════════════════════════════════
        await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

        try {
            await runWithLimit('encode', sender, async () => {
                const buffer = await downloadImage(msg, imageMessage, quotedMsg);
                if (!buffer || buffer.length < 100) throw new Error('Gagal mengunduh gambar');

                const tmpId = crypto.randomBytes(4).toString('hex');
                const tmpFile = path.join(TEMP_DIR, `pdf_instant_${tmpId}.bin`);
                fs.writeFileSync(tmpFile, buffer);

                const pdfBuffer = await generatePdf([tmpFile], title || 'XezBOT_PDF');
                const fileName = `${title || 'XezBOT_PDF'}.pdf`;

                let jpegThumbnail;
                try {
                    const Jimp = require('jimp');
                    const img = await Jimp.read(tmpFile);
                    img.resize(250, Jimp.AUTO).quality(50);
                    jpegThumbnail = (await img.getBufferAsync(Jimp.MIME_JPEG)).toString('base64');
                } catch (e) {
                    console.error('[PDF] Thumbnail error:', e);
                }

                try { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); } catch (e) {}

                await sock.sendMessage(from, {
                    document: pdfBuffer,
                    mimetype: 'application/pdf',
                    fileName: fileName,
                    jpegThumbnail: jpegThumbnail,
                    caption: `✅ *P D F   B E R H A S I L !*\nㅤ\n📄 *File:* ${fileName}\n📑 *Halaman:* 1\nㅤ\n_Powered by XezBOT_`
                }, { quoted: msg });

                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
            });
        } catch (err) {
            console.error('[PDF] Instant error:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
            if (err.message.includes('task yang sedang berjalan') || err.message.includes('overflow') || err.message.includes('Timeout')) {
                await sock.sendMessage(from, { text: `> ​​⏳ *B O T   S I B U K*\n> \u200B\u200B_${err.message}_` }, { quoted: msg });
            } else {
                await sock.sendMessage(from, { text: `> ​​❌ *G A G A L*\n> \u200B\u200B_Gagal membuat PDF: ${err.message}_` }, { quoted: msg });
            }
        }
    },

    // Handle reaksi pada pesan gambar (❌ untuk hapus, centang untuk tambah)
    async handleReaction({ sock, reactionMsg, senderNumber, from, msg }) {
        const reactedMsgId = reactionMsg.key.id;
        const session = global.pdfSessions.get(senderNumber);
        if (!session) return false;

        const reactionText = reactionMsg.text;

        // 1. Kasus ❌: Hapus Halaman
        if (reactionText === '❌') {
            const pageIndex = session.pages.findIndex(p => p.msgId === reactedMsgId);
            if (pageIndex !== -1) {
                const page = session.pages[pageIndex];

                // Hapus file dari disk
                try {
                    if (fs.existsSync(page.path)) {
                        fs.unlinkSync(page.path);
                    }
                } catch (e) {
                    console.error('[PDF] Gagal menghapus file saat reaction ❌:', e.message);
                }

                // Hapus dari array halaman
                session.pages.splice(pageIndex, 1);
                session.lastActivity = Date.now();
                resetSessionTimeout(senderNumber, from, sock);

                // React dengan 🗑️ pada pesan gambar
                await sock.sendMessage(from, {
                    react: {
                        text: '🗑️',
                        key: reactionMsg.key
                    }
                });

                return true;
            }
            return false;
        }

        // 2. Kasus Centang (✅, ☑️, ✔️): Tambah Halaman
        if (['✅', '☑️', '✔️'].includes(reactionText)) {
            // Cek apakah pesan sudah ditambahkan ke session
            if (session.pages.some(p => p.msgId === reactedMsgId)) {
                return false; // Sudah ditambahkan, abaikan
            }

            if (session.pages.length >= MAX_PAGES) {
                await sock.sendMessage(from, {
                    text: `> ​​⚠️ _Batas maksimal ${MAX_PAGES} halaman tercapai._\n> \u200B\u200B_Ketik_ \`.pdf done\` _untuk membuat PDF._`
                }, { quoted: msg });
                return true;
            }

            // Ambil dari cache
            const cachedMsg = global.messageCache ? global.messageCache.get(reactedMsgId) : null;
            if (!cachedMsg) return false;

            const realMsg = getRealMessage(cachedMsg.message);
            const imageMessage = realMsg?.imageMessage;
            if (!imageMessage) return false;

            const pagePath = path.join(session.dir, `page_${reactedMsgId}.bin`);
            const pageObj = { path: pagePath, msgId: reactedMsgId, ready: false };
            session.pages.push(pageObj);
            session.lastActivity = Date.now();
            resetSessionTimeout(senderNumber, from, sock);

            // Reaksi ⏳ pada gambar asli untuk menandakan sedang diunduh
            await sock.sendMessage(from, {
                react: {
                    text: '⏳',
                    key: cachedMsg.key
                }
            });

            // Download in background
            const quotedMsg = getRealMessage(realMsg?.extendedTextMessage?.contextInfo?.quotedMessage);
            downloadImage(cachedMsg, imageMessage, quotedMsg).then(buffer => {
                if (buffer && buffer.length > 100) {
                    fs.writeFileSync(pagePath, buffer);
                    pageObj.ready = true;
                    // React ✅ pada gambar asli
                    sock.sendMessage(from, {
                        react: {
                            text: '✅',
                            key: cachedMsg.key
                        }
                    }).catch(() => {});
                } else {
                    pageObj.failed = true;
                    sock.sendMessage(from, {
                        react: {
                            text: '❌',
                            key: cachedMsg.key
                        }
                    }).catch(() => {});
                }
            }).catch(err => {
                console.error('[PDF] Error menambahkan halaman via reaksi:', err);
                pageObj.failed = true;
                sock.sendMessage(from, {
                    react: {
                        text: '❌',
                        key: cachedMsg.key
                    }
                }).catch(() => {});
            });

            return true;
        }

        return false;
    }
};

