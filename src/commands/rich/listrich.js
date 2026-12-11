'use strict';

/**
 * listrich.js — Command Navigasi & Direktori Komponen /Custom dan /Original
 * Format: Teks bersih, rapi, tanpa simbol aneh, dan tanpa bubble interaktif.
 * Hasil Audit Forensik DEX APK WhatsApp (14 berkas DEX): 108 Native Typenames.
 */

function getCustomListText() {
    return [
        '*DAFTAR KOMPONEN /Custom (27 Komponen)*',
        '',
        '*Typography:*',
        '- .XezHeading : Judul H1 - H6',
        '- .XezMarkdownText : Format teks markdown',
        '- .XezFOAText : Teks antarmuka FOA',
        '- .XezMetadataText : Teks footer / disclaimer',
        '',
        '*Code, Table & Math:*',
        '- .XezCode : Blok kode & highlight',
        '- .XezTable : Tabel kolom & baris',
        '- .XezLatex : Rumus matematika & DPI 600',
        '',
        '*Cards & Media:*',
        '- .XezCompactEntity : Kartu profil/grup',
        '- .XezProductCard : Kartu produk e-commerce',
        '- .XezPost : Kartu postingan feed',
        '- .XezReel : Kartu video reels',
        '- .XezImagine : Kartu gambar AI',
        '- .XezImage : Kartu gambar',
        '- .XezVideo : Kartu video',
        '- .XezSearchResult : Kartu pencarian web',
        '- .XezFileLink : Kartu lampiran file',
        '- .XezMap : Kartu peta lokasi',
        '- .XezReminder : Kartu pengingat agenda',
        '',
        '*AI State:*',
        '- .XezThinking : Animasi AI berpikir',
        '- .XezProgress : Indikator progress langkah',
        '- .XezChainOfThought : Langkah penalaran AI',
        '',
        '*UI & Interaktif:*',
        '- .XezSuggestionPill : Tombol saran opsi',
        '- .XezFooterAction : Tombol aksi link',
        '- .XezActionList : Menu daftar aksi',
        '- .XezDivider : Garis pemisah',
        '- .XezSpacer : Spasi jarak vertikal',
        '- .XezTask : Checklist status task'
    ].join('\n');
}

function getOriginalListText(filter = '') {
    const mode = (filter || '').toLowerCase();

    // 1. Kategori Khusus: Layouts & Screens
    if (mode === 'layout' || mode === 'layouts' || mode === 'screen' || mode === 'screens') {
        return [
            '*DAFTAR LAYOUT & EMBEDDED SCREENS META AI (18 Typenames)*',
            '',
            '*Layout ViewModels (12):*',
            '- .GenAISingleLayoutViewModel : Single card layout',
            '- .GenAIHScrollLayoutViewModel : Carousel horizontal slider',
            '- .GenAIGridLayoutViewModel : Grid 2xN layout',
            '- .GenAIActionRowLayoutViewModel : Action button row layout',
            '- .GenAIAddonActionLayoutViewModel : Add-on action overlay',
            '- .GenAIMultipleResponseLayoutViewModel : Multi-response comparative layout',
            '- .GenAIFlexibleCountGridLayoutViewModel : Adaptive count grid',
            '- .GenAIVStackLayoutViewModel : Vertical stack layout',
            '- .GenAIRichListItemLayoutViewModel : Rich list item layout',
            '- .GenAIContextualSourcesViewModel : Sources & citations tray',
            '- .GenAIIGSuggestedBloomCardLayoutViewModel : Bloom suggested card layout',
            '- .GenAIGridLayoutMetadataSearchQuery : Search query metadata grid',
            '',
            '*Embedded Screens & Sub-views (6):*',
            '- .FOAEmbeddedSingleScreen : Full-page single screen',
            '- .FOAEmbeddedScreenContentTabbed : Tabbed screen container',
            '- .FOAUnifiedResponseEmbeddedScreen : Unified modal screen',
            '- .FOAUnifiedResponseTab : Tabbed screen tab item',
            '- .GenAIEmbeddedContextualScreenContent : Contextual screen content',
            '- .GenAINestedUnifiedResponse : Nested response container'
        ].join('\n');
    }

    // 2. Kategori Khusus: Items, Entities & Inlines
    if (mode === 'item' || mode === 'items' || mode === 'entity' || mode === 'entities') {
        return [
            '*DAFTAR ITEM, ENTITY & INLINE META AI (24 Typenames)*',
            '',
            '*Inline Text & Formatting:*',
            '- .GenAITextInlineEntity : Inline entity wrapper (LaTeX/tag/mention)',
            '- .GenAILatexItem : Formula matematika LaTeX item',
            '- .GenAIInlineLinkItem : Tautan hyperlink inline',
            '',
            '*Media & Assets:*',
            '- .GenAIMediaItem : Media asset container (mime, url, exp)',
            '- .GenAIImagineThumbnail : Thumbnail citra Imagine',
            '',
            '*Citations, Links & Sources:*',
            '- .GenAISearchCitationItem : Sitasi hasil search & favicon',
            '- .GenAIDeeplinkItem : Deep link URL item',
            '- .GenAITopicLinkItem : Topic exploration link',
            '- .GenAISourcedItem : Sumber atribusi konten',
            '',
            '*Places & Maps:*',
            '- .GenAIMapItemLocation : Koordinat lokasi map',
            '- .GenAIMapItemStaticMap : Peta statis raster map',
            '- .GenAIPlaceDetailsItem : Detail tempat/lokasi',
            '- .GenAIPlaceEntityItem : Metadata entitas tempat',
            '',
            '*Commerce, Social, Table & Thought:*',
            '- .GenAIProductEntityItem : Entitas produk katalog',
            '- .GenAISocialEntityItem : Profil entitas sosial',
            '- .GenAIThreadSurfingItem : Eksplorasi topik obrolan',
            '- .GenAI3PAccountLinkingBottomsheetAppItem : Akun 3P OAuth item',
            '- .GenAI3PExtCalendarEventItem : Jadwal agenda kalender',
            '- .GenAITableRow : Baris tabel',
            '- .GenAITableCell : Sel tabel',
            '- .GenAIStepThoughtEntry : Langkah penalaran internal',
            '- .GenAISideBySideSurveyItem : Item polling survey AI',
            '- .GenAIChatThemeSelectorItemView : Selector tema chat',
            '- .GenAIIGCoachSuggestedPromptItem : Saran prompt coach'
        ].join('\n');
    }

    // 3. Kategori Khusus: 3P Tools, Extensions & Widgets
    if (mode === 'tool' || mode === 'tools' || mode === 'widget' || mode === 'widgets') {
        return [
            '*DAFTAR TOOLS, WIDGETS & 3P EXTENSIONS (15 Typenames)*',
            '',
            '*Agent Tools & Sandbox:*',
            '- .GenAIJarvisPayload : Payload asisten Meta Jarvis',
            '- .GenAICodeHTMLArtifactSandbox : Kotak pasir kode HTML',
            '- .GenAICodeBlockData : Data blok kode sumber',
            '- .GenAI3PExtConnectorPendingToolCall : Pending tool call agen',
            '- .GenAI3PExtArtifactConfirmation : Konfirmasi eksekusi artifak',
            '',
            '*Calendar & Scheduling:*',
            '- .GenAI3PExtCalendarEventList : Daftar jadwal kalender',
            '- .GenAI3PExtCalendarAttendee : Peserta agenda kalender',
            '- .GenAI3PExtCalendarDateSection : Bagian tanggal kalender',
            '',
            '*Widgets, Buttons & Sports:*',
            '- .GenAI3PExtWidgetCTA : Tombol aksi CTA ekstensi',
            '- .GenAI3PExtWidgetStandardHeader : Header kartu widget',
            '- .GenAI3PExtWidgetToast : Notifikasi toast ekstensi',
            '- .GenAIActionListRow : Baris daftar aksi',
            '- .GenAISoccerGameContent : Widget skor sepak bola',
            '- .GenAIAmericanFootballGameContent : Widget pertandingan NFL',
            '- .GenAISportsTeam : Profil kartu tim olahraga',
            '- .GenAISportsGroup : Klasemen grup turnamen'
        ].join('\n');
    }

    // Default & Mode 'all': Menampilkan SELURUH 108 TYPENAMES LENGKAP
    return [
        '*DAFTAR LENGKAP 108 TYPENAMES ASLI META AI (DEX APK & STORE)*',
        '',
        '*1. UX PRIMITIVES (47 Komponen):*',
        '*Typography & Text:*',
        '- .FOATextPrimitive : Tipografi teks dasar',
        '- .FOABloksPrimitive : Render komponen UI Bloks',
        '- .FOAHtmlPrimitiveDemoDONOTUSE : Render teks HTML bawaan WA',
        '- .FOABloksPrimitiveDemoDONOTUSE : Demo layout bloks internal',
        '- .GenAIMarkdownTextUXPrimitive : Format markdown teks kaya',
        '- .GenAIMetadataTextPrimitive : Teks metadata & disclaimer',
        '- .GenAITimestampPlaceholderPrimitive : Placeholder penunjuk waktu',
        '',
        '*Code, Table & Math:*',
        '- .GenAICodeUXPrimitive : Blok kode syntax highlighter',
        '- .GenATableUXPrimitive : Tabel multi-kolom WhatsApp',
        '- .GenAILatexUXPrimitive : Formula matematika LaTeX native',
        '',
        '*Media & Cards:*',
        '- .GenAIImagePrimitive : Pratinjau gambar visual',
        '- .GenAIImaginePrimitive : Kartu generasi gambar AI Imagine',
        '- .GenAIImaginePrimitiveStatusUpdate : Status update render gambar',
        '- .GenAIVideoPrimitive : Pemutar media video native',
        '- .GenAIUXPrimitive : Primitif antarmuka umum',
        '- .GenAICommentPrimitive : Kartu balasan komentar',
        '',
        '*Social & Commerce:*',
        '- .GenAICompactEntityPrimitive : Kartu entitas ringkas profil/grup',
        '- .GenAIProductItemCardPrimitive : Kartu katalog produk e-commerce',
        '- .GenAIPostPrimitive : Kartu feed postingan media sosial',
        '- .GenAIReelPrimitive : Kartu video Reels vertikal (9:16)',
        '- .GenAIReminderPrimitive : Kartu agenda pengingat',
        '',
        '*Files, Maps & Permissions:*',
        '- .GenAIFilePrimitive : Lampiran berkas dokumen',
        '- .GenAIFileLinkPrimitive : Tautan unduhan berkas',
        '- .GenAIMapPrimitive : Kartu peta & navigasi lokasi',
        '- .GenAILocationPermissionPrimitive : Dialog izin akses lokasi',
        '',
        '*Search & Research:*',
        '- .GenAISearchResultPrimitive : Kartu hasil pencarian web',
        '- .GenAISearchResultV2Primitive : Kartu hasil pencarian V2',
        '- .GenAISearchPlannerStepsPrimitive : Alur tahapan planner search',
        '- .GenAISearchPlannerStepSnippetPrimitive : Cuplikan snippet web planner',
        '- .GenAISearchAdPrimitive : Kartu iklan penelusuran web',
        '',
        '*AI State & Task:*',
        '- .GenAIBotThinkingStatusPrimitive : Shimmer status AI berpikir',
        '- .GenAIBotProgressStatusPrimitive : Indikator progres multi-tahap',
        '- .GenAIChainOfThoughtStepPrimitive : Langkah penalaran logika model',
        '- .GenAITaskPrimitive : Status checklist task',
        '',
        '*Interactive UI & Widgets:*',
        '- .GenAIFollowUpSuggestionPillPrimitive : Tombol pill saran opsi',
        '- .GenAIChainingSuggestionPrimitive : Saran alur berantai',
        '- .GenAIFooterActionPrimitive : Tombol aksi tautan footer',
        '- .GenAIActionListPrimitive : Menu daftar aksi',
        '- .GenAIDividerPrimitive : Garis pembatas horizontal',
        '- .GenAISpacerPrimitive : Jarak jeda vertikal',
        '- .GenAIClippyWidgetPrimitive : Widget asisten Clippy',
        '- .GenAIClippyFollowUpPrimitive : Follow-up asisten Clippy',
        '- .GenAI3PExtWidgetPrimitive : Widget ekstensi pihak ketiga',
        '- .GenAI3PAccountLinkingUpsellPrimitive : Upsell tautan akun 3P',
        '- .GenAIMetaSubsQuotaUpsellPrimitive : Upsell kuota langganan AI',
        '- .GenAISportsWidgetPrimitive : Widget skor olahraga',
        '- .GenAIP13NTransparencyPrimitive : Transparansi personalisasi',
        '- .GenAIProfessionalConsentPrimitive : Formulir persetujuan profesional',
        '',
        '*2. LAYOUT VIEWMODELS (12 Komponen):*',
        '- .GenAISingleLayoutViewModel : Layout kartu tunggal',
        '- .GenAIHScrollLayoutViewModel : Carousel horizontal slider',
        '- .GenAIGridLayoutViewModel : Layout kisi matriks 2xN',
        '- .GenAIActionRowLayoutViewModel : Baris tombol aksi',
        '- .GenAIAddonActionLayoutViewModel : Overlay aksi tambahan',
        '- .GenAIMultipleResponseLayoutViewModel : Komparasi multi-respon AI',
        '- .GenAIFlexibleCountGridLayoutViewModel : Grid jumlah fleksibel',
        '- .GenAIVStackLayoutViewModel : Kontainer susun vertikal',
        '- .GenAIRichListItemLayoutViewModel : Layout item daftar kaya',
        '- .GenAIContextualSourcesViewModel : Nampan sitasi sumber',
        '- .GenAIIGSuggestedBloomCardLayoutViewModel : Kartu saran Bloom IG',
        '- .GenAIGridLayoutMetadataSearchQuery : Grid metadata pencarian',
        '',
        '*3. EMBEDDED SCREENS & SUB-VIEWS (6 Komponen):*',
        '- .FOAEmbeddedSingleScreen : Layar tunggal modal penuh',
        '- .FOAEmbeddedScreenContentTabbed : Layar bertab multi-halaman',
        '- .FOAUnifiedResponseEmbeddedScreen : Modal layar penuh respons',
        '- .FOAUnifiedResponseTab : Tab individual navigasi',
        '- .GenAIEmbeddedContextualScreenContent : Drawer kontekstual layar',
        '- .GenAINestedUnifiedResponse : Respons bersarang dalam respons',
        '',
        '*4. ITEMS, ENTITIES & INLINES (24 Komponen):*',
        '- .GenAITextInlineEntity : Wrapper inline entity teks',
        '- .GenAILatexItem : Item formula matematika LaTeX',
        '- .GenAIInlineLinkItem : Tautan hyperlink inline',
        '- .GenAIMediaItem : Wadah aset media (mime, url, exp)',
        '- .GenAIImagineThumbnail : Thumbnail citra Imagine',
        '- .GenAISearchCitationItem : Sitasi hasil search & favicon',
        '- .GenAIDeeplinkItem : Item URL deep link',
        '- .GenAITopicLinkItem : Link navigasi topik',
        '- .GenAISourcedItem : Sumber atribusi konten',
        '- .GenAIMapItemLocation : Koordinat lokasi peta',
        '- .GenAIMapItemStaticMap : Gambar peta statis',
        '- .GenAIPlaceDetailsItem : Detail info tempat',
        '- .GenAIPlaceEntityItem : Entitas profil tempat',
        '- .GenAIProductEntityItem : Entitas produk katalog',
        '- .GenAISocialEntityItem : Profil entitas sosial',
        '- .GenAIThreadSurfingItem : Eksplorasi topik chat',
        '- .GenAI3PAccountLinkingBottomsheetAppItem : Akun 3P OAuth item',
        '- .GenAI3PExtCalendarEventItem : Jadwal agenda kalender',
        '- .GenAITableRow : Baris tabel',
        '- .GenAITableCell : Sel tabel',
        '- .GenAIStepThoughtEntry : Langkah penalaran internal',
        '- .GenAISideBySideSurveyItem : Polling survey perbandingan',
        '- .GenAIChatThemeSelectorItemView : Pemilih tema chat',
        '- .GenAIIGCoachSuggestedPromptItem : Saran prompt coach',
        '',
        '*5. TOOLS, WIDGETS & 3P EXTENSIONS (15 Komponen):*',
        '- .GenAIJarvisPayload : Payload asisten Meta Jarvis',
        '- .GenAICodeHTMLArtifactSandbox : Kotak pasir kode HTML',
        '- .GenAICodeBlockData : Data blok kode sumber',
        '- .GenAI3PExtConnectorPendingToolCall : Pending tool call agen',
        '- .GenAI3PExtArtifactConfirmation : Konfirmasi eksekusi artifak',
        '- .GenAI3PExtCalendarEventList : Daftar jadwal kalender',
        '- .GenAI3PExtCalendarAttendee : Peserta agenda kalender',
        '- .GenAI3PExtWidgetCTA : Tombol CTA ekstensi',
        '- .GenAI3PExtWidgetStandardHeader : Header kartu widget',
        '- .GenAI3PExtWidgetToast : Notifikasi toast ekstensi',
        '- .GenAIActionListRow : Baris daftar aksi',
        '- .GenAISoccerGameContent : Widget skor sepak bola',
        '- .GenAIAmericanFootballGameContent : Widget pertandingan NFL',
        '- .GenAISportsTeam : Profil kartu tim olahraga',
        '- .GenAISportsGroup : Klasemen grup turnamen',
        '',
        '*6. ROOT SECTIONS (4 Komponen):*',
        '- .GenAIUnifiedResponseSection : Wadah root section respons',
        '- .GenAI3PExtCalendarDateSection : Bagian tanggal kalender',
        '- .GenAIImagineWAVideoInspirationSection : Feed inspirasi video Imagine',
        '- .GenAIP13NTransparencySectionContent : Konten transparansi AI',
        '',
        'Total Terdaftar: 108 Typenames Asli Meta AI'
    ].join('\n');
}

function getMasterOverviewText() {
    return [
        '*DAFTAR KOMPONEN REGISTRY*',
        '',
        'Ringkasan Total:',
        '- *Folder /Custom:* 27 Komponen Kustom Xez (Native Hash Collided)',
        '- *Folder /Original:* 108 Typenames Asli Meta AI (DEX APK & Cache Store)',
        '',
        'Pilihan command:',
        '- *.listcustom* : Daftar 27 komponen di /Custom',
        '- *.listoriginal* : Daftar seluruh 108 Typenames asli Meta AI',
        '- *.listoriginal layout* : Khusus 18 Layout & Embedded Screens',
        '- *.listoriginal item* : Khusus 24 Items, Entities & Inlines',
        '- *.listoriginal tool* : Khusus 15 Tools, Widgets & 3P Extensions',
        '- *.listrich all* : Tampilkan semua komponen Custom + Original'
    ].join('\n');
}

module.exports = {
    name: 'listrich',
    aliases: [
        'listcustom',
        'listoriginal',
        'richlist',
        'customlist',
        'originallist',
        'richmenu',
        'daftarrich'
    ],
    description: 'Menampilkan direktori lengkap komponen UI WhatsApp di /Custom dan /Original',
    ownerOnly: false,

    async execute(ctx) {
        const { sock, from, msg, args = [], text = '' } = ctx;
        const sub = (args[0] || '').toLowerCase();
        const sub2 = (args[1] || '').toLowerCase();
        const rawCmd = (text.slice(1).trim().split(/\s+/)[0] || '').toLowerCase();

        let mode = 'menu';
        let originalFilter = '';

        if (rawCmd.includes('custom') || sub === 'custom' || sub === 'c') {
            mode = 'custom';
        } else if (rawCmd.includes('original') || sub === 'original' || sub === 'o' || sub === 'orig') {
            mode = 'original';
            originalFilter = rawCmd.includes('original') ? sub : sub2;
        } else if (sub === 'all') {
            mode = 'all';
        }

        let outText = getMasterOverviewText();
        if (mode === 'custom') {
            outText = getCustomListText();
        } else if (mode === 'original') {
            outText = getOriginalListText(originalFilter);
        } else if (mode === 'all') {
            outText = getCustomListText() + '\n\n' + getOriginalListText('all');
        }

        // Kirim sebagai pesan teks biasa agar tidak blank dan terbaca rapi di semua perangkat
        await sock.sendMessage(from, { text: outText }).catch(async () => {
            await sock.sendMessage(from, { text: outText }, { quoted: msg }).catch(() => {});
        });
    }
};

