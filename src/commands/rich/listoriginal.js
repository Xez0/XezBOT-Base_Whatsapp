'use strict';

const listrich = require('./listrich');

module.exports = {
    name: 'listoriginal',
    aliases: ['originallist'],
    description: 'Daftar lengkap 108 Typenames asli Meta AI dari DEX APK WhatsApp',
    ownerOnly: false,

    async execute(ctx) {
        return await listrich.execute({
            ...ctx,
            args: ['original', ...(ctx.args || [])]
        });
    }
};

