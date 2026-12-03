// A restaurant is open for orders only when BOTH are true:
//   1. the partner's manual switch (`isOpen`) is on, and
//   2. the current time falls inside its openingTime–closingTime window.
// Times are "HH:MM" strings and are always read in the restaurant's local timezone (India),
// not the server's — the backend host usually runs in UTC.
const TIMEZONE = process.env.RESTAURANT_TIMEZONE || 'Asia/Kolkata';

const toMinutes = value => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
};

function currentMinutes(now = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    const hours = Number(parts.find(part => part.type === 'hour')?.value || 0);
    const minutes = Number(parts.find(part => part.type === 'minute')?.value || 0);
    return hours * 60 + minutes;
}

// Missing/invalid hours, or identical opening and closing times, mean "open all day".
// A closing time earlier than the opening time is an overnight window (e.g. 18:00–02:00).
function isWithinHours(openingTime, closingTime, now = new Date()) {
    const open = toMinutes(openingTime);
    const close = toMinutes(closingTime);
    if (open == null || close == null || open === close) return true;
    const current = currentMinutes(now);
    return open < close ? current >= open && current < close : current >= open || current < close;
}

function isOpenNow(partner, now = new Date()) {
    if (!partner || partner.isOpen === false) return false;
    return isWithinHours(partner.openingTime, partner.closingTime, now);
}

// Customer-facing payloads keep the existing `isOpen` field but make it mean "can order right
// now", so every screen that already checks `isOpen` respects the hours without changes.
function withEffectiveOpenStatus(partner) {
    if (!partner) return partner;
    return { ...partner, isOpen: isOpenNow(partner), isWithinHours: isWithinHours(partner.openingTime, partner.closingTime) };
}

module.exports = { isWithinHours, isOpenNow, withEffectiveOpenStatus };
