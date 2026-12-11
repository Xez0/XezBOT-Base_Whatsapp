'use strict';

/**
 * XezRich.js — Centralized Custom Typename Manager & Builder
 * Direktori: src/lib/XezRich.js
 * 
 * Meng-extend GenAIBuilder dengan menyediakan helper Typename kustom Xez
 * yang menggunakan teknik Hash Collision (Java String.hashCode) native WhatsApp Android/iOS.
 * 
 * Mengapa ini bekerja tanpa bubble blank:
 * Client WhatsApp Android (Litho/Comet/UnifiedResponse parser) memvalidasi tipe komponen UI
 * dengan menghitung 32-bit signed integer hash (String.hashCode) dari field `__typename`.
 * Dengan menyematkan sufiks invisible Unicode tertentu, Typename kustom Xez menghasilkan nilai
 * hash yang 100% identik dengan Typename standar Meta AI (GenAIMarkdownTextUXPrimitive, dsb.).
 * Sehingga client WhatsApp merendernya secara native tanpa blank, dan CRM tetap menampilkan
 * nama kustom Xez secara elegan.
 */

const GenAIBuilder = require('./builder/components/GenAIBuilder');
const { extractIE, tokenizer, toTableMetadata } = require('./builder/utils/PayloadHelper');
const Tools = require('./builder/utils/Tools');

// Matematika Hash Collision untuk Java String.hashCode() (29 Komponen Lengkap):
const XEZ_TYPENAMES = {
    SingleLayout: 'XezSingleLayout\uFE00\u2061\uFE0D\uFEFF\u200D\uFE0E\uFE06\uFE0D', // hash == -479256166 (GenAISingleLayoutViewModel)
    HScrollLayout: 'XezHScrollLayout\uFE02\u200B\u200C\uFE02\u2060\uFE0D\uFE0D\u200C', // hash == 1027657437 (GenAIHScrollLayoutViewModel)
    GridLayout: 'XezGridLayout\uFE00\u2061\uFE02\u200D\uFE04\uFE0E\uFE03\uFE0C', // hash == 670023900 (GenAIGridLayoutViewModel)
    MarkdownText: 'XezMarkdownText\uFE00\u2060\u2060\uFE0B\uFE00\u2062\uFE08\uFE02', // hash == -1467746608 (GenAIMarkdownTextUXPrimitive)
    MetadataText: 'XezMetadataText\uFE00\uFE0A\u2062\uFE00\u2064\uFE03\uFE0B\uFE0E', // hash == 415909587 (GenAIMetadataTextPrimitive)
    FOAText: 'XezFOAText\uFE02\uFE0C\uFE0B\u2062\uFE05\uFE0D\uFE02\u2063', // hash == -1802682238 (FOATextPrimitive)
    Code: 'XezCode\uFE00\uFE05\uFE05\u2062\uFE08\uFE0A\uFE09\uFE0A', // hash == -1046266113 (GenAICodeUXPrimitive)
    Table: 'XezTable\uFE00\uFE05\u2064\uFE01\uFE00\uFE04\uFE0C\u200C', // hash == -160222681 (GenATableUXPrimitive)
    Latex: 'XezLatex\uFE01\u2060\uFE08\uFE04\u2063\uFE04\uFE05\uFE0E', // hash == -1373544662 (GenAILatexUXPrimitive)
    Divider: 'XezDivider\uFE00\uFE05\u2061\u2063\uFE02\uFE00\uFE0F\uFE04', // hash == 1913990470 (GenAIDividerPrimitive)
    Spacer: 'XezSpacer\uFE04\u200D\uFEFF\u2062\u2062\uFE00\uFE09\uFE09', // hash == -2079590493 (GenAISpacerPrimitive)
    SuggestionPill: 'XezSuggestionPill\uFE00\uFE03\u2063\uFE0A\u2062\uFE01\u200D\uFE00', // hash == -1346647610 (GenAIFollowUpSuggestionPillPrimitive)
    FooterAction: 'XezFooterAction\uFE00\uFE0E\u2063\u2060\u2061\u200D\u2064\uFE0D', // hash == -2127476802 (GenAIFooterActionPrimitive)
    ActionList: 'XezActionList\uFE00\uFE0F\uFE0F\uFE01\u200B\u2063\u2060\uFE01', // hash == 506973403 (GenAIActionListPrimitive)
    Progress: 'XezProgress\uFE00\uFE0C\uFE0F\uFE0E\uFE05\u2062\u200B\uFE02', // hash == -402563367 (GenAIBotProgressStatusPrimitive)
    Thinking: 'XezThinking\uFE00\uFE0B\uFE0F\u2062\uFE03\uFE04\uFE09\u2063', // hash == 635221238 (GenAIBotThinkingStatusPrimitive)
    ChainOfThought: 'XezChainOfThought\uFE00\u200B\uFE09\uFE02\uFE02\uFE0A\uFE03\u200B', // hash == -784704510 (GenAIChainOfThoughtStepPrimitive)
    Task: 'XezTask\uFE00\uFE01\uFE0A\u200D\u200C\u2061\uFE02\u2061', // hash == -1309824918 (GenAITaskPrimitive)
    CompactEntity: 'XezCompactEntity\uFE05\uFE0B\u200C\u2060\u2062\uFE0F\u200D\uFE06', // hash == 863148057 (GenAICompactEntityPrimitive)
    ProductCard: 'XezProductCard\uFE00\u2064\uFE08\u2063\uFE02\uFE03\uFE06\u2061', // hash == -1251119699 (GenAIProductItemCardPrimitive)
    Post: 'XezPost\uFE00\uFE00\uFE0F\uFE0C\u2060\u2061\uFE02\uFE06', // hash == -97676369 (GenAIPostPrimitive)
    Reel: 'XezReel\uFE01\u200C\uFE00\uFE01\uFE04\uFE05\u2063\uFE04', // hash == -1015686283 (GenAIReelPrimitive)
    Image: 'XezImage\uFE00\uFE07\uFE08\uFE09\uFE04\uFE06\u2060\u200C', // hash == 1506934596 (GenAIImagePrimitive)
    Imagine: 'XezImagine\uFE02\u200C\uFE00\u2061\uFE0A\u2063\uFE09\uFE05', // hash == -672376407 (GenAIImaginePrimitive)
    Video: 'XezVideo\uFE00\uFE01\uFE0D\u2063\uFE0A\uFE04\u2061\uFE06', // hash == -1875699676 (GenAIVideoPrimitive)
    SearchResult: 'XezSearchResult\uFE00\uFE0B\uFE08\u2061\uFE08\uFEFF\uFE0D\uFE0A', // hash == 55625226 (GenAISearchResultPrimitive)
    FileLink: 'XezFileLink\uFE00\uFE03\uFE0F\u2060\u200D\uFE0E\u2062\uFE03', // hash == -1023598215 (GenAIFileLinkPrimitive)
    Map: 'XezMap\uFE00\u200C\u2061\uFE01\uFE0A\u200D\uFE08\uFE0D', // hash == -68488605 (GenAIMapPrimitive)
    Reminder: 'XezReminder\uFE02\u200C\u2063\u2062\u200C\uFE02\uFE04\u2063', // hash == -555412451 (GenAIReminderPrimitive)
};

class XezRich extends GenAIBuilder {
    constructor(client, options = {}) {
        super(client, options);
        this._client = client;
    }

    /**
     * Menambahkan Heading dengan Section Typename kustom Xez (XezHeading1 - XezHeading6),
     * Layout kustom (XezSingleLayout), dan Primitive kustom (XezMarkdownText).
     */
    addXezHeading(level = 1, text = '', options = {}) {
        const lvl = Math.min(Math.max(parseInt(level) || 1, 1), 6);
        return this.addHeading(lvl, text, {
            sectionTypename: options.sectionTypename || `XezHeading${lvl}`,
            layoutTypename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            primitiveTypename: options.primitiveTypename || XEZ_TYPENAMES.MarkdownText,
            ...options
        });
    }

    /**
     * Helper untuk teks markdown umum dengan custom typename Xez di seluruh 3 layer
     */
    addXezText(text = '', options = {}) {
        if (typeof text !== 'string') text = String(text);
        const { text: extractedText, inline_entities } = extractIE(text, {
            hyperlink: options.hyperlink ?? true,
            citation: options.citation ?? true,
            latex: options.latex ?? true,
        });

        const section = {
            __typename: options.sectionTypename || 'XezMarkdownText',
            view_model: {
                primitive: {
                    text: extractedText,
                    ...(inline_entities?.length && { inline_entities }),
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.MarkdownText,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: text,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk code snippet dengan custom typename Xez di seluruh 3 layer
     */
    addXezCode(language = 'javascript', code = '', options = {}) {
        if (typeof language !== 'string' || typeof code !== 'string') {
            throw new TypeError('Language and code must be strings');
        }

        const meta = tokenizer(code, language);

        const section = {
            __typename: options.sectionTypename || 'XezCode',
            view_model: {
                primitive: {
                    language,
                    code_blocks: meta.unified_codeBlock,
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Code,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 5,
                codeMetadata: {
                    codeLanguage: language,
                    codeBlocks: meta.codeBlock,
                },
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Tabel Data & Matriks dengan Typename Kustom XezTable
     */
    addXezTable(tableData, options = {}) {
        const meta = toTableMetadata(tableData, {
            hyperlink: options.hyperlink ?? true,
            citation: options.citation ?? true,
            latex: options.latex ?? true,
        });

        const section = {
            __typename: options.sectionTypename || 'XezTable',
            view_model: {
                primitive: {
                    rows: meta.unified_rows,
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Table,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 4,
                tableMetadata: {
                    title: meta.title,
                    rows: meta.rows,
                },
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Teks Metadata / Disclaimer kecil dengan Typename Kustom XezMetadataText
     */
    addXezMetadata(text = '', options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezMetadataText',
            view_model: {
                primitive: {
                    text: String(text),
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.MetadataText,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: String(text),
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk FOA Text dengan Typename Kustom XezFOAText
     */
    addXezFOAText(text = '', options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezFOAText',
            view_model: {
                primitive: {
                    text: String(text),
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.FOAText,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: String(text),
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Latex dengan Typename Kustom XezLatex
     */
    addXezLatex(latex = '', options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezLatex',
            view_model: {
                primitive: {
                    latex: String(latex),
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Latex,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `Formula: ${latex}`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Suggestion Pills dengan Typename Kustom XezSuggestionPill
     */
    addXezSuggest(pills = [], options = {}) {
        const pillItems = (Array.isArray(pills) ? pills : [pills]).map(p => (typeof p === 'string' ? { text: p } : p));
        const section = {
            __typename: options.sectionTypename || 'XezSuggestionPill',
            view_model: {
                primitive: {
                    pills: pillItems,
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.SuggestionPill,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: pillItems.map(p => p.text).join(' | '),
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk LaTeX Formula dengan Typename Kustom XezLatex
     */
    addXezLatex(latexExpression = '', options = {}) {
        const text = options.text || latexExpression;
        const section = {
            __typename: options.sectionTypename || 'XezLatexSection',
            view_model: {
                primitive: {
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Latex,
                    text: text,
                    latex_expression: latexExpression,
                    ...options
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 8,
                latexMetadata: {
                    text: text,
                    expressions: options.expressions || [
                        {
                            latexExpression: latexExpression,
                            url: options.url || '',
                            width: options.width || 270,
                            height: options.height || 68,
                            fontHeight: 24,
                            imageTopPadding: 0,
                            imageLeadingPadding: 0,
                            imageBottomPadding: 0,
                            imageTrailingPadding: 0,
                        }
                    ],
                },
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Divider / Separator Visual dengan Typename Kustom XezDivider
     */
    addXezDivider(options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezDivider',
            view_model: {
                primitive: {
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Divider,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        return this._addContent(section, [], {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Spacer Vertikal dengan Typename Kustom XezSpacer
     */
    addXezSpacer(height = 16, options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezSpacer',
            view_model: {
                primitive: {
                    height: Number(height) || 16,
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Spacer,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        return this._addContent(section, [], {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Progress Status / Spinner dengan Typename Kustom XezProgress
     */
    addXezProgress(text = 'Sedang memproses...', options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezProgress',
            view_model: {
                primitive: {
                    text: String(text),
                    icon: options.icon || 'SEARCH',
                    is_in_progress: options.inProgress ?? true,
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Progress,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: String(text),
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Thinking Status Shimmer dengan Typename Kustom XezThinking
     */
    addXezThinking(text = 'XezBOT sedang berfikir...', options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezThinking',
            view_model: {
                primitive: {
                    text: String(text),
                    is_in_progress: options.inProgress ?? true,
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Thinking,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: String(text),
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Chain of Thought Step dengan Typename Kustom XezChainOfThought
     */
    addXezChainOfThought(title = '', options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezChainOfThought',
            view_model: {
                primitive: {
                    title: String(title),
                    status: options.status || 'COMPLETED',
                    step_number: options.step || 1,
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.ChainOfThought,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `[Penalaran #${options.step || 1}] ${title}`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Task / Checklist dengan Typename Kustom XezTask
     */
    addXezTask(title = '', options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezTask',
            view_model: {
                primitive: {
                    title: String(title),
                    status: options.status || 'COMPLETED',
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Task,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `[${options.status || 'TASK'}] ${title}`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Footer Action CTA Buttons dengan Typename Kustom XezFooterAction
     */
    addXezFooterAction(actions = [], options = {}) {
        const items = (Array.isArray(actions) ? actions : [actions]).map(a => ({
            cta_text: a.text || a.cta_text || 'Aksi',
            cta_type: a.type || a.cta_type || 'OPEN_URL',
            cta_url: a.url || a.cta_url || 'https://xezz.dev',
            __typename: options.primitiveTypename || XEZ_TYPENAMES.FooterAction,
        }));

        const section = {
            __typename: options.sectionTypename || 'XezFooterAction',
            view_model: {
                primitive: items[0],
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: items.map(i => `[${i.cta_text}](${i.cta_url})`).join(' | '),
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Action List dengan Typename Kustom XezActionList
     */
    addXezActionList(actions = [], options = {}) {
        const items = (Array.isArray(actions) ? actions : [actions]).map(a => ({
            title: a.title || a.text || 'Action',
            action_type: a.action_type || 'BUTTON',
            url: a.url || 'https://xezz.dev',
            __typename: options.primitiveTypename || XEZ_TYPENAMES.ActionList,
        }));

        const section = {
            __typename: options.sectionTypename || 'XezActionList',
            view_model: {
                primitive: {
                    title: options.title || 'Daftar Opsi',
                    actions: items,
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.ActionList,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `[Action List] ${options.title || 'Daftar Opsi'}`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Compact Entity Preview Card dengan Typename Kustom XezCompactEntity
     */
    addXezCompactEntity(data = {}, options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezCompactEntity',
            view_model: {
                primitive: {
                    title: data.title || 'Xez Entity',
                    subtitle: data.subtitle || '',
                    secondary_subtitle: data.secondary_subtitle || data.description || '',
                    entity_id: data.entity_id || 'XEZ-ID-01',
                    entity_url: data.url || 'https://xezz.dev',
                    entity_type: data.type || 'PAGE',
                    action_type: data.action || 'FOLLOW',
                    is_verified: data.verified ?? true,
                    image: {
                        url: data.image || 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg',
                        url_fallback: data.image || 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg',
                    },
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.CompactEntity,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `${data.title || 'Entity'}\n${data.subtitle || ''}`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Product Item Card dengan Typename Kustom XezProductCard
     */
    addXezProductCard(data = {}, options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezProductCard',
            view_model: {
                primitive: {
                    product_id: data.id || 'PRD-XEZ-01',
                    title: data.title || 'Produk Xez',
                    brand: data.brand || 'Xez Official',
                    price: data.price || 'Rp 0',
                    sale_price: data.salePrice || data.price || 'Rp 0',
                    product_url: data.url || 'https://xezz.dev',
                    image: {
                        url: data.image || 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg',
                    },
                    additional_images: [
                        { url: data.image || 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg' },
                    ],
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.ProductCard,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `[Produk] ${data.title || 'Produk'} - ${data.price || 'Rp 0'}`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Social Feed Post Card dengan Typename Kustom XezPost
     */
    addXezPost(data = {}, options = {}) {
        const img = data.image || 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';
        const section = {
            __typename: options.sectionTypename || 'XezPost',
            view_model: {
                primitive: {
                    title: data.title || 'Xez',
                    subtitle: data.subtitle || 'Official Feed Post',
                    username: data.username || 'xez',
                    profile_picture_url: img,
                    is_verified: data.verified ?? true,
                    thumbnail_url: img,
                    post_caption: data.caption || 'Official Post from XezBot',
                    likes_count: data.likes || 1337,
                    comments_count: data.comments || 88,
                    shares_count: data.shares || 42,
                    post_url: data.url || 'https://xezz.dev',
                    post_deeplink: data.url || 'https://xezz.dev',
                    source_app: data.source || 'INSTAGRAM',
                    orientation: 'LANDSCAPE',
                    post_type: 'IMAGE',
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Post,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `[Post] ${data.caption || 'Post dari Xez'}`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Video Reel Card dengan Typename Kustom XezReel
     */
    addXezReel(data = {}, options = {}) {
        const img = data.thumbnail || data.image || 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';
        const section = {
            __typename: options.sectionTypename || 'XezReel',
            view_model: {
                primitive: {
                    reels_title: data.title || 'Xez Reel Video',
                    username: data.username || 'xez',
                    avatar_url: img,
                    thumbnail_url: img,
                    video_url: data.videoUrl || data.url || 'https://xezz.dev',
                    likes_count: data.likes || 50000,
                    shares_count: data.shares || 1200,
                    view_count: data.views || 250000,
                    reel_source: data.source || 'IG',
                    is_verified: data.verified ?? true,
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Reel,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `[Reel] ${data.title || 'Xez Reel'}`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Gambar Visual dengan Typename Kustom XezImage
     */
    addXezImage(imageUrl, options = {}) {
        const url = imageUrl || 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';
        const section = {
            __typename: options.sectionTypename || 'XezImage',
            view_model: {
                primitive: {
                    url: url,
                    mime_type: options.mimeType || 'image/jpeg',
                    width: options.width || 800,
                    height: options.height || 600,
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Image,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 1,
                gridImageMetadata: {
                    gridImageUrl: { imagePreviewUrl: url },
                    imageUrls: [{ imagePreviewUrl: url, imageHighResUrl: url, sourceUrl: url }],
                },
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk AI Imagine Generation Card dengan Typename Kustom XezImagine
     */
    addXezImagine(data = {}, options = {}) {
        const img = data.image || 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';
        const prompt = data.prompt || 'Columbina Celestial Archon - Meta AI Art';
        const section = {
            __typename: options.sectionTypename || 'XezImagine',
            view_model: {
                primitive: {
                    image: {
                        url: img,
                        url_fallback: img,
                    },
                    prompt: prompt,
                    imagine_type: 'IMAGE',
                    status: {
                        status: data.status || 'READY',
                        update_text: data.updateText || prompt,
                    },
                    action_url: data.url || 'https://xezz.dev',
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Imagine,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `[Imagine AI] ${prompt}`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Media Video dengan Typename Kustom XezVideo
     */
    addXezVideo(videoUrl, options = {}) {
        const url = videoUrl || 'https://xezz.dev/sample.mp4';
        const section = {
            __typename: options.sectionTypename || 'XezVideo',
            view_model: {
                primitive: {
                    url: url,
                    mime_type: options.mimeType || 'video/mp4',
                    duration: options.duration || 15,
                    file_length: options.fileLength || 1024000,
                    thumbnail_url: options.thumbnail || 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg',
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Video,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `[Video] ${url}`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Hasil Pencarian Web & Sitasi dengan Typename Kustom XezSearchResult
     */
    addXezSearchResult(sources = [], options = {}) {
        const list = (Array.isArray(sources) ? sources : [sources]).map(s => ({
            source_type: 'THIRD_PARTY',
            source_display_name: s.title || s.name || 'Xez Archive',
            source_url: s.url || 'https://xezz.dev',
            source_subtitle: s.subtitle || s.domain || 'xezz.dev',
            favicon: {
                url: s.icon || 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg',
                mime_type: 'image/jpeg',
                width: 16,
                height: 16,
            },
        }));

        const section = {
            __typename: options.sectionTypename || 'XezSearchResult',
            view_model: {
                primitive: {
                    sources: list,
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.SearchResult,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: list.map(l => `• [${l.source_display_name}](${l.source_url})`).join('\n'),
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Lampiran Berkas / Unduhan Dokumen dengan Typename Kustom XezFileLink
     */
    addXezFileLink(data = {}, options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezFileLink',
            view_model: {
                primitive: {
                    file_name: data.filename || data.title || 'Dokumen_Xez.pdf',
                    file_size: data.size || '2.5 MB',
                    file_type: data.type || 'PDF',
                    file_url: data.url || 'https://xezz.dev/docs/sample.pdf',
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.FileLink,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `[Berkas Dokumen] ${data.filename || 'Dokumen.pdf'} (${data.size || '2.5 MB'})`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Peta Lokasi & Koordinat dengan Typename Kustom XezMap
     */
    addXezMap(data = {}, options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezMap',
            view_model: {
                primitive: {
                    title: data.title || 'Jakarta, Indonesia',
                    subtitle: data.subtitle || 'Titik Koordinat Pusat',
                    latitude: data.lat || -6.2088,
                    longitude: data.lng || 106.8456,
                    map_url: data.url || 'https://maps.google.com/?q=-6.2088,106.8456',
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Map,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `[Peta Lokasi] ${data.title || 'Lokasi'} (-6.2088, 106.8456)`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Helper untuk Pengingat Agenda / Reminder dengan Typename Kustom XezReminder
     */
    addXezReminder(data = {}, options = {}) {
        const section = {
            __typename: options.sectionTypename || 'XezReminder',
            view_model: {
                primitive: {
                    title: data.title || 'Pengingat Agenda XezBot',
                    scheduled_time: data.time || '15 Sep 2026, 20:00 WIB',
                    reminder_id: data.id || 'REM-XEZ-001',
                    action_url: data.url || 'https://xezz.dev',
                    __typename: options.primitiveTypename || XEZ_TYPENAMES.Reminder,
                },
                __typename: options.layoutTypename || XEZ_TYPENAMES.SingleLayout,
            },
        };

        const submessages = [
            {
                messageType: 2,
                messageText: `[Pengingat] ${data.title || 'Agenda'} • ${data.time || '20:00 WIB'}`,
            },
        ];

        return this._addContent(section, submessages, {
            id: options.id,
            replace: options.replace,
            insertAt: options.insertAt,
        });
    }

    /**
     * Menetapkan verificationMetadata kustom (X.509 cert chain + Ed25519 signature)
     */
    setVerificationMetadata(verificationMetadata) {
        this._verificationMetadata = verificationMetadata;
        return this;
    }

    async build(jid, options = {}) {
        const msg = await super.build(jid, {
            bypassDownload: false,
            quoted: undefined,
            ...options
        });
        // Pastikan unifiedResponse.data berupa Buffer asli
        const rich = msg.message?.botForwardedMessage?.message?.richResponseMessage;
        if (rich?.unifiedResponse?.data && typeof rich.unifiedResponse.data === 'string') {
            rich.unifiedResponse.data = Buffer.from(rich.unifiedResponse.data, 'base64');
        }
        // Terapkan verificationMetadata kustom jika diset
        const vm = options.verificationMetadata || this._verificationMetadata;
        if (vm && msg.message?.messageContextInfo?.botMetadata) {
            msg.message.messageContextInfo.botMetadata.verificationMetadata = vm;
        }
        return msg;
    }

    async send(jid, options = {}) {
        const autoUnduh = options.autoUnduh ?? options.bypassDownload ?? true;

        const msg = await this.build(jid, {
            forwarded: true,
            includesUnifiedResponse: true,
            includesSubmessages: true,
            quoted: undefined,
            ...options,
            bypassDownload: false
        });

        const targetJid = jid || msg.key?.remoteJid;
        const msgId = msg.key?.id;
        const key = { remoteJid: targetJid, fromMe: true, id: msgId };

        // Pastikan unifiedResponse.data berupa Buffer asli
        const rich = msg.message?.botForwardedMessage?.message?.richResponseMessage;
        if (rich?.unifiedResponse?.data && typeof rich.unifiedResponse.data === 'string') {
            rich.unifiedResponse.data = Buffer.from(rich.unifiedResponse.data, 'base64');
        }

        // 1. Initial Relay Message
        await this._client.relayMessage(targetJid, msg.message, {
            messageId: msgId,
            ...(options.additionalNodes ? { additionalNodes: options.additionalNodes } : {}),
            ...options,
        });

        // 2. Auto Unduh / Micro-poke 150ms (Memicu Auto Unduh & Instant Render)
        if (autoUnduh) {
            await new Promise(r => setTimeout(r, 150));
            const editPayload = {
                botForwardedMessage: {
                    message: {
                        protocolMessage: {
                            key,
                            type: 14,
                            timestampMs: Date.now(),
                            editedMessage: msg.message
                        }
                    }
                }
            };
            await this._client.relayMessage(targetJid, editPayload, {}).catch(() => {});
        }

        return msg;
    }
}

module.exports = {
    XezRich,
    XEZ_TYPENAMES
};
