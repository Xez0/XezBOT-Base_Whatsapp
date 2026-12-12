/**
 * imgbb — upload gambar ke host luar (dipakai fitur --img sekali-kirim
 * pada command iklan, supaya sandbox/PP tidak perlu disentuh).
 * Kunci sama dengan yang dipakai auto-reply Gemini di index.js.
 */
'use strict';

const axios = require('axios');
const IMGBB_KEY = process.env.IMGBB_API_KEY || '';

async function uploadToImgbb(buffer) {
    const params = new URLSearchParams();
    params.append('image', Buffer.from(buffer).toString('base64'));
    const res = await axios.post(`https://api.imgbb.com/1/upload?key=${IMGBB_KEY}`, params, {
        timeout: 30000,
        headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    const url = res.data?.data?.url;
    if (!url) throw new Error('imgbb tidak mengembalikan URL');
    return url;
}

module.exports = { uploadToImgbb };
