'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');

const CONFIG_PATH = path.join(__dirname, '../../data/instabox.json');
const WORKER_SERVER_SRC = path.join(__dirname, 'instabox_worker_server.js');
const WORKER_UPLOADER_SRC = path.join(__dirname, '../services/tiktokStudioUploader.js');
const KEEPALIVE_INTERVAL_MS = 2 * 60 * 1000; // Cek tiap 2 menit agar jendela pre-warm 10 menit sebelum maxRunMinutes tidak pernah terlewat
const PREWARM_BEFORE_SUSPEND_MIN = 10;        // Bangunkan & sinkronkan mesin pengganti 10 menit sebelum maxRunMinutes habis
const BOTWAXEZ_ORDER = ['xez', 'xez2', 'xez5', 'xez6']; // Urutan rotasi tetap khusus botwaxez
const BOTWAXEZ_WORKERS = new Set(BOTWAXEZ_ORDER);

function loadConfig() {
    try {
        if (!fs.existsSync(CONFIG_PATH)) return { api_base_url: 'https://api.instabox.sh', accounts: [] };
        const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
        const data = JSON.parse(raw);
        const allAccounts = Array.isArray(data.accounts) ? data.accounts : [];
        const byName = new Map(allAccounts.map(a => [String(a.name || '').toLowerCase(), a]));
        const ordered = BOTWAXEZ_ORDER.map(n => byName.get(n)).filter(Boolean);
        return {
            api_base_url: data.api_base_url || 'https://api.instabox.sh',
            accounts: ordered
        };
    } catch (e) {
        return { api_base_url: 'https://api.instabox.sh', accounts: [] };
    }
}

function loadAccounts() {
    return loadConfig().accounts;
}

function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

const activeCache = new Map();     // acc.id -> timestamp
const cooldownMap = new Map();     // acc.id -> cooldownUntilMs
const syncedHashByAcc = new Map(); // acc.id -> combined sha256
let activeWorkerId = null;         // ID mesin yang sedang beroperasi saat ini
let prewarmInFlight = false;

async function getMachineInfo(acc, apiBase) {
    if (!acc?.api_key || !acc?.machine_id) return null;
    try {
        const res = await fetch(`${apiBase}/v1/machines/${acc.machine_id}`, {
            headers: { 'X-API-Key': acc.api_key, 'Accept': 'application/json' },
            signal: AbortSignal.timeout(5000)
        });
        if (!res.ok) return null;
        const info = await res.json();
        if (info?.cooldownUntil) {
            const cdMs = Date.parse(info.cooldownUntil);
            if (!Number.isNaN(cdMs)) cooldownMap.set(acc.id, cdMs);
        }
        return info;
    } catch (_) {
        return null;
    }
}

function isInCooldown(accId) {
    const until = cooldownMap.get(accId) || 0;
    return until > Date.now();
}

function getLocalWorkerHashes() {
    if (!fs.existsSync(WORKER_SERVER_SRC)) return null;
    const srvBuf = fs.readFileSync(WORKER_SERVER_SRC);
    const srvHash = crypto.createHash('sha256').update(srvBuf).digest('hex');
    const hasUploader = fs.existsSync(WORKER_UPLOADER_SRC);
    const uplBuf = hasUploader ? fs.readFileSync(WORKER_UPLOADER_SRC) : Buffer.alloc(0);
    const uplHash = hasUploader ? crypto.createHash('sha256').update(uplBuf).digest('hex') : 'none';
    return { srvBuf, srvHash, hasUploader, uplBuf, uplHash, combinedHash: `${srvHash}:${uplHash}` };
}

async function isWorkerUpToDate(acc, apiBase) {
    if (!acc?.api_key || !acc?.machine_id) return true;
    const local = getLocalWorkerHashes();
    if (!local) return true;
    if (syncedHashByAcc.get(acc.id) === local.combinedHash) return true;

    try {
        const checkCmd = [
            "sha256sum /data/instabox-tt-worker/server.js 2>/dev/null | awk '{print $1}'",
            "sha256sum /data/instabox-tt-worker/tiktokStudioUploader.js 2>/dev/null | awk '{print $1}'",
            "(systemctl is-active instabox-tt-worker 2>/dev/null || pgrep -f 'instabox-tt-worker/server.js' >/dev/null && echo active || echo inactive)"
        ].join('; ');

        const chkRes = await fetch(`${apiBase}/v1/machines/${acc.machine_id}/exec`, {
            method: 'POST',
            headers: { 'X-API-Key': acc.api_key, 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ cmd: checkCmd, timeoutSeconds: 20 }),
            signal: AbortSignal.timeout(25000)
        });
        if (!chkRes.ok) return true; // Avoid false-positive rotation on transient API hiccup
        const d = await chkRes.json();
        const lines = String(d.stdout || '').trim().split(/\r?\n/);
        const remSrv = (lines[0] || '').trim();
        const remUpl = (lines[1] || '').trim();
        const remState = (lines[2] || '').trim();
        const upToDate = remSrv === local.srvHash && (!local.hasUploader || remUpl === local.uplHash) && remState === 'active';
        if (upToDate) {
            syncedHashByAcc.set(acc.id, local.combinedHash);
        }
        return upToDate;
    } catch (_) {
        return true;
    }
}

async function syncWorkerIfNeeded(acc, apiBase, force = false) {
    if (!acc?.api_key || !acc?.machine_id) return false;
    const local = getLocalWorkerHashes();
    if (!local) return true;

    try {
        const { srvBuf, srvHash, hasUploader, uplBuf, uplHash, combinedHash } = local;

        if (!force && syncedHashByAcc.get(acc.id) === combinedHash) {
            return true;
        }

        const checkCmd = [
            "sha256sum /data/instabox-tt-worker/server.js 2>/dev/null | awk '{print $1}'",
            "sha256sum /data/instabox-tt-worker/tiktokStudioUploader.js 2>/dev/null | awk '{print $1}'",
            "(systemctl is-active instabox-tt-worker 2>/dev/null || pgrep -f 'instabox-tt-worker/server.js' >/dev/null && echo active || echo inactive)",
            "(command -v ffmpeg >/dev/null 2>&1 && echo has_ffmpeg || echo no_ffmpeg)"
        ].join('; ');

        const chkRes = await fetch(`${apiBase}/v1/machines/${acc.machine_id}/exec`, {
            method: 'POST',
            headers: { 'X-API-Key': acc.api_key, 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ cmd: checkCmd, timeoutSeconds: 20 }),
            signal: AbortSignal.timeout(25000)
        });
        let hasFfmpeg = true;
        if (chkRes.ok) {
            const d = await chkRes.json();
            const lines = String(d.stdout || '').trim().split(/\r?\n/);
            const remSrv = (lines[0] || '').trim();
            const remUpl = (lines[1] || '').trim();
            const remState = (lines[2] || '').trim();
            hasFfmpeg = (lines[3] || '').trim() === 'has_ffmpeg';
            const srvMatch = remSrv === srvHash;
            const uplMatch = !hasUploader || remUpl === uplHash;
            const activeMatch = remState === 'active';
            if (srvMatch && uplMatch && activeMatch && hasFfmpeg) {
                syncedHashByAcc.set(acc.id, combinedHash);
                return true;
            }
        }

        const srvGz = zlib.gzipSync(srvBuf).toString('base64');
        const uplGz = hasUploader ? zlib.gzipSync(uplBuf).toString('base64') : '';
        const syncCmd = [
            ...(hasFfmpeg ? [] : ['(command -v ffmpeg >/dev/null 2>&1 || (sudo apt-get update -qq && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg))']),
            'sudo mkdir -p /data/instabox-tt-worker/public /data/instabox-tt-worker/temp',
            'sudo chown -R user:user /data/instabox-tt-worker',
            `echo '${srvGz}' | base64 -d | gunzip > /data/instabox-tt-worker/server.js`,
            ...(uplGz ? [`echo '${uplGz}' | base64 -d | gunzip > /data/instabox-tt-worker/tiktokStudioUploader.js`] : []),
            'sudo systemctl restart instabox-tt-worker 2>/dev/null || (pkill -f "instabox-tt-worker/server.js" 2>/dev/null || true; nohup /usr/local/bin/node /data/instabox-tt-worker/server.js >/tmp/worker.log 2>&1 &)'
        ].join(' && ');

        const syncRes = await fetch(`${apiBase}/v1/machines/${acc.machine_id}/exec`, {
            method: 'POST',
            headers: { 'X-API-Key': acc.api_key, 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ cmd: syncCmd, timeoutSeconds: hasFfmpeg ? 45 : 120 }),
            signal: AbortSignal.timeout(hasFfmpeg ? 50000 : 125000)
        });
        if (syncRes.ok) {
            for (let w = 0; w < 5; w++) {
                await sleep(1000);
                try {
                    const ping = await fetch(`${acc.worker_url}/health`, { signal: AbortSignal.timeout(3000) });
                    if (ping.ok) break;
                } catch (_) {}
            }
            syncedHashByAcc.set(acc.id, combinedHash);
            console.log(`[INSTABOX-SYNC] Worker #${acc.id} (${acc.name}) berhasil disinkronkan & di-restart.`);
            return true;
        }
    } catch (e) {
        console.warn(`[INSTABOX-SYNC] Gagal sinkronisasi Machine #${acc.id}:`, e.message);
    }
    return false;
}

async function ensureMachineActive(acc, apiBase, forceCheck = false) {
    if (!acc.worker_url) return false;
    if (isInCooldown(acc.id)) return false;

    if (!forceCheck) {
        const lastSeen = activeCache.get(acc.id) || 0;
        if (Date.now() - lastSeen < 30000) {
            return true;
        }
    }

    try {
        const ping = await fetch(`${acc.worker_url}/health`, { signal: AbortSignal.timeout(3500) });
        if (ping.ok) {
            activeCache.set(acc.id, Date.now());
            return true;
        }
    } catch (_) {}

    if (!acc.api_key || !acc.machine_id) return false;

    try {
        console.log(`[INSTABOX-WORKER] Machine #${acc.id} (${acc.name}) tidak merespon/suspended, memeriksa status & mencoba resume...`);
        syncedHashByAcc.delete(acc.id);
        let needResume = true;
        const mData = await getMachineInfo(acc, apiBase);
        if (mData) {
            if (isInCooldown(acc.id)) {
                console.log(`[INSTABOX-WORKER] Machine #${acc.id} (${acc.name}) masih cooldown hingga ${mData.cooldownUntil}, dilewati.`);
                return false;
            }
            if (mData.state === 'running') needResume = false;
        }

        if (needResume) {
            const resumeRes = await fetch(`${apiBase}/v1/machines/${acc.machine_id}/resume`, {
                method: 'POST',
                headers: {
                    'X-API-Key': acc.api_key,
                    'Content-Type': 'application/json',
                    'Idempotency-Key': `resume_${acc.id}_${Date.now()}`
                }
            });
            if (!resumeRes.ok && resumeRes.status !== 409) return false;
        }

        // Tunggu VM siap lalu pastikan worker tersinkron ke versi terbaru sebelum dipakai
        for (let i = 0; i < 8; i++) {
            await sleep(2500);
            if (i === 2) {
                await syncWorkerIfNeeded(acc, apiBase, true);
            }
            try {
                const check = await fetch(`${acc.worker_url}/health`, { signal: AbortSignal.timeout(3000) });
                if (check.ok) {
                    if (!syncedHashByAcc.has(acc.id)) {
                        await syncWorkerIfNeeded(acc, apiBase, true);
                    }
                    activeCache.set(acc.id, Date.now());
                    return true;
                }
            } catch (_) {}
        }
    } catch (e) {
        console.warn(`[INSTABOX-WORKER] Resume error pada Machine #${acc.id}:`, e.message);
    }
    return false;
}

/**
 * Download file from worker URL to local file path
 */
async function downloadFile(fileUrl, localPath, options = {}) {
    const { timeout = 300000, sender = null } = options;
    const dir = path.dirname(localPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const res = await fetch(fileUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) BotWaxez-Client' },
        signal: AbortSignal.timeout(timeout)
    });

    if (!res.ok) {
        throw new Error(`Worker file download HTTP ${res.status}: ${res.statusText}`);
    }

    const fileStream = fs.createWriteStream(localPath);
    await pipeline(res.body, fileStream);

    if (sender && global.cancelledUsers?.has(sender)) {
        try { if (fs.existsSync(localPath)) fs.unlinkSync(localPath); } catch (_) {}
        throw new Error('Dibatalkan');
    }

    if (!fs.existsSync(localPath) || fs.statSync(localPath).size < 500) {
        throw new Error('File hasil unduhan worker korup atau kosong');
    }

    return true;
}

/**
 * Delete remote file from worker to immediately free worker disk space
 */
function deleteRemoteFile(workerUrl, filename) {
    if (!workerUrl || !filename) return;
    fetch(`${workerUrl}/files/${filename}`, { method: 'DELETE' }).catch(() => {});
}

// =============================================================================
//  PROXY POOL (hanya untuk worker backup)
// =============================================================================
const PROXY_FILE_PATH = path.join(__dirname, '../../data/venice_proxies.json');
const PROXY_MAX_AGE_MS = 30 * 60 * 1000;   // pool dianggap basi jika > 30 menit
const PROXY_PER_REQUEST = 3;               // jumlah proxy tercepat yang dikirim ke worker
const PROXY_SKIP_HOSTS = /(googlevideo\.com|youtube\.com|youtu\.be)/i; // URL terikat IP, proxy tidak berguna

// Batas beban: worker dipakai hanya jika activeJobs/maxJobs di bawah batas ini.
const BACKUP_MAX_LOAD = 0.85;
const PRIMARY_MAX_LOAD = 0.5;              // utama hanya dipakai saat longgar, selain itu langsung ke VPS lokal
const MIN_FREE_MEM_RATIO = 0.08;

function getProxyPool() {
    try {
        if (!fs.existsSync(PROXY_FILE_PATH)) return [];
        const data = JSON.parse(fs.readFileSync(PROXY_FILE_PATH, 'utf8'));
        if (!data.updatedAt || Date.now() - data.updatedAt > PROXY_MAX_AGE_MS) return [];
        return (Array.isArray(data.proxies) ? data.proxies : [])
            .filter(p => p && typeof p.url === 'string')
            .sort((a, b) => (a.latency || 0) - (b.latency || 0))
            .slice(0, PROXY_PER_REQUEST)
            .map(p => p.url.startsWith('socks5://') ? p.url.replace('socks5://', 'socks5h://') : p.url);
    } catch (_) {
        return [];
    }
}

/**
 * Proxy hanya dikirim ke worker backup, dan tidak untuk URL yang terikat IP (YouTube).
 */
function proxiesFor(acc, targetUrl) {
    if (!acc || acc.is_primary) return [];
    if (targetUrl && PROXY_SKIP_HOSTS.test(String(targetUrl))) return [];
    return getProxyPool();
}

async function getWorkerHealth(acc) {
    try {
        const res = await fetch(`${acc.worker_url}/health`, { signal: AbortSignal.timeout(3000) });
        if (!res.ok) return null;
        return await res.json();
    } catch (_) {
        return null;
    }
}

/**
 * Cek apakah worker cukup kuat menerima job baru. Return null jika layak, atau string alasan.
 */
function checkWorkerCapacity(acc, health) {
    if (!health) return 'health check gagal';
    const maxJobs = health.maxJobs || 8;
    const load = (health.activeJobs || 0) / maxJobs;
    const limit = acc.is_primary ? PRIMARY_MAX_LOAD : BACKUP_MAX_LOAD;
    if (load > limit) return `sibuk (${health.activeJobs}/${maxJobs} job)`;
    const mem = health.memory;
    if (mem && mem.total > 0 && mem.free / mem.total < MIN_FREE_MEM_RATIO) return 'memori hampir habis';
    return null;
}

/**
 * Backup lebih dulu, lalu utama (hanya jika longgar). Jika keduanya tidak layak -> null (VPS lokal).
 */
function orderAccounts(accounts) {
    const eligible = accounts.filter(a => a.worker_url && !isInCooldown(a.id));
    const active = eligible.filter(a => a.id === activeWorkerId);
    const warm = eligible.filter(a => a.id !== activeWorkerId && activeCache.has(a.id));
    const standby = eligible.filter(a => a.id !== activeWorkerId && !activeCache.has(a.id));
    return [...active, ...warm, ...standby];
}

/**
 * Execute worker task with cascading fallback (Backup -> Primary jika longgar -> VPS lokal)
 */
async function executeWithFallback(taskFn, operationName = 'task') {
    const config = loadConfig();
    const accounts = config.accounts;
    if (!accounts || accounts.length === 0) {
        return null; // No worker configured, fallback to local
    }

    let lastError = null;
    for (const acc of orderAccounts(accounts)) {
        if (!acc.worker_url) continue;

        try {
            const isReady = await ensureMachineActive(acc, config.api_base_url);
            if (!isReady) throw new Error(`Machine #${acc.id} (${acc.name}) tidak aktif/tidak merespon`);

            const health = await getWorkerHealth(acc);
            const reason = checkWorkerCapacity(acc, health);
            if (reason) throw new Error(`Machine #${acc.id} (${acc.name}) dilewati: ${reason}`);

            let result;
            try {
                result = await taskFn(acc);
            } catch (firstErr) {
                const isNetOr502 = firstErr.message && (
                    firstErr.message.includes('502') ||
                    firstErr.message.includes('fetch failed') ||
                    firstErr.message.includes('timeout')
                );
                if (isNetOr502) {
                    console.warn(`[INSTABOX-WORKER] Reconnecting/502 pada Machine #${acc.id} (${firstErr.message}), mencoba resume & retry 1x...`);
                    activeCache.delete(acc.id);
                    const resumed = await ensureMachineActive(acc, config.api_base_url, true);
                    if (resumed) {
                        result = await taskFn(acc);
                    } else {
                        throw firstErr;
                    }
                } else {
                    throw firstErr;
                }
            }

            if (result && result.success && (result.filename || result.url)) {
                return {
                    ...result,
                    fileUrl: result.filename ? `${acc.worker_url}/files/${result.filename}` : result.url,
                    account: acc
                };
            }
        } catch (err) {
            lastError = err;
            if (!/dilewati/.test(err.message)) activeCache.delete(acc.id);
            console.warn(`[INSTABOX-FAILOVER] ${operationName} failed on Machine #${acc.id} (${acc.name}):`, err.message);
        }
    }

    if (lastError) {
        console.warn(`[INSTABOX-FAILOVER] Semua Instabox worker tidak tersedia untuk ${operationName}, memakai VPS lokal:`, lastError.message);
    }
    return null;
}

async function suspendMachine(acc, apiBase) {
    if (!acc?.api_key || !acc?.machine_id) return false;
    try {
        const res = await fetch(`${apiBase}/v1/machines/${acc.machine_id}/suspend`, {
            method: 'POST',
            headers: {
                'X-API-Key': acc.api_key,
                'Content-Type': 'application/json',
                'Idempotency-Key': `suspend_${acc.id}_${Date.now()}`
            }
        });
        if (res.ok) {
            activeCache.delete(acc.id);
            syncedHashByAcc.delete(acc.id);
            console.log(`[INSTABOX-ROTATE] Mesin lama #${acc.id} (${acc.name}) masuk mode istirahat (suspended).`);
            return true;
        }
    } catch (_) {}
    return false;
}

async function prewarmNextWorker(accounts, apiBase, excludeId) {
    if (prewarmInFlight || !Array.isArray(accounts) || accounts.length === 0) return null;
    prewarmInFlight = true;
    try {
        const idx = accounts.findIndex(a => a.id === excludeId);
        const rotated = idx >= 0
            ? [...accounts.slice(idx + 1), ...accounts.slice(0, idx)]
            : accounts;
        const oldAcc = idx >= 0 ? accounts[idx] : null;

        for (const candidate of rotated) {
            if (!candidate.worker_url || candidate.id === excludeId) continue;
            const info = await getMachineInfo(candidate, apiBase);
            if (isInCooldown(candidate.id)) continue;
            console.log(`[INSTABOX-ROTATE] Membangunkan & sinkronisasi mesin pengganti #${candidate.id} (${candidate.name})...`);
            const ok = await ensureMachineActive(candidate, apiBase, true);
            if (ok) {
                await syncWorkerIfNeeded(candidate, apiBase);
                activeWorkerId = candidate.id;
                console.log(`[INSTABOX-ROTATE] Mesin #${candidate.id} (${candidate.name}) siap & dipromosikan sebagai worker aktif.`);
                if (oldAcc && oldAcc.id !== candidate.id) {
                    activeCache.delete(oldAcc.id);
                    await suspendMachine(oldAcc, apiBase);
                }
                return candidate;
            }
            if (info?.state === 'running') {
                await syncWorkerIfNeeded(candidate, apiBase);
            }
        }
    } catch (e) {
        console.warn('[INSTABOX-ROTATE] Gagal pre-warm mesin pengganti:', e.message);
    } finally {
        prewarmInFlight = false;
    }
    return null;
}

// Auto-ping setiap 2 menit hanya untuk mesin yang sedang aktif beroperasi,
// serta pre-warm & sinkronisasi mesin berikutnya 10 menit sebelum maxRunMinutes habis.
let keepAliveTimer = null;
async function runKeepAliveTick() {
    const config = loadConfig();
    const accounts = config.accounts;
    if (!accounts || accounts.length === 0) return;

    // Cek status semua 4 worker botwaxez agar selalu tepat 1 aktif & 3 istirahat
    const runningAll = [];
    for (const a of accounts) {
        if (!a.worker_url) continue;
        const info = await getMachineInfo(a, config.api_base_url);
        if (info && info.state === 'running') {
            const maxRun = Number(info.maxRunMinutes || 120);
            const elapsedMin = info.runStartedAt ? Math.max(0, (Date.now() - Date.parse(info.runStartedAt)) / 60000) : 0;
            const remainingMin = Math.max(0, maxRun - elapsedMin);
            const h = await getWorkerHealth(a);
            if (h) {
                activeCache.set(a.id, Date.now());
            } else {
                activeCache.delete(a.id);
            }
            runningAll.push({ acc: a, remainingMin, healthy: Boolean(h) });
        }
    }

    const runningHealthy = runningAll.filter(x => x.healthy);
    // Mesin yang state=running tapi health check gagal ikut dibereskan supaya tidak ada VM nyala sia-sia
    for (const dead of runningAll.filter(x => !x.healthy)) {
        const synced = await syncWorkerIfNeeded(dead.acc, config.api_base_url, true);
        if (synced) {
            dead.healthy = true;
            runningHealthy.push(dead);
        } else {
            await suspendMachine(dead.acc, config.api_base_url);
        }
    }

    if (runningHealthy.length === 0) {
        await prewarmNextWorker(accounts, config.api_base_url, activeWorkerId);
        return;
    }

    // Jika lebih dari 1 mesin aktif bersamaan, pertahankan yang paling segar & istirahatkan sisanya
    if (runningHealthy.length > 1) {
        runningHealthy.sort((a, b) => b.remainingMin - a.remainingMin);
        const keeper = runningHealthy[0];
        activeWorkerId = keeper.acc.id;
        for (const extra of runningHealthy.slice(1)) {
            console.log(`[INSTABOX-ROTATE] Lebih dari 1 worker aktif; mengistirahatkan #${extra.acc.id} (${extra.acc.name}) agar giliran terjaga.`);
            await suspendMachine(extra.acc, config.api_base_url);
        }
    } else {
        activeWorkerId = runningHealthy[0].acc.id;
    }

    const activeEntry = runningHealthy[0];
    const upToDate = await isWorkerUpToDate(activeEntry.acc, config.api_base_url);
    const expiringSoon = activeEntry.remainingMin <= PREWARM_BEFORE_SUSPEND_MIN;

    if (expiringSoon || !upToDate) {
        if (expiringSoon) {
            console.log(`[INSTABOX-ROTATE] Mesin #${activeEntry.acc.id} (${activeEntry.acc.name}) tersisa ${activeEntry.remainingMin.toFixed(1)} menit sebelum maxRunMinutes — membangunkan & menyinkronkan mesin pengganti...`);
        } else {
            console.log(`[INSTABOX-ROTATE] Mesin #${activeEntry.acc.id} (${activeEntry.acc.name}) build-nya outdated — pre-warm & sinkronkan mesin pengganti sebelum handover (zero-downtime)...`);
        }
        await prewarmNextWorker(accounts, config.api_base_url, activeEntry.acc.id);
    }
}

function startKeepAlive() {
    if (keepAliveTimer) return;
    setTimeout(() => { runKeepAliveTick().catch(() => {}); }, 15000).unref?.();
    keepAliveTimer = setInterval(() => { runKeepAliveTick().catch(() => {}); }, KEEPALIVE_INTERVAL_MS);
    if (keepAliveTimer.unref) keepAliveTimer.unref();
}
if (require.main !== module) {
    startKeepAlive();
}

/**
 * Offload TikTok video processing (download, probe, remux/transcode)
 */
async function offloadTikTokVideo(url, options = {}, extra = {}) {
    return executeWithFallback(async (acc) => {
        const res = await fetch(`${acc.worker_url}/api/process-tiktok`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                url,
                async: true,
                directUrl: extra.directUrl,
                metadata: extra.metadata,
                proxies: proxiesFor(acc, extra.directUrl || url),
                options: {
                    force60Fps: options.force60Fps,
                    hasDownscale: options.hasDownscale,
                    hasSmallsize: options.hasSmallsize
                }
            }),
            signal: AbortSignal.timeout(20000)
        });

        if (!res.ok) {
            const txt = await res.text();
            throw new Error(`HTTP ${res.status}: ${txt}`);
        }

        const data = await res.json();
        if (data.async && data.jobId) {
            const deadline = Date.now() + 300000;
            let consecutiveErrs = 0;
            while (Date.now() < deadline) {
                await sleep(2000);
                try {
                    const pRes = await fetch(`${acc.worker_url}/api/job/${data.jobId}`, {
                        signal: AbortSignal.timeout(15000)
                    });
                    if (!pRes.ok) {
                        if (pRes.status === 404) throw new Error('Job tidak ditemukan di worker');
                        throw new Error(`HTTP ${pRes.status}`);
                    }
                    const pData = await pRes.json();
                    consecutiveErrs = 0;
                    if (pData.status === 'done' && pData.result) return pData.result;
                    if (pData.status === 'error') throw new Error(pData.error || 'Worker gagal');
                } catch (pollErr) {
                    consecutiveErrs++;
                    if (consecutiveErrs >= 4 || /Worker gagal|tidak ditemukan/i.test(pollErr.message)) {
                        throw pollErr;
                    }
                }
            }
            throw new Error('Timeout menunggu hasil render Instabox (300s)');
        }

        if (!data.success) throw new Error(data.error || 'Worker gagal');
        return data;
    }, 'TikTok Video');
}

/**
 * Offload Slideshow (Photos + Audio -> MP4)
 */
async function offloadSlideshow(photos, audioUrl, options = {}) {
    return executeWithFallback(async (acc) => {
        const res = await fetch(`${acc.worker_url}/api/process-slideshow`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                photos,
                audioUrl,
                proxies: proxiesFor(acc, audioUrl || photos[0]),
                options: {
                    duration: options.duration || 0
                }
            }),
            signal: AbortSignal.timeout(300000)
        });

        if (!res.ok) {
            const txt = await res.text();
            throw new Error(`HTTP ${res.status}: ${txt}`);
        }

        const data = await res.json();
        if (!data.success) throw new Error(data.error || 'Worker gagal');
        return data;
    }, 'Slideshow');
}

/**
 * Offload Universal Media Processing (IG, X, FB, YT, etc.)
 */
async function offloadMedia(mediaUrl, options = {}) {
    return executeWithFallback(async (acc) => {
        const res = await fetch(`${acc.worker_url}/api/process-media`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                url: mediaUrl,
                proxies: proxiesFor(acc, mediaUrl),
                options: {
                    type: options.type || 'video',
                    format: options.format || 'mp4',
                    force60Fps: options.force60Fps,
                    hasDownscale: options.hasDownscale,
                    hasSmallsize: options.hasSmallsize,
                    extractAudio: options.extractAudio,
                    crf: options.crf || 20,
                    headers: options.headers,
                    metadata: options.metadata
                }
            }),
            signal: AbortSignal.timeout(300000)
        });

        if (!res.ok) {
            const txt = await res.text();
            throw new Error(`HTTP ${res.status}: ${txt}`);
        }

        const data = await res.json();
        if (!data.success) throw new Error(data.error || 'Worker gagal');
        return data;
    }, 'General Media');
}

/**
 * Upload video ke TikTok Studio lewat Chromium worker Instabox.
 * Coba semua worker berurutan; return null jika semua gagal (caller fallback ke VPS utama).
 * File di worker dihapus oleh worker sendiri setelah proses selesai (sukses/gagal).
 */
async function offloadTikTokStudioUpload({ videoPath, caption = '', cookies }) {
    const fs = require('fs');
    const crypto = require('crypto');
    const ext = (require('path').extname(videoPath).slice(1) || 'mp4').toLowerCase();
    const name = `uptt_${crypto.randomBytes(8).toString('hex')}.${ext}`;

    return executeWithFallback(async (acc) => {
        try {
            const size = fs.statSync(videoPath).size;
            const put = await fetch(`${acc.worker_url}/api/tt-stage?name=${name}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) },
                body: fs.createReadStream(videoPath),
                duplex: 'half',
                signal: AbortSignal.timeout(300000)
            });
            if (!put.ok) throw new Error(`stage HTTP ${put.status}: ${await put.text()}`);

            const res = await fetch(`${acc.worker_url}/api/upload-tiktok`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, caption, cookies }),
                signal: AbortSignal.timeout(420000)
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
            const data = await res.json();
            if (!data.success) throw new Error(data.error || 'Worker upload gagal');
            return data;
        } catch (err) {
            // Pastikan sisa file staging terhapus bila gagal sebelum/saat upload
            await fetch(`${acc.worker_url}/files/${name}`, { method: 'DELETE' }).catch(() => {});
            throw err;
        }
    }, 'TikTok Studio Upload');
}

/**
 * Offload upload media (.tourl) ke worker Instabox via HTTP PUT stream.
 */
async function offloadTourlUpload({ filePath, provider = 'catbox', filename = 'file.bin', mimetype = 'application/octet-stream', expireSeconds = null }) {
    const size = fs.statSync(filePath).size;
    const qs = new URLSearchParams({
        provider,
        filename,
        mimetype
    });
    if (expireSeconds) qs.set('expire', String(expireSeconds));

    return executeWithFallback(async (acc) => {
        const res = await fetch(`${acc.worker_url}/api/tourl-upload?${qs.toString()}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Length': String(size)
            },
            body: fs.createReadStream(filePath),
            duplex: 'half',
            signal: AbortSignal.timeout(180000)
        });
        if (!res.ok) {
            const txt = await res.text();
            throw new Error(`HTTP ${res.status}: ${txt}`);
        }
        const data = await res.json();
        if (!data.success || !data.url) throw new Error(data.error || 'Worker tourl gagal');
        return data;
    }, 'Tourl Upload');
}

/**
 * Offload batch cek akun Prime Video ke worker Instabox aktif (xez/xez2/xez5/xez6).
 */
async function offloadPrimeVideoCheck({ accounts = [], urioApiKeys = [], proxyUrls = [], concurrency = 150, timeoutMs = 12000, maxAttempts = 1 }) {
    return executeWithFallback(async (acc) => {
        const res = await fetch(`${acc.worker_url}/api/pv/check-batch`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accounts, urioApiKeys, proxyUrls, concurrency, timeoutMs, maxAttempts }),
            signal: AbortSignal.timeout(180000)
        });
        if (!res.ok) {
            const txt = await res.text();
            throw new Error(`HTTP ${res.status}: ${txt}`);
        }
        const data = await res.json();
        if (!data.success || !Array.isArray(data.results)) {
            throw new Error(data.error || 'Worker PV check gagal');
        }
        return data;
    }, 'PrimeVideo Batch Check');
}

/**
 * Offload batch cek akun Netflix ke worker Instabox aktif (xez/xez2/xez5/xez6).
 */
async function offloadNetflixCheck({ accounts = [], urioApiKeys = [], proxyUrls = [], concurrency = 104, timeoutMs = 15000 }) {
    return executeWithFallback(async (acc) => {
        const res = await fetch(`${acc.worker_url}/api/nf/check-batch`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accounts, urioApiKeys, proxyUrls, concurrency, timeoutMs }),
            signal: AbortSignal.timeout(180000)
        });
        if (!res.ok) {
            const txt = await res.text();
            throw new Error(`HTTP ${res.status}: ${txt}`);
        }
        const data = await res.json();
        if (!data.success || !Array.isArray(data.results)) {
            throw new Error(data.error || 'Worker Netflix check gagal');
        }
        return data;
    }, 'Netflix Batch Check');
}

module.exports = {
    loadAccounts,
    downloadFile,
    deleteRemoteFile,
    offloadTikTokVideo,
    offloadSlideshow,
    offloadMedia,
    offloadTikTokStudioUpload,
    offloadTourlUpload,
    offloadPrimeVideoCheck,
    offloadNetflixCheck,
    syncWorkerIfNeeded,
    runKeepAliveTick,
    prewarmNextWorker,
};

if (require.main === module) {
    (async () => {
        const cmd = (process.argv[2] || 'status').toLowerCase();
        const cfg = loadConfig();
        const accounts = cfg.accounts;
        const apiBase = cfg.api_base_url;

        if (cmd === 'status') {
            for (const a of accounts) {
                const info = await getMachineInfo(a, apiBase);
                const st = info?.state || 'unknown';
                const maxRun = Number(info?.maxRunMinutes || 120);
                const elapsed = info?.runStartedAt ? Math.max(0, (Date.now() - Date.parse(info.runStartedAt)) / 60000) : 0;
                const rem = st === 'running' ? `${Math.max(0, maxRun - elapsed).toFixed(0)}m/${maxRun}m` : '-';
                const h = st === 'running' ? Boolean(await getWorkerHealth(a)) : false;
                const cd = isInCooldown(a.id) ? `cooldown hingga ${info.cooldownUntil}` : 'ready';
                console.log(`#${a.id} ${a.name.padEnd(5)} | state=${st.padEnd(9)} | health=${String(h).padEnd(5)} | sisa=${rem.padEnd(9)} | ${cd}`);
            }
            return;
        }

        if (cmd === 'sync') {
            await runKeepAliveTick();
            return;
        }

        if (cmd === 'rotate') {
            let currentId = null;
            for (const a of accounts) {
                const info = await getMachineInfo(a, apiBase);
                if (info?.state === 'running') {
                    if (currentId === null) currentId = a.id;
                    else await suspendMachine(a, apiBase);
                }
            }
            const next = await prewarmNextWorker(accounts, apiBase, currentId);
            if (!next) {
                console.error('[INSTABOX-ROTATE] Tidak ada VM pengganti yang berhasil dibangunkan.');
                process.exitCode = 1;
            }
            return;
        }

        console.log('Penggunaan: node src/lib/instaboxClient.js [status|sync|rotate]');
    })().catch((err) => {
        console.error(err);
        process.exit(1);
    });
}
