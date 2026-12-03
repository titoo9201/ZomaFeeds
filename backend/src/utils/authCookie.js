const jwt = require('jsonwebtoken');

// SameSite=None + Secure is required for the auth cookie to survive on iOS Safari (and other
// browsers' cross-site cookie policies/ITP) when the frontend and backend are on different
// domains — Safari drops any cross-site cookie that isn't explicitly marked this way. Locally
// (plain http) that combination doesn't work at all (browsers reject Secure cookies over http),
// so it only applies in production.
function cookieOptions() {
    const isProduction = process.env.NODE_ENV === 'production';
    return {
        httpOnly: true,
        sameSite: isProduction ? 'none' : 'lax',
        secure: isProduction,
    };
}

const ROLES = ['user', 'foodPartner', 'rider'];
const LEGACY_COOKIE = 'token';
const cookieName = role => `token_${role}`;

// One cookie per role (token_user / token_foodPartner / token_rider), so a customer, a restaurant
// and a rider can all stay logged in in the same browser at once — with a single shared cookie,
// every login silently logged the other tabs out (and their live updates failed).
function setAuthCookie(res, id, role) {
    const token = jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.cookie(cookieName(role), token, { ...cookieOptions(), maxAge: 7 * 24 * 60 * 60 * 1000 });
}

const decode = token => {
    if (!token) return null;
    try { return jwt.verify(token, process.env.JWT_SECRET); } catch { return null; }
};

// The verified { id, role } for `role` from a request's cookies — its own cookie first, then a
// session from before per-role cookies (single "token" cookie) if it belongs to that role.
function readRoleSession(cookies, role) {
    const own = decode(cookies?.[cookieName(role)]);
    if (own?.role === role) return own;
    const legacy = decode(cookies?.[LEGACY_COOKIE]);
    return legacy?.role === role ? legacy : null;
}

// Every role this request is logged in as (for routes any role may call).
const readAllSessions = cookies => ROLES.map(role => readRoleSession(cookies, role)).filter(Boolean);

// Must repeat the exact sameSite/secure attributes used when the cookie was set — a clearCookie
// call with mismatched attributes is treated as a different cookie by strict browsers (iOS
// Safari in particular) and won't actually remove the original, leaving a stale session behind.
// Only this role is logged out; a legacy single cookie is cleared too when it was this role's.
function clearAuthCookie(res, role, req) {
    res.clearCookie(cookieName(role), cookieOptions());
    if (decode(req?.cookies?.[LEGACY_COOKIE])?.role === role) res.clearCookie(LEGACY_COOKIE, cookieOptions());
}

// Raw "a=b; c=d" header (Socket.IO handshake) → { a: 'b', c: 'd' }.
function parseCookieHeader(header) {
    const cookies = {};
    String(header || '').split(';').forEach(part => {
        const index = part.indexOf('=');
        if (index > 0) cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
    });
    return cookies;
}

module.exports = { ROLES, setAuthCookie, clearAuthCookie, readRoleSession, readAllSessions, parseCookieHeader };
