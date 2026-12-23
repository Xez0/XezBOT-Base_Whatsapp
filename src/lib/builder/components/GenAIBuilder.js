'use strict';

const crypto = require('crypto');
const { generateWAMessageFromContent, generateMessageIDV2 } = require('@whiskeysockets/baileys');
const MessageNode = require('../core/MessageNode');
const Tools = require('../utils/Tools');
const {
	extractIE,
	waitAllPromises,
	tokenizer,
	toTableMetadata,
	generateVerificationMetadata,
	newLayout,
} = require('../utils/PayloadHelper');
const {
	AIRichError,
	ItemNotFoundError,
	DuplicateIdError,
	InvalidTargetError,
	ContentValidationError,
} = require('../core/Errors');

class GenAIBuilder extends MessageNode {
	#client;

	constructor(client, { dynamic = true, unsupportedTypeAlert = true } = {}) {
		if (!client) {
			throw new Error('Socket is required');
		}

		super();
		this.#client = client;
		this._contextInfo = {};
		this._nodes = [];
		this._idIndex = new Map();
		this._unsupportedTypeAlert = !!unsupportedTypeAlert;
		this._dynamic = !!dynamic;
		this._responseId = crypto.randomUUID();
		this._botResponseId = crypto.randomUUID();
		this._lastMessageKey = null;
	}

	loadFrom(msg) {
		if (!msg) throw new Error('AI Rich message needed');

		const message = msg.message ?? msg;

		let richResponseMessage = message?.botForwardedMessage?.message?.richResponseMessage;

		if (!richResponseMessage) {
			richResponseMessage = message?.botForwardedMessage?.richResponseMessage;
		}

		if (!richResponseMessage) {
			richResponseMessage = message?.richResponseMessage;
		}

		if (!richResponseMessage) {
			throw new Error('richResponseMessage not found');
		}

		const messageContextInfo = message?.messageContextInfo ?? {};
		const botMetadata = messageContextInfo?.botMetadata ?? {};

		this._title = botMetadata?.messageDisclaimerText ?? '';
		this._contextInfo = structuredClone(richResponseMessage?.contextInfo ?? {});

		const loadedSubmessages = Array.isArray(richResponseMessage?.submessages) ? structuredClone(richResponseMessage.submessages) : [];

		let loadedSections = [];
		const unifiedData = richResponseMessage?.unifiedResponse?.data;

		if (unifiedData) {
			try {
				const decoded = Buffer.from(unifiedData, 'base64').toString('utf8');
				const unifiedResponse = JSON.parse(decoded);

				if (Array.isArray(unifiedResponse?.sections)) {
					loadedSections = structuredClone(unifiedResponse.sections);
				}
			} catch {}
		}

		this._nodes = [];
		this._idIndex = new Map();

		const maxLength = Math.max(loadedSections.length, loadedSubmessages.length);

		for (let i = 0; i < maxLength; i++) {
			this._nodes.push({
				id: null,
				section: loadedSections[i] ?? null,
				submessage: loadedSubmessages[i] ?? null,
			});
		}

		this._extraPayload = {};

		for (const [key, value] of Object.entries(message)) {
			if (key !== 'messageContextInfo' && key !== 'botForwardedMessage' && key !== 'richResponseMessage') {
				this._extraPayload[key] = structuredClone(value);
			}
		}

		return this;
	}

	setResponseId(id) {
		if (typeof id !== 'string') {
			throw new TypeError('ID must be a string');
		}
		this._responseId = id;
		return this;
	}

	refreshResponseId() {
		this._responseId = crypto.randomUUID();
		return this;
	}

	setBotResponseId(id) {
		if (typeof id !== 'string') {
			throw new TypeError('ID must be a string');
		}
		this._botResponseId = id;
		return this;
	}

	refreshBotResponseId() {
		this._botResponseId = crypto.randomUUID();
		return this;
	}

	createAlert(type) {
		if (this._unsupportedTypeAlert) {
			return {
				messageType: 2,
				messageText: `[ UNSUPPORTED_TYPE - ${type}]`,
			};
		}
		return undefined;
	}

	addText(text, { hyperlink = true, citation = true, latex = true, id, replace, insertAt } = {}) {
		if (typeof text !== 'string') {
			throw new TypeError('Text must be a string');
		}

		const { text: extractedText, inline_entities } = extractIE(text, {
			hyperlink,
			citation,
			latex,
		});

		const section = newLayout('Single', {
			text: extractedText,
			...(inline_entities.length && { inline_entities }),
			__typename: 'GenAIMarkdownTextUXPrimitive',
		});

		const submessages = [
			{
				messageType: 2,
				messageText: text,
			},
		].filter(Boolean);

		return this._addContent(section, submessages, {
			id,
			replace,
			insertAt,
		});
	}

	addFOAText(text, { id, replace, insertAt } = {}) {
		if (typeof text !== 'string') {
			throw new TypeError('Text must be a string');
		}

		const section = newLayout('Single', {
			text,
			__typename: 'FOATextPrimitive',
		});

		const submessages = [
			{
				messageType: 2,
				messageText: text,
			},
		];

		return this._addContent(section, submessages, {
			id,
			replace,
			insertAt,
		});
	}

	addCode(language, code, { id, replace, insertAt } = {}) {
		if (typeof language !== 'string' || typeof code !== 'string') {
			throw new TypeError('Language and code must be a string');
		}

		const meta = tokenizer(code, language);

		const section = newLayout('Single', {
			language,
			code_blocks: meta.unified_codeBlock,
			__typename: 'GenAICodeUXPrimitive',
		});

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
			id,
			replace,
			insertAt,
		});
	}

	addTable(table, { hyperlink = true, citation = true, latex = true, id, replace, insertAt } = {}) {
		if (!Array.isArray(table) && table && typeof table === 'object' && (Array.isArray(table.headers) || Array.isArray(table.rows))) {
			const rows = Array.isArray(table.rows) ? table.rows : [];
			table = Array.isArray(table.headers) ? [table.headers, ...rows] : rows;
		}
		if (!Array.isArray(table)) {
			throw new TypeError('Table must be an array');
		}
		table = table.map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : row));

		const meta = toTableMetadata(table, {
			hyperlink,
			citation,
			latex,
		});

		const section = newLayout('Single', {
			rows: meta.unified_rows,
			__typename: 'GenATableUXPrimitive',
		});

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
			id,
			replace,
			insertAt,
		});
	}

	addSource(sources = [], { id, replace, insertAt } = {}) {
		if (!Array.isArray(sources)) {
			throw new TypeError('Sources must be an array of strings, arrays, or objects');
		}

		const isStringArray = sources.every((item) => typeof item === 'string');
		const isArrayFormat = sources.every((item) => Array.isArray(item) && item.every((value) => typeof value === 'string'));
		const isObjectFormat = sources.every((item) => item && typeof item === 'object' && !Array.isArray(item));

		if (!isStringArray && !isArrayFormat && !isObjectFormat) {
			throw new TypeError('Sources must be a string array, array of string arrays, or array of objects');
		}

		if (isStringArray) {
			sources = [sources];
		}

		const normalizedSources = sources.map((source) => {
			if (Array.isArray(source)) {
				const [icon, url, title, subtitle] = source;
				return { icon, url, title, subtitle };
			}

			return {
				icon: source.favicon ?? source.icon ?? '',
				url: source.url ?? '',
				title: source.title ?? source.source_display_name ?? source.source_display ?? '',
				subtitle: source.subtitle ?? source.source_subtitle ?? '',
			};
		});

		const source = normalizedSources.map(({ icon, url, title, subtitle }) => {
			const item = {
				source_type: 'THIRD_PARTY',
				source_display_name: title,
				source_url: url,
			};
			if (subtitle) {
				item.source_subtitle = subtitle;
			}
			if (icon) {
				item.favicon = {
					url: Tools.resolveMedia(this.#client, icon, 'image'),
					mime_type: 'image/jpeg',
					width: 16,
					height: 16,
				};
			}
			return item;
		});

		const submessage = this.createAlert('GenAISearchResultPrimitive');
		const section = newLayout('Single', {
			sources: source,
			__typename: 'GenAISearchResultPrimitive',
		});

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	addReels(reelsItems = [], { id, replace, insertAt } = {}) {
		if (
			!(
				(reelsItems && typeof reelsItems === 'object' && !Array.isArray(reelsItems)) ||
				(Array.isArray(reelsItems) && reelsItems.every((item) => item && typeof item === 'object' && !Array.isArray(item)))
			)
		) {
			throw new TypeError('Reels items must be an object or an array of objects');
		}

		const items = Array.isArray(reelsItems) ? reelsItems : [reelsItems];

		const reels = items.map((item) => ({
			...item,
			_avatar: Tools.resolveMedia(this.#client, item.profileIconUrl ?? item.profile_url ?? item.profile ?? '', 'image'),
			_thumbnail: Tools.resolveMedia(this.#client, item.thumbnailUrl ?? item.thumbnail ?? '', 'image'),
		}));

		const section = newLayout(
			'HScroll',
			reels.map((item) => ({
				reels_url: item.videoUrl ?? item.url ?? '',
				thumbnail_url: item._thumbnail,
				creator: item.username ?? item.title ?? '',
				avatar_url: item._avatar,
				reels_title: item.reels_title ?? item.title ?? '',
				likes_count: item.likes_count ?? item.like ?? 0,
				shares_count: item.shares_count ?? item.share ?? 0,
				view_count: item.view_count ?? item.view ?? 0,
				reel_source: item.reel_source ?? item.source ?? 'IG',
				is_verified: !!(item.is_verified || item.verified),
				__typename: 'GenAIReelPrimitive',
			}))
		);

		const submessages = [
			{
				messageType: 9,
				contentItemsMetadata: {
					contentType: 1,
					itemsMetadata: reels.map((item) => ({
						reelItem: {
							title: item.username ?? '',
							profileIconUrl: item._avatar,
							thumbnailUrl: item._thumbnail,
							videoUrl: item.videoUrl ?? item.url ?? '',
						},
					})),
				},
			},
		];

		return this._addContent(section, submessages, {
			id,
			replace,
			insertAt,
		});
	}

	addImage(imageUrl, { width, height, status = 'READY', update_text, resolveUrl = false, sourceUrl, id, replace, insertAt } = {}) {
		if (!(typeof imageUrl === 'string' || Buffer.isBuffer(imageUrl) || (Array.isArray(imageUrl) && imageUrl.every((v) => typeof v === 'string' || Buffer.isBuffer(v))))) {
			throw new TypeError('imageUrl must be string | buffer | array of string/buffer');
		}

		const list = Array.isArray(imageUrl)
			? imageUrl.map((v) => {
					const url = Tools.resolveMedia(this.#client, v, 'image', { resolveUrl });
					return {
						imagePreviewUrl: url,
						imageHighResUrl: url,
						sourceUrl: sourceUrl || url,
					};
				})
			: (() => {
					const url = Tools.resolveMedia(this.#client, imageUrl, 'image', { resolveUrl });
					return [
						{
							imagePreviewUrl: url,
							imageHighResUrl: url,
							sourceUrl: sourceUrl || url,
						},
					];
				})();

		const sections = list.map(({ imagePreviewUrl }) =>
			newLayout('Single', {
				media: {
					url: imagePreviewUrl,
					mime_type: 'image/png',
					width,
					height,
				},
				imagine_type: 'IMAGE',
				status: {
					status,
					update_text,
				},
				__typename: 'GenAIImaginePrimitive',
			})
		);

		const submessage = {
			messageType: 1,
			gridImageMetadata: {
				gridImageUrl: {
					imagePreviewUrl: list[0]?.imagePreviewUrl,
				},
				imageUrls: list,
			},
		};

		if (id && sections.length !== 1) {
			throw new Error('Cannot assign one id to multiple image sections');
		}

		return this._addContent(sections, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	addVideo(videoUrl, { autoFill = true, status = 'READY', estimatedTime, id, replace, insertAt, duration, file_length, mime_type, thumbnail } = {}) {
		const isObjectVideo = (v) => v && typeof v === 'object' && !Array.isArray(v) && v.url;

		const isValidPrimitive =
			typeof videoUrl === 'string' ||
			Buffer.isBuffer(videoUrl) ||
			isObjectVideo(videoUrl) ||
			(Array.isArray(videoUrl) && videoUrl.every((v) => typeof v === 'string' || Buffer.isBuffer(v) || isObjectVideo(v)));

		if (!isValidPrimitive) {
			throw new TypeError('videoUrl must be string | buffer | object | array');
		}

		const items = Array.isArray(videoUrl) ? videoUrl : [videoUrl];
		const alert = this.createAlert('GenAIImaginePrimitive (ANIMATE)');

		const sections = [];
		const submessages = [];

		for (const item of items) {
			const isObject = isObjectVideo(item);
			const url = isObject ? Tools.resolveMedia(this.#client, item.url ?? '', 'video') : Tools.resolveMedia(this.#client, item, 'video');

			const explicitDuration = (isObject && item.duration != null) ? item.duration : (duration != null ? duration : null);
			const explicitFileLength = (isObject && item.file_length != null) ? item.file_length : (file_length != null ? file_length : null);
			const explicitThumbnail = (isObject && item.thumbnail != null) ? item.thumbnail : (thumbnail != null ? thumbnail : null);
			const explicitMimeType = (isObject && item.mime_type != null) ? item.mime_type : (mime_type != null ? mime_type : 'video/mp4');

			const needBuffer = autoFill && (explicitDuration == null || explicitFileLength == null || explicitThumbnail == null);

			const bufferPromise = needBuffer
				? Promise.resolve(url).then(async (u) => {
						if (Buffer.isBuffer(item)) return item;
						return await Tools.fetchBuffer(u);
				  })
				: null;

			const finalFileLength =
				explicitFileLength != null
					? explicitFileLength
					: bufferPromise
						? bufferPromise.then((b) => b?.length ?? 0)
						: 0;

			const finalDuration =
				explicitDuration != null
					? Math.round(Number(explicitDuration))
					: bufferPromise
						? bufferPromise.then((b) => Math.round(Tools.getMp4Duration(b, { silent: true })))
						: 0;

			const finalThumbnail =
				explicitThumbnail != null
					? Tools.resolveMedia(this.#client, explicitThumbnail, 'image', {
							result: 'base64',
							resize: true,
							width: 300,
							height: 300,
					  })
					: bufferPromise
						? bufferPromise.then((b) =>
								Tools.getMp4Preview(b, {
									time: 0,
									result: 'base64',
								})
						  )
						: null;

			sections.push(
				newLayout('Single', {
					media: {
						url,
						mime_type: explicitMimeType,
						file_length: finalFileLength,
						duration: finalDuration,
					},
					imagine_type: 'ANIMATE',
					status: {
						status,
						estimated_completion_time: estimatedTime != null ? Math.floor((Date.now() + estimatedTime) / 1000) : undefined,
					},
					thumbnail: {
						raw_media: finalThumbnail,
					},
					__typename: 'GenAIImaginePrimitive',
				})
			);
		}

		if (alert !== undefined) {
			submessages.push(alert);
		}

		if (submessages.length > 1) {
			throw new Error('Video content can only have one submessage');
		}

		return this._addContent(sections, submessages[0], {
			id,
			replace,
			insertAt,
		});
	}

	addProduct(data = {}, { id, replace, insertAt } = {}) {
		if (!((data && typeof data === 'object' && !Array.isArray(data)) || (Array.isArray(data) && data.every((item) => item && typeof item === 'object' && !Array.isArray(item))))) {
			throw new TypeError('Product items must be an object or an array of objects');
		}

		const items = Array.isArray(data) ? data : [data];

		const product = items.map((item) => ({
			title: item.title,
			brand: item.brand,
			price: item.price,
			sale_price: item.sale_price,
			product_url: item.product_url ?? item.url,
			image: {
				url: Tools.resolveMedia(this.#client, item.image_url ?? item.image, 'image'),
			},
			additional_images: [
				{
					url: Tools.resolveMedia(this.#client, item.icon_url ?? item.icon, 'image'),
				},
			],
			__typename: 'GenAIProductItemCardPrimitive',
		}));

		const section = newLayout(Array.isArray(data) ? 'HScroll' : 'Single', Array.isArray(data) ? product : product[0]);
		const submessage = this.createAlert('GenAIProductItemCardPrimitive');

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	addPost(data = {}, { id, replace, insertAt } = {}) {
		if (!((data && typeof data === 'object' && !Array.isArray(data)) || (Array.isArray(data) && data.every((item) => item && typeof item === 'object' && !Array.isArray(item))))) {
			throw new TypeError('Post items must be an object or an array of objects');
		}

		const posts = Array.isArray(data) ? data : [data];

		const primitives = posts.map((p) => ({
			title: p.title ?? '',
			subtitle: p.subtitle ?? '',
			username: p.username ?? '',
			profile_picture_url: Tools.resolveMedia(this.#client, p.profile_picture_url ?? p.profile_url ?? p.profile ?? '', 'image'),
			is_verified: !!(p.is_verified || p.verified),
			thumbnail_url: Tools.resolveMedia(this.#client, p.thumbnail_url ?? p.thumbnail ?? '', 'image'),
			post_caption: p.post_caption ?? p.caption ?? '',
			likes_count: p.likes_count ?? p.like ?? 0,
			comments_count: p.comments_count ?? p.comment ?? 0,
			shares_count: p.shares_count ?? p.share ?? 0,
			post_url: p.post_url ?? p.url ?? '',
			post_deeplink: p.post_deeplink ?? p.deeplink ?? (p.post_url ?? p.url ?? ''),
			source_app: p.source_app || p.source || 'INSTAGRAM',
			footer_label: p.footer_label ?? p.footer ?? '',
			footer_icon: Tools.resolveMedia(this.#client, p.footer_icon ?? p.icon ?? '', 'image'),
			is_carousel: posts.length > 1,
			orientation: p.orientation ?? 'LANDSCAPE',
			post_type: p.post_type ?? 'VIDEO',
			__typename: 'GenAIPostPrimitive',
		}));

		const section = newLayout('HScroll', primitives);
		const submessage = this.createAlert('GenAIPostPrimitive');

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	addMetadata(text, { id, replace, insertAt } = {}) {
		if (typeof text !== 'string') {
			throw new TypeError('Text must be a string');
		}

		const section = newLayout('Single', {
			text,
			__typename: 'GenAIMetadataTextPrimitive',
		});

		const submessage = {
			messageType: 2,
			messageText: text,
		};

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	addTip(text, { id, replace, insertAt } = {}) {
		if (typeof text !== 'string') {
			throw new TypeError('Text must be a string');
		}

		const section = newLayout('Single', {
			text: 'ⓘ ' + text,
			__typename: 'GenAIMetadataTextPrimitive',
		});

		const submessage = {
			messageType: 2,
			messageText: text,
		};

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	// ==== Primitive tambahan hasil forensik parser comet (cometComposedTextV2*) ====
	// WA Web hanya punya fallback plaintext untuk 4 tipe ini (getPlainTextFromUnifiedResponse
	// -> return ""), jadi render visualnya khusus klien comet/Android. Field-nya belum
	// terekspos di bundle WA Web, karena itu setiap method menerima `extra` sebagai knob
	// kalibrasi supaya bisa ditune tanpa ubah kode.
	// ponytail: shape field ditebak dari nama parser; lewatkan `extra` kalau skema asli ketemu.

	addDivider({ id, replace, insertAt, layout, ...extra } = {}) {
		const section = newLayout(layout ?? 'Single', {
			__typename: 'GenAIDividerPrimitive',
			...extra,
		});

		return this._addContent(section, this.createAlert('GenAIDividerPrimitive'), { id, replace, insertAt });
	}

	addSpacer({ size, id, replace, insertAt, layout, ...extra } = {}) {
		const section = newLayout(layout ?? 'Single', {
			__typename: 'GenAISpacerPrimitive',
			...(size != null && { size }),
			...extra,
		});

		return this._addContent(section, this.createAlert('GenAISpacerPrimitive'), { id, replace, insertAt });
	}

	addTask(task = {}, { layout, id, replace, insertAt, ...options } = {}) {
		if (!((task && typeof task === 'object' && !Array.isArray(task)) || (Array.isArray(task) && task.every((t) => t && typeof t === 'object' && !Array.isArray(t))))) {
			throw new TypeError('Task must be an object or an array of objects');
		}

		const isArray = Array.isArray(task);
		const items = (isArray ? task : [task]).map(({ title, status, ...extra }) => ({
			__typename: 'GenAITaskPrimitive',
			title: title ?? '',
			status: String(status ?? 'PENDING').toUpperCase(),
			...extra,
		}));

		const section = newLayout(layout ?? (isArray ? 'HScroll' : 'Single'), isArray ? items : items[0], options);

		return this._addContent(section, this.createAlert('GenAITaskPrimitive'), { id, replace, insertAt });
	}

	addBloks(payload, { id, replace, insertAt, layout, ...extra } = {}) {
		if (typeof payload !== 'string' && !(payload && typeof payload === 'object' && !Array.isArray(payload))) {
			throw new TypeError('Bloks payload must be a string or a plain object');
		}

		const section = newLayout(layout ?? 'Single', {
			__typename: 'FOABloksPrimitive',
			bloks_payload: typeof payload === 'string' ? payload : Tools.stringifyEscaped(payload),
			...extra,
		});

		return this._addContent(section, this.createAlert('FOABloksPrimitive'), { id, replace, insertAt });
	}

	addHTML(html, { id, replace, insertAt, layout, trusted_sources = [], ...extra } = {}) {
		if (typeof html !== 'string') {
			throw new TypeError('HTML payload must be a string');
		}

		const section = newLayout(layout ?? 'Single', {
			__typename: 'FOAHtmlPrimitiveDemoDONOTUSE',
			trusted_sources,
			payload: html.trim(),
			...extra,
		});

		const submessage = {
			messageType: 2,
			messageText: '[ Interactive HTML App ]',
		};

		return this._addContent(section, submessage, { id, replace, insertAt });
	}

	addWidget(data, { layout, id, replace, insertAt, ...options } = {}) {
		if (!((data && typeof data === 'object' && !Array.isArray(data)) || (Array.isArray(data) && data.every((item) => item && typeof item === 'object' && !Array.isArray(item))))) {
			throw new TypeError('Widget must be an object or an array of objects');
		}

		const isArray = Array.isArray(data);
		const items = isArray ? data : [data];

		const widgets = items.map((item) => ({
			__typename: 'GenAI3PExtWidgetPrimitive',
			header: {
				__typename: 'GenAI3PExtWidgetStandardHeader',
				title: item.title ?? '',
				...(item.header ?? {}),
			},
			body: {
				__typename: 'GenAI3PExtCalendarEventList',
				sections: item.sections ?? [],
				ctas: (item.actions ?? []).map((action, actionIdx) => {
					let toastLabel = action.label ?? 'Action';
					if (typeof action.toast === 'string') {
						toastLabel = action.toast;
					} else if (action.toast && typeof action.toast === 'object') {
						toastLabel = action.toast.label ?? action.label ?? 'Action';
					}
					return {
						__typename: 'GenAI3PExtWidgetCTA',
						label: action.label ?? '',
						state: action.state ?? 'PENDING',
						kind: action.kind ?? 'OTHER',
						tool_call_id: String(action.tool_call_id ?? action.id ?? actionIdx),
						toast: {
							__typename: 'GenAI3PExtWidgetToast',
							label: toastLabel,
						},
					};
				}),
				...(item.body ?? {}),
			},
		}));

		const section = newLayout(layout ?? (isArray ? 'HScroll' : 'Single'), isArray ? widgets : widgets[0], options);
		const submessage = this.createAlert('GenAI3PExtWidgetStandardHeader');

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	addFooterAction(data, { layout, id, replace, insertAt, ...options } = {}) {
		if (!((data && typeof data === 'object' && !Array.isArray(data)) || (Array.isArray(data) && data.every((item) => item && typeof item === 'object' && !Array.isArray(item))))) {
			throw new TypeError('Footer action must be an object or an array of objects');
		}

		const isArray = Array.isArray(data);
		const items = isArray ? data : [data];

		const actions = items.map((item) => ({
			__typename: 'GenAIFooterActionPrimitive',
			cta_text: item.text ?? item.cta_text ?? '',
			cta_type: item.type ?? item.cta_type ?? 'OPEN_URL',
			cta_url: item.url ?? item.cta_url ?? '',
		}));

		const section = newLayout(layout ?? (isArray ? 'HScroll' : 'Single'), isArray ? actions : actions[0], options);
		const submessage = this.createAlert('GenAIFooterActionPrimitive');

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	addSuggest(suggestion, { scroll = true, layout, id, replace, insertAt } = {}) {
		if (!(typeof suggestion === 'string' || (Array.isArray(suggestion) && suggestion.every((v) => typeof v === 'string')))) {
			throw new TypeError('Suggestion must be a string or array of strings');
		}

		const suggest = Array.isArray(suggestion)
			? suggestion.map((text) => ({
					prompt_text: text,
					prompt_type: 'SUGGESTED_PROMPT',
					__typename: 'GenAIFollowUpSuggestionPillPrimitive',
				}))
			: [
					{
						prompt_text: suggestion,
						prompt_type: 'SUGGESTED_PROMPT',
						__typename: 'GenAIFollowUpSuggestionPillPrimitive',
					},
				];

		const type = layout ?? (suggest.length === 1 ? 'Single' : scroll ? 'HScroll' : 'ActionRow');
		const section = newLayout(type, type === 'Single' ? suggest[0] : suggest, {
			__typename: 'GenAIUnifiedResponseSection',
		});
		const submessage = this.createAlert('GenAIFollowUpSuggestionPillPrimitive');

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	addLabel(text, { variant = 'POSITIVE', bgColor = '#0A2540FF', fgColor = '#CCE5FFFF', header = 'XezBOT', layout = 'Single', id, replace, insertAt } = {}) {
		if (typeof text !== 'string') {
			throw new TypeError('Text must be a string');
		}

		let background_color_override = bgColor;
		let text_color_override = fgColor;

		if (background_color_override && !background_color_override.startsWith('#')) {
			background_color_override = `#${background_color_override}`;
		}
		if (text_color_override && !text_color_override.startsWith('#')) {
			text_color_override = `#${text_color_override}`;
		}

		const primitive = {
			__typename: 'GenAILabelPrimitive',
			variant: String(variant || 'POSITIVE').toUpperCase(),
			text,
			...(background_color_override ? { background_color_override } : {}),
			...(text_color_override ? { text_color_override } : {}),
		};

		const isHScroll = layout === 'HScroll';
		const section = newLayout(isHScroll ? 'HScroll' : 'Single', isHScroll ? [primitive] : primitive, {
			...(isHScroll && { header: header || 'XezBOT' }),
			__typename: 'GenAIUnifiedResponseSection',
		});

		const submessage = {
			messageType: 2,
			messageText: text,
		};

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	addProgress(title = 'Sedang berpikir...', { icon = 'SEARCH', inProgress = true, layout, id, replace, insertAt, ...options } = {}) {
		const primitive = {
			__typename: 'GenAIBotProgressStatusPrimitive',
			title,
			icon: String(icon || 'SEARCH').toUpperCase(),
			state: inProgress ? 'IN_PROGRESS' : 'COMPLETED',
			is_in_progress: inProgress,
		};

		const section = newLayout(layout ?? 'Single', primitive, options);
		const submessage = {
			messageType: 2,
			messageText: title,
		};

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	// Bubble "berpikir" animasi shimmer yang AMAN DI-EDIT.
	// Berbeda dengan addProgress (GenAIBotProgressStatusPrimitive) yang memicu crash
	// native ConversationRowBotProgress di Android saat menerima MESSAGE_EDIT,
	// GenAIImaginePrimitive status GENERATING terbukti bisa di-edit menjadi teks
	// tanpa crash (forensik SHIMMER-TEST, DEBUG/thinking/README.md).
	addGenerating(title = 'Sedang berpikir...', { layout, id, replace, insertAt, ...options } = {}) {
		const primitive = {
			__typename: 'GenAIImaginePrimitive',
			imagine_type: 'IMAGE',
			status: {
				status: 'GENERATING',
				update_text: title,
			},
		};

		const section = newLayout(layout ?? 'Single', primitive, options);
		const submessage = {
			messageType: 2,
			messageText: title,
		};

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	addThinking(title = 'Thinking...', { inProgress = true, layout, id, replace, insertAt, ...options } = {}) {
		const primitive = {
			__typename: 'GenAIBotThinkingStatusPrimitive',
			title,
			is_in_progress: inProgress,
		};

		const section = newLayout(layout ?? 'Single', primitive, options);
		const submessage = {
			messageType: 2,
			messageText: title,
		};

		return this._addContent(section, submessage, {
			id,
			replace,
			insertAt,
		});
	}

	async build(
		jid,
		{ bypassDownload = true, forwarded = true, notification = false, includesUnifiedResponse = true, includesSubmessages = true, quoted, quotedParticipant, messageId, ...options } = {}
	) {
		const forward = forwarded
			? {
					forwardingScore: 1,
					isForwarded: true,
					forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
					forwardOrigin: 4,
				}
			: {};

		const notif = notification
			? {
					sessionTransparencyMetadata: {
						disclaimerText: '~ Ahmad tumbuh kembang',
						hcaId: `hca_${Date.now()}`,
						sessionTransparencyType: 1,
					},
				}
			: {};

		const qObj = quoted
			? {
					stanzaId: quoted?.key?.id || quoted?.id,
					participant: quotedParticipant || quoted?.key?.participant || quoted?.participant || quoted?.key?.remoteJid,
					quotedType: 0,
					quotedMessage: typeof quoted === 'object' && quoted !== null ? (quoted.message ?? quoted) : undefined,
				}
			: {};

		const sections = this._footer
			? [
					...(await waitAllPromises(this._sections)),
					newLayout('Single', {
						text: this._footer,
						__typename: 'GenAIMetadataTextPrimitive',
					}),
				]
			: [...(await waitAllPromises(this._sections))];

		if (this._dynamic) {
			this.refreshResponseId();
			this.refreshBotResponseId();
		}

		return generateWAMessageFromContent(
			jid,
			{
				messageContextInfo: {
					deviceListMetadata: {},
					deviceListMetadataVersion: 2,
					botMetadata: {
						messageDisclaimerText: this._title,
						...notif,
						verificationMetadata: generateVerificationMetadata(),
						botResponseId: this._botResponseId,
					},
				},
				...this._extraPayload,
				botForwardedMessage: {
					message: {
						richResponseMessage: {
							messageType: 1,
							submessages: includesSubmessages ? await waitAllPromises(this._submessages) : [],
							unifiedResponse: {
								data: includesUnifiedResponse ? Buffer.from(Tools.stringifyEscaped({ response_id: this._responseId, sections })).toString('base64') : '',
							},
							contextInfo: {
								...forward,
								...qObj,
								...this._contextInfo,
							},
						},
					},
				},
			},
			{ messageId: messageId || generateMessageIDV2(), ...options }
		);
	}

	async buildEdit(targetJid, targetId, { msg, messageId, ...options } = {}) {
		if (!msg) {
			msg = (await this.build(targetJid, options)).message;
		}

		const editedMessage = msg;
		if (!editedMessage) {
			throw new Error('buildEdit: msg does not contain botForwardedMessage');
		}

		return generateWAMessageFromContent(
			targetJid,
			{
				botForwardedMessage: {
					message: {
						protocolMessage: {
							key: {
								remoteJid: targetJid,
								fromMe: true,
								id: targetId,
							},
							type: 14,
							editedMessage,
						},
					},
				},
			},
			{ messageId: messageId || generateMessageIDV2(), ...options }
		);
	}

	async sendEdit(jid, id, { msg, messageId, additionalNodes = [], ...options } = {}) {
		jid = jid ?? this._lastMessageKey?.remoteJid;
		id = id ?? this._lastMessageKey?.id;

		if (!jid) {
			throw new Error('JID is required');
		}

		if (!id) {
			throw new Error('Message id is required');
		}

		const msgEdit = await this.buildEdit(jid, id, {
			msg,
			messageId: messageId || generateMessageIDV2(),
			...options,
		});

		await this.#client.relayMessage(jid, msgEdit.message, {
			messageId: msgEdit.key.id,
			additionalNodes,
		});

		return msgEdit;
	}

	async send(jid, { bypassDownload = true, forwarded = true, notification = false, includesUnifiedResponse = true, includesSubmessages = true, messageId, additionalNodes = [], quoted, quotedParticipant, ...options } = {}) {
		const msg = await this.build(jid, {
			forwarded,
			notification,
			includesUnifiedResponse,
			includesSubmessages,
			messageId,
			quoted,
			quotedParticipant,
			...options,
		});

		this._lastMessageKey = msg.key;

		await this.#client.relayMessage(msg.key.remoteJid, msg.message, {
			messageId: msg.key.id,
			additionalNodes,
			...options,
		});

		if (includesUnifiedResponse && bypassDownload) {
			await this.sendEdit(jid, msg.key.id, {
				msg: msg.message,
			});
		}

		return msg;
	}

	// Static tokenizer helper for external callers / backward-compatibility
	static tokenizer(code, lang = 'javascript') {
		return tokenizer(code, lang);
	}

	static toTableMetadata(arr, options = {}) {
		return toTableMetadata(arr, options);
	}

	static generateVerificationMetadata() {
		return generateVerificationMetadata();
	}

	static newLayout(name, data, extra = {}) {
		return newLayout(name, data, extra);
	}

	_makeNode(id, section, submessage) {
		return { id: id ?? null, section: section ?? null, submessage: submessage ?? null };
	}

	_registerId(node, id) {
		if (id === undefined || id === null || id === '') return;

		if (typeof id !== 'string') {
			throw new ContentValidationError('Item id must be a string', { id });
		}

		if (this._idIndex.has(id)) {
			throw new DuplicateIdError(id);
		}

		node.id = id;
		this._idIndex.set(id, node);
	}

	_unregisterId(node) {
		if (node.id && this._idIndex.get(node.id) === node) {
			this._idIndex.delete(node.id);
		}
	}

	hasId(id) {
		return typeof id === 'string' && this._idIndex.has(id);
	}

	getIds() {
		return [...this._idIndex.keys()];
	}

	peek(id) {
		const node = this._idIndex.get(id);
		if (!node) return null;

		return {
			id: node.id,
			section: node.section,
			submessage: node.submessage,
		};
	}

	assignId(index, id) {
		if (!Number.isInteger(index) || index < 0 || index >= this._nodes.length) {
			throw new InvalidTargetError(`Node index ${index} is out of range (0-${this._nodes.length - 1})`, { index });
		}

		const node = this._nodes[index];
		if (node.id) {
			throw new AIRichError(`Node at index ${index} already has id "${node.id}"`, 'ALREADY_HAS_ID', { index, id: node.id });
		}

		this._registerId(node, id);
		return this;
	}

	_getNode(id) {
		if (typeof id !== 'string' || !id) {
			throw new ContentValidationError('Item id must be a non-empty string', { id });
		}

		const node = this._idIndex.get(id);
		if (!node) {
			throw new ItemNotFoundError(id, this.getIds());
		}

		return node;
	}

	_resolveTarget(target) {
		if (Array.isArray(target)) {
			if (target.length < 1 || target.length > 2) {
				throw new ContentValidationError('Target must be id or [id, offset]', { target });
			}

			const [id, offset = 0] = target;
			if (typeof id !== 'string' || !id) {
				throw new ContentValidationError('Target id must be a non-empty string', { target });
			}

			if (!Number.isInteger(offset)) {
				throw new ContentValidationError('Offset must be an integer', { target });
			}

			return { id, offset };
		}

		if (typeof target !== 'string' || !target) {
			throw new ContentValidationError('Target must be a non-empty id or [id, offset]', { target });
		}

		return { id: target, offset: 0 };
	}

	_resolveNodeIndex(target) {
		const { id, offset } = this._resolveTarget(target);
		const node = this._getNode(id);
		const baseIndex = this._nodes.indexOf(node);

		if (baseIndex === -1) {
			throw new InvalidTargetError(`Item id "${id}" is registered but not present in the node list (internal desync)`, { id });
		}

		const index = baseIndex + offset;
		if (index < 0 || index >= this._nodes.length) {
			throw new InvalidTargetError(`Target "${id}" with offset ${offset} resolves to index ${index}, which is out of range (0-${this._nodes.length - 1})`, { id, offset, index });
		}

		return { id, offset, baseIndex, index };
	}

	_validateSections(section) {
		const items = Array.isArray(section) ? section : [section];

		if (!items.length) {
			throw new ContentValidationError('At least one section is required');
		}

		for (const item of items) {
			if (!item || typeof item !== 'object' || Array.isArray(item)) {
				throw new ContentValidationError('Sections must be plain objects');
			}
		}

		return items;
	}

	_validateSubmessages(submessage) {
		if (submessage === undefined || submessage === null) {
			return [];
		}

		const items = Array.isArray(submessage) ? submessage : [submessage];

		for (const item of items) {
			if (!item || typeof item !== 'object' || Array.isArray(item)) {
				throw new ContentValidationError('Submessages must be plain objects');
			}
		}

		return items;
	}

	_pairSubmessages(sections, submessages) {
		const n = sections.length;
		const m = submessages.length;

		if (m === 0) return sections.map(() => null);
		if (m === 1) return sections.map((_, i) => (i === 0 ? submessages[0] : null));
		if (m === n) return submessages;

		throw new ContentValidationError(`Cannot pair ${m} submessage(s) with ${n} section(s): expected 0, 1, or ${n}`, { sectionCount: n, submessageCount: m });
	}

	_addContent(section, submessage, { id, replace, insertAt } = {}) {
		const hasReplace = replace !== undefined && replace !== null && replace !== '';
		const hasInsertAt = insertAt !== undefined && insertAt !== null && insertAt !== '';

		if (hasReplace && hasInsertAt) {
			throw new ContentValidationError('replace and insertAt cannot be used together');
		}

		const sections = this._validateSections(section);
		const submessages = this._validateSubmessages(submessage);

		if (!sections.length) {
			throw new ContentValidationError('At least one section is required');
		}

		if (id !== undefined && id !== null && id !== '' && sections.length !== 1) {
			throw new ContentValidationError('One id can only be assigned to one node', {
				id,
				sectionCount: sections.length,
			});
		}

		if (submessages.length && submessages.length !== sections.length && submessages.length !== 1) {
			throw new ContentValidationError('Section and submessage count must match');
		}

		const pairedSubmessages = sections.map((_, index) => {
			if (!submessages.length) return undefined;
			return submessages.length === 1 ? submessages[0] : submessages[index];
		});

		if (id && this._idIndex.has(id) && !(hasReplace && this._resolveTarget(replace)?.id === id)) {
			throw new DuplicateIdError(id);
		}

		const newNodes = sections.map((currentSection, index) => {
			return this._makeNode(index === 0 ? id : null, currentSection, pairedSubmessages[index]);
		});

		if (hasReplace) {
			if (newNodes.length !== 1) {
				throw new ContentValidationError('replace only supports adding exactly one node');
			}

			const target = this._resolveNodeIndex(replace);
			if (!target) {
				throw new ContentValidationError('Target node could not be resolved');
			}

			const oldNode = this._nodes[target.index];
			const newNode = newNodes[0];

			if (!newNode.id && oldNode?.id) {
				newNode.id = oldNode.id;
			}

			this._unregisterId(oldNode);
			this._nodes.splice(target.index, 1, newNode);

			if (newNode.id) {
				this._idIndex.set(newNode.id, newNode);
			}

			return this;
		}

		if (hasInsertAt) {
			const target = this._resolveNodeIndex(insertAt);
			if (!target) {
				throw new ContentValidationError('Target node could not be resolved');
			}

			const insertIndex = target.offset < 0 ? target.index : target.index + 1;
			this._nodes.splice(insertIndex, 0, ...newNodes);

			for (const node of newNodes) {
				if (node.id) {
					this._idIndex.set(node.id, node);
				}
			}

			return this;
		}

		this._nodes.push(...newNodes);

		for (const node of newNodes) {
			if (node.id) {
				this._idIndex.set(node.id, node);
			}
		}

		return this;
	}

	addSection(section, options = {}) {
		return this._addContent(section, undefined, options);
	}

	addSubmessage(submessage, options = {}) {
		const items = this._validateSubmessages(submessage);

		if (!items.length) {
			throw new ContentValidationError('At least one submessage is required');
		}

		return this._addContent(undefined, items, options);
	}

	delete(target) {
		const { index } = this._resolveNodeIndex(target);
		const [oldNode] = this._nodes.splice(index, 1);

		this._unregisterId(oldNode);

		return this;
	}

	get _sections() {
		return this._nodes.filter((n) => n.section !== null).map((n) => n.section);
	}

	get _submessages() {
		return this._nodes.filter((n) => n.submessage !== null).map((n) => n.submessage);
	}

	get sections() {
		return this._sections;
	}

	get items() {
		return this._sections.flatMap((section) => {
			const vm = section?.view_model;

			if (Array.isArray(vm?.primitives)) {
				return vm.primitives;
			}

			if (vm?.primitive) {
				return [vm.primitive];
			}

			return [];
		});
	}
}

module.exports = GenAIBuilder;