'use strict';

const {
  generateWAMessageContent,
  downloadMediaMessage,
  generateMessageID
} = require('@whiskeysockets/baileys');
const { resolveParticipantCount, buildFakeStatusQuote } = require('../../lib/groupStatusHelper');
const axios = require('axios');

const MIME = {
  vn: 'audio/mpeg',
  vid: 'video/mp4',
  img: 'image/jpeg',
};

const TYPE_MAP = {
  audioMessage: 'vn',
  videoMessage: 'vid',
  imageMessage: 'img',
  extendedTextMessage: 'txt',
  conversation: 'txt'
};

function getRandomHexColor() {
  return '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');
}

function extractUrl(text) {
  const urlRegex = /(https?:\/\/[^\s]+)|([a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s]*)?)/gi;
  const match = text.match(urlRegex);
  if (match) {
    let original = match[0];
    let url = original;
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = 'https://' + url;
    }
    return { url, original };
  }
  return null;
}

function decodeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&#(\d+);/g, (m, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'");
}

async function generateManualLinkPreview(url) {
  let title = 'URL Preview';
  let description = '';
  let img = null;
  try {
    const res = await axios.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 5000 });
    const html = res.data;
    const titleMatch = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']*)["']/i) || html.match(/<title>([^<]*)<\/title>/i);
    if (titleMatch) title = decodeHtml(titleMatch[1]);
    const descMatch = html.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']*)["']/i) || html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i);
    if (descMatch) description = decodeHtml(descMatch[1]);
    const imgMatch = html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']*)["']/i) || html.match(/<link[^>]*rel=["']icon["'][^>]*href=["']([^"']*)["']/i);
    let ogImg = imgMatch ? imgMatch[1] : null;
    if (ogImg) {
      try {
        ogImg = decodeHtml(ogImg);
        let imgUrl = ogImg;
        if (!imgUrl.startsWith('http')) {
          const urlObj = new URL(url);
          imgUrl = new URL(imgUrl, urlObj.origin).href;
        }
        const proxyUrl = 'https://images.weserv.nl/?url=' + encodeURIComponent(imgUrl) + '&w=300&h=300&output=jpg';
        const imgRes = await axios.get(proxyUrl, { responseType: 'arraybuffer', timeout: 5000 });
        img = Buffer.from(imgRes.data);
      } catch (imgErr) {}
    }
  } catch (crawlErr) {}
  return {
    'matched-text': url,
    title: title.trim(),
    description: description.trim(),
    jpegThumbnail: img
  };
}

/**
 * Send WhatsApp group status — mirrors miuujs-baileys handleGroupStory exactly.
 * Menggunakan referensi dari: https://www.npmjs.com/package/castleys-community
 * @param {object} conn Baileys socket/connection
 * @param {string} jid Group JID
 * @param {object} content Message content (image/video/audio/text)
 */
async function groupStatus(conn, jid, content) {
  const { backgroundColor, customName, customEmoji } = content;
  delete content.backgroundColor;
  delete content.customName;
  delete content.customEmoji;

  const opts = { upload: conn.waUploadToServer };
  if (backgroundColor) opts.backgroundColor = backgroundColor;

  // Step 1: Generate WAMessageContent (upload media, etc.)
  const waMsgContent = await generateWAMessageContent(content, opts);
  if (!waMsgContent) throw new Error('generateWAMessageContent gagal menghasilkan konten');

  // Step 2: Get the inner message
  const innerMsg = waMsgContent.message || waMsgContent;

  const { proto: WAProto } = require('@whiskeysockets/baileys');

  if (WAProto && WAProto.ContextInfo && !WAProto.ContextInfo.encode.isPatched) {
    const originalEncode = WAProto.ContextInfo.encode;
    WAProto.ContextInfo.encode = function (message, writer) {
      writer = originalEncode(message, writer);

      // Tag 65: repeated StatusAttribution statusAttributions = 65;
      if (message.statusAttributions && message.statusAttributions.length) {
        for (let i = 0; i < message.statusAttributions.length; i++) {
          const attr = message.statusAttributions[i];
          writer.uint32(522).fork();
          if (attr.type != null) writer.uint32(8).int32(attr.type);
          if (attr.actionUrl != null) writer.uint32(18).string(attr.actionUrl);
          writer.ldelim();
        }
      }

      // Tag 66: optional bool isGroupStatus = 66;
      if (message.isGroupStatus != null) {
        writer.uint32(528).bool(message.isGroupStatus);
      }

      // Tag 69: optional StatusAudienceMetadata statusAudienceMetadata = 69;
      if (message.statusAudienceMetadata) {
        const meta = message.statusAudienceMetadata;
        writer.uint32(554).fork();
        if (meta.audienceType != null) writer.uint32(8).int32(meta.audienceType);
        if (meta.customName) writer.uint32(18).string(meta.customName);
        if (meta.customEmoji) writer.uint32(26).string(meta.customEmoji);
        writer.ldelim();
      }
      return writer;
    };
    WAProto.ContextInfo.encode.isPatched = true;
  }

  // Step 3: Find the actual message key and inject group status context
  const msgKey = Object.keys(innerMsg).find(k => innerMsg[k] && typeof innerMsg[k] === 'object' && k !== 'messageContextInfo');
  if (msgKey) {
    innerMsg[msgKey].contextInfo = innerMsg[msgKey].contextInfo || {};
    innerMsg[msgKey].contextInfo.isGroupStatus = true;
    innerMsg[msgKey].contextInfo.featureEligibilities = {
      canReceiveMultiReact: true
    };
    innerMsg[msgKey].contextInfo.statusAttributions = [
      { type: 10 }
    ];
    innerMsg[msgKey].contextInfo.statusAudienceMetadata = {
      audienceType: 1,
      customName: customName || "Close Friends",
      customEmoji: customEmoji || "🌟"
    };
    if (!innerMsg[msgKey].contextInfo.statusSourceType) {
      if (innerMsg.imageMessage) innerMsg[msgKey].contextInfo.statusSourceType = 0;
      else if (innerMsg.videoMessage) innerMsg[msgKey].contextInfo.statusSourceType = 1;
      else if (innerMsg.audioMessage) innerMsg[msgKey].contextInfo.statusSourceType = 3;
      else if (innerMsg.extendedTextMessage) innerMsg[msgKey].contextInfo.statusSourceType = 4;
    }
  }

  // Step 4: Wrap in groupStatusMessageV2 and relay
  const finalMsg = { groupStatusMessageV2: { message: innerMsg } };

  const messageId = generateMessageID();
  await conn.relayMessage(jid, finalMsg, { messageId });
}

/**
 * Send a rich success confirmation message with blue tick status icon, footer, and fake channel.
 */
async function sendSuccessConfirmation(sock, from, msg, mediaType, config, participantCount) {
  try {
    const { sendButtons } = require('../../lib/interactive');

    const typeLabel = mediaType === 'img' ? 'Gambar' : mediaType === 'vid' ? 'Video' : mediaType === 'vn' ? 'Audio' : 'Teks';
    const botName = config?.botName || 'XezBOT';

    const statusText = `> 📢 *S T A T U S   S E N T*
> ㅤ
> 📊 *Tipe:* _${typeLabel}_
> ㅤ
> _Status berhasil dipublikasikan ke story grup!_`.trim();

    const fakeStatusQuote = buildFakeStatusQuote(botName, participantCount);

    await sendButtons(sock, from, {
      body: statusText,
      footer: `${botName} • Status Info`,
      buttons: [
        {
          type: 'copy',
          display_text: 'Sukses',
          copy_code: 'Sukses'
        }
      ],
      quoted: fakeStatusQuote,
      contextInfo: {
        isForwarded: true,
        forwardingScore: 999,
        forwardedNewsletterMessageInfo: {
          newsletterJid: '120363233827255152@newsletter',
          serverMessageId: 1,
          newsletterName: botName
        }
      }
    });
  } catch (err) {
    console.error('[SWGC] Error sending confirmation:', err);
    // Fallback
    await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
  }
}

// Anti-spam: 60 detik cooldown per user untuk upload status
const SWGC_COOLDOWN_MS = 60000;
const swgc4Cooldowns = new Map(); // sender -> lastUsed timestamp

module.exports = {
  name: 'swgc4',
  description: 'Status grup (reply media). Tambahkan --s untuk silent mode.',
  execute: async (info) => {
    let { sock, msg, args, text, from, sender, isAdmin, isOwner, config } = info;
    const isGroup = from.endsWith('@g.us');

    // Parse silent flag robustly (only dash-based flags)
    const isSilent = args.some(arg => ['--s', '-s', '--silent', '-silent'].includes(arg.toLowerCase()));

    // Determine target JID early and start fetching participant count in parallel
    const cleanArgs = args.filter(arg => !['--s', '-s', '--silent', '-silent'].includes(arg.toLowerCase())).join(' ').trim();
    const jid = cleanArgs.endsWith('@g.us') ? cleanArgs : from;
    const participantCountPromise = resolveParticipantCount(sock, jid).catch(() => 1);

    if (isGroup && !isAdmin && !isOwner) {
      try {
        const groupMetadata = await sock.groupMetadata(from);
        if (groupMetadata && groupMetadata.participants) {
          const senderId = msg.key.participant || msg.key.remoteJid;
          const senderData = groupMetadata.participants.find(p => p.id === senderId);
          isAdmin = senderData?.admin === 'admin' || senderData?.admin === 'superadmin';
        }
      } catch (err) {
        console.error('Error fetching group metadata for admin check:', err);
      }
    }

    if (isGroup && !isAdmin && !isOwner) {
      if (!isSilent) await sock.sendMessage(from, { text: '❌ Maaf, command ini hanya untuk Admin Grup' });
      return;
    }
    if (!isGroup && !isOwner) {
      if (!isSilent) await sock.sendMessage(from, { text: '❌ Command ini hanya bisa digunakan di dalam grup oleh Admin' });
      return;
    }

    // Anti-spam cooldown (owner bypass)
    if (!isOwner) {
      const lastUsed = swgc4Cooldowns.get(sender) || 0;
      const elapsed = Date.now() - lastUsed;
      if (elapsed < SWGC_COOLDOWN_MS) {
        if (!isSilent) {
          try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });
          } catch { }
        }
        return;
      }
    }

    let contextInfo = msg.message?.extendedTextMessage?.contextInfo;
    let quotedMsg = contextInfo?.quotedMessage;

    // Ambil inline text dari args (strip flags)
    const FLAGS = ['--s', '-s', '--silent', '-silent', '--link', '-link'];
    const escapeRegExp = (string) => string.replace(/[.*+?^${}()|[\\\]\\\\]/g, '\\$&');
    const prefixRegex = new RegExp('^' + escapeRegExp(info.usedPrefix || '') + '\\s*' + escapeRegExp(info.commandName || '') + '\\s*', 'i');
    let inlineText = text.replace(prefixRegex, '').trim();

    // Parse -c caption from raw text (preserves user input exactly, including newlines)
    let customCaption = null;
    const captionMatchWithQuotes = text.match(/-c\s+"([^"]+)"/);
    if (captionMatchWithQuotes) {
      customCaption = captionMatchWithQuotes[1];
    } else {
      const captionMatchRest = text.match(/-c\s+([\s\S]+)/);
      if (captionMatchRest) {
        let cap = captionMatchRest[1];
        FLAGS.forEach(f => {
          cap = cap.replace(new RegExp('(^|\\\\s)' + f + '(\\\\s|$)', 'gi'), ' ');
        });
        cap = cap.replace(/-t\\s+\"[^\"]+\"|-t\\s+[^\\s]+/g, ' ');
        cap = cap.replace(/-e\\s+\"[^\"]+\"|-e\\s+[^\\s]+/g, ' ');
        cap = cap.replace(/\s\S+@g\.us$/, ''); // strip jid at the end
        customCaption = cap.trim();
      }
    }

    // Strip -c flag dari inlineText
    if (captionMatchWithQuotes) {
      inlineText = inlineText.replace(/-c\s+"[^"]+"/, '').trim();
    } else {
      inlineText = inlineText.replace(/-c\s+[\s\S]+/, '').trim();
    }

    FLAGS.forEach(flag => {
      inlineText = inlineText.replace(new RegExp('(^|\\\\s)' + flag + '(\\\\s|$)', 'gi'), ' ');
    });
    inlineText = inlineText.replace(/\s\S+@g\.us$/, '').trim();

    // Detect direct media (photo/video sent with caption as the command)
    const directMsg = msg.message || {};
    const directMtype = Object.keys(directMsg).find(k => TYPE_MAP[k] && k !== 'extendedTextMessage' && k !== 'conversation');
    const hasDirectMedia = !!directMtype && (directMtype === 'imageMessage' || directMtype === 'videoMessage' || directMtype === 'audioMessage');
    
    // Hilangkan args -t dan -e dari inlineText jika ada
    inlineText = inlineText.replace(/-t\s+"[^"]+"|-t\s+[^\s]+/g, '').trim();
    inlineText = inlineText.replace(/-e\s+"[^"]+"|-e\s+[^\s]+/g, '').trim();

    if (!quotedMsg && !inlineText && !hasDirectMedia) {
      const usageMenuText = `📋 *P A N D U A N   S T A T U S   G R U P*\n` + '\n' + `\n` + '\n' + `Fitur ini memungkinkan Anda mengirim status (cerita) ke grup WhatsApp secara instan melalui bot, baik berupa teks maupun media.\n` + '\n' + `\n` + '\n' + `*COMMANDS:*\n` + '\n' + `🟢 *\u200E${info.usedPrefix}swgc*  : Status Default (Border Hijau)\n` + '\n' + `🟣 *\u200E${info.usedPrefix}swgc4* : Status Border Ungu (Alternatif)\n` + '\n' + `🟢 *\u200E${info.usedPrefix}swgc3* : Status Border Hijau (Alternatif)\n` + '\n' + `🟣 *\u200E${info.usedPrefix}swgc4* : Status Border Ungu (Alternatif)\n` + '\n' + `\n` + '\n' + `*PARAMETER TAMBAHAN (Dapat Digabung):*\n` + '\n' + `🔇 *--s* / *-s* : Mode Senyap (Bot langsung menghapus pesan Anda dan tidak mengirim chat sukses).\n` + '\n' + `🔗 *--link* : (Khusus teks) Mengaktifkan preview link otomatis jika status berisi link.\n` + '\n' + `👤 *-t \"Nama\"* : Mengubah nama pengirim status (Khusus fitur close friends).\n` + '\n' + `🤖 *-e \"Emoji\"* : Mengubah emoji pengirim status (Khusus fitur close friends).\n` + '\n' + `📝 *-c \"Caption\"* : Menambahkan / mengganti caption pada status media.\n` + '\n' + `\n` + '\n' + `━━━━━━━━━━━━━━━━━━━━\n` + '\n' + `\n` + '\n' + `*CONTOH PENGGUNAAN:*\n` + '\n' + `\n` + '\n' + `📝 *Status Teks:*\n` + '\n' + `\`${info.usedPrefix}swgc Halo kawan-kawan semua! Semoga hari kalian menyenangkan. --s\`\n` + '\n' + `\n` + '\n' + `👤 *Status Teks Kustom:*\n` + '\n' + `\`${info.usedPrefix}swgc4 Pengumuman Penting! -t \"Admin\" -e \"📢\"\`\n` + '\n' + `\n` + '\n' + `🖼️ *Kirim Media Langsung:*\n` + '\n' + `Kirim foto/video di grup dengan caption:\n` + '\n' + `\`${info.usedPrefix}swgc -c \"Caption status saya\"\`\n` + '\n' + `\n` + '\n' + `🔄 *Reply Media:*\n` + '\n' + `Balas (reply) foto/video/VN/audio di grup dengan perintah:\n` + '\n' + `\`${info.usedPrefix}swgc -c \"Menyukai lagu ini!\"\`\n` + '\n' + `\n` + '\n' + `━━━━━━━━━━━━━━━━━━━━\n` + '\n' + `\n` + '\n' + `_*Catatan:* Hanya Admin Grup & Owner yang dapat menggunakan fitur ini._`;
      if (!isSilent) await sock.sendMessage(from, { text: usageMenuText });
      return;
    }

    let mtype, type, teks;

    if (quotedMsg) {
      if (quotedMsg.ephemeralMessage) quotedMsg = quotedMsg.ephemeralMessage.message;
      if (quotedMsg.viewOnceMessage) quotedMsg = quotedMsg.viewOnceMessage.message;
      if (quotedMsg.viewOnceMessageV2) quotedMsg = quotedMsg.viewOnceMessageV2.message;
      if (quotedMsg.viewOnceMessageV2Extension) quotedMsg = quotedMsg.viewOnceMessageV2Extension.message;
      if (quotedMsg.documentWithCaptionMessage) quotedMsg = quotedMsg.documentWithCaptionMessage.message;

      mtype = Object.keys(quotedMsg).find(k => TYPE_MAP[k]);
      type = TYPE_MAP[mtype];

      if (!type) {
        if (!isSilent) await sock.sendMessage(from, { text: '❌ Media type tidak valid!' });
        return;
      }

      teks = customCaption !== null ? customCaption : (
        quotedMsg?.conversation ||
        quotedMsg?.extendedTextMessage?.text ||
        quotedMsg[mtype]?.caption ||
        ''
      );
    } else if (hasDirectMedia) {
      type = TYPE_MAP[directMtype];
      teks = customCaption !== null ? customCaption : (
        directMsg[directMtype]?.caption || ''
      );
      quotedMsg = directMsg;
      contextInfo = contextInfo || {};
      contextInfo.stanzaId = msg.key.id;
      contextInfo.participant = msg.key.participant || msg.key.remoteJid;
    } else {
      // Inline text mode — tidak ada quoted, langsung pakai teks dari args
      type = 'txt';
      teks = inlineText;
    }

    const doc = {};

    if (type === 'txt') {
      let finalText = teks || '(kosong)';
      const useLinkPreview = args.some(arg => ['--link', '-link'].includes(arg.toLowerCase()));
      if (useLinkPreview) {
        const extracted = extractUrl(teks);
        if (extracted) {
          if (extracted.original !== extracted.url) {
            finalText = finalText.replace(extracted.original, extracted.url);
          }
          const preview = await generateManualLinkPreview(extracted.url);
          if (preview) {
            doc.linkPreview = preview;
          }
        }
      }
      doc.text = finalText;
    } else {
      let buffer;
      try {
        // Send loading reaction (only if not silent)
        if (!isSilent) {
          try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });
          } catch { }
        }

        const quotedKey = {
          remoteJid: from,
          id: contextInfo.stanzaId,
          participant: contextInfo.participant || msg.key.remoteJid
        };

        const mediaMsg = {
          key: quotedKey,
          message: { [mtype]: quotedMsg[mtype] }
        };

        buffer = await downloadMediaMessage(
          mediaMsg,
          'buffer',
          {},
          {
            logger: console,
            reuploadRequest: sock.updateMediaMessage
          }
        );
      } catch (err) {
        console.error('[SWGC] Gagal download media:', err);
        if (!isSilent) {
          try {
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
          } catch { }
        }
        return;
      }

      if (!buffer || buffer.length === 0) {
        if (!isSilent) {
          try {
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
          } catch { }
        }
        return;
      }

      // Persis seperti miuujs-baileys: NO viewOnce, lancfgung media di root
      if (type === 'vn') {
        doc.audio = buffer;
      } else if (type === 'vid') {
        doc.video = buffer;
        doc.caption = teks;
      } else if (type === 'img') {
        doc.image = buffer;
        doc.caption = teks;
      }

      doc.mimetype = MIME[type];
    }

    try {
      // Send loading reaction if it's text and not silent
      if (type === 'txt' && !isSilent) {
        try {
          await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } });
        } catch { }
      }

      // Determine target JID (strip silent flags from args, only dash-based)
      const cleanArgs = args.filter(arg => !['--s', '-s', '--silent', '-silent'].includes(arg.toLowerCase())).join(' ').trim();
      const jid = cleanArgs.endsWith('@g.us') ? cleanArgs : from;

      const argsStr = args.join(' ');
      const nameMatch = argsStr.match(/-t\s+"([^"]+)"|-t\s+([^\s]+)/);
      const emojiMatch = argsStr.match(/-e\s+"([^"]+)"|-e\s+([^\s]+)/);
      
      const customName = nameMatch ? (nameMatch[1] || nameMatch[2]) : "XezBOT";
      const customEmoji = emojiMatch ? (emojiMatch[1] || emojiMatch[2]) : "🤖";

      await groupStatus(sock, jid, {
        ...doc,
        backgroundColor: getRandomHexColor(),
        customName,
        customEmoji
      });

      // Record cooldown setelah sukses
      swgc4Cooldowns.set(sender, Date.now());

      if (isSilent) {
        // ── SILENT MODE: hapus pesan command lalu diam ──
        try {
          await sock.sendMessage(from, { delete: msg.key });
        } catch (delErr) {
          console.error('[SWGC] Gagal hapus pesan command (silent):', delErr);
        }
      } else {
        // ── NORMAL MODE: kirim konfirmasi sukses dengan blue tick, footer, dan fake channel ──
        let participantCount = 1;
        try {
          participantCount = await Promise.race([
            participantCountPromise,
            new Promise(r => setTimeout(() => r(1), 5000))
          ]);
          if (!participantCount || participantCount < 1) participantCount = 1;
        } catch (_) {}

        try {
          await sendSuccessConfirmation(sock, from, msg, type, config, participantCount);
          try {
            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
          } catch (rErr) {}
        } catch (confErr) {
          console.error('[SWGC] Gagal kirim konfirmasi:', confErr);
          try {
            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
          } catch (rErr) {}
        }
      }
    } catch (e) {
      console.error('[SWGC ERROR]', e);
      if (!isSilent) {
        try {
          await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
        } catch { }
      }
    }
  }
};

