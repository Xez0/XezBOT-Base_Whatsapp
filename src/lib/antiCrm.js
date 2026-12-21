'use strict';

// No-op stub: antiCrm shield is disabled in the public base while keeping crm/insp/eval callers compatible.
module.exports = {
    sanitizeQuotedMessage: (m) => m,
    isDecoyGhostId: () => false,
    beginCommandScope: () => Object.assign(() => {}, { end: () => {} }),
};
