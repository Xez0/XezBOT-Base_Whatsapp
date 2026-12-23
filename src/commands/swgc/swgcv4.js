/*
 * Name   : SWGC V4 — iOS Apple Music Player Status
 * Type   : Plugin ESM
 * Baileys   : @rexxhayanasi/elaina-baileys
 * Author : Nimzz
 * Desc   : Status grup musik interaktif dengan video iOS iPhone Music Player (Durasi 1 Menit)
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execSync } = require('child_process');
let sharp = null; try { sharp = require('sharp'); } catch {}
let yts = null; try { yts = require('yt-search'); } catch {}
let createCanvas, loadImage, Path2D, GlobalFonts; try { ({ createCanvas, loadImage, Path2D, GlobalFonts } = require('@napi-rs/canvas')); } catch {}
const {
	generateWAMessageContent,
	generateWAMessageFromContent,
	prepareWAMessageMedia,
	downloadMediaMessage,
	proto
} = require('@whiskeysockets/baileys');

let FFMPEG_BIN = 'ffmpeg';
try { FFMPEG_BIN = require('@ffmpeg-installer/ffmpeg').path; } catch {}
const TMP_BASE = path.join(process.cwd(), 'tmp', 'swgcv4')
const FONT_DIR = path.join(TMP_BASE, 'fonts')
const COOKIE_FILE = path.join(process.cwd(), 'cookies.txt')

const DEFAULT_DURATION = 60
const MAX_DURATION = 60
const statusStorage = new Map()
const STATUS_TTL = 15 * 60 * 1000
let fontsLoaded = false

const FA_PATHS = {
	star: 'M316.9 18C311.6 7 300.4 0 288.1 0s-23.4 7-28.8 18L195 150.3 51.4 171.5c-12 1.8-22 10.2-25.7 21.7s-.7 24.2 7.9 32.7L137.8 329 113.2 474.7c-2 12 3 24.2 12.9 31.3s23 8 33.8 2.3l128.3-68.5 128.3 68.5c10.8 5.7 23.9 4.9 33.8-2.3s14.9-19.3 12.9-31.3L438.5 329 542.7 225.9c8.6-8.5 11.7-21.2 7.9-32.7s-13.7-19.9-25.7-21.7L381.2 150.3 316.9 18z',
	volumeLow: 'M301.1 34.8C312.6 40 320 51.4 320 64V448c0 12.6-7.4 24-18.9 29.2s-25 3.1-34.4-5.3L131.8 352H64c-35.3 0-64-28.7-64-64V224c0-35.3 28.7-64 64-64h67.8L266.7 40.1c9.4-8.4 22.9-10.4 34.4-5.3zM412.6 181.5C434.1 199.1 448 225.9 448 256s-13.9 56.9-35.4 74.5c-10.3 8.4-25.4 6.8-33.8-3.5s-6.8-25.4 3.5-33.8C393.1 284.4 400 271 400 256s-6.9-28.4-17.7-37.3c-10.3-8.4-11.8-23.5-3.5-33.8s23.5-11.8 33.8-3.5z',
	volumeHigh: 'M533.6 32.5C598.5 85.2 640 165.8 640 256s-41.5 170.7-106.4 223.5c-10.3 8.4-25.4 6.8-33.8-3.5s-6.8-25.4 3.5-33.8C557.5 398.2 592 331.2 592 256s-34.5-142.2-88.7-186.3c-10.3-8.4-11.8-23.5-3.5-33.8s23.5-11.8 33.8-3.5zM473.1 107c43.2 35.2 70.9 88.9 70.9 149s-27.7 113.8-70.9 149c-10.3 8.4-25.4 6.8-33.8-3.5s-6.8-25.4 3.5-33.8C475.3 341.3 496 301.1 496 256s-20.7-85.3-53.2-111.8c-10.3-8.4-11.8-23.5-3.5-33.8s23.5-11.8 33.8-3.5zm-60.5 74.5C434.1 199.1 448 225.9 448 256s-13.9 56.9-35.4 74.5c-10.3 8.4-25.4 6.8-33.8-3.5s-6.8-25.4 3.5-33.8C393.1 284.4 400 271 400 256s-6.9-28.4-17.7-37.3c-10.3-8.4-11.8-23.5-3.5-33.8s23.5-11.8 33.8-3.5zM301.1 34.8C312.6 40 320 51.4 320 64V448c0 12.6-7.4 24-18.9 29.2s-25 3.1-34.4-5.3L131.8 352H64c-35.3 0-64-28.7-64-64V224c0-35.3 28.7-64 64-64h67.8L266.7 40.1c9.4-8.4 22.9-10.4 34.4-5.3z',
	quote: 'M464 256h-80v-64c0-35.3 28.7-64 64-64h8c13.3 0 24-10.7 24-24V56c0-13.3-10.7-24-24-24h-8c-88.4 0-160 71.6-160 160v240c0 26.5 21.5 48 48 48h128c26.5 0 48-21.5 48-48V304c0-26.5-21.5-48-48-48zm-288 0H96v-64c0-35.3 28.7-64 64-64h8c13.3 0 24-10.7 24-24V56c0-13.3-10.7-24-24-24h-8C71.6 32 0 103.6 0 192v240c0 26.5 21.5 48 48 48h128c26.5 0 48-21.5 48-48V304c0-26.5-21.5-48-48-48z',
	list: 'M40 48C26.7 48 16 58.7 16 72v48c0 13.3 10.7 24 24 24H88c13.3 0 24-10.7 24-24V72c0-13.3-10.7-24-24-24H40zM192 64c-17.7 0-32 14.3-32 32s14.3 32 32 32H480c17.7 0 32-14.3 32-32s-14.3-32-32-32H192zm0 160c-17.7 0-32 14.3-32 32s14.3 32 32 32H480c17.7 0 32-14.3 32-32s-14.3-32-32-32H192zm0 160c-17.7 0-32 14.3-32 32s14.3 32 32 32H480c17.7 0 32-14.3 32-32s-14.3-32-32-32H192zM16 232v48c0 13.3 10.7 24 24 24H88c13.3 0 24-10.7 24-24V232c0-13.3-10.7-24-24-24H40c-13.3 0-24 10.7-24 24zM40 368c-13.3 0-24 10.7-24 24v48c0 13.3 10.7 24 24 24H88c13.3 0 24-10.7 24-24V392c0-13.3-10.7-24-24-24H40z'
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const toB64Url = buf =>
	Buffer.from(buf)
		.toString('base64')
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/g, '')

function stripEmoji(str) {
	return String(str || '')
		.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}]/gu, '')
		.replace(/\s+/g, ' ')
		.trim()
}

function drawFaIcon(ctx, name, cx, cy, targetSize, color, viewW = 512, viewH = 512) {
	const d = FA_PATHS[name]
	if (!d) return
	try {
		ctx.save()
		const scale = targetSize / Math.max(viewW, viewH)
		const drawW = viewW * scale
		const drawH = viewH * scale
		ctx.translate(cx - drawW / 2, cy - drawH / 2)
		ctx.scale(scale, scale)
		ctx.fillStyle = color
		const p = new Path2D(d)
		ctx.fill(p)
		ctx.restore()
	} catch {}
}

function drawRoundedPolygon(ctx, pts, radius) {
	if (!pts || pts.length < 3) return
	ctx.beginPath()
	for (let i = 0; i < pts.length; i++) {
		const p0 = pts[(i - 1 + pts.length) % pts.length]
		const p1 = pts[i]
		const p2 = pts[(i + 1) % pts.length]

		const v1x = p0.x - p1.x
		const v1y = p0.y - p1.y
		const v2x = p2.x - p1.x
		const v2y = p2.y - p1.y

		const len1 = Math.hypot(v1x, v1y) || 1
		const len2 = Math.hypot(v2x, v2y) || 1
		const r = Math.min(radius, len1 * 0.35, len2 * 0.35)

		const s1x = p1.x + (v1x / len1) * r
		const s1y = p1.y + (v1y / len1) * r
		const s2x = p1.x + (v2x / len2) * r
		const s2y = p1.y + (v2y / len2) * r

		if (i === 0) ctx.moveTo(s1x, s1y)
		else ctx.lineTo(s1x, s1y)
		ctx.quadraticCurveTo(p1.x, p1.y, s2x, s2y)
	}
	ctx.closePath()
}

function drawIosPlayIcon(ctx, cx, cy, size, color) {
	ctx.save()
	ctx.fillStyle = color
	const h = size
	const w = size * 0.86
	const offsetX = size * 0.08
	const pts = [
		{ x: cx - w * 0.45 + offsetX, y: cy - h * 0.5 },
		{ x: cx + w * 0.55 + offsetX, y: cy },
		{ x: cx - w * 0.45 + offsetX, y: cy + h * 0.5 }
	]
	drawRoundedPolygon(ctx, pts, size * 0.14)
	ctx.fill()
	ctx.restore()
}

function drawIosSkipIcon(ctx, cx, cy, size, dir, color) {
	ctx.save()
	ctx.fillStyle = color
	const triW = size * 0.52
	const triH = size * 0.78
	const gap = size * 0.44

	for (const shift of [-gap / 2, gap / 2]) {
		const tx = cx + shift * dir
		const pts = dir > 0
			? [
				{ x: tx - triW * 0.5, y: cy - triH * 0.5 },
				{ x: tx + triW * 0.5, y: cy },
				{ x: tx - triW * 0.5, y: cy + triH * 0.5 }
			]
			: [
				{ x: tx + triW * 0.5, y: cy - triH * 0.5 },
				{ x: tx - triW * 0.5, y: cy },
				{ x: tx + triW * 0.5, y: cy + triH * 0.5 }
			]
		drawRoundedPolygon(ctx, pts, size * 0.09)
		ctx.fill()
	}

	const barW = Math.max(3, size * 0.11)
	const barH = triH * 0.92
	const barX = dir > 0
		? cx + (gap / 2) + triW * 0.52
		: cx - (gap / 2) - triW * 0.52 - barW
	roundRect(ctx, barX, cy - barH / 2, barW, barH, barW / 2)
	ctx.fill()
	ctx.restore()
}

function drawIosAirplayIcon(ctx, cx, cy, size, color) {
	ctx.save()
	ctx.strokeStyle = color
	ctx.fillStyle = color
	ctx.lineWidth = 2.2
	ctx.lineCap = 'round'

	for (const r of [size * 0.22, size * 0.38, size * 0.54]) {
		ctx.beginPath()
		ctx.arc(cx, cy - 2, r, Math.PI * 0.78, Math.PI * 0.22, false)
		ctx.stroke()
	}

	const pts = [
		{ x: cx, y: cy + 1 },
		{ x: cx + size * 0.34, y: cy + size * 0.52 },
		{ x: cx - size * 0.34, y: cy + size * 0.52 }
	]
	drawRoundedPolygon(ctx, pts, 2)
	ctx.fill()
	ctx.restore()
}

function roundRect(ctx, x, y, w, h, r) {
	const rad = Math.min(r, w / 2, h / 2)
	ctx.beginPath()
	ctx.moveTo(x + rad, y)
	ctx.arcTo(x + w, y, x + w, y + h, rad)
	ctx.arcTo(x + w, y + h, x, y + h, rad)
	ctx.arcTo(x, y + h, x, y, rad)
	ctx.arcTo(x, y, x + w, y, rad)
	ctx.closePath()
}

function fitText(ctx, text, maxWidth) {
	const s = String(text || '-')
	if (ctx.measureText(s).width <= maxWidth) return s
	let low = 0
	let high = s.length
	while (low < high) {
		const mid = Math.ceil((low + high) / 2)
		if (ctx.measureText(s.slice(0, mid) + '...').width <= maxWidth) low = mid
		else high = mid - 1
	}
	return s.slice(0, Math.max(1, low)) + '...'
}

function formatTimeSec(sec) {
	const s = Math.max(0, Math.floor(Number(sec) || 0))
	const m = Math.floor(s / 60)
	const rem = s % 60
	return `${m}:${String(rem).padStart(2, '0')}`
}

async function ensureIosFonts() {
	if (fontsLoaded) return
	try {
		fs.mkdirSync(FONT_DIR, { recursive: true })
		const fontSources = [
			{
				file: 'PlusJakartaSans-Bold.ttf',
				urls: [
					'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/plusjakartasans/PlusJakartaSans%5Bwght%5D.ttf',
					'https://raw.githubusercontent.com/google/fonts/main/ofl/plusjakartasans/PlusJakartaSans%5Bwght%5D.ttf'
				]
			},
			{
				file: 'Inter-Variable.ttf',
				urls: [
					'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf',
					'https://raw.githubusercontent.com/google/fonts/main/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf'
				]
			}
		]

		for (const item of fontSources) {
			const targetPath = path.join(FONT_DIR, item.file)
			if (!fs.existsSync(targetPath) || fs.statSync(targetPath).size < 10000) {
				for (const url of item.urls) {
					try {
						const res = await fetch(url, { signal: AbortSignal.timeout(10000) })
						if (res.ok) {
							const buf = Buffer.from(await res.arrayBuffer())
							if (buf.length > 20000) {
								fs.writeFileSync(targetPath, buf)
								break
							}
						}
					} catch {}
				}
			}
			if (fs.existsSync(targetPath) && fs.statSync(targetPath).size > 20000) {
				GlobalFonts.registerFromPath(targetPath, 'SFPro')
			}
		}

		const sysFonts = [
			'/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
			'/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
			'/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
			'/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
			'/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
			'/usr/share/fonts/TTF/DejaVuSans.ttf'
		]
		for (const sf of sysFonts) {
			if (fs.existsSync(sf)) {
				try { GlobalFonts.registerFromPath(sf, 'SysSans') } catch {}
			}
		}

		fontsLoaded = true
	} catch {}
}

const removeDirSafe = (dir) => {
	if (!dir) return
	try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
}

const cleanupAllTemp = () => {
	const now = Date.now()
	for (const [key, val] of statusStorage) {
		if (!val || val.expiresAt <= now) {
			removeDirSafe(val?.workDir)
			statusStorage.delete(key)
		}
	}
	try {
		if (fs.existsSync(TMP_BASE)) {
			for (const entry of fs.readdirSync(TMP_BASE)) {
				if (entry === 'fonts') continue
				const full = path.join(TMP_BASE, entry)
				if (fs.statSync(full).mtimeMs < now - STATUS_TTL) {
					removeDirSafe(full)
				}
			}
		}
	} catch {}
}

cleanupAllTemp()

const findYtdlp = () => {
	try { execSync('which yt-dlp', { stdio: 'ignore' }); return 'yt-dlp' } catch {}
	const candidates = [
		path.join(process.cwd(), 'yt-dlp'),
		path.join(process.cwd(), 'bin', 'yt-dlp'),
		'/home/xez/.local/bin/yt-dlp',
		'/home/container/yt-dlp',
		'/usr/local/bin/yt-dlp',
		'/usr/bin/yt-dlp'
	]
	for (const p of candidates) {
		if (fs.existsSync(p)) {
			try { fs.accessSync(p, fs.constants.X_OK); return p } catch {}
		}
	}
	return null
}

const YTDLP_BIN = findYtdlp()

const findTag = (node, tag) => {
	if (!node || typeof node !== 'object') return null
	if (Array.isArray(node)) {
		for (const child of node) {
			const hit = findTag(child, tag)
			if (hit) return hit
		}
		return null
	}
	if (node.tag === tag) return node
	return findTag(node.content, tag)
}

const fetchBuffer = async (url, timeout = 25000) => {
	const res = await fetch(url, {
		headers: {
			'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
		},
		signal: AbortSignal.timeout(timeout)
	})
	if (!res.ok) throw new Error(`HTTP ${res.status}`)
	const buf = Buffer.from(await res.arrayBuffer())
	if (!buf.length) throw new Error('Buffer kosong')
	return buf
}

const runFfmpeg = (args, timeoutMs = 120000) => new Promise((resolve, reject) => {
	const proc = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'ignore', 'pipe'] })
	let stderr = ''
	proc.stderr.on('data', d => {
		if (stderr.length < 2500) stderr += d.toString()
	})
	const timer = setTimeout(() => {
		try { proc.kill('SIGKILL') } catch {}
		reject(new Error('Proses render video timeout'))
	}, timeoutMs)
	proc.on('error', err => {
		clearTimeout(timer)
		reject(err)
	})
	proc.on('close', code => {
		clearTimeout(timer)
		if (code === 0) resolve()
		else reject(new Error(`FFmpeg gagal (${code}): ${stderr.slice(-200)}`))
	})
})

const probeDuration = (filePath) => new Promise((resolve) => {
	const proc = spawn(FFMPEG_BIN, ['-i', filePath], { stdio: ['ignore', 'ignore', 'pipe'] })
	let stderr = ''
	proc.stderr.on('data', d => {
		if (stderr.length < 4000) stderr += d.toString()
	})
	const timer = setTimeout(() => {
		try { proc.kill('SIGKILL') } catch {}
		resolve(DEFAULT_DURATION)
	}, 10000)
	proc.on('error', () => {
		clearTimeout(timer)
		resolve(DEFAULT_DURATION)
	})
	proc.on('close', () => {
		clearTimeout(timer)
		const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
		if (match) {
			const total = Number(match[1]) * 3600 + Number(match[2]) * 60 + parseFloat(match[3])
			return resolve(total || DEFAULT_DURATION)
		}
		resolve(DEFAULT_DURATION)
	})
})

const searchYouTube = async (query) => {
	const searchFn = yts.default || yts
	const isUrl = /^https?:\/\/(?:(?:www|m)\.)?(?:youtube\.com|youtu\.be)\//i.test(query)

	if (isUrl) {
		const idMatch = query.match(/(?:v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/)
		if (idMatch) {
			const info = await searchFn({ videoId: idMatch[1] }).catch(() => null)
			if (info?.title) {
				return {
					videoId: info.videoId || idMatch[1],
					url: info.url || query,
					title: info.title,
					artist: info.author?.name || 'YouTube Music',
					duration: Number(info.seconds) || DEFAULT_DURATION,
					thumbnail: info.thumbnail || info.image || `https://i.ytimg.com/vi/${idMatch[1]}/hqdefault.jpg`
				}
			}
		}
		return {
			videoId: String(Date.now()),
			url: query,
			title: 'YouTube Audio',
			artist: global.namaBot || 'Music Status',
			duration: DEFAULT_DURATION,
			thumbnail: global.thumbnail || ''
		}
	}

	const result = await searchFn(query)
	const videos = result?.videos || []
	if (!videos.length) throw new Error(`Lagu "${query}" tidak ditemukan di YouTube.`)

	const top = videos[0]
	return {
		videoId: top.videoId || String(Date.now()),
		url: top.url,
		title: top.title || query,
		artist: top.author?.name || 'Unknown Artist',
		duration: Number(top.seconds) || DEFAULT_DURATION,
		thumbnail: top.thumbnail || top.image || ''
	}
}

const downloadYoutubeAudio = (url, workDir) => new Promise((resolve, reject) => {
	if (!YTDLP_BIN) return reject(new Error('Binary yt-dlp tidak ditemukan di server.'))

	const outTpl = path.join(workDir, 'audio.%(ext)s')
	const args = [
		url,
		'-f', 'bestaudio/best/b',
		'--max-filesize', '50M',
		'--no-cache-dir',
		'--no-part',
		'-o', outTpl,
		'--no-playlist',
		'--no-warnings',
		'--no-check-certificate',
		'--js-runtimes', 'node',
		'--socket-timeout', '30',
		'--retries', '3',
		'--no-progress'
	]

	if (fs.existsSync(COOKIE_FILE)) args.push('--cookies', COOKIE_FILE)

	const proc = spawn(YTDLP_BIN, args, {
		stdio: ['ignore', 'pipe', 'pipe'],
		env: { ...process.env, TMPDIR: workDir, TEMP: workDir, TMP: workDir }
	})

	let stderr = ''
	proc.stderr.on('data', d => {
		if (stderr.length < 2000) stderr += d.toString()
	})
	const timer = setTimeout(() => {
		try { proc.kill('SIGKILL') } catch {}
		reject(new Error('Download audio YouTube timeout'))
	}, 90000)

	proc.on('error', err => {
		clearTimeout(timer)
		reject(new Error(`yt-dlp gagal: ${err.message}`))
	})

	proc.on('close', code => {
		clearTimeout(timer)
		if (code !== 0) {
			const msg = stderr.split('\n').filter(Boolean).slice(-2).join(' | ')
			return reject(new Error(`yt-dlp (${code}): ${msg || 'Gagal unduh audio'}`))
		}

		const files = fs.readdirSync(workDir).filter(f => f.startsWith('audio.'))
		if (!files.length) return reject(new Error('File audio hasil yt-dlp kosong atau terlalu besar.'))
		resolve(path.join(workDir, files[0]))
	})
})

const createIosMusicAssets = async ({ coverBuffer, title, artist, seconds, botName, ownerName }) => {
	await ensureIosFonts()

	const W = 720
	const H = 1280
	const F_FAM = `"SFPro", "SysSans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`

	const blurredBg = await sharp(coverBuffer)
		.resize(W, H, { fit: 'cover', position: 'center' })
		.blur(55)
		.modulate({ brightness: 0.45, saturation: 1.4 })
		.png()
		.toBuffer()

	const squareCover = await sharp(coverBuffer)
		.resize(528, 528, { fit: 'cover', position: 'center' })
		.png()
		.toBuffer()

	const [bgImg, coverImg] = await Promise.all([
		loadImage(blurredBg),
		loadImage(squareCover)
	])

	const cardX = 48
	const cardY = 124
	const cardW = 624
	const cardH = 1032
	const padX = 96
	const innerW = 528

	const trackX = padX
	const trackY = 824
	const trackW = innerW
	const trackH = 7

	const drawBackdropAndCard = (ctx) => {
		ctx.drawImage(bgImg, 0, 0, W, H)

		const bgGrad = ctx.createLinearGradient(0, 0, 0, H)
		bgGrad.addColorStop(0, 'rgba(10, 10, 15, 0.3)')
		bgGrad.addColorStop(0.5, 'rgba(10, 10, 15, 0.45)')
		bgGrad.addColorStop(1, 'rgba(8, 8, 12, 0.75)')
		ctx.fillStyle = bgGrad
		ctx.fillRect(0, 0, W, H)

		ctx.save()
		ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
		ctx.shadowBlur = 45
		ctx.shadowOffsetY = 20
		roundRect(ctx, cardX, cardY, cardW, cardH, 46)
		ctx.fillStyle = 'rgba(22, 22, 26, 0.62)'
		ctx.fill()
		ctx.restore()

		roundRect(ctx, cardX, cardY, cardW, cardH, 46)
		ctx.lineWidth = 1.5
		ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
		ctx.stroke()
	}

	const buildIosPlayerCanvas = async (cutoutMode = true, staticProgress = 0.42) => {
		const canvas = createCanvas(W, H)
		const ctx = canvas.getContext('2d')

		drawBackdropAndCard(ctx)

		roundRect(ctx, W / 2 - 22, cardY + 20, 44, 5, 2.5)
		ctx.fillStyle = 'rgba(255, 255, 255, 0.32)'
		ctx.fill()

		const artX = padX
		const artY = 166
		const artSize = 528

		ctx.save()
		ctx.shadowColor = 'rgba(0, 0, 0, 0.52)'
		ctx.shadowBlur = 36
		ctx.shadowOffsetY = 16
		roundRect(ctx, artX, artY, artSize, artSize, 26)
		ctx.fillStyle = '#18181b'
		ctx.fill()
		ctx.restore()

		ctx.save()
		roundRect(ctx, artX, artY, artSize, artSize, 26)
		ctx.clip()
		ctx.drawImage(coverImg, artX, artY, artSize, artSize)
		ctx.restore()

		roundRect(ctx, artX, artY, artSize, artSize, 26)
		ctx.lineWidth = 1
		ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
		ctx.stroke()

		const cleanTitle = stripEmoji(title) || 'Unknown Track'
		const cleanArtist = stripEmoji(artist) || 'Unknown Artist'

		ctx.textAlign = 'left'
		ctx.textBaseline = 'alphabetic'
		ctx.fillStyle = '#ffffff'
		ctx.font = `bold 24px ${F_FAM}`
		ctx.fillText(fitText(ctx, cleanTitle, 412), padX, 746)

		ctx.fillStyle = 'rgba(255, 255, 255, 0.64)'
		ctx.font = `500 18px ${F_FAM}`
		ctx.fillText(fitText(ctx, cleanArtist, 412), padX, 776)

		const starCx = padX + innerW - 64
		const moreCx = padX + innerW - 18
		const btnCy = 754

		ctx.beginPath()
		ctx.arc(starCx, btnCy, 18, 0, Math.PI * 2)
		ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'
		ctx.fill()
		drawFaIcon(ctx, 'star', starCx, btnCy, 15, 'rgba(255, 255, 255, 0.9)', 576, 512)

		ctx.beginPath()
		ctx.arc(moreCx, btnCy, 18, 0, Math.PI * 2)
		ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'
		ctx.fill()
		ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
		for (const dx of [-5.5, 0, 5.5]) {
			ctx.beginPath()
			ctx.arc(moreCx + dx, btnCy, 2, 0, Math.PI * 2)
			ctx.fill()
		}

		if (cutoutMode) {
			ctx.save()
			ctx.globalCompositeOperation = 'destination-out'
			ctx.fillStyle = '#000000'
			roundRect(ctx, trackX, trackY, trackW, trackH, 3.5)
			ctx.fill()
			ctx.restore()
		} else {
			roundRect(ctx, trackX, trackY, trackW, trackH, 3.5)
			ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'
			ctx.fill()

			const activeW = Math.max(12, trackW * staticProgress)
			roundRect(ctx, trackX, trackY, activeW, trackH, 3.5)
			ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
			ctx.fill()

			ctx.beginPath()
			ctx.arc(trackX + activeW, trackY + trackH / 2, 7.5, 0, Math.PI * 2)
			ctx.fillStyle = '#ffffff'
			ctx.fill()
		}

		const timeY = 858
		ctx.textAlign = 'left'
		ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'
		ctx.font = `600 13px ${F_FAM}`
		ctx.fillText(cutoutMode ? '0:00' : formatTimeSec(seconds * staticProgress), trackX, timeY)

		const pillW = 108
		const pillH = 22
		const pillX = W / 2 - pillW / 2
		const pillY = timeY - 15
		roundRect(ctx, pillX, pillY, pillW, pillH, 6)
		ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'
		ctx.fill()

		const waveHeights = [6, 11, 8, 13, 7]
		waveHeights.forEach((h, idx) => {
			roundRect(ctx, pillX + 13 + idx * 4.2, pillY + 11 - h / 2, 2.2, h, 1.1)
			ctx.fillStyle = 'rgba(255, 255, 255, 0.88)'
			ctx.fill()
		})

		ctx.textAlign = 'left'
		ctx.fillStyle = 'rgba(255, 255, 255, 0.88)'
		ctx.font = `600 11.5px ${F_FAM}`
		ctx.fillText('Lossless', pillX + 39, timeY - 1)

		ctx.textAlign = 'right'
		ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'
		ctx.font = `600 13px ${F_FAM}`
		const remSec = cutoutMode ? seconds : Math.max(0, seconds - seconds * staticProgress)
		ctx.fillText(`-${formatTimeSec(remSec)}`, trackX + trackW, timeY)

		const ctrlY = 928

		drawIosSkipIcon(ctx, 214, ctrlY, 36, -1, 'rgba(255, 255, 255, 0.92)')

		ctx.save()
		ctx.beginPath()
		ctx.arc(W / 2, ctrlY, 46, 0, Math.PI * 2)
		ctx.fillStyle = 'rgba(255, 255, 255, 0.10)'
		ctx.fill()

		ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
		ctx.shadowBlur = 18
		ctx.shadowOffsetY = 6
		ctx.beginPath()
		ctx.arc(W / 2, ctrlY, 37, 0, Math.PI * 2)
		ctx.fillStyle = '#ffffff'
		ctx.fill()
		ctx.restore()

		drawIosPlayIcon(ctx, W / 2, ctrlY, 28, '#111115')

		drawIosSkipIcon(ctx, 506, ctrlY, 36, 1, 'rgba(255, 255, 255, 0.92)')

		const volCy = 1012
		drawFaIcon(ctx, 'volumeLow', padX + 9, volCy, 17, 'rgba(255, 255, 255, 0.52)', 448, 512)

		const volTrackX = padX + 32
		const volTrackW = innerW - 66
		const volTrackH = 7
		const volTrackY = volCy - volTrackH / 2
		roundRect(ctx, volTrackX, volTrackY, volTrackW, volTrackH, 3.5)
		ctx.fillStyle = 'rgba(255, 255, 255, 0.2)'
		ctx.fill()

		roundRect(ctx, volTrackX, volTrackY, volTrackW * 0.74, volTrackH, 3.5)
		ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
		ctx.fill()

		drawFaIcon(ctx, 'volumeHigh', padX + innerW - 11, volCy, 19, 'rgba(255, 255, 255, 0.52)', 640, 512)

		const botIconCy = 1068
		drawFaIcon(ctx, 'quote', 204, botIconCy, 19, 'rgba(255, 255, 255, 0.55)', 512, 512)
		drawIosAirplayIcon(ctx, W / 2, botIconCy - 2, 22, 'rgba(255, 255, 255, 0.9)')
		drawFaIcon(ctx, 'list', 516, botIconCy, 19, 'rgba(255, 255, 255, 0.55)', 512, 512)

		ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
		ctx.lineWidth = 1
		ctx.beginPath()
		ctx.moveTo(padX, 1102)
		ctx.lineTo(padX + innerW, 1102)
		ctx.stroke()

		const cleanBot = stripEmoji(botName || 'Alya AI')
		const cleanOwner = stripEmoji(ownerName || 'Nimzz')
		ctx.textAlign = 'center'
		ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'
		ctx.font = `600 12.5px ${F_FAM}`
		ctx.fillText(`${cleanBot}  •  SWGC V4 by ${cleanOwner}`, W / 2, 1129)

		return await canvas.encode('png')
	}

	const bgBaseCanvas = createCanvas(W, H)
	const bgBaseCtx = bgBaseCanvas.getContext('2d')
	drawBackdropAndCard(bgBaseCtx)
	bgBaseCtx.fillStyle = 'rgba(255, 255, 255, 0.22)'
	bgBaseCtx.fillRect(trackX - 4, trackY - 4, trackW + 8, trackH + 8)

	const fillCanvas = createCanvas(trackW, 20)
	const fillCtx = fillCanvas.getContext('2d')
	fillCtx.fillStyle = 'rgba(255, 255, 255, 0.95)'
	fillCtx.fillRect(0, 0, trackW, 20)

	const knobCanvas = createCanvas(20, 20)
	const knobCtx = knobCanvas.getContext('2d')
	knobCtx.beginPath()
	knobCtx.arc(10, 10, 7.5, 0, Math.PI * 2)
	knobCtx.fillStyle = '#ffffff'
	knobCtx.fill()

	const [fgCutoutPng, previewPng, bgBasePng, fillPng, knobPng] = await Promise.all([
		buildIosPlayerCanvas(true),
		buildIosPlayerCanvas(false, 0.42),
		bgBaseCanvas.encode('png'),
		fillCanvas.encode('png'),
		knobCanvas.encode('png')
	])

	return {
		fgCutoutPng,
		previewPng,
		bgBasePng,
		fillPng,
		knobPng
	}
}

const buildMusicPackage = async ({
	audioBuffer,
	youtubeUrl,
	coverBuffer,
	title,
	artist,
	songId,
	maxSeconds = DEFAULT_DURATION
}) => {
	fs.mkdirSync(TMP_BASE, { recursive: true })
	const workDir = fs.mkdtempSync(path.join(TMP_BASE, 'job-'))

	try {
		let audioPath
		if (audioBuffer) {
			audioPath = path.join(workDir, 'input_audio.bin')
			fs.writeFileSync(audioPath, audioBuffer)
		} else {
			try {
				audioPath = await downloadYoutubeAudio(youtubeUrl, workDir)
			} catch (ytErr) {
				const instabox = require('../../lib/instaboxClient')
				const ibRes = await instabox.offloadMedia(youtubeUrl, {
					type: 'audio',
					format: 'mp3',
					extractAudio: true
				}).catch(() => null)

				if (ibRes && ibRes.fileUrl) {
					audioPath = path.join(workDir, 'audio_instabox.mp3')
					await instabox.downloadFile(ibRes.fileUrl, audioPath)
					instabox.deleteRemoteFile(ibRes.account?.worker_url, ibRes.filename)
				} else {
					const { scrapeVideo } = require('../../lib/scrapers/scrape-ytdownloader')
					const ytRes = await scrapeVideo(youtubeUrl, { oembed: false, stream: true })
					const fmts = Array.isArray(ytRes?.formats) ? ytRes.formats : []
					const pick = fmts.find(f => /audio|mp3|m4a/i.test(f.kind || f.extension || '') && (f.download_url || f.stream_url))
						|| fmts.find(f => f.download_url || f.stream_url)
					const fallbackUrl = pick?.download_url || pick?.stream_url
					if (!fallbackUrl) throw ytErr
					const dlRes = await fetch(fallbackUrl, { signal: AbortSignal.timeout(60000) })
					if (!dlRes.ok) throw ytErr
					const buf = Buffer.from(await dlRes.arrayBuffer())
					if (!buf.length) throw ytErr
					audioPath = path.join(workDir, 'audio_fallback.m4a')
					fs.writeFileSync(audioPath, buf)
				}
			}
		}

		const rawDuration = await probeDuration(audioPath)
		const seconds = Math.min(
			MAX_DURATION,
			Math.max(5, Math.min(maxSeconds || DEFAULT_DURATION, Math.floor(rawDuration || DEFAULT_DURATION)))
		)

		const plainArtwork = await sharp(coverBuffer)
			.resize(480, 480, { fit: 'cover', position: 'center' })
			.jpeg({ quality: 85 })
			.toBuffer()

		const assets = await createIosMusicAssets({
			coverBuffer,
			title,
			artist,
			seconds,
			botName: global.namaBot || 'Alya AI',
			ownerName: global.namaOwner || 'Nimzz'
		})

		const bgPath = path.join(workDir, 'bg.png')
		const fillPath = path.join(workDir, 'fill.png')
		const fgPath = path.join(workDir, 'fg.png')
		const knobPath = path.join(workDir, 'knob.png')
		const previewPath = path.join(workDir, 'preview.png')

		fs.writeFileSync(bgPath, assets.bgBasePng)
		fs.writeFileSync(fillPath, assets.fillPng)
		fs.writeFileSync(fgPath, assets.fgCutoutPng)
		fs.writeFileSync(knobPath, assets.knobPng)
		fs.writeFileSync(previewPath, assets.previewPng)

		const mediaKey = crypto.randomBytes(32)
		const expanded = Buffer.from(
			crypto.hkdfSync('sha256', mediaKey, Buffer.alloc(32), Buffer.from('WhatsApp Music Artwork Keys'), 112)
		)
		const iv = expanded.subarray(0, 16)
		const cipherKey = expanded.subarray(16, 48)
		const macKey = expanded.subarray(48, 80)

		const cipher = crypto.createCipheriv('aes-256-cbc', cipherKey, iv)
		const enc = Buffer.concat([cipher.update(plainArtwork), cipher.final()])
		const mac = crypto.createHmac('sha256', macKey).update(iv).update(enc).digest().subarray(0, 10)
		const ciphertext = Buffer.concat([enc, mac])

		const shaPlain = crypto.createHash('sha256').update(plainArtwork).digest()
		const shaEnc = crypto.createHash('sha256').update(ciphertext).digest()
		const artToken = toB64Url(shaEnc)

		const videoPath = path.join(workDir, 'status_card.mp4')
		const durExpr = Math.max(1, seconds)

		const filterIosScrubber =
			`[0:v][1:v]overlay=x='96-528+528*min(t/${durExpr},1)':y=818[b1];` +
			`[b1][2:v]overlay=0:0[b2];` +
			`[b2][3:v]overlay=x='86+528*min(t/${durExpr},1)':y=818,format=yuv420p[v]`

		try {
			await runFfmpeg([
				'-y',
				'-threads', '2',
				'-loop', '1', '-framerate', '10', '-i', bgPath,
				'-loop', '1', '-framerate', '10', '-i', fillPath,
				'-loop', '1', '-framerate', '10', '-i', fgPath,
				'-loop', '1', '-framerate', '10', '-i', knobPath,
				'-i', audioPath,
				'-t', String(seconds),
				'-filter_complex', filterIosScrubber,
				'-map', '[v]',
				'-map', '4:a:0',
				'-c:v', 'libx264',
				'-preset', 'ultrafast',
				'-crf', '27',
				'-r', '10',
				'-pix_fmt', 'yuv420p',
				'-c:a', 'aac',
				'-b:a', '96k',
				'-ar', '44100',
				'-shortest',
				'-movflags', '+faststart',
				videoPath
			])
		} catch {
			await runFfmpeg([
				'-y',
				'-threads', '1',
				'-loop', '1',
				'-framerate', '1',
				'-i', previewPath,
				'-i', audioPath,
				'-t', String(seconds),
				'-map', '0:v:0',
				'-map', '1:a:0',
				'-c:v', 'libx264',
				'-preset', 'ultrafast',
				'-tune', 'stillimage',
				'-crf', '28',
				'-r', '10',
				'-pix_fmt', 'yuv420p',
				'-c:a', 'aac',
				'-b:a', '96k',
				'-ar', '44100',
				'-shortest',
				'-movflags', '+faststart',
				videoPath
			])
		}

		for (const f of [audioPath, bgPath, fillPath, fgPath, knobPath, previewPath]) {
			try { fs.unlinkSync(f) } catch {}
		}

		return {
			workDir,
			videoPath,
			plainArtwork,
			previewCard: assets.previewPng,
			ciphertext,
			artToken,
			shaPlain,
			shaEnc,
			mediaKey,
			seconds,
			title,
			artist,
			songId: String(songId || '712910459726731')
		}
	} catch (err) {
		removeDirSafe(workDir)
		throw err
	}
}

const uploadMusicArtwork = async (sock, pkg) => {
	let lastStatus = 0
	const contentTypes = ['application/octet-stream', 'image/jpeg']

	for (let i = 0; i < 6; i++) {
		try {
			const mcRes = await sock.query({
				tag: 'iq',
				attrs: { type: 'set', xmlns: 'w:m', to: 's.whatsapp.net' },
				content: [{ tag: 'media_conn', attrs: {} }]
			})
			const mc = findTag(mcRes, 'media_conn')
			if (!mc?.attrs?.auth) continue

			const hosts = (mc.content || [])
				.filter(n => n?.tag === 'host')
				.map(n => n.attrs?.hostname)
				.filter(Boolean)

			if (!hosts.length) continue

			const host = hosts[i % hosts.length]
			const ctype = contentTypes[i % contentTypes.length]
			const url = `https://${host}/newsletter/newsletter-music-artwork/${pkg.artToken}?auth=${encodeURIComponent(mc.attrs.auth)}&token=${pkg.artToken}`

			const up = await fetch(url, {
				method: 'POST',
				headers: {
					'Origin': 'https://web.whatsapp.com',
					'Referer': 'https://web.whatsapp.com/',
					'Content-Type': ctype
				},
				body: pkg.ciphertext
			})
			lastStatus = up.status
			if (up.status === 200) {
				const json = await up.json().catch(() => null)
				const directPath = json?.direct_path || json?.directPath
				if (directPath) {
					return {
						direct_path: directPath,
						url: json.url || `https://${host}${directPath}`
					}
				}
			}
		} catch {}
		await sleep(1000)
	}
	throw new Error(`Gagal upload music artwork ke server WhatsApp (HTTP ${lastStatus || 'timeout'})`)
}

const wrapGroupStatus = (content) => {
	for (const key of ['groupStatusMessageV2', 'groupStatusMessage']) {
		const wrapped = proto.Message.fromObject({
			[key]: { message: content }
		})
		if (wrapped?.[key]?.message) return wrapped
	}
	throw new Error('Versi Baileys tidak mendukung groupStatusMessage.')
}

const sendGroupMusicStatus = async ({ sock, jid, pkg, artwork, caption }) => {
	const userJid = sock.decodeJid ? sock.decodeJid(sock.user.id) : sock.user.id
	const statusContent = await generateWAMessageContent(
		{
			video: { url: pkg.videoPath },
			...(caption ? { caption } : {})
		},
		{
			upload: sock.waUploadToServer,
			mediaUploadTimeoutMs: 120000,
			jid
		}
	)

	const videoNode = statusContent.videoMessage
	videoNode.contextInfo = {
		...(videoNode.contextInfo || {}),
		statusSourceType: 1,
		statusAttributions: [
			{
				type: 3,
				music: {
					authorName: pkg.artist,
					songId: pkg.songId,
					title: pkg.title,
					author: pkg.artist,
					artistAttribution: '',
					isExplicit: false
				}
			}
		]
	}

	videoNode.annotations = [
		{
			embeddedContent: {
				embeddedMusic: {
					songId: pkg.songId,
					author: pkg.artist,
					title: pkg.title,
					artistAttribution: '',
					isExplicit: false,
					musicSongStartTimeInMs: 0,
					derivedContentStartTimeInMs: 0,
					overlapDurationInMs: pkg.seconds * 1000,
					artworkDirectPath: artwork.direct_path,
					artworkUrl: artwork.url,
					artworkSha256: pkg.shaPlain,
					artworkEncSha256: pkg.shaEnc,
					artworkMediaKey: pkg.mediaKey
				}
			},
			embeddedAction: true
		}
	]

	const groupStatus = wrapGroupStatus(statusContent)
	const msg = generateWAMessageFromContent(jid, groupStatus, { userJid })

	await sock.relayMessage(jid, msg.message, {
		messageId: msg.key.id
	})

	return msg
}

const resolveGroupJid = async (sock, target) => {
	const invite = target.match(/chat\.whatsapp\.com\/([0-9A-Za-z_-]+)/i)
	if (invite) {
		const info = await sock.groupGetInviteInfo(invite[1])
		if (!info?.id) throw new Error('ID grup dari link tidak ditemukan.')
		return info.id
	}
	const jid = /^\d+$/.test(target) ? `${target}@g.us` : target
	if (!jid.endsWith('@g.us')) throw new Error('Target grup tidak valid.')
	return jid
}

function unwrapMsg(m) {
	if (!m || typeof m !== 'object') return null
	if (m.ephemeralMessage?.message) return unwrapMsg(m.ephemeralMessage.message)
	if (m.viewOnceMessage?.message) return unwrapMsg(m.viewOnceMessage.message)
	if (m.viewOnceMessageV2?.message) return unwrapMsg(m.viewOnceMessageV2.message)
	if (m.documentWithCaptionMessage?.message) return unwrapMsg(m.documentWithCaptionMessage.message)
	return m
}

const downloadQuoted = async (quoted, sock) => {
	const buf = await downloadMediaMessage(
		quoted.rawMsg,
		'buffer',
		{},
		{ reuploadRequest: sock?.updateMediaMessage }
	)
	if (Buffer.isBuffer(buf) && buf.length) return buf
	throw new Error('Gagal mengunduh media yang di-reply.')
}

const runSwgcV4 = async (m, { sock, text, usedPrefix, command, reply }) => {
	cleanupAllTemp()

	const rawArgs = String(text || '')
		.split('|')
		.map(v => v.trim())
		.filter(Boolean)

	let target = ''
	let token = ''
	const freeArgs = []

	for (const arg of rawArgs) {
		if (arg.startsWith('sw4_')) {
			token = arg.slice(4)
		} else if (/^(all|semua)$/i.test(arg)) {
			target = 'all'
		} else if (/chat\.whatsapp\.com\//i.test(arg) || /@g\.us$/i.test(arg) || /^\d{10,25}$/.test(arg)) {
			target = arg
		} else {
			freeArgs.push(arg)
		}
	}

	const p = usedPrefix || '.'

	if (!token) {
		const quoted = m.quoted || null
		const qMime = String((quoted?.msg || quoted)?.mimetype || quoted?.mimetype || '').toLowerCase()
		const isQuotedImage = qMime.includes('image')
		const isQuotedAudioVideo = qMime.includes('audio') || qMime.includes('video')

		if (!freeArgs.length && !isQuotedAudioVideo) {
			return reply(
				`╭─ • 「 *SWGC V4 — iOS MUSIC PLAYER* 」\n` +
				`│ Buat Status Grup dengan Video iOS Music Player (1 Menit).\n` +
				`│\n` +
				`│ *1. Cari Lagu YouTube:*\n` +
				`│ ${p}${command} Date a Live sweet ARMS\n` +
				`│ ${p}${command} <judul/url> | <caption> | <durasi>\n` +
				`│\n` +
				`│ *2. Custom Cover (Reply Foto):*\n` +
				`│ Reply foto + ${p}${command} <judul lagu>\n` +
				`│\n` +
				`│ *3. Custom Audio (Reply Audio/Video):*\n` +
				`│ Reply audio + ${p}${command} Judul | Artis | Caption\n` +
				`│\n` +
				`│ *4. Langsung Broadcast:*\n` +
				`│ ${p}${command} all | Date a Live sweet ARMS\n` +
				`╰───────────────`
			)
		}

		await m.react?.('⏳').catch(() => {})

		try {
			let pkg
			let caption = ''

			if (isQuotedAudioVideo) {
				const audioBuf = await downloadQuoted(quoted, sock)
				const title = freeArgs[0] || 'Custom Music'
				const artist = freeArgs[1] || global.namaBot || 'Alya AI'
				caption = freeArgs[2] || ''
				const durSec = Number(freeArgs[3]) || DEFAULT_DURATION

				let coverBuf = null
				if (global.thumbnail) {
					coverBuf = await fetchBuffer(global.thumbnail).catch(() => null)
				}
				if (!coverBuf) throw new Error('Thumbnail default tidak tersedia.')

				pkg = await buildMusicPackage({
					audioBuffer: audioBuf,
					coverBuffer: coverBuf,
					title,
					artist,
					songId: String(Date.now()),
					maxSeconds: durSec
				})
			} else {
				const query = freeArgs[0]
				caption = freeArgs[1] || ''
				const durSec = Number(freeArgs[2]) || DEFAULT_DURATION

				const ytInfo = await searchYouTube(query)

				let coverBuf = null
				if (isQuotedImage) {
					coverBuf = await downloadQuoted(quoted, sock).catch(() => null)
				}
				if (!coverBuf && ytInfo.thumbnail) {
					coverBuf = await fetchBuffer(ytInfo.thumbnail).catch(() => null)
				}
				if (!coverBuf && global.thumbnail) {
					coverBuf = await fetchBuffer(global.thumbnail).catch(() => null)
				}
				if (!coverBuf) throw new Error('Gagal mengambil gambar cover lagu.')

				pkg = await buildMusicPackage({
					youtubeUrl: ytInfo.url,
					coverBuffer: coverBuf,
					title: ytInfo.title,
					artist: ytInfo.artist,
					songId: ytInfo.videoId,
					maxSeconds: durSec
				})
			}

			if (!target) {
				const groupsData = await sock.groupFetchAllParticipating()
				const groupList = Object.values(groupsData || {})
				if (!groupList.length) {
					removeDirSafe(pkg.workDir)
					throw new Error('Bot belum tergabung di grup mana pun.')
				}

				const newToken = `${String(m.sender).replace(/[^0-9A-Za-z]/g, '').slice(-8)}_${Date.now().toString(36)}`
				statusStorage.set(newToken, {
					pkg,
					workDir: pkg.workDir,
					caption,
					expiresAt: Date.now() + STATUS_TTL
				})

				const rows = [
					{
						title: '📢 Kirim ke Semua Grup',
						description: `Broadcast Music SW ke ${groupList.length} grup sekaligus`,
						id: `${p}${command} all|sw4_${newToken}`
					},
					...groupList.slice(0, 49).map(g => {
						const subject = g.subject || 'Tanpa Nama'
						return {
							title: subject.length > 24 ? `${subject.slice(0, 24)}...` : subject,
							description: 'Upload Music SW ke grup ini',
							id: `${p}${command} ${g.id}|sw4_${newToken}`
						}
					})
				]

				const preparedThumb = await prepareWAMessageMedia(
					{ image: pkg.previewCard || pkg.plainArtwork },
					{ upload: sock.waUploadToServer }
				).catch(() => null)

				const previewBody =
					`🎵 *Judul:* ${pkg.title}\n` +
					`🎤 *Artis:* ${pkg.artist}\n` +
					`⏱️ *Durasi:* ${pkg.seconds} detik\n` +
					(caption ? `📝 *Caption:* ${caption}\n` : '') +
					`\nPilih grup tujuan di bawah untuk memposting iOS Music Player Status:`

				const selectMsg = generateWAMessageFromContent(
					m.chat,
					{
						viewOnceMessage: {
							message: {
								messageContextInfo: {
									deviceListMetadata: {},
									deviceListMetadataVersion: 2
								},
								interactiveMessage: {
									header: {
										title: '🎶 SWGC V4 — iOS MUSIC PLAYER',
										subtitle: global.namaBot || 'Music Status',
										hasMediaAttachment: !!preparedThumb?.imageMessage,
										...(preparedThumb?.imageMessage ? { imageMessage: preparedThumb.imageMessage } : {})
									},
									body: { text: previewBody },
									footer: { text: global.wm || 'Powered by Alya AI • By Nimzz' },
									nativeFlowMessage: {
										buttons: [
											{
												name: 'single_select',
												buttonParamsJson: JSON.stringify({
													title: 'Pilih Group Tujuan 🎯',
													sections: [
														{
															title: `Daftar Grup (${groupList.length})`,
															rows
														}
													]
												})
											}
										],
										messageParamsJson: JSON.stringify({
											bottom_sheet: { in_thread_buttons_limit: 1 }
										})
									}
								}
							}
						}
					},
					{ userJid: sock.user.id, quoted: m }
				)

				await m.react?.('✅').catch(() => {})
				return sock.relayMessage(m.chat, selectMsg.message, { messageId: selectMsg.key.id })
			}

			token = `${Date.now().toString(36)}`
			statusStorage.set(token, {
				pkg,
				workDir: pkg.workDir,
				caption,
				expiresAt: Date.now() + STATUS_TTL
			})
		} catch (err) {
			console.error('[SWGCV4 PREPARE]', err)
			await m.react?.('❌').catch(() => {})
			return reply(`❌ Gagal menyiapkan Music Status:\n> ${err.message}`)
		}
	}

	const saved = statusStorage.get(token)
	if (!saved || saved.expiresAt <= Date.now()) {
		removeDirSafe(saved?.workDir)
		statusStorage.delete(token)
		return reply(`❌ Sesi SWGC V4 sudah kedaluwarsa. Jalankan ulang *${p}${command} <judul lagu>*.`)
	}

	await m.react?.('⏳').catch(() => {})

	try {
		const artwork = await uploadMusicArtwork(sock, saved.pkg)

		if (target === 'all') {
			const groupsData = await sock.groupFetchAllParticipating()
			const groupIds = Object.keys(groupsData || {})
			if (!groupIds.length) throw new Error('Bot belum tergabung di grup mana pun.')

			await reply(`⏳ Mengirim Music Status (*${saved.pkg.title}*) ke *${groupIds.length} grup*...`)

			let okCount = 0
			let failCount = 0

			for (const jid of groupIds) {
				try {
					await sendGroupMusicStatus({
						sock,
						jid,
						pkg: saved.pkg,
						artwork,
						caption: saved.caption
					})
					okCount++
				} catch (e) {
					console.error(`[SWGCV4 ALL - ${jid}]`, e.message)
					failCount++
				}
				await sleep(2000)
			}

			removeDirSafe(saved.workDir)
			statusStorage.delete(token)
			await m.react?.('✅').catch(() => {})
			return reply(
				`✅ *Broadcast Music SW Selesai!*\n\n` +
				`🎵 *Lagu:* ${saved.pkg.title} - ${saved.pkg.artist}\n` +
				`🟢 *Sukses:* ${okCount} grup\n` +
				`🔴 *Gagal:* ${failCount} grup`
			)
		}

		const jid = await resolveGroupJid(sock, target)
		await sendGroupMusicStatus({
			sock,
			jid,
			pkg: saved.pkg,
			artwork,
			caption: saved.caption
		})

		removeDirSafe(saved.workDir)
		statusStorage.delete(token)
		await m.react?.('✅').catch(() => {})
		return reply(
			`✅ *Music Status Berhasil Diupload!*\n\n` +
			`🎵 *Lagu:* ${saved.pkg.title}\n` +
			`🎤 *Artis:* ${saved.pkg.artist}\n` +
			`⏱️ *Durasi:* ${saved.pkg.seconds}s\n` +
			`📍 *Group:* ${jid}`
		)
	} catch (err) {
		console.error('[SWGCV4 SEND]', err)
		removeDirSafe(saved?.workDir)
		statusStorage.delete(token)
		await m.react?.('❌').catch(() => {})
		return reply(`❌ Gagal upload Music Status:\n> ${err.message}`)
	}
}

module.exports = {
	name: 'swgcv4',
	aliases: ['swgc4', 'swgcmusic'],
	description: 'SWGC V4 — iOS Apple Music Player Status',
	category: 'owner',
	ownerOnly: true,
	async execute({ sock, from, msg, args = [], usedPrefix = '.', isOwner = false, sender }) {
		const reply = (t) => sock.sendMessage(from, { text: t }, { quoted: msg });
		if (!isOwner) return reply('❌ Fitur ini khusus Owner bot.');
		const realMsg = unwrapMsg(msg?.message);
		const qCtx = realMsg?.extendedTextMessage?.contextInfo || realMsg?.[Object.keys(realMsg || {})[0]]?.contextInfo;
		let rawQuoted = qCtx?.quotedMessage;
		if (!rawQuoted && global.messageCache && qCtx?.stanzaId) {
			const cached = global.messageCache.get(qCtx.stanzaId);
			if (cached) rawQuoted = cached.message || cached;
		}
		let quoted = null;
		if (rawQuoted) {
			const uq = unwrapMsg(rawQuoted);
			const qKey = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage'].find(k => uq?.[k]);
			if (qKey) {
				quoted = {
					mimetype: uq[qKey]?.mimetype || '',
					rawMsg: {
						key: { remoteJid: from, fromMe: false, id: qCtx?.stanzaId || msg.key.id, participant: qCtx?.participant || msg.key.participant },
						message: uq
					}
				};
			}
		}
		const m = {
			chat: from,
			sender: sender || msg?.key?.participant || from,
			key: msg?.key,
			quoted,
			react: (emoji) => sock.sendMessage(from, { react: { text: emoji, key: msg.key } })
		};
		const text = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
		return runSwgcV4(m, { sock, text, usedPrefix, command: 'swgcv4', reply });
	}
};
