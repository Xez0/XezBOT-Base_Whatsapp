'use strict';

/**
 * aiRichGuard — dukungan GenAIFilePrimitive (audio VoiceNote / Podcast / file) untuk
 * crm (→), runcrm ($, $$), eval (>, =>) dan eval2.
 *
 * Fakta dari pembongkaran APK 2.26.48.70 + hasil uji grup:
 *  - Parser GenAIFilePrimitive (LX/9q6) hanya membaca: title, url, file_extension,
 *    file_length, page_count, preview_image.
 *  - Unduh/putar media dibaca dari root messageContextInfo.botMetadata
 *    .unifiedResponseMutation.mediaDetailsMetadataList[] (id = sha256Hex(url)).
 *    previewMedia WAJIB ada (resolver hanya membaca previewMedia).
 *  - Edit-poke (protocolMessage MESSAGE_EDIT) menimpa pesan tanpa root messageContextInfo,
 *    sehingga kartu audio jatuh ke widget "Unduh". Payload semacam ini harus dikirim
 *    sebagai relay tunggal dengan additionalNodes: [].
 */

const MARK_FILE = 'GenAIFilePrimitive';

function _rich(content) {
    return content?.botForwardedMessage?.message?.richResponseMessage || content?.richResponseMessage || null;
}

function _rootCtx(content) {
    return content?.messageContextInfo || content?.botForwardedMessage?.message?.messageContextInfo || null;
}

function _unifiedText(data) {
    if (data == null) return '';
    if (Buffer.isBuffer(data) || data instanceof Uint8Array) return Buffer.from(data).toString('utf8');
    if (typeof data === 'string') {
        if (data.trimStart().startsWith('{')) return data;
        try { return Buffer.from(data, 'base64').toString('utf8'); } catch (_) { return data; }
    }
    try { return JSON.stringify(data); } catch (_) { return ''; }
}

function hasGenAIFile(content) {
    const rich = _rich(content);
    return !!rich?.unifiedResponse?.data && _unifiedText(rich.unifiedResponse.data).includes(`"${MARK_FILE}"`);
}

function hasMediaMutation(content) {
    const list = _rootCtx(content)?.botMetadata?.unifiedResponseMutation?.mediaDetailsMetadataList;
    return Array.isArray(list) && list.length > 0;
}

/** true → kirim apa adanya (tanpa edit-poke), additionalNodes: [] */
function shouldRelayPlain(content) {
    if (!content || typeof content !== 'object') return false;
    return hasMediaMutation(content) || hasGenAIFile(content);
}

/** Lengkapi mediaDetailsMetadataList: previewMedia <-> highResMedia, sama-kan. Mutasi in-place. */
function normalizeMutation(content) {
    const list = _rootCtx(content)?.botMetadata?.unifiedResponseMutation?.mediaDetailsMetadataList;
    if (!Array.isArray(list)) return content;
    for (const e of list) {
        if (!e || typeof e !== 'object') continue;
        if (e.highResMedia && !e.previewMedia) e.previewMedia = { ...e.highResMedia };
        else if (e.previewMedia && !e.highResMedia) e.highResMedia = { ...e.previewMedia };
    }
    return content;
}

/** unifiedResponse.data berupa object/array → Buffer JSON utf8 (format v16 yang terbukti render). */
function normalizeUnifiedData(content) {
    const rich = _rich(content);
    const ur = rich?.unifiedResponse;
    if (ur && ur.data && typeof ur.data === 'object' && !Buffer.isBuffer(ur.data) && !(ur.data instanceof Uint8Array)) {
        ur.data = Buffer.from(JSON.stringify(ur.data), 'utf8');
    }
    return content;
}

function normalize(content) {
    if (!content || typeof content !== 'object') return content;
    normalizeUnifiedData(content);
    normalizeMutation(content);
    return content;
}

module.exports = { hasGenAIFile, hasMediaMutation, shouldRelayPlain, normalizeMutation, normalizeUnifiedData, normalize };
