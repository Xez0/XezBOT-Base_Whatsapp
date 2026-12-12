'use strict';

// Public base stub: allow all groups by default
module.exports = {
    isGroupTrustAllowed: () => true,
    getGroupTrust: () => ({}),
    trustCommand: () => true,
    untrustCommand: () => true,
};
