/**
 * Sticker Pack (.spack) — XezBOT
 * 
 * Membuat Sticker Pack (.wastickers zip) resmi yang bisa ditambahkan ke Library WhatsApp.
 */
const { downloadMediaMessage, downloadContentFromMessage, prepareWAMessageMedia, generateWAMessageFromContent } = require('@whiskeysockets/baileys');
const { getMediaKeys } = require('@whiskeysockets/baileys/lib/Utils/messages-media');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
let sharp = null; try { sharp = require('sharp'); } catch {}

// Dynamically register custom sticker-pack media types in Baileys defaults
const defaults = require('@whiskeysockets/baileys');
defaults.MEDIA_PATH_MAP['sticker-pack'] = '/mms/sticker-pack';
defaults.MEDIA_HKDF_KEY_MAPPING['sticker-pack'] = 'Sticker Pack';
defaults.MEDIA_PATH_MAP['thumbnail-sticker-pack'] = '/mms/document';
defaults.MEDIA_HKDF_KEY_MAPPING['thumbnail-sticker-pack'] = 'Sticker Pack Thumbnail';

// Encryption helper using Baileys keys derivation
async function encryptMedia(buffer, mediaKey, mediaType) {
    const { cipherKey, iv, macKey } = await getMediaKeys(mediaKey, mediaType);

    const aes = crypto.createCipheriv('aes-256-cbc', cipherKey, iv);
    const hmac = crypto.createHmac('sha256', macKey).update(iv);

    const enc1 = aes.update(buffer);
    const enc2 = aes.final();
    const encFile = Buffer.concat([enc1, enc2]);

    hmac.update(encFile);
    const mac = hmac.digest().slice(0, 10);

    const finalEncFile = Buffer.concat([encFile, mac]);

    const fileSha256 = crypto.createHash('sha256').update(buffer).digest();
    const fileEncSha256 = crypto.createHash('sha256').update(finalEncFile).digest();

    return {
        cipherKey,
        iv,
        macKey,
        encFile: finalEncFile,
        fileSha256,
        fileEncSha256
    };
}

const CACHE_FILE = path.join(__dirname, '../../../data/sticker_pack_cache.json');

function reconstructBuffers(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    if (obj.type === 'Buffer' && Array.isArray(obj.data)) {
        return Buffer.from(obj.data);
    }
    if (Array.isArray(obj)) {
        return obj.map(reconstructBuffers);
    }
    const res = {};
    for (const key in obj) {
        if (Object.prototype.hasOwnProperty.call(obj, key)) {
            res[key] = reconstructBuffers(obj[key]);
        }
    }
    return res;
}

function loadCache() {
    try {
        if (fs.existsSync(CACHE_FILE)) {
            const raw = fs.readFileSync(CACHE_FILE, 'utf-8');
            const data = JSON.parse(raw);
            
            const lastStickerPacksEntries = (data.lastStickerPacks || []).map(([k, v]) => [k, reconstructBuffers(v)]);
            const stickerPacksByNameEntries = (data.stickerPacksByName || []).map(([k, v]) => [k, reconstructBuffers(v)]);
            
            global.lastStickerPacks = new Map(lastStickerPacksEntries);
            global.stickerPacksByName = new Map(stickerPacksByNameEntries);
            console.log(`[SPACK] Loaded sticker pack cache from disk. (${global.stickerPacksByName.size} packs)`);
        } else {
            global.lastStickerPacks = new Map();
            global.stickerPacksByName = new Map();
        }
    } catch (err) {
        console.error("[SPACK] Error loading cache:", err);
        global.lastStickerPacks = new Map();
        global.stickerPacksByName = new Map();
    }
}

function saveCache() {
    try {
        const data = {
            lastStickerPacks: Array.from(global.lastStickerPacks.entries()),
            stickerPacksByName: Array.from(global.stickerPacksByName.entries())
        };
        const dir = path.dirname(CACHE_FILE);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(CACHE_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
        console.error("[SPACK] Error saving cache:", err);
    }
}

const TEMP_DIR = path.join(__dirname, '../../temp');
if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });

// Fungsi helper pencari pesan asli
function getRealMsg(msg) {
    if (!msg) return null;
    if (msg.ephemeralMessage) return getRealMsg(msg.ephemeralMessage.message);
    if (msg.viewOnceMessage) return getRealMsg(msg.viewOnceMessage.message);
    if (msg.viewOnceMessageV2) return getRealMsg(msg.viewOnceMessageV2.message);
    if (msg.viewOnceMessageV2Extension) return getRealMsg(msg.viewOnceMessageV2Extension.message);
    if (msg.documentWithCaptionMessage) return getRealMsg(msg.documentWithCaptionMessage.message);
    if (msg.groupStatusMessageV2) return getRealMsg(msg.groupStatusMessageV2.message);
    if (msg.groupStatusMessage) return getRealMsg(msg.groupStatusMessage.message);
    if (msg.associatedChildMessage) return getRealMsg(msg.associatedChildMessage.message);
    if (msg.deviceSentMessage) return getRealMsg(msg.deviceSentMessage.message);
    if (msg.editedMessage) return getRealMsg(msg.editedMessage.message);
    if (msg.botForwardedMessage) return getRealMsg(msg.botForwardedMessage.message);
    if (msg.audioStickerMessage) return getRealMsg(msg.audioStickerMessage.message);
    return msg;
}

module.exports = {
    name: 'spack',
    aliases: ['stickerpack'],
    description: 'Buat Paket Stiker dari gambar',
    async execute({ sock, from, msg, usedPrefix, args }) {
        try {
            const isHelp = args && (args.includes('-h') || args.includes('--help') || args.includes('help'));
            if (isHelp) {
                const helpText = `*Sticker Pack (${usedPrefix}spack)*

*Penggunaan:*
• *Buat Pack Baru:*
  Balas (reply) gambar/stiker dengan:
  - \`${usedPrefix}spack\`
  - \`${usedPrefix}spack <nama pack> | <nama author>\`

• *Tambah Stiker ke Pack:*
  Balas (reply) gambar/stiker baru dengan:
  - \`${usedPrefix}spack add\`
  - \`${usedPrefix}spack add <nama baru> | <author baru>\`
  - Atau kirim stiker baru sambil quote/reply paket stiker target.

*Contoh:*
• \`${usedPrefix}spack\`
• \`${usedPrefix}spack Xez Pack | Xez\`
• \`${usedPrefix}spack add\`
• \`${usedPrefix}spack add MyPack | Me\`

*Catatan:*
• Nama & author dipisahkan dengan tanda \`|\`.
• Paket stiker (.wastickers) resmi dan dapat langsung disimpan ke Library WhatsApp.`;
                await sock.sendMessage(from, { text: helpText }, { quoted: msg });
                return;
            }

            console.log(`[SPACK] Received: args=${JSON.stringify(args)}, isAdd=${args && args[0] && args[0].toLowerCase() === 'add'}`);

            const realMsg = getRealMsg(msg.message);
            const quotedMsg =
                realMsg?.extendedTextMessage?.contextInfo?.quotedMessage ||
                realMsg?.imageMessage?.contextInfo?.quotedMessage ||
                realMsg?.videoMessage?.contextInfo?.quotedMessage ||
                msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
            const realQuotedMsg = getRealMsg(quotedMsg);

            const imageMessage = realMsg?.imageMessage || realQuotedMsg?.imageMessage;
            const stickerMessage = realMsg?.stickerMessage || realQuotedMsg?.stickerMessage;
            const quotedPack = realQuotedMsg?.stickerPackMessage;

            // Parse custom pack name and publisher arguments
            let customName = '';
            let customPublisher = '';
            
            const rawArgs = args.join(' ').trim();
            let argsText = rawArgs;
            
            const isAdd = args && args[0] && args[0].toLowerCase() === 'add';
            if (isAdd) {
                argsText = rawArgs.slice(3).trim();
            }
            
            if (argsText) {
                if (argsText.includes('|')) {
                    const parts = argsText.split('|').map(p => p.trim());
                    customName = parts[0] || '';
                    customPublisher = parts.slice(1).join(' ').trim() || '';
                } else {
                    customName = argsText;
                }
            }

            // Load persistent cache
            loadCache();

            const isDelete = args && args[0] && ['delete', 'remove', 'del'].includes(args[0].toLowerCase());
            if (isDelete) {
                let targetPackName = '';
                let deleteIndex = -1;
                
                const lastArg = args[args.length - 1]?.toLowerCase();
                const hasIndexArg = lastArg && (!isNaN(lastArg) || lastArg === 'last');
                
                let nameParts = args.slice(1);
                if (hasIndexArg) {
                    nameParts = args.slice(1, -1);
                }
                
                if (nameParts.length > 0) {
                    targetPackName = nameParts.join(' ').trim();
                }

                let targetPack = quotedPack;
                if (!targetPack && targetPackName) {
                    const cacheNameKey = `${from}_${targetPackName.toLowerCase()}`;
                    targetPack = global.stickerPacksByName.get(cacheNameKey);
                }
                if (!targetPack) {
                    targetPack = global.lastStickerPacks.get(from);
                }

                if (!targetPack) {
                    throw new Error("Tidak ada sticker pack yang ditemukan untuk dihapus stikernya.");
                }

                if (targetPack.stickers.length <= 1) {
                    throw new Error("Sticker pack harus memiliki minimal 1 stiker. Tidak dapat menghapus satu-satunya stiker yang tersisa.");
                }

                const quotedSticker = realQuotedMsg?.stickerMessage;
                if (quotedSticker && quotedSticker.fileSha256) {
                    const stickerSha = Buffer.from(quotedSticker.fileSha256);
                    const targetFileNameBase = stickerSha.toString('base64')
                        .replace(/\//g, '_')
                        .replace(/\+/g, '-')
                        .replace(/=/g, '');
                    
                    deleteIndex = targetPack.stickers.findIndex(st => st.fileName.startsWith(targetFileNameBase));
                    if (deleteIndex === -1) {
                        throw new Error("Stiker yang di-reply tidak ditemukan di dalam paket stiker ini.");
                    }
                } else if (hasIndexArg) {
                    if (lastArg === 'last') {
                        deleteIndex = targetPack.stickers.length - 1;
                    } else {
                        deleteIndex = parseInt(lastArg) - 1;
                    }
                }

                if (deleteIndex === -1 || deleteIndex >= targetPack.stickers.length || deleteIndex < 0) {
                    throw new Error("Silakan reply stiker yang ingin dihapus dari pack, atau tentukan nomor urut stikernya di akhir perintah (contoh: .spack delete 3).");
                }

                await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

                const targetStickerName = targetPack.stickers[deleteIndex].fileName;

                let oldZipBuffer;
                try {
                    const stream = await downloadContentFromMessage({
                        mediaKey: targetPack.mediaKey,
                        directPath: targetPack.directPath,
                        url: targetPack.url
                    }, 'sticker-pack');
                    let chunks = [];
                    for await (const chunk of stream) chunks.push(chunk);
                    oldZipBuffer = Buffer.concat(chunks);
                } catch (err) {
                    console.error("[SPACK] Gagal download pack lama untuk delete:", err);
                    throw new Error("Gagal mengambil data sticker pack yang lama.");
                }

                const tempBase = path.join(TEMP_DIR, `spack_del_${Date.now()}`);
                const tempOldZip = `${tempBase}_old.zip`;
                fs.writeFileSync(tempOldZip, oldZipBuffer);

                const extractDir = `${tempBase}_extracted`;
                fs.mkdirSync(extractDir, { recursive: true });

                const pyExtractScript = `
import zipfile
import sys
with zipfile.ZipFile(sys.argv[1], 'r') as zf:
    zf.extractall(sys.argv[2])
`;
                const pyExtractScriptPath = `${tempBase}_extract_script.py`;
                fs.writeFileSync(pyExtractScriptPath, pyExtractScript);

                try {
                    const { execSync } = require('child_process');
                    execSync(`python3 "${pyExtractScriptPath}" "${tempOldZip}" "${extractDir}"`);
                } catch (err) {
                    console.error("[SPACK] Python unzip failed:", err);
                    throw new Error("Gagal mengekstrak data sticker pack.");
                } finally {
                    if (fs.existsSync(pyExtractScriptPath)) fs.unlinkSync(pyExtractScriptPath);
                    if (fs.existsSync(tempOldZip)) fs.unlinkSync(tempOldZip);
                }

                const contentsPath = path.join(extractDir, 'contents.json');
                const contentsJson = JSON.parse(fs.readFileSync(contentsPath, 'utf-8'));

                const webpFileToDelete = path.join(extractDir, targetStickerName);
                if (fs.existsSync(webpFileToDelete)) {
                    fs.unlinkSync(webpFileToDelete);
                }

                contentsJson.stickers = contentsJson.stickers.filter(s => s.image_file !== targetStickerName);
                fs.writeFileSync(contentsPath, JSON.stringify(contentsJson));

                const tempZipPath = `${tempBase}.wastickers`;
                const pyZipScript = `
import zipfile
import sys
import os
source_dir = sys.argv[2]
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_STORED) as zf:
    for root, dirs, files in os.walk(source_dir):
        for file in files:
            zf.write(os.path.join(root, file), file)
`;
                const pyZipScriptPath = `${tempBase}_zip_script.py`;
                fs.writeFileSync(pyZipScriptPath, pyZipScript);

                try {
                    const { execSync } = require('child_process');
                    execSync(`python3 "${pyZipScriptPath}" "${tempZipPath}" "${extractDir}"`);
                } catch (err) {
                    console.error("[SPACK] Python zip failed:", err);
                    throw new Error("Gagal mengepak ulang sticker pack.");
                } finally {
                    if (fs.existsSync(pyZipScriptPath)) fs.unlinkSync(pyZipScriptPath);
                }

                const trayPngBuffer = fs.readFileSync(path.join(extractDir, targetPack.trayIconFileName));

                const cleanupDir = (dirPath) => {
                    if (fs.existsSync(dirPath)) {
                        fs.readdirSync(dirPath).forEach((file) => {
                            const curPath = path.join(dirPath, file);
                            if (fs.lstatSync(curPath).isDirectory()) {
                                cleanupDir(curPath);
                            } else {
                                fs.unlinkSync(curPath);
                            }
                        });
                        fs.rmdirSync(dirPath);
                    }
                };
                cleanupDir(extractDir);

                const zipBuffer = fs.readFileSync(tempZipPath);
                if (fs.existsSync(tempZipPath)) fs.unlinkSync(tempZipPath);

                const zipMediaKey = crypto.randomBytes(32);
                const zipEnc = await encryptMedia(zipBuffer, zipMediaKey, 'sticker-pack');
                const tempEncZipPath = `${tempBase}_zip_enc.tmp`;
                fs.writeFileSync(tempEncZipPath, zipEnc.encFile);
                let zipUploadResult;
                try {
                    zipUploadResult = await sock.waUploadToServer(tempEncZipPath, {
                        mediaType: 'sticker-pack',
                        fileEncSha256B64: zipEnc.fileEncSha256.toString('base64')
                    });
                } finally {
                    if (fs.existsSync(tempEncZipPath)) fs.unlinkSync(tempEncZipPath);
                }

                const thumbEnc = await encryptMedia(trayPngBuffer, zipMediaKey, 'thumbnail-sticker-pack');
                const tempEncThumbPath = `${tempBase}_thumb_enc.tmp`;
                fs.writeFileSync(tempEncThumbPath, thumbEnc.encFile);
                let thumbUploadResult;
                try {
                    thumbUploadResult = await sock.waUploadToServer(tempEncThumbPath, {
                        mediaType: 'document',
                        fileEncSha256B64: thumbEnc.fileEncSha256.toString('base64')
                    });
                } finally {
                    if (fs.existsSync(tempEncThumbPath)) fs.unlinkSync(tempEncThumbPath);
                }

                const finalStickersMetadata = targetPack.stickers.filter(s => s.fileName !== targetStickerName);

                const msgContent = {
                    stickerPackMessage: {
                        stickerPackId: targetPack.stickerPackId,
                        name: targetPack.name,
                        publisher: targetPack.publisher,
                        stickers: finalStickersMetadata,
                        trayIconFileName: targetPack.trayIconFileName,
                        fileSha256: zipEnc.fileSha256,
                        fileEncSha256: zipEnc.fileEncSha256,
                        mediaKey: zipMediaKey,
                        fileLength: zipEnc.encFile.length,
                        directPath: zipUploadResult.directPath,
                        stickerPackSize: zipBuffer.length,
                        stickerPackOrigin: 2,
                        mediaKeyTimestamp: Math.floor(Date.now() / 1000),
                        imageDataHash: targetPack.imageDataHash,
                        thumbnailDirectPath: thumbUploadResult.directPath,
                        thumbnailSha256: thumbEnc.fileSha256,
                        thumbnailEncSha256: thumbEnc.fileEncSha256,
                        thumbnailHeight: 96,
                        thumbnailWidth: 96
                    }
                };

                const generateMsg = await generateWAMessageFromContent(from, msgContent, { quoted: msg, userJid: sock.user.id });
                await sock.relayMessage(from, generateMsg.message, { messageId: generateMsg.key.id });

                global.lastStickerPacks.set(from, msgContent.stickerPackMessage);
                global.stickerPacksByName = global.stickerPacksByName || new Map();
                const cacheNameKey = `${from}_${targetPack.name.toLowerCase()}`;
                global.stickerPacksByName.set(cacheNameKey, msgContent.stickerPackMessage);
                saveCache();

                await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
                await sock.sendMessage(from, { text: `🗑️ *Sticker Removed*\n\nBerhasil menghapus stiker ke-${deleteIndex + 1} dari paket *"${targetPack.name}"*!` }, { quoted: msg });
                return;
            }

            // Detect if we should append to an existing pack
            global.lastStickerPacks = global.lastStickerPacks || new Map();
            global.stickerPacksByName = global.stickerPacksByName || new Map();

            let targetPack = quotedPack;
            let shouldAppend = !!quotedPack;

            if (!shouldAppend && customName) {
                const cacheNameKey = `${from}_${customName.toLowerCase()}`;
                const existingPack = global.stickerPacksByName.get(cacheNameKey);
                if (existingPack) {
                    targetPack = existingPack;
                    shouldAppend = true;
                    console.log(`[SPACK] Found existing pack by name: "${customName}", appending to it.`);
                }
            }

            if (!shouldAppend && isAdd) {
                const lastPack = global.lastStickerPacks.get(from);
                if (lastPack) {
                    targetPack = lastPack;
                    shouldAppend = true;
                    console.log(`[SPACK] Appending to the last pack in chat.`);
                }
            }

            if (!imageMessage && !stickerMessage) {
                await sock.sendMessage(from, {
                    text: `*Sticker Pack (${usedPrefix}spack)*\n\n*Penggunaan:*\nBalas (reply) gambar atau stiker dengan:\n• \`${usedPrefix}spack\` (Buat pack baru)\n• \`${usedPrefix}spack <nama pack> | <nama author>\`\n• \`${usedPrefix}spack add\` (Tambah ke pack terakhir)\n• \`${usedPrefix}spack add <nama baru> | <author baru>\`\n\n*Catatan:*\nPisahkan nama pack dan author dengan tanda \`|\`.`
                }, { quoted: msg });
                return;
            }

            if (isAdd && !shouldAppend) {
                await sock.sendMessage(from, { text: '⚠️ Tidak ada sticker pack terakhir di memori (mungkin karena bot baru restart). Membuat paket stiker baru...' }, { quoted: msg });
                shouldAppend = false;
            }

            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

            // Download New Sticker Media
            let buffer;
            if (imageMessage) {
                const mediaMsg = imageMessage === realMsg?.imageMessage ? { ...msg, message: { imageMessage: realMsg.imageMessage } } : { ...msg, message: { imageMessage: realQuotedMsg?.imageMessage } };
                buffer = await downloadMediaMessage(mediaMsg, 'buffer', {});
            } else if (stickerMessage) {
                const mediaMsg = stickerMessage === realMsg?.stickerMessage ? { ...msg, message: { stickerMessage: realMsg.stickerMessage } } : { ...msg, message: { stickerMessage: realQuotedMsg?.stickerMessage } };
                try {
                    const stream = await downloadContentFromMessage(mediaMsg.message.stickerMessage, 'sticker');
                    let chunks = [];
                    for await (const chunk of stream) chunks.push(chunk);
                    buffer = Buffer.concat(chunks);
                } catch (e) {
                    buffer = await downloadMediaMessage(mediaMsg, 'buffer', {});
                }
            }

            const pushName = msg.pushName || 'XezBOT';

            // Convert to WebP 512x512 with low quality to ensure small size
            let webpBuffer = buffer;
            if (imageMessage) {
                webpBuffer = await sharp(buffer)
                    .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
                    .webp({ quality: 50 })
                    .toBuffer();
            } else if (stickerMessage && buffer.length > 400000 && !(stickerMessage.isAnimated)) {
                try {
                    webpBuffer = await sharp(buffer)
                        .resize(512, 512, { fit: 'inside' })
                        .webp({ quality: 60 })
                        .toBuffer();
                } catch (e) {}
            }

            const tempBase = path.join(TEMP_DIR, `spack_${Date.now()}`);
            const tempZipPath = `${tempBase}.wastickers`;
            const tempContents = `${tempBase}_contents.json`;
            const tempTray = `${tempBase}_tray.png`;
            const tempWebp = `${tempBase}_1.webp`;

            const webpHashBase64 = crypto.createHash('sha256').update(webpBuffer).digest('base64')
                .replace(/\//g, '_')
                .replace(/\+/g, '-')
                .replace(/=/g, '');
            const webpHashHex = crypto.createHash('sha256').update(webpBuffer).digest('hex');
            const webpName = `${webpHashBase64}.webp`;

            let packId, packName, packPublisher, trayName;
            let finalStickersMetadata = [];
            let trayPngBuffer;

            if (shouldAppend) {
                packId = targetPack.stickerPackId;
                packName = customName || targetPack.name;
                packPublisher = customPublisher || targetPack.publisher;
                trayName = targetPack.trayIconFileName;

                // Download existing ZIP
                let oldZipBuffer;
                try {
                    const stream = await downloadContentFromMessage({
                        mediaKey: targetPack.mediaKey,
                        directPath: targetPack.directPath,
                        url: targetPack.url
                    }, 'sticker-pack');
                    let chunks = [];
                    for await (const chunk of stream) chunks.push(chunk);
                    oldZipBuffer = Buffer.concat(chunks);
                } catch (err) {
                    console.error("[SPACK] Gagal download pack lama:", err);
                    throw new Error("Gagal mengambil data sticker pack yang lama.");
                }

                const tempOldZip = `${tempBase}_old.zip`;
                fs.writeFileSync(tempOldZip, oldZipBuffer);

                const extractDir = `${tempBase}_extracted`;
                fs.mkdirSync(extractDir, { recursive: true });

                // Run python script to extract ZIP
                const pyExtractScript = `
import zipfile
import sys
with zipfile.ZipFile(sys.argv[1], 'r') as zf:
    zf.extractall(sys.argv[2])
`;
                const pyExtractScriptPath = `${tempBase}_extract_script.py`;
                fs.writeFileSync(pyExtractScriptPath, pyExtractScript);

                try {
                    const { execSync } = require('child_process');
                    execSync(`python3 "${pyExtractScriptPath}" "${tempOldZip}" "${extractDir}"`);
                } catch (err) {
                    console.error("[SPACK] Python unzip failed:", err);
                    throw new Error("Gagal mengekstrak data sticker pack yang lama.");
                } finally {
                    if (fs.existsSync(pyExtractScriptPath)) fs.unlinkSync(pyExtractScriptPath);
                    if (fs.existsSync(tempOldZip)) fs.unlinkSync(tempOldZip);
                }

                const contentsPath = path.join(extractDir, 'contents.json');
                const contentsJson = JSON.parse(fs.readFileSync(contentsPath, 'utf-8'));

                // Write the new WebP sticker to the extracted folder
                fs.writeFileSync(path.join(extractDir, webpName), webpBuffer);

                // Check if already exists, otherwise add
                const exists = contentsJson.stickers.some(s => s.image_file === webpName);
                if (!exists) {
                    contentsJson.stickers.push({
                        "image_file": webpName,
                        "emojis": [""]
                    });
                }
                
                // Read tray icon PNG
                trayPngBuffer = fs.readFileSync(path.join(extractDir, trayName));

                // Save updated contents.json
                contentsJson.name = packName;
                contentsJson.publisher = packPublisher;
                fs.writeFileSync(contentsPath, JSON.stringify(contentsJson));

                // Zip everything back up
                const pyZipScript = `
import zipfile
import sys
import os
source_dir = sys.argv[2]
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_STORED) as zf:
    for root, dirs, files in os.walk(source_dir):
        for file in files:
            zf.write(os.path.join(root, file), file)
`;
                const pyZipScriptPath = `${tempBase}_zip_script.py`;
                fs.writeFileSync(pyZipScriptPath, pyZipScript);

                try {
                    const { execSync } = require('child_process');
                    execSync(`python3 "${pyZipScriptPath}" "${tempZipPath}" "${extractDir}"`);
                } catch (err) {
                    console.error("[SPACK] Python zip failed:", err);
                    throw new Error("Gagal mengepak ulang sticker pack.");
                } finally {
                    if (fs.existsSync(pyZipScriptPath)) fs.unlinkSync(pyZipScriptPath);
                }

                // Cleanup extract folder
                const cleanupDir = (dirPath) => {
                    if (fs.existsSync(dirPath)) {
                        fs.readdirSync(dirPath).forEach((file) => {
                            const curPath = path.join(dirPath, file);
                            if (fs.lstatSync(curPath).isDirectory()) {
                                cleanupDir(curPath);
                            } else {
                                fs.unlinkSync(curPath);
                            }
                        });
                        fs.rmdirSync(dirPath);
                    }
                };
                cleanupDir(extractDir);

                // Build new stickers metadata array
                const isLottieInput = stickerMessage?.mimetype === 'application/was';
                const stickersMap = new Map();
                for (const st of targetPack.stickers) {
                    stickersMap.set(st.fileName, st);
                }

                for (const item of contentsJson.stickers) {
                    if (stickersMap.has(item.image_file)) {
                        finalStickersMetadata.push(stickersMap.get(item.image_file));
                    } else {
                        finalStickersMetadata.push({
                            fileName: item.image_file,
                            mimetype: isLottieInput ? "application/was" : "image/webp",
                            isAnimated: stickerMessage ? (stickerMessage.isAnimated || false) : false,
                            accessibilityLabel: "",
                            isLottie: isLottieInput,
                            emojis: [""]
                        });
                    }
                }
            } else {
                // New Pack
                packId = crypto.randomUUID();
                packName = customName || "Xez Pack";
                packPublisher = customPublisher || pushName;
                trayName = `${packId}.png`;

                trayPngBuffer = await sharp(buffer)
                    .resize(96, 96, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
                    .png()
                    .toBuffer();

                const contentsJson = {
                    "android_play_store_link": "",
                    "ios_app_store_link": "",
                    "publisher_email": "",
                    "publisher_website": "",
                    "privacy_policy_website": "",
                    "license_agreement_website": "",
                    "image_data_version": "1",
                    "avoid_cache": false,
                    "animated_sticker_pack": stickerMessage ? (stickerMessage.isAnimated || false) : false,
                    "identifier": packId,
                    "name": packName,
                    "publisher": packPublisher,
                    "tray_image_file": trayName,
                    "stickers": [
                        {
                            "image_file": webpName,
                            "emojis": [""]
                        }
                    ]
                };

                fs.writeFileSync(tempContents, JSON.stringify(contentsJson));
                fs.writeFileSync(tempTray, trayPngBuffer);
                fs.writeFileSync(tempWebp, webpBuffer);

                const pyScript = `
import zipfile
import sys
zip_path = sys.argv[1]
contents_path = sys.argv[2]
tray_path = sys.argv[3]
webp_path = sys.argv[4]
tray_name = sys.argv[5]
webp_name = sys.argv[6]
with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_STORED) as zf:
    zf.write(contents_path, 'contents.json')
    zf.write(tray_path, tray_name)
    zf.write(webp_path, webp_name)
`;
                const pyScriptPath = `${tempBase}_script.py`;
                fs.writeFileSync(pyScriptPath, pyScript);
                
                try {
                    const { execSync } = require('child_process');
                    execSync(`python3 "${pyScriptPath}" "${tempZipPath}" "${tempContents}" "${tempTray}" "${tempWebp}" "${trayName}" "${webpName}"`);
                } catch (err) {
                    console.error("[SPACK] Python zip failed:", err);
                    throw new Error("Gagal membuat zip paket stiker");
                } finally {
                    [tempContents, tempTray, tempWebp, pyScriptPath].forEach(f => {
                        if (fs.existsSync(f)) fs.unlinkSync(f);
                    });
                }

                const isLottieInput = stickerMessage?.mimetype === 'application/was';
                finalStickersMetadata.push({
                    fileName: webpName,
                    mimetype: isLottieInput ? "application/was" : "image/webp",
                    isAnimated: stickerMessage ? (stickerMessage.isAnimated || false) : false,
                    accessibilityLabel: "",
                    isLottie: isLottieInput,
                    emojis: [""]
                });
            }

            const zipBuffer = fs.readFileSync(tempZipPath);
            if (fs.existsSync(tempZipPath)) fs.unlinkSync(tempZipPath);

            // Generate a secure random mediaKey (32 bytes)
            const zipMediaKey = crypto.randomBytes(32);

            // 1. Encrypt the ZIP archive using 'sticker-pack' (WhatsApp Sticker Pack Keys)
            const zipEnc = await encryptMedia(zipBuffer, zipMediaKey, 'sticker-pack');

            // Save the encrypted ZIP buffer to a temporary file and upload it
            const tempEncZipPath = `${tempBase}_zip_enc.tmp`;
            fs.writeFileSync(tempEncZipPath, zipEnc.encFile);
            let zipUploadResult;
            try {
                zipUploadResult = await sock.waUploadToServer(tempEncZipPath, {
                    mediaType: 'sticker-pack',
                    fileEncSha256B64: zipEnc.fileEncSha256.toString('base64')
                });
            } finally {
                if (fs.existsSync(tempEncZipPath)) fs.unlinkSync(tempEncZipPath);
            }

            // 2. Encrypt the tray PNG using the same mediaKey but with 'thumbnail-sticker-pack'
            const thumbEnc = await encryptMedia(trayPngBuffer, zipMediaKey, 'thumbnail-sticker-pack');

            // Save the encrypted tray PNG buffer to a temporary file and upload it
            const tempEncThumbPath = `${tempBase}_thumb_enc.tmp`;
            fs.writeFileSync(tempEncThumbPath, thumbEnc.encFile);
            let thumbUploadResult;
            try {
                thumbUploadResult = await sock.waUploadToServer(tempEncThumbPath, {
                    mediaType: 'document',
                    fileEncSha256B64: thumbEnc.fileEncSha256.toString('base64')
                });
            } finally {
                if (fs.existsSync(tempEncThumbPath)) fs.unlinkSync(tempEncThumbPath);
            }

            const imageDataHash = Buffer.from(webpHashHex).toString('base64');

            const msgContent = {
                stickerPackMessage: {
                    stickerPackId: packId,
                    name: packName,
                    publisher: packPublisher,
                    stickers: finalStickersMetadata,
                    trayIconFileName: trayName,
                    fileSha256: zipEnc.fileSha256,
                    fileEncSha256: zipEnc.fileEncSha256,
                    mediaKey: zipMediaKey,
                    fileLength: zipEnc.encFile.length,
                    directPath: zipUploadResult.directPath,
                    stickerPackSize: zipBuffer.length,
                    stickerPackOrigin: 2,
                    mediaKeyTimestamp: Math.floor(Date.now() / 1000),
                    imageDataHash: imageDataHash,
                    thumbnailDirectPath: thumbUploadResult.directPath,
                    thumbnailSha256: thumbEnc.fileSha256,
                    thumbnailEncSha256: thumbEnc.fileEncSha256,
                    thumbnailHeight: 96,
                    thumbnailWidth: 96
                }
            };

            const generateMsg = await generateWAMessageFromContent(from, msgContent, { quoted: msg, userJid: sock.user.id });
            await sock.relayMessage(from, generateMsg.message, { messageId: generateMsg.key.id });

            // Store in global cache for chat
            global.lastStickerPacks.set(from, msgContent.stickerPackMessage);
            global.stickerPacksByName = global.stickerPacksByName || new Map();
            const cacheNameKey = `${from}_${packName.toLowerCase()}`;
            global.stickerPacksByName.set(cacheNameKey, msgContent.stickerPackMessage);
            saveCache();

            console.log("[SPACK] .wastickers pack sent!");
            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });

        } catch (err) {
            console.error('[SPACK] Error:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
            await sock.sendMessage(from, { text: `❌ Terjadi kesalahan: ${err.message}` }, { quoted: msg });
        }
    }
};

