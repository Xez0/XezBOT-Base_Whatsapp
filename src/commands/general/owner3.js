'use strict';

/**
 * .owner3 — Interactive Profile Card XezBOT (Meta GenAI UnifiedResponse)
 *
 * Opsi:
 *   .owner3              -> Kartu Profil (bisa diteruskan / forwardable, default)
 *   .owner3 -nf          -> Kartu Profil anti-forward (tidak bisa diteruskan)
 *   .owner3 -custom      -> Typename kustom 'XezOwner3' dengan hash collision 1:1
 *   .owner3 -custom -nf  -> Typename kustom + anti-forward
 *   .owner3 -h           -> Menu panduan / penjelasan fitur
 *
 * Dokumentasi teknis & laporan debug lengkap tersimpan di:
 * DEBUG/owner3/LAPORAN_ANALISIS_DAN_DEBUG_OWNER3.md
 */

const { generateWAMessageFromContent, generateMessageIDV2 } = require('@whiskeysockets/baileys');

const COLUMBINA = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';

const ENTITY = {
    title: 'Xez',
    subtitle: 'Owner of XezBOT',
    secondarySubtitle: 'Software Engineer',
    entityId: '999999999',
    entityUrl: 'xezz.dev',
    entityType: 'WEBSITE',
    actionType: 'OPEN_URL',
    isVerified: true,
    imageUrl: COLUMBINA,
    imagePakaiFallback: true
};

const TEKS = {
    inlineKey: 'social_entity_1',
    inlineText: '# {{social_entity_1}}My Profile\u0000{{/social_entity_1}}    ',
    inlineEntityId: 'hadiman097',
    inlineEntityName: 'Xez',
    inlineEntityFullName: 'Xez',
    inlineEntityPictureUrl: COLUMBINA,
    inlineEntityUrl: 'https://www.instagram.com/hadiman097',
    inlineEntityType: 'IG_PROFILE',
    inlineIsVerified: true
};

const AMPLOP = {
    loadingText: 'XezBOT',
    forwardingScore: 2
};

// ── Typename Asli WhatsApp (Default) ──
const TN_ORIGINAL = {
    entity: 'GenAICompactEntityPrimitive',
    layoutActionRow: 'GenAIActionRowLayoutViewModel',
    divider: 'GenAIDividerPrimitive',
    layoutVStack: 'GenAIVStackLayoutViewModel',
    spacer: 'GenAISpacerPrimitive',
    socialEntity: 'GenAISocialEntityItem',
    markdown: 'GenAIMarkdownTextUXPrimitive'
};

// ── Typename Custom (Tampilan Bersih 'XezOwner3' dengan Zero-Width Invisible Characters + Java hashCode Collision 1:1) ──
const TN_CUSTOM = {
    entity: 'XezOwner3\u200d\u200c\u2060\u2060\u2060\u200d\u200b\ufeff\ufeff\u200c\u200c\u200b',          // hashCode: 863148057  == GenAICompactEntityPrimitive
    layoutActionRow: 'XezOwner3\u200c\u200c\ufeff\u200d\u200d\ufeff\u200b\u200f\u2060\u2060\u200f\u200c', // hashCode: -746415474 == GenAIActionRowLayoutViewModel
    divider: 'XezOwner3\u200c\u200e\u200c\u200d\ufeff\u200e\u200b\u200c\u200b\ufeff\u200e\u2060',         // hashCode: 1913990470 == GenAIDividerPrimitive
    layoutVStack: 'XezOwner3\u200d\u200c\u200d\u200c\u200b\u2060\ufeff\u200f\u200b\u200d\u200f\u200d',    // hashCode: -883492624 == GenAIVStackLayoutViewModel
    spacer: 'XezOwner3\u200b\u200e\u200e\u2060\u200c\u200e\u200c\u200e\u200c\u200b\u200f\u200d',          // hashCode: -2079590493 == GenAISpacerPrimitive
    socialEntity: 'XezOwner3\u200b\u200e\u200d\u200f\u200f\u200e\u200f\u200c\ufeff\u200b\u200b\u200c',    // hashCode: 1209671771 == GenAISocialEntityItem
    markdown: 'XezOwner3\u200e\u200c\u200e\u200c\u200d\ufeff\u200b\u200f\u200f\ufeff\u200e\u200f'          // hashCode: -1467746608 == GenAIMarkdownTextUXPrimitive
};

function getTypenames(isCustom = false) {
    return isCustom ? TN_CUSTOM : TN_ORIGINAL;
}

const META_SIG = 'FMs/rwLtFApQw0RoBuyDCID8GORlWd0Y+XBK2o1rB0mKyTDRsPChkpFB/ajTYB28hPOGigCCuITJNA0KmnXfAw==';
const META_C1 = 'MIICpzCCAk6gAwIBAgIUXiXBkuEC+IqpWj1mjO+lTczrgIQwCgYIKoZIzj0EAwIweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wHhcNMjYwODE1MTgzMTQ0WhcNMjcwMzAzMTgzMTU0WjAeMRwwGgYDVQQDDBNzdmM6d2EtYm90LW1zZy1sZWFmMCowBQYDK2VwAyEAUhf1aXWeYAta5f0TsRIWH53XgcvbGYZtg81I+TEqspmjggE8MIIBODALBgNVHQ8EBAMCB4AwHQYDVR0OBBYEFEKKGZm1zCinzSwAt/anvLzP4WX3MIG0BgNVHSMEgawwgamAFO81YRGUWbuc0xuufO+lFiYAOjGOoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFEZvL5Zv8AJ8duOmVC+Foy7F4yg7MFMGCysGAQQBgsAVAgIQBEQMQlVSSTptcmw6Ly9jZXJ0aWZpY2F0ZV9zZXJ2aWNlLndoYXRzYXBwX3NpbXBsZV9zaWduYWwvU2VyaWFsTnVtYmVyczAKBggqhkjOPQQDAgNHADBEAiAfNFMjzPqxjKgjkEkFl+A/vE+nVR/wW+wKcJbVhJu9dwIgHVDG5xL3YBA/6jMeXQUUt2tJih9SAYg4RgWp5oHm7LA=';
const META_C2 = 'MIIDeDCCAx2gAwIBAgIURm8vlm/wAnx246ZUL4WjLsXjKDswCgYIKoZIzj0EAwIwdzEgMB4GA1UEAwwXTWV0YSBXQSBGZWF0dXJlIFJvb3QgQ0ExCzAJBgNVBAYTAlVTMRMwEQYDVQQIDApDYWxpZm9ybmlhMRMwEQYDVQQHDApNZW5sbyBQYXJrMRwwGgYDVQQKDBNNZXRhIFBsYXRmb3JtcyBJbmMuMB4XDTI1MDkwNDE4MDU0OVoXDTI3MDkwNDE4MDU0OVoweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAATs+c+UVhvMBZzu4AHndKKTZASPLp2vUt1g84aUpdOFqmqCs5KEJ8Sxhi8F9GX4P7rPLjfOwfFJRA6yrp+2cX0zo4IBgzCCAX8wHQYDVR0OBBYEFO81YRGUWbuc0xuufO+lFiYAOjGOMIG0BgNVHSMEgawwgamAFNO7KMTVSYUxkL6VS3LyWJw7m76zoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFALbuULsZlYXxk/Cz5I35uNJkpdAMA4GA1UdDwEB/wQEAwIBhjASBgNVHRMBAf8ECDAGAQH/AgEAMEUGA1UdHwQ+MDwwOqA4oDaGNGh0dHBzOi8vbWV0YS5wdWJsaWNrZXlpbmZyYS5jb20vYXJsL3doYXRzYXBwX2ZlYXR1cmUwIAYIKwYBBQUHAQEEFDASMBAGCCsGAQUFBzABhgROb25lMBoGCWCGSAGG+EIBDQQNFgtPbmNhbGw6IHBraTAKBggqhkjOPQQDAgNJADBGAiEAq7Ycf2W/cSA2Ni3L0sgYmPmlRxkPcMgOm+ZRgkiQsdwCIQD2XRUvySFSRYJSfyQW2m4ka8N9gJ8KRMD1KTwyXghXHQ==';

function entityPrimitive(isCustom = false, pictureUrl = null) {
    const TN = getTypenames(isCustom);
    const resolvedImg = pictureUrl || ENTITY.imageUrl;
    const image = ENTITY.imagePakaiFallback
        ? { url: resolvedImg, url_fallback: resolvedImg }
        : { url: resolvedImg, mime_type: 'image/jpeg' };

    const primitive = {
        title: ENTITY.title,
        subtitle: ENTITY.subtitle,
        secondary_subtitle: ENTITY.secondarySubtitle,
        image: image,
        entity_id: ENTITY.entityId,
        entity_url: ENTITY.entityUrl,
        entity_type: ENTITY.entityType,
        is_verified: ENTITY.isVerified,
        __typename: TN.entity
    };

    if (ENTITY.actionType != null) {
        primitive.action_type = ENTITY.actionType;
    }

    return primitive;
}

function buildSections(isCustom = false, pictureUrl = null) {
    const TN = getTypenames(isCustom);
    const resolvedInlinePic = pictureUrl || TEKS.inlineEntityPictureUrl;
    return [
        {
            view_model: {
                primitives: [entityPrimitive(isCustom, pictureUrl)],
                __typename: TN.layoutActionRow
            }
        },
        {
            view_model: {
                primitives: [
                    {
                        type: 'HORIZONTAL_LINE',
                        __typename: TN.divider
                    }
                ],
                __typename: TN.layoutVStack
            }
        },
        {
            view_model: {
                primitives: [
                    { __typename: TN.spacer },
                    {
                        text: TEKS.inlineText,
                        inline_entities: [
                            {
                                key: TEKS.inlineKey,
                                metadata: {
                                    __typename: TN.socialEntity,
                                    entity_id: TEKS.inlineEntityId,
                                    entity_name: TEKS.inlineEntityName,
                                    entity_full_name: TEKS.inlineEntityFullName,
                                    entity_picture_url: resolvedInlinePic,
                                    entity_url: TEKS.inlineEntityUrl,
                                    entity_type: TEKS.inlineEntityType,
                                    is_verified: TEKS.inlineIsVerified
                                }
                            }
                        ],
                        __typename: TN.markdown
                    },
                    { __typename: TN.spacer }
                ],
                __typename: TN.layoutActionRow
            }
        }
    ];
}

function buildPayload(isCustom = false, canForward = true, pictureUrl = null) {
    const richResponseMessage = {
        messageType: 1,
        unifiedResponse: {
            data: Buffer.from(JSON.stringify({ sections: buildSections(isCustom, pictureUrl) }), 'utf-8').toString('base64')
        },
        contextInfo: {
            forwardingScore: canForward ? AMPLOP.forwardingScore : 1,
            isForwarded: true,
            forwardOrigin: 4,
            featureEligibilities: {
                canBeReshared: Boolean(canForward)
            }
        }
    };

    if (canForward) {
        richResponseMessage.submessages = [
            { messageType: 2, messageText: AMPLOP.loadingText }
        ];
    } else {
        richResponseMessage.contextInfo.forwardedAiBotMessageInfo = {
            botJid: '867051314767696@bot'
        };
    }

    return {
        botForwardedMessage: {
            message: { richResponseMessage }
        },
        messageContextInfo: {
            messageSecret: Buffer.from('gtRamdIgxNx9KXk9vqU0BB3A6KypwkJuPmd2zpDX2h8=', 'base64'),
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                verificationMetadata: {
                    proofs: [
                        {
                            version: 1,
                            useCase: 1,
                            signature: Buffer.from(META_SIG, 'base64'),
                            certificateChain: [
                                Buffer.from(META_C1, 'base64'),
                                Buffer.from(META_C2, 'base64')
                            ]
                        }
                    ]
                }
            }
        }
    };
}

module.exports = {
    name: 'owner3',
    aliases: ['card3', 'xezcard3'],
    description: 'Kartu XezBOT Meta GenAI UnifiedResponse (opsi -custom, -nf, -h)',
    ownerOnly: false,

    async execute({ sock, from, args = [], msg, usedPrefix = '.', canForward: parentCanForward }) {
        const isHelp = Array.isArray(args) && args.some(a => typeof a === 'string' && /^-{1,2}(h|help)$|^help$/i.test(a.trim()));
        if (isHelp) {
            const p = usedPrefix || '.';
            const helpText =
`*PANDUAN COMMAND ${p}owner3*

*Deskripsi:*
Kartu Profil Interaktif XezBOT berbasis Meta GenAI UnifiedResponse dengan avatar lingkaran dan tautan profil.

*Daftar Opsi:*
• \`${p}owner3\`
  Menampilkan kartu profil bawaan (dapat diteruskan).

• \`${p}owner3 -nf\`
  Mode Anti-Forward: Pesan kartu tidak dapat diteruskan ke chat lain.

• \`${p}owner3 -custom\`
  Mode Kustom: Menggunakan typename 'XezOwner3' dengan collision hash 1:1.

• \`${p}owner3 -custom -nf\`
  Kombinasi mode kustom sekaligus anti-forward.

• \`${p}owner3 -h\`
  Menampilkan menu panduan ini.

*Tips:*
Opsi bendera dapat digabungkan secara bebas (contoh: \`${p}owner3 -nf -custom\`).`;

            return await sock.sendMessage(from, { text: helpText }, msg ? { quoted: msg } : {});
        }

        const isCustom = Array.isArray(args) && args.some(a => typeof a === 'string' && /^-{1,2}custom$/i.test(a.trim()));
        const isNfFlag = Array.isArray(args) && args.some(a => typeof a === 'string' && /^-{1,2}(nf|nofo?r?ward|antifo?r?ward)$/i.test(a.trim()));
        const canForward = isNfFlag ? false : (parentCanForward !== undefined ? parentCanForward : true);

        const payload = buildPayload(isCustom, canForward);

        // Step 1: Bangun pesan awal via generateWAMessageFromContent (seperti pipeline .demo6 / GenAIBuilder send)
        const initialMsg = generateWAMessageFromContent(from, payload, {
            messageId: generateMessageIDV2(sock?.user?.id || 'bot')
        });

        // Relay pesan kartu awal
        await sock.relayMessage(from, initialMsg.message, {
            messageId: initialMsg.key.id,
            noForward: !canForward,
            canForward
        });

        // Step 2: Auto-Edit / Bypass Download persis mekanisme .demo6 (GenAIBuilder sendEdit)
        const msgEdit = generateWAMessageFromContent(
            from,
            {
                botForwardedMessage: {
                    message: {
                        protocolMessage: {
                            key: {
                                remoteJid: from,
                                fromMe: true,
                                id: initialMsg.key.id,
                            },
                            type: 14,
                            editedMessage: initialMsg.message,
                        },
                    },
                },
            },
            { messageId: generateMessageIDV2(sock?.user?.id || 'bot') }
        );

        await sock.relayMessage(from, msgEdit.message, {
            messageId: msgEdit.key.id,
        });

        return initialMsg;
    },

    buildPayload,
    buildSections,
    getTypenames,
    ENTITY,
    TEKS,
    AMPLOP,
    TN_ORIGINAL,
    TN_CUSTOM
};

