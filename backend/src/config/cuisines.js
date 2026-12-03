// Cuisine options a restaurant can pick (mirrors frontend/src/config/cuisines.js).
const CUISINES = [
    'North Indian', 'South Indian', 'Chinese', 'Biryani', 'Mughlai', 'Tandoor', 'Kebabs', 'Street Food',
    'Fast Food', 'Pizza', 'Burgers', 'Rolls & Wraps', 'Momos', 'Continental', 'Italian', 'Healthy',
    'Cafe', 'Bakery', 'Desserts', 'Beverages'
];
const MAX_CUISINES = 6;

// Accepts a JSON array string, a comma-separated string or an array; keeps known values only.
function parseCuisines(input) {
    if (input === undefined || input === null) return undefined;
    let list = input;
    if (typeof input === 'string') {
        try { list = JSON.parse(input); } catch { list = input.split(','); }
    }
    if (!Array.isArray(list)) return [];
    const wanted = list.map(item => String(item).trim()).filter(Boolean);
    return [...new Set(wanted.filter(item => CUISINES.includes(item)))].slice(0, MAX_CUISINES);
}

module.exports = { CUISINES, MAX_CUISINES, parseCuisines };
