const { generateWAMessageFromContent } = require('@whiskeysockets/baileys');
const {
    getUserTemplate,
    setUserTemplate,
    sendTikTokRichCard
} = require('../../lib/tiktokTemplates');

const TEMPLATE_LABELS = {
    default: 'Template 1 (Default)',
    v3: 'Template 2'
};

const PREVIEW_SHORT = {
    meta: {
        author: '@xez',
        nickname: 'xez',
        duration: '00:20',
        resLabel: 'Resolution',
        resValue: '1080×1920',
        fpsLabel: 'FPS Asli',
        fpsValue: '60 FPS',
        sizeLabel: 'Ukuran Asli',
        sizeValue: '26.17 MB'
    },
    caption: 'Columbina Hyposelenia — Damselette, The Third of the Eleven Fatui Harbingers. #Columbina #Hyposelenia #GenshinImpact'
};

const PREVIEW_LONG = {
    meta: {
        author: '@xez_columbina_hyposelenia_official_2026',
        nickname: 'xez • Columbina Hyposelenia (Damselette) Fatui Harbingers',
        duration: '02:15',
        resLabel: 'Resolution',
        resValue: '1080×1920',
        fpsLabel: 'FPS',
        fpsValue: '60 → 30 FPS',
        sizeLabel: 'Ukuran',
        sizeValue: '26.17 MB → 18.42 MB'
    },
    caption: [
        'Columbina Hyposelenia, yang dikenal sebagai Damselette, merupakan Harbinger peringkat ketiga dari Eleven Fatui Harbingers.',
        'Sosoknya yang tenang, suara nyanyiannya yang lembut, serta keterkaitannya dengan cahaya bulan di Nod-Krai menjadikannya salah satu figur paling misterius sekaligus memikat di Teyvat.',
        'Meskipun selalu tampak damai dengan mata terpejam, kehadirannya menyimpan kekuatan kuno yang melampaui batas pemahaman manusia biasa.',
        '',
        '#Columbina #Hyposelenia #Damselette #FatuiHarbingers #NodKrai #GenshinImpact #XezBOT'
    ].join('\n')
};

async function sendBottomSheetMenu(sock, msg, from, sender, usedPrefix) {
    const active = getUserTemplate(sender);
    const activeLabel = TEMPLATE_LABELS[active] || TEMPLATE_LABELS.default;

    const selectTemplateParams = {
        title: 'Pilih Template Aktif',
        sections: [{
            title: 'Template Output .tt',
            highlight_label: active === 'v3' ? 'Template 2 Aktif' : 'Template 1 Aktif',
            rows: [
                {
                    header: active === 'default' ? 'AKTIF' : 'TEMPLATE 1',
                    title: 'Template 1 (Default)',
                    description: 'Format teks standar bawaan .tt',
                    id: `${usedPrefix}tt -desain 1`
                },
                {
                    header: active === 'v3' ? 'AKTIF' : 'TEMPLATE 2',
                    title: 'Template 2',
                    description: 'Kartu desain modern + tombol salin Author, Nickname & Caption',
                    id: `${usedPrefix}tt -desain 2`
                }
            ]
        }],
        icon: 'DEFAULT'
    };

    const previewTemplateParams = {
        title: 'Cek Tampilan Desain',
        sections: [{
            title: 'Preview Output .tt',
            highlight_label: '2 Versi',
            rows: [
                {
                    header: 'TEMPLATE 2',
                    title: 'Cek Tampilan Template 2',
                    description: 'Kirim contoh pendek & panjang (Author/Nick xez, Columbina Hyposelenia)',
                    id: `${usedPrefix}tt -desain -preview 2`
                },
                {
                    header: 'TEMPLATE 1',
                    title: 'Cek Tampilan Template 1 (Default)',
                    description: 'Kirim contoh pendek & panjang format teks standar .tt',
                    id: `${usedPrefix}tt -desain -preview 1`
                }
            ]
        }],
        icon: 'REVIEW'
    };

    const interactive = {
        interactiveMessage: {
            header: { title: 'Template Desain TikTok (.tt)' },
            body: {
                text: `Template aktif kamu saat ini: *${activeLabel}*\n\nPengaturan ini hanya berlaku untuk akunmu saat menggunakan perintah *${usedPrefix}tt*. Pilih template atau cek preview tampilannya lewat tombol di bawah.`
            },
            footer: { text: 'XezBOT • TikTok Design' },
            nativeFlowMessage: {
                buttons: [
                    { name: 'single_select', buttonParamsJson: JSON.stringify(selectTemplateParams) },
                    { name: 'single_select', buttonParamsJson: JSON.stringify(previewTemplateParams) }
                ]
            }
        }
    };

    const wam = generateWAMessageFromContent(from, interactive, { quoted: msg });
    await sock.relayMessage(from, wam.message, { messageId: wam.key.id });
}

async function sendDesignInfo(sock, msg, from, sender, usedPrefix) {
    const active = getUserTemplate(sender);
    const activeLabel = TEMPLATE_LABELS[active] || TEMPLATE_LABELS.default;

    const infoText = [
        '*[ DESAIN TEMPLATE TIKTOK (.tt) ]*',
        '',
        `Template aktif kamu saat ini: *${activeLabel}*`,
        '_(Pengaturan ini khusus per akun dan hanya berlaku untukmu saat memakai perintah `.tt`.)_',
        '',
        '*Pilihan Template:*',
        '• *Template 1 (Default)* — Format teks klasik standar bawaan bot.',
        '• *Template 2* — Kartu desain modern dengan bingkai neon TikTok, tombol salin `Author`, `Nickname`, dan `Caption`, serta penyesuaian otomatis jika FPS/Ukuran berubah atau nama panjang.',
        '',
        '*Perintah:*',
        `• \`${usedPrefix}tt -desain\` — Menampilkan penjelasan ini`,
        `• \`${usedPrefix}tt -desain -list\` — Buka menu pilih template & cek preview (Bottom Sheet)`,
        `• \`${usedPrefix}tt -desain 1\` — Aktifkan Template 1 (Default)`,
        `• \`${usedPrefix}tt -desain 2\` — Aktifkan Template 2`,
        `• \`${usedPrefix}tt -desain -preview 1\` — Cek tampilan Template 1 (Pendek & Panjang)`,
        `• \`${usedPrefix}tt -desain -preview 2\` — Cek tampilan Template 2 (Pendek & Panjang)`
    ].join('\n');

    await sock.sendMessage(from, { text: infoText }, { quoted: msg });
}

module.exports = {
    name: 'ttdesain',
    aliases: ['ttdesign', 'tttheme', 'tttemplate', 'ttui'],
    description: 'Pilih dan cek tampilan template desain output perintah .tt',

    async execute({ sock, msg, from, sender, args, usedPrefix = '.' }) {
        const sub = (args[0] || '').toLowerCase();
        const arg1 = (args[1] || '').toLowerCase();

        if (!sub) {
            return await sendDesignInfo(sock, msg, from, sender, usedPrefix);
        }

        if (['-list', '--list', 'list', '-menu', '--menu', 'menu'].includes(sub)) {
            return await sendBottomSheetMenu(sock, msg, from, sender, usedPrefix);
        }

        const resolveTemplate = (val) => {
            const v = String(val || '').toLowerCase().trim();
            if (['2', 'template2', 'v3', 'card', 'html', 'neon'].includes(v)) return 'v3';
            if (['1', 'template1', 'default', 'klasik', 'text'].includes(v)) return 'default';
            return '';
        };

        if (sub === 'set' || sub === 'use' || sub === 'aktif') {
            const target = resolveTemplate(arg1);
            if (!target) {
                return await sock.sendMessage(from, {
                    text: `Pilihan template tidak dikenal. Gunakan \`${usedPrefix}ttdesain set 1\` atau \`${usedPrefix}ttdesain set 2\`, atau buka \`${usedPrefix}ttdesain\` untuk memilih lewat menu.`
                }, { quoted: msg });
            }
            setUserTemplate(sender, target);
            return await sock.sendMessage(from, {
                text: `✅ Template desain *${usedPrefix}tt* kamu berhasil diubah ke *${TEMPLATE_LABELS[target]}*.\nSekarang setiap kali kamu memakai \`${usedPrefix}tt <link>\`, hasilnya otomatis menggunakan desain ini.`
            }, { quoted: msg });
        }

        if (['-preview', '--preview', 'preview', '-cek', '--cek', 'cek', '-test', '--test', 'test'].includes(sub)) {
            const target = resolveTemplate(arg1);
            if (!target) {
                return await sock.sendMessage(from, {
                    text: `Sebutkan template yang ingin dicek tampilannya:\n• \`${usedPrefix}tt -desain -preview 1\` — Template 1 (Default)\n• \`${usedPrefix}tt -desain -preview 2\` — Template 2`
                }, { quoted: msg });
            }
            if (target === 'default') {
                const formatClassic = (item) => [
                    '                *[ T I K T O K ]*',
                    '',
                    `Author       : ${item.meta.author}`,
                    `Nickname     : ${item.meta.nickname}`,
                    `Duration     : ${item.meta.duration}`,
                    `Resolution   : ${item.meta.resValue}`,
                    `${item.meta.fpsLabel.padEnd(13, ' ')}: ${item.meta.fpsValue}`,
                    `${item.meta.sizeLabel.padEnd(13, ' ')}: ${item.meta.sizeValue}`,
                    '',
                    '*[ Caption ]*',
                    item.caption,
                    '',
                    '> _*XezBOT*_'
                ].join('\n');

                await sock.sendMessage(from, { text: formatClassic(PREVIEW_SHORT) }, { quoted: msg });
                await new Promise(r => setTimeout(r, 400));
                await sock.sendMessage(from, { text: formatClassic(PREVIEW_LONG) }, { quoted: msg });
                return;
            }

            await sendTikTokRichCard(sock, from, PREVIEW_SHORT.meta, PREVIEW_SHORT.caption, {
                statusTitle: 'Selesai',
                stepEntries: [{ __typename: 'GenAIStepThoughtEntry', header: 'Preview Template 2 · Versi Pendek', body: 'Author & Nickname pendek + caption ringkas Columbina Hyposelenia' }]
            });
            await new Promise(r => setTimeout(r, 450));
            await sendTikTokRichCard(sock, from, PREVIEW_LONG.meta, PREVIEW_LONG.caption, {
                statusTitle: 'Selesai',
                stepEntries: [{ __typename: 'GenAIStepThoughtEntry', header: 'Preview Template 2 · Versi Panjang', body: 'Author & Nickname panjang, FPS & Ukuran berubah, caption panjang Columbina Hyposelenia' }]
            });
            return;
        }

        const directTarget = resolveTemplate(sub);
        if (directTarget) {
            setUserTemplate(sender, directTarget);
            return await sock.sendMessage(from, {
                text: `✅ Template desain *${usedPrefix}tt* kamu aktif di *${TEMPLATE_LABELS[directTarget]}*.`
            }, { quoted: msg });
        }

        return await sendBottomSheetMenu(sock, msg, from, sender, usedPrefix);
    }
};

