'use strict';

/**
 * .lp — Lihat Perincian Custom (GenAISearchResultPrimitive)
 *
 * Format : .lp <teks> | <url> | <header>
 *          <header> opsional (default = <teks>)
 * Contoh : .lp XezBOT Arcade | https://api.xez.my.id/game | XezBOT Mini Games
 *          .lp Promosi Spesial | promo.net/hari-ini
 *
 * Tanpa argumen -> menu bantuan.
 *
 * Perilaku:
 * - Bubble menampilkan <teks> + chip native "Lihat perincian"
 *   (icon sumber otomatis mengikuti domain <url>)
 * - Saat chip diklik -> sheet perincian berjudul <header> berisi kartu
 *   sumber <teks> yang membuka <url>, plus pluginMetadata +
 *   botSourcesMetadata (skema D85-3 terbukti) mengarah ke <url>
 * - verificationMetadata proof XezBOT (terbukti render)
 */

const crypto = require('crypto');
const { generateMessageIDV2, generateWAMessageFromContent } = require('@whiskeysockets/baileys');
const { generateVerificationMetadata } = require('../../lib/builder/utils/PayloadHelper');

const DEFAULT_URL = 'https://api.xez.my.id/game';
const DEFAULT_ICON = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';

// Proof XezBOT asli (terbukti render — sama dengan v85 D85-3)
const VERIFICATION_PROOF = {
    proofs: [{
        version: 1,
        useCase: 1,
        signature: "TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YeN55YRyad2+ZA==",
        certificateChain: [
            "TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGEOvtJr968bbpKdZreOTwkk9aPN++XPE60RfuzNLkXXc7LE8BOkJOWRpo2oNXaRJ3uCNJ43HY3A+oetnvHSfcxWqmvvTSrBOI5V1NOD6RMsZ/st1XVPUx83AGps1l5jYBOYzqMNy6un2tToJ2Bt9bXRo29tWLZTu8m7TNY/hISwVpVc5tjSet5U7btPN+dMIx2UvykB1jcbWGsdklheeuz8RXSStNXzeaGvsf1lpZ/ugLE4b2BdmlRNKrY6zLE4qFtRYQoS7axOyQX+4QUyN2m9bfm7urQmn+QRSXJwMO7X5kAJJLbkVGJFt9Pm9VXPwQVrK2aaqiXlpusj+7DfDw00OULmYMmZDTqXM0nUVLxj13z0LhMQoQhhNG8utdUn4uKOFceliTZ/xiP+A54GnX9620641bqw3ctfh9NNXPsTEK8hAUD7FDqUhVntHmoEYYEHq8X1tHHZYP49/f2iezTiE8AUaoZo42/jIWQIKohOGNUib2hEqMkW8NsR8vPihvNuqPc0zKZcl6359YFQdjiiW8kCRD/rsDOr9v1eYLFZKYloFyzFqEgj+jcG/V47elOjShJ5CCPwatXwP6HIloVwtgygFsnOFmCg6Ojoivfoz8Nw1qxFwg5OU2cq/1WbWNELKnaFg4eUWCAIJ/3ZIJsEPkgemZxGhE+hdiNn9dkQYBJs1kx2BxdIkJmQ9vJSKkrMz6lTxZM3IJ9mhmKS6zYdU1ppeAao0/ayte997DQParb/AHLN79g0iW1ad0z8ir5jAl0q3a+UZPTSa4YiSqC2PZ/gfxG5wvL2mKmeKowG0RXjmEp5iNxrni+T/HRLZOoH7y0DQ24nMCPg",
            "TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGHsL0Ccm0ELINFZ2IaBhKaeWnVuh0o6nZLCioCn9xpSADzwIS5VCWO+1eVXT2atJOyf7FYlpB0/JA3Us+aQtekuIkHu/zBXijORZ4ClF4+sF3cSTNg6gY/+6iwLK/zs3bMg+GeJrcI65vXfs95Shxlb2Rd5GRT2/2yBmR6Zkf5QwMJuptUHWtM26WY7/xlkEKGFYDZVqOSylusiOzSALa815zC6dCiHoJNLBEKMlaZZQOk57/+OYoU5zzTaEgLhyvNFHSyAlyLQ3SGFtVHAaJZHSmmSPyJowCOB+92Gkk6SWVMsk6FbU8QJWFtlhzV/W/gZ7WzUlS/AKgN0th9/cq20ToFkW7X9c+rtYavufmuieqFhXgaMD8AGsoN9QC/HzNC9D1nydPfFYEUr9BHVy2nF5gM58Y59r2rT8p5LPARIkUp8g+5DLhyW0tdZFZ1305o4AHCayZnp5rjcU2Xi/c1Qf/djBGakmijlMs4aMzKJYD0c4Q8jdI7sNyd876K2wRD+L6KeD2QB3PtCS4P7BWAl5gh5CJ6ZBrwcaKXZqcSjEwm52MqVCgYZdapAaNYUy/QndttjLOG0wxxwuX1hIhMjPnIKZR1kwnqD5EqlHpilrnojRZvjVGN4zEKmilS8rNstt4HHs/D849W+Q6LRVWiWMs0cT2IugrX+Skxd8En7Gq52UEmuVBrSTpN+UpIu20NsVb9lsvuYh3XO441606tOEY2eKcZJdTtqrOTNqbbTk0zVn1yhbOCvmfctBNDhTwaC5QMi0P9wjU5XI9SBtkdQLizc5oqpoiHeqgb8+aJHVLcbgIJ/KLZKtRWFDfzRNM02Csx4etUUapVd2NA/L0oMs/O5T9sVj9FBJ7q99GWr3PVmxJb36mHZLXC4k1gGN9swE0LtzYsUdT5tUo9ri/hS3W/SM+F1p4Kh4QIgRcG3ciIHGN44bnDh3HDCz0fDnzKYw0bclMxZPctEyJ5gEOPF6OAkjD9dEaRGq/tEPf1k9Aub+v2dEjnfrYWAm4E5Zfhs2Xh0CT0k+SzhgKd0K/46ChJ20G5+blwpIvahvTVS68+aVIX6CwXs4tcVx6FnmVsMOOkIasfaqQLZYbNBkuLoZnQAq4j8yRekrQ=="
        ]
    }]
};

const HELP_TEXT = [
    '📖 *CARA PAKAI .lp*',
    '',
    'Format:',
    '`.lp <teks> | <url> | <header>`',
    '',
    '• `<teks>`   : isi bubble + judul chip',
    '• `<url>`    : link yang dibuka saat "Lihat perincian" diklik',
    '               (icon otomatis mengikuti domain url)',
    '• `<header>` : judul header sheet perincian (opsional)',
    '',
    'Contoh:',
    '`.lp XezBOT Arcade | https://api.xez.my.id/game | XezBOT Mini Games`',
    '`.lp Promosi Spesial | promo.net/hari-ini`',
].join('\n');

function faviconForUrl(url) {
    try {
        var host = new URL(url).hostname;
        return 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(host) + '&sz=64';
    } catch (e) {
        return DEFAULT_ICON;
    }
}

function parseLpArgs(args) {
    const joined = (args || []).join(' ').trim();
    if (!joined) return null;
    const parts = joined.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!parts.length) return null;

    // deteksi bagian mana yang URL (http / ada titik domain)
    var urlPart = null, rest = [];
    for (var p of parts) {
        if (!urlPart && (/^https?:\/\//i.test(p) || (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(p) && !p.includes(' ')))) {
            urlPart = p;
        } else {
            rest.push(p);
        }
    }
    var text = rest[0] || 'XezBOT';
    var header = rest[1] || text;
    var url = urlPart || DEFAULT_URL;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    return { text: text, url: url, header: header };
}

function buildLpPayload(options) {
    const text = options.text || 'XezBOT';
    const url = options.url || DEFAULT_URL;
    const header = options.header || text;
    const icon = faviconForUrl(url);
    return {
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                botResponseId: crypto.randomUUID(),
                verificationMetadata: VERIFICATION_PROOF,
                pluginMetadata: {
                    provider: 1,
                    pluginType: 1,
                    searchProviderUrl: url,
                    searchQuery: text
                },
                botSourcesMetadata: JSON.stringify({
                    sources: [{
                        provider: 1,
                        sourceTitle: header,
                        sourceProviderUrl: url,
                        sourceQuery: text,
                        faviconCdnUrl: icon,
                        citationNumber: 1
                    }]
                })
            }
        },
        botForwardedMessage: {
            message: {
                richResponseMessage: {
                    messageType: 1,
                    submessages: [{ messageType: 2, messageText: text }],
                    unifiedResponse: {
                        data: Buffer.from(JSON.stringify({
                            response_id: crypto.randomUUID(),
                            sections: [
                                {
                                    view_model: {
                                        __typename: 'GenAISingleLayoutViewModel',
                                        primitive: { __typename: 'GenAIMarkdownTextUXPrimitive', text: text }
                                    }
                                },
                                {
                                    view_model: {
                                        __typename: 'GenAISingleLayoutViewModel',
                                        primitive: {
                                            __typename: 'GenAISearchResultPrimitive',
                                            sources: [{
                                                source_type: 'THIRD_PARTY',
                                                source_display_name: header,
                                                source_url: url,
                                                source_subtitle: 'Ketuk untuk membuka',
                                                favicon: { url: icon, mime_type: 'image/png', width: 64, height: 64 }
                                            }]
                                        }
                                    }
                                }
                            ]
                        })).toString('base64')
                    },
                    contextInfo: { forwardingScore: 1, isForwarded: true, forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' }, forwardOrigin: 4 }
                }
            }
        }
    };
}

async function sendLp(sock, targetJid, args) {
    const opts = parseLpArgs(args);
    if (!opts) {
        await sock.sendMessage(targetJid, { text: HELP_TEXT }, { quoted: null });
        return { help: true };
    }
    const payload = buildLpPayload(opts);
    const msgId = generateMessageIDV2(sock.user?.id);
    const wam = generateWAMessageFromContent(targetJid, payload, {
        messageId: msgId,
        additionalAttributes: { type: 'text' }
    });
    await sock.relayMessage(targetJid, wam.message, { messageId: msgId });
    return { wam: wam, text: opts.text, url: opts.url, header: opts.header };
}

module.exports = {
    name: 'lp',
    aliases: ['lihatperincian', 'perincian'],
    description: 'Kartu Lihat perincian custom — .lp <teks> | <url> | <header>',

    async execute({ sock, from, msg, chat, sender, args }) {
        const targetJid = from || chat || msg?.key?.remoteJid;
        try {
            const res = await sendLp(sock, targetJid, args);
            if (res.help) {
                console.log(`[LP] help menu terkirim ke ${targetJid}`);
                return res;
            }
            if (msg?.key) {
                await sock.sendMessage(targetJid, { react: { text: '🔗', key: msg.key } }).catch(() => {});
            }
            console.log(`[LP] "${res.text}" | header "${res.header}" -> ${res.url} ke ${targetJid} (id: ${res.wam.key.id})`);
            return res;
        } catch (err) {
            console.error('[LP] Error:', err);
            await sock.sendMessage(targetJid, { text: `❌ Gagal .lp: ${err.message}\n\n` + HELP_TEXT }).catch(() => {});
        }
    },

    async run({ sock, m, from, chat, sender, args }) {
        const targetJid = from || chat || m?.key?.remoteJid;
        return await sendLp(sock, targetJid, args);
    },

    sendLp,
    buildLpPayload,
    parseLpArgs,
    HELP_TEXT
};

