const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Jimp = require('jimp');
const { prepareWAMessageMedia, downloadContentFromMessage } = require('@whiskeysockets/baileys');

// Cache in-memory untuk media default agar pengiriman instan (< 100ms) tanpa re-upload berulang
let cachedDefaultMedia = null;

module.exports = {
    name: 'pay2',
    aliases: ['demopay2', 'orderpay'],
    ownerOnly: true,
    description: 'Mengirim pesan review_and_pay resmi WhatsApp (Order Details) super cepat & proporsi gambar sempurna',
    async execute({ sock, from, msg, args, text, isOwner, config }) {
        if (!isOwner) return;

        try {
            await sock.sendMessage(from, { react: { text: '💳', key: msg.key } });

            const ownerNumber = config?.ownerNumbers?.[0] ? '0' + config.ownerNumbers[0].replace(/^62/, '') : '085748527258';
            const botName = config?.botName || 'XezBOT';
            const headerTitle = 'Pembayaran';
            const bodyText = text.trim() || 'Silakan tinjau dan lakukan pembayaran melalui rekening atau e-wallet di bawah ini.';
            const footerText = '「 ✦ XezBOT Payment ✦ 」';

            // 1. Cek apakah ada reply gambar custom
            let customImgBuffer = null;
            try {
                const qm = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
                const imgMsg = msg.message?.imageMessage ||
                    qm?.imageMessage ||
                    qm?.viewOnceMessage?.message?.imageMessage ||
                    qm?.viewOnceMessageV2?.message?.imageMessage;

                if (imgMsg) {
                    const stream = await downloadContentFromMessage(imgMsg, 'image');
                    let buf = Buffer.from([]);
                    for await (const chunk of stream) buf = Buffer.concat([buf, chunk]);
                    if (buf.length > 0) customImgBuffer = buf;
                }
            } catch (_) {}

            let finalImageMessage = null;

            if (customImgBuffer) {
                // Proses gambar custom dari reply
                let hdThumb = null;
                let width = 720;
                let height = 720;

                try {
                    const jImg = await Jimp.read(customImgBuffer);
                    width = jImg.bitmap.width;
                    height = jImg.bitmap.height;
                    // Gunakan cover/scale untuk mempertahankan rasio asli gambar (tidak gepeng)
                    const thumbImg = jImg.clone().cover(300, 300).quality(90);
                    hdThumb = await thumbImg.getBufferAsync(Jimp.MIME_JPEG);
                } catch (_) {}

                const media = await prepareWAMessageMedia(
                    {
                        image: customImgBuffer,
                        ...(hdThumb ? { jpegThumbnail: hdThumb } : {})
                    },
                    { upload: sock.waUploadToServer }
                );

                if (media.imageMessage) {
                    media.imageMessage.width = width;
                    media.imageMessage.height = height;
                    if (hdThumb) media.imageMessage.jpegThumbnail = hdThumb;
                    finalImageMessage = media.imageMessage;
                }
            } else {
                // Gunakan cache media default untuk respon instan tanpa jeda upload
                if (cachedDefaultMedia) {
                    finalImageMessage = cachedDefaultMedia;
                } else {
                    const defaultHdPaths = [
                        path.join(process.cwd(), 'src/assets/ad_default.jpg'),
                        path.join(process.cwd(), 'src/assets/ad_custom.jpg'),
                        path.join(process.cwd(), 'src/assets/xezbot_logo.jpg')
                    ];

                    let defaultBuf = null;
                    for (const p of defaultHdPaths) {
                        if (fs.existsSync(p)) {
                            defaultBuf = fs.readFileSync(p);
                            break;
                        }
                    }

                    if (defaultBuf) {
                        let hdThumb = null;
                        let width = 900;
                        let height = 900;

                        try {
                            const jImg = await Jimp.read(defaultBuf);
                            width = jImg.bitmap.width;
                            height = jImg.bitmap.height;
                            // Crop cover 1:1 proporsional agar gambar tidak tertarik/gepeng
                            const thumbImg = jImg.clone().cover(300, 300).quality(90);
                            hdThumb = await thumbImg.getBufferAsync(Jimp.MIME_JPEG);
                        } catch (_) {}

                        const media = await prepareWAMessageMedia(
                            {
                                image: defaultBuf,
                                ...(hdThumb ? { jpegThumbnail: hdThumb } : {})
                            },
                            { upload: sock.waUploadToServer }
                        );

                        if (media.imageMessage) {
                            media.imageMessage.width = width;
                            media.imageMessage.height = height;
                            if (hdThumb) media.imageMessage.jpegThumbnail = hdThumb;
                            cachedDefaultMedia = media.imageMessage;
                            finalImageMessage = cachedDefaultMedia;
                        }
                    }
                }
            }

            // 2. Daftar Bank & E-Wallet dengan Akun Owner
            const paymentSettings = [
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "SeaBank"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Bank Jago"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Bank Neo Commerce"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Bank Aladin Syariah"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Bank Digital BCA"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Superbank"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Jenius"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Allo Bank"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Krom Bank"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Bank Central Asia"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Bank Mandiri"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Bank Rakyat Indonesia"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Bank Negara Indonesia"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "CIMB Niaga"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Bank Permata"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Bank Danamon Indonesia"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "bank_account",
                        beneficiary_name: botName,
                        identifier_type: "id_account_number",
                        identifier_value: ownerNumber,
                        institution_name: "Bank Maybank Indonesia"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "digital_wallet",
                        beneficiary_name: botName,
                        identifier_type: "phone_number",
                        identifier_value: ownerNumber,
                        institution_name: "DANA"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "digital_wallet",
                        beneficiary_name: botName,
                        identifier_type: "phone_number",
                        identifier_value: ownerNumber,
                        institution_name: "OVO"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "digital_wallet",
                        beneficiary_name: botName,
                        identifier_type: "phone_number",
                        identifier_value: ownerNumber,
                        institution_name: "GoPay"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "digital_wallet",
                        beneficiary_name: botName,
                        identifier_type: "phone_number",
                        identifier_value: ownerNumber,
                        institution_name: "ShopeePay"
                    },
                    type: "payment_account"
                },
                {
                    payment_account: {
                        account_type: "digital_wallet",
                        beneficiary_name: botName,
                        identifier_type: "phone_number",
                        identifier_value: ownerNumber,
                        institution_name: "LinkAja"
                    },
                    type: "payment_account"
                }
            ];

            const buttonParamsJson = JSON.stringify({
                additional_note: "Pembayaran Layanan",
                currency: "IDR",
                native_payment_methods: [],
                order: {
                    description: "Order Premium",
                    discount: { offset: 100, value: 0 },
                    items: [
                        {
                            amount: { offset: 100, value: 1900000000 },
                            description: "Order Layanan XezBOT",
                            image: { link: "https://files.catbox.moe/en572v.jpg" },
                            name: "Layanan XezBOT",
                            quantity: 1
                        }
                    ],
                    order_type: "PAYMENT_REQUEST",
                    shipping: { offset: 100, value: 0 },
                    status: "pending",
                    subtotal: { offset: 100, value: 1900000000 },
                    tax: { offset: 100, value: 0 }
                },
                payment_configuration: "",
                payment_settings: paymentSettings,
                payment_type: "upr",
                reference_id: "PPAY-" + Date.now(),
                share_payment_status: false,
                total_amount: { offset: 100, value: 1900000000 },
                type: "physical-goods"
            });

            const payload = {
                messageContextInfo: {
                    messageSecret: crypto.randomBytes(32)
                },
                interactiveMessage: {
                    header: {
                        title: headerTitle,
                        imageMessage: finalImageMessage,
                        hasMediaAttachment: true
                    },
                    body: {
                        text: bodyText
                    },
                    footer: {
                        text: footerText
                    },
                    nativeFlowMessage: {
                        buttons: [
                            {
                                name: "review_and_pay",
                                buttonParamsJson: buttonParamsJson
                            }
                        ]
                    }
                }
            };

            await sock.relayMessage(from, payload, {
                additionalNodes: [
                    {
                        tag: "biz",
                        attrs: {
                            native_flow_name: "order_details"
                        }
                    }
                ]
            });

            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });

        } catch (err) {
            console.error('[PAY2 Error]:', err);
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } });
            await sock.sendMessage(from, {
                text: `> ❌ *G A G A L*\n> \u200B\u200B_Terjadi kesalahan saat mengirim .pay2: ${err.message}_`
            }, { quoted: msg });
        }
    }
};

