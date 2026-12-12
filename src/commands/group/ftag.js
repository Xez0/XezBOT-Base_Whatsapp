/**
 * .ftag (Fake Tag / Custom Group Mentions)
 * 
 * Mengirim pesan dengan mention chip kustom (fake tag) menggunakan groupMentions WhatsApp.
 * Nama tag dapat berupa teks panjang apapun dan posisinya fleksibel (di awal, tengah, atau akhir pesan),
 * TANPA memerlukan tanda petik tunggal (') atau petik ganda (").
 * 
 * Penggunaan:
 *   .ftag                            → Menampilkan menu penjelasan & cara pakai
 *   .ftag @[nama tag] <pesan>        → Format kurung siku (bebas teks sebelum/sesudah)
 *   .ftag @(nama tag) <pesan>        → Format kurung biasa
 *   .ftag @nama tag | <pesan>        → Format pemisah garis lurus (|)
 * 
 * Contoh:
 *   .ftag @[Xez BOT] ini siapa yak
 *   .ftag Halo @[Xez BOT] apa kabar?
 *   .ftag @[Mark Zuckerberg] dan @[Elon Musk] halo bos
 *   .ftag @Xez BOT | ini siapa yak
 */

'use strict';

const FIXED_BASE_JID = '202883938203029272';

/**
 * Parsing teks pesan dan mengekstrak fake tag
 */
function parseFakeTag(input) {
    if (!input || !input.trim()) return null;
    input = input.trim();

    const groupMentions = [];
    let jidIndex = 0;
    function nextJid() {
        jidIndex++;
        return `${FIXED_BASE_JID}${jidIndex}@g.us`;
    }

    // 1. Format kurung siku / biasa: @[Nama Tag] atau @(Nama Tag) atau @{Nama Tag}
    // Mendukung teks sebelum, di tengah, maupun sesudah tag tanpa tanda petik!
    const bracketRegex = /@(\[|\(|\{)([^\]\)\}]+)(\]|\)|\})/g;
    if (bracketRegex.test(input)) {
        const text = input.replace(bracketRegex, (match, open, tagName) => {
            const clean = tagName.trim();
            if (!clean) return match;
            const jid = nextJid();
            groupMentions.push({
                groupJid: jid,
                groupSubject: clean
            });
            return `@${jid}`;
        });
        return { text, groupMentions };
    }

    // 2. Format garis lurus (|): @nama tag | isi pesan
    if (input.includes('|')) {
        const [rawTag, ...msgParts] = input.split('|');
        const cleanTag = rawTag.replace(/^@/, '').trim();
        const msg = msgParts.join('|').trim();
        if (cleanTag) {
            const jid = nextJid();
            groupMentions.push({
                groupJid: jid,
                groupSubject: cleanTag
            });
            const text = msg ? `@${jid} ${msg}` : `@${jid}`;
            return { text, groupMentions };
        }
    }

    // 3. Format pemisah garis miring ganda (//): @nama tag // isi pesan
    if (input.includes('//')) {
        const [rawTag, ...msgParts] = input.split('//');
        const cleanTag = rawTag.replace(/^@/, '').trim();
        const msg = msgParts.join('//').trim();
        if (cleanTag) {
            const jid = nextJid();
            groupMentions.push({
                groupJid: jid,
                groupSubject: cleanTag
            });
            const text = msg ? `@${jid} ${msg}` : `@${jid}`;
            return { text, groupMentions };
        }
    }

    // 4. Jika diawali @ tanpa pemisah khusus
    if (input.startsWith('@')) {
        const cleanTag = input.slice(1).trim();
        const jid = nextJid();
        groupMentions.push({
            groupJid: jid,
            groupSubject: cleanTag
        });
        return { text: `@${jid}`, groupMentions };
    }

    // 5. Fallback: seluruh input dianggap sebagai nama tag
    const jid = nextJid();
    groupMentions.push({
        groupJid: jid,
        groupSubject: input
    });
    return { text: `@${jid}`, groupMentions };
}

module.exports = {
    name: 'ftag',
    aliases: ['faketag'],
    description: 'Mention kustom/palsu (groupMentions chip spoofing)',
    ownerOnly: false,

    async execute({ sock, from, msg, text, args, usedPrefix }) {
        const prefix = typeof usedPrefix === 'string' && usedPrefix ? usedPrefix : '.';

        // Ambil isi setelah nama command
        const rawTokens = (text || '').trim().split(/\s+/);
        const cmdName = rawTokens.shift();
        const contentText = rawTokens.join(' ').trim();

        // Cek apakah user hanya mengetik .ftag atau meminta bantuan
        const isHelp = !contentText || ['-h', '--help', 'help', '-?', '?'].includes(contentText.toLowerCase());

        if (isHelp) {
            const menuText = `*Fake Tag / Custom Mention (${prefix}ftag)*

*Penggunaan:*
• ${prefix}ftag @[nama tag] <pesan>
• ${prefix}ftag @(nama tag) <pesan>
• ${prefix}ftag @nama tag | <pesan>

*Contoh:*
• ${prefix}ftag @[Xez BOT] ini siapa yak
• ${prefix}ftag Halo @[Xez BOT] apa kabar?
• ${prefix}ftag @[Mark Zuckerberg] dan @[Elon Musk] halo bos
• ${prefix}ftag @Xez BOT | ini siapa yak
• ${prefix}ftag Info dari @(Admin Utama) kumpul

*Format Tag:*
• *Kurung Siku / Biasa :* Gunakan \`@[...]\` atau \`@(...)\` bebas di awal, tengah, atau akhir pesan.
• *Garis Lurus (|)    :* Tulis \`@nama tag | isi pesan\`
• *Multiple Tag       :* Mendukung banyak tag sekaligus dalam satu pesan tanpa tanda petik.

*Catatan:*
• Tanda kurung akan otomatis hilang dan menjadi chip mention biru di WhatsApp.
• Tidak memerlukan tanda petik (' atau ").`;

            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        const parsed = parseFakeTag(contentText);
        if (!parsed || !parsed.groupMentions || parsed.groupMentions.length === 0) {
            return await sock.sendMessage(from, { 
                text: `❌ *Format Tidak Valid!*\n\nKetik \`${prefix}ftag\` untuk melihat panduan penggunaan.` 
            }, { quoted: msg });
        }

        try {
            // Ekstrak nomor WhatsApp asli @628xxx jika ada dalam teks user
            const mentionedJid = [];
            const phoneMatches = contentText.match(/@(\d{9,16})(?![\w@.])/g);
            if (phoneMatches) {
                for (const pm of phoneMatches) {
                    const cleanNum = pm.replace('@', '');
                    const jid = `${cleanNum}@s.whatsapp.net`;
                    if (!mentionedJid.includes(jid)) {
                        mentionedJid.push(jid);
                    }
                }
            }

            // Bangun payload extendedTextMessage dengan groupMentions
            const payload = {
                extendedTextMessage: {
                    text: parsed.text,
                    contextInfo: {
                        mentionedJid,
                        groupMentions: parsed.groupMentions
                    }
                }
            };

            // Jika user me-reply pesan lain saat mengetik .ftag, teruskan quote ke pesan target
            const parentContext = msg?.message?.extendedTextMessage?.contextInfo;
            if (parentContext?.quotedMessage && parentContext?.stanzaId) {
                payload.extendedTextMessage.contextInfo.stanzaId = parentContext.stanzaId;
                payload.extendedTextMessage.contextInfo.participant = parentContext.participant;
                payload.extendedTextMessage.contextInfo.quotedMessage = parentContext.quotedMessage;
            }

            // Kirim langsung via relayMessage dengan type: 'text'
            await sock.relayMessage(from, payload, { 
                additionalAttributes: { type: 'text' } 
            });

        } catch (err) {
            console.error('[FTAG ERROR]', err);
            await sock.sendMessage(from, { 
                text: `❌ *Gagal mengirim Fake Tag*\n_${err.message || err}_` 
            }, { quoted: msg });
        }
    }
};

