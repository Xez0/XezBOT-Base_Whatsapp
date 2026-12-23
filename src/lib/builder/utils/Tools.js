'use strict';

const { prepareWAMessageMedia } = require('@whiskeysockets/baileys');
const { extractIE, waitAllPromises } = require('./PayloadHelper');
const { PassThrough, Readable } = require('stream');

let sharp;
try {
	sharp = require('sharp');
} catch (_) {
	sharp = null;
}

let ffmpeg;
try {
	ffmpeg = require('fluent-ffmpeg');
} catch (_) {
	ffmpeg = null;
}

class Tools {
	constructor() {}

	static extractIE(text, { extract = true, hyperlink = true, citation = true, latex = true } = {}) {
		return extractIE(text, { extract, hyperlink, citation, latex });
	}

	static async resize(buffer, x, y, fit = 'cover') {
		if (sharp) {
			try {
				return await sharp(buffer)
					.resize(x, y, {
						fit,
						position: 'center',
						background: { r: 0, g: 0, b: 0, alpha: 0 },
					})
					.png()
					.toBuffer();
			} catch (_) {}
		}

		try {
			const jimpMod = require('jimp');
			const Jimp = jimpMod.Jimp || jimpMod.default || jimpMod;
			const img = await Jimp.read(buffer);
			if (typeof img.getBufferAsync === 'function') {
				img.cover(x, y);
				return await img.getBufferAsync(Jimp.MIME_PNG);
			}
			img.cover({ w: x, h: y });
			return await img.getBuffer('image/png');
		} catch (_) {
			return buffer;
		}
	}

	static async waitAllPromises(input) {
		return await waitAllPromises(input);
	}

	static async fetchBuffer(url, options = {}, { silent = true } = {}) {
		try {
			const headers = {
				'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
				...(options.headers || {})
			};
			let response = await fetch(url, { ...options, headers });
			if (!response.ok) throw Error(`HTTP ${response.status}`);
			return Buffer.from(await response.arrayBuffer());
		} catch (error) {
			if (silent) return Buffer.alloc(0);
			throw error;
		}
	}

	static async toUrl(_client, path, mediaType = 'document') {
		if (!path) throw new Error('Url or buffer needed');

		const media = await prepareWAMessageMedia(
			{
				[mediaType]: Buffer.isBuffer(path) ? path : { url: path },
			},
			{
				upload: _client.waUploadToServer,
				jid: '\u0040\u006e\u0065\u0077\u0073\u006c\u0065\u0074\u0074\u0065\u0072',
			}
		);

		return Object.values(media)[0]?.url;
	}

	static async resolveMedia(_client, media, mediaType = 'image', { resolveUrl = false, resolveWAUrl = false, result = 'url', resize = false, width = 300, height = 300 } = {}) {
		const isUrl = (str) => /^https?:\/\/.+/i.test(str);
		const isWAUrl = (str) => /^https?:\/\/[^/]*\.whatsapp\.net\//i.test(str);

		if (Array.isArray(media)) {
			return Promise.all(
				media.map((item) =>
					Tools.resolveMedia(_client, item, mediaType, {
						resolveUrl,
						resolveWAUrl,
						result,
						resize,
						width,
						height,
					})
				)
			);
		}

		const originalIsBuffer = Buffer.isBuffer(media);

		if (typeof media === 'string' && isUrl(media)) {
			if (isWAUrl(media)) {
				if (resolveWAUrl) {
					media = await Tools.fetchBuffer(media, {}, { silent: true });
				} else if (!resolveUrl) {
					if (result === 'url') return media;
					media = await Tools.fetchBuffer(media, {}, { silent: true });
				}
			} else {
				if (!resolveUrl) {
					if (result === 'url') return media;
					media = await Tools.fetchBuffer(media, {}, { silent: true });
				} else {
					media = await Tools.fetchBuffer(media, {}, { silent: true });
				}
			}
		}

		if (typeof media === 'string' && !isUrl(media)) {
			media = Buffer.from(media, 'base64');
		}

		if (!Buffer.isBuffer(media) || !media.length) {
			return;
		}

		if (resize && Buffer.isBuffer(media)) {
			media = await Tools.resize(media, width, height);
		}

		if (result === 'buffer') {
			return media;
		}

		if (result === 'base64') {
			return media.toString('base64');
		}

		if (originalIsBuffer) {
			return Tools.toUrl(_client, media, mediaType);
		}

		return Tools.toUrl(_client, media, mediaType);
	}

	static getMp4Duration(buffer, { silent = true } = {}) {
		try {
			if (!Buffer.isBuffer(buffer) || buffer.length < 8) {
				if (silent) return 0;
				throw new Error('Invalid buffer');
			}

			// 1. Box structure traversal
			let offset = 0;
			while (offset < buffer.length - 8) {
				let size = buffer.readUInt32BE(offset);
				let headerSize = 8;
				if (size === 1) {
					if (offset + 16 > buffer.length) break;
					size = Number(buffer.readBigUInt64BE(offset + 8));
					headerSize = 16;
				} else if (size === 0) {
					size = buffer.length - offset;
				}

				if (size < headerSize || offset + size > buffer.length) {
					break;
				}

				const type = buffer.toString('ascii', offset + 4, offset + 8);
				if (type === 'moov') {
					let moovOffset = offset + headerSize;
					const moovEnd = offset + size;

					while (moovOffset < moovEnd - 8) {
						let childSize = buffer.readUInt32BE(moovOffset);
						let childHeaderSize = 8;
						if (childSize === 1) {
							if (moovOffset + 16 > moovEnd) break;
							childSize = Number(buffer.readBigUInt64BE(moovOffset + 8));
							childHeaderSize = 16;
						} else if (childSize === 0) {
							childSize = moovEnd - moovOffset;
						}

						if (childSize < childHeaderSize || moovOffset + childSize > moovEnd) break;

						const childType = buffer.toString('ascii', moovOffset + 4, moovOffset + 8);
						if (childType === 'mvhd') {
							const version = buffer.readUInt8(moovOffset + childHeaderSize);
							if (version === 0) {
								const timescale = buffer.readUInt32BE(moovOffset + childHeaderSize + 12);
								const duration = buffer.readUInt32BE(moovOffset + childHeaderSize + 16);
								if (timescale > 0) return Math.round(duration / timescale);
							} else if (version === 1) {
								const timescale = buffer.readUInt32BE(moovOffset + childHeaderSize + 20);
								const duration = Number(buffer.readBigUInt64BE(moovOffset + childHeaderSize + 24));
								if (timescale > 0) return Math.round(duration / timescale);
							}
						}
						moovOffset += childSize;
					}
				}
				offset += size;
			}

			// 2. Fast fallback byte scan for 'mvhd'
			const mvhdIdx = buffer.indexOf(Buffer.from('mvhd'));
			if (mvhdIdx !== -1 && mvhdIdx + 28 <= buffer.length) {
				const version = buffer.readUInt8(mvhdIdx + 4);
				if (version === 0) {
					const timescale = buffer.readUInt32BE(mvhdIdx + 16);
					const duration = buffer.readUInt32BE(mvhdIdx + 20);
					if (timescale > 0 && duration > 0) return Math.round(duration / timescale);
				} else if (version === 1) {
					const timescale = buffer.readUInt32BE(mvhdIdx + 24);
					const duration = Number(buffer.readBigUInt64BE(mvhdIdx + 28));
					if (timescale > 0 && duration > 0) return Math.round(duration / timescale);
				}
			}

			if (silent) return 0;
			throw new Error('No mvhd found!');
		} catch (err) {
			if (silent) return 0;
			throw err;
		}
	}

	static getMp4Preview(videoBuffer, { time, result = 'buffer', resize = true, width = 300, height = 300, silent = true } = {}) {
		return new Promise((resolve, reject) => {
			const fail = (err) => {
				if (silent) {
					return resolve(result === 'base64' ? '' : Buffer.alloc(0));
				}
				return reject(err);
			};

			try {
				if (!Buffer.isBuffer(videoBuffer) || !videoBuffer.length) {
					return fail(new Error('videoBuffer tidak valid atau kosong'));
				}

				if (!ffmpeg) {
					return fail(new Error('fluent-ffmpeg not available'));
				}

				const inputStream = new Readable({ read() {} });
				inputStream.push(videoBuffer);
				inputStream.push(null);

				const outputStream = new PassThrough();
				const chunks = [];

				outputStream.on('data', (chunk) => chunks.push(chunk));

				outputStream.on('end', async () => {
					try {
						let output = Buffer.concat(chunks);

						if (!output.length) {
							return fail(new Error('Output kosong — cek format atau timestamp video'));
						}

						if (resize) {
							output = await Tools.resize(output, width, height);
						}

						return resolve(result === 'base64' ? output.toString('base64') : output);
					} catch (err) {
						return fail(err);
					}
				});

				outputStream.on('error', fail);

				time = time ?? Math.min(Tools.getMp4Duration(videoBuffer) * 0.2, 10);

				ffmpeg(inputStream)
					.outputOptions([`-ss ${time}`, '-vframes 1', '-vcodec png', '-f image2pipe'])
					.on('error', (err) => fail(new Error(`ffmpeg error: ${err.message}`)))
					.pipe(outputStream, { end: true });
			} catch (err) {
				return fail(err);
			}
		});
	}

	static stringifyEscaped(obj) {
		return JSON.stringify(obj).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
	}
}

module.exports = Tools;
