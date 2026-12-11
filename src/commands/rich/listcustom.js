'use strict';

const listrich = require('./listrich');

module.exports = {
    name: 'listcustom',
    aliases: ['customlist'],
    description: 'Daftar lengkap 27 komponen custom Typename di /Custom',
    ownerOnly: false,

    async execute(ctx) {
        return await listrich.execute({
            ...ctx,
            args: ['custom']
        });
    }
};

