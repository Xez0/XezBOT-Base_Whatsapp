'use strict';

/**
 * tgs.js - Quick group status video posting command
 * Exactly mirrors the working eval code, packaged as a command.
 */

const {
    generateWAMessageContent,
    generateMessageID,
    downloadMediaMessage,
    WAProto
} = require('@whiskeysockets/baileys');
const axios = require('axios');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DEFAULT_VIDEO_URL = 'https://files.catbox.moe/kn56ey.mp4';

function ensureProtoPatch() {
    if (WAProto.ContextInfo && WAProto.ContextInfo.StatusAudienceMetadata) {
        if (!WAProto.ContextInfo.StatusAudienceMetadata.encode.isPatched) {
            const originalEncode = WAProto.ContextInfo.StatusAudienceMetadata.encode;
            WAProto.ContextInfo.StatusAudienceMetadata.encode = function (m, w) {
                w = originalEncode(m, w);
                if (m.customName) w.uint32(18).string(m.customName);
                if (m.customEmoji) w.uint32(26).string(m.customEmoji);
                return w;
            };
            WAProto.ContextInfo.StatusAudienceMetadata.encode.isPatched = true;
        }
    }
}

function parseFlag(args, flag, fallback) {
    const idx = args.findIndex(a => a.toLowerCase() === flag);
    if (idx === -1 || idx + 1 >= args.length) return fallback;
    // Collect words until next flag (starts with -)
    const words = [];
    for (let i = idx + 1; i < args.length; i++) {
        if (args[i].startsWith('-')) break;
        words.push(args[i]);
    }
    return words.length > 0 ? words.join(' ') : fallback;
}

module.exports = {
    name: 'tgs',
    description: 'Post video as group status (quick shortcut)',
    ownerOnly: true,
    async execute(context) {
        const { sock, from, msg, args, isOwner } = context;
        if (!isOwner) return;

        if (!from.endsWith('@g.us')) {
            await sock.sendMessage(from, { text: '❌ Command ini hanya bisa digunakan di grup.' }, { quoted: msg });
            return;
        }

        const customName = parseFlag(args, '-t', 'XezBOT');
        const customEmoji = parseFlag(args, '-e', 'MBG');
        const customCaption = parseFlag(args, '-c', null);

        const FLAGS = ['-t', '-e', '-c'];
        const cleanArgs = [];
        for (let i = 0; i < args.length; i++) {
            if (FLAGS.includes(args[i].toLowerCase())) {
                // Skip flag and all its values until next flag
                i++;
                while (i < args.length && !args[i].startsWith('-')) i++;
                i--; // will be incremented by for loop
            } else {
                cleanArgs.push(args[i]);
            }
        }

        let videoBuffer = null;
        const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
        let quotedMsg = contextInfo?.quotedMessage;

        if (quotedMsg) {
            if (quotedMsg.ephemeralMessage) quotedMsg = quotedMsg.ephemeralMessage.message;
            if (quotedMsg.groupStatusMessageV2) quotedMsg = quotedMsg.groupStatusMessageV2.message;
            if (quotedMsg.viewOnceMessage) quotedMsg = quotedMsg.viewOnceMessage.message;
            if (quotedMsg.viewOnceMessageV2) quotedMsg = quotedMsg.viewOnceMessageV2.message;
            if (quotedMsg.viewOnceMessageV2Extension) quotedMsg = quotedMsg.viewOnceMessageV2Extension.message;
        }

        const hasQuotedVideo = quotedMsg && quotedMsg.videoMessage;
        const urlArg = cleanArgs.find(a => /^https?:\/\//i.test(a));

        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });

            if (hasQuotedVideo) {
                const quotedKey = {
                    remoteJid: from,
                    id: contextInfo.stanzaId,
                    participant: contextInfo.participant || msg.key.remoteJid
                };
                videoBuffer = await downloadMediaMessage(
                    { key: quotedKey, message: { videoMessage: quotedMsg.videoMessage } },
                    'buffer', {},
                    { logger: console, reuploadRequest: sock.updateMediaMessage }
                );
            } else {
                const url = urlArg || DEFAULT_VIDEO_URL;
                const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 30000 });
                videoBuffer = Buffer.from(res.data);
            }

            if (!videoBuffer || videoBuffer.length === 0) throw new Error('Video buffer kosong.');

            const sizeMB = (videoBuffer.length / (1000 * 1000)).toFixed(0);

            // Get duration via ffprobe (same as eval code)
            const tmpFile = path.join('/tmp', `status_${Date.now()}.mp4`);
            let duration;
            try {
                fs.writeFileSync(tmpFile, videoBuffer);
                const out = execSync(
                    `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${tmpFile}"`
                ).toString().trim();
                duration = Math.round(parseFloat(out));
            } catch (e) {
                duration = 90;
            }
            try { fs.unlinkSync(tmpFile); } catch (_) {}

            // Caption — selalu ada Size Video
            let caption;
            if (customCaption) {
                caption = `${customCaption}\n*Size Video:* ${sizeMB} MB`;
            } else {
                caption = `Test ${customEmoji} _${customName}_\n*Size Video:* ${sizeMB} MB`;
            }

            ensureProtoPatch();

            const uploadFn = sock.uploadMedia || sock.waUploadToServer || sock.upload;
            if (!uploadFn) throw new Error('Fungsi upload tidak ditemukan');

            const doc = {
                video: videoBuffer,
                mimetype: 'video/mp4',
                caption,
                seconds: duration,
                fileLength: videoBuffer.length
            };

            const waMsgContent = await generateWAMessageContent(doc, { upload: uploadFn });
            const innerMsg = waMsgContent.message || waMsgContent;

            if (innerMsg.videoMessage) {
                innerMsg.videoMessage.contextInfo = {
                    isGroupStatus: true,
                    pairedMediaType: 'NOT_PAIRED_MEDIA',
                    statusSourceType: 1,
                    statusAttributions: [{ type: 10 }],
                    statusAudienceMetadata: {
                        audienceType: 1,
                        groupJid: from,
                        customName,
                        customEmoji
                    }
                };
            }

            const messageId = generateMessageID();
            await sock.relayMessage(from, innerMsg, { messageId });

            console.log(`[TGS] Group status video relayed. ID: ${messageId}`);
            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });

        } catch (err) {
            console.error(`[TGS] Error: ${err.message}`);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
            await sock.sendMessage(from, {
                text: `❌ *TGS Gagal*\n\n\`\`\`${err.message}\`\`\``
            }, { quoted: msg });
        }
    }
};

