const SAAVN_API_BASE_URL = process.env.SAAVN_API_BASE_URL || 'https://jiosaavn-api-o119.onrender.com/api';
const SEARCH_TIMEOUT_MS = 25000;
// Synced (timestamped) lyrics come from LRCLIB — free, no API key. JioSaavn has no synced lyrics.
const LRCLIB_API_BASE_URL = process.env.LRCLIB_API_BASE_URL || 'https://lrclib.net/api';
const LYRICS_TIMEOUT_MS = 10000;
const MAX_DURATION_GAP_SECONDS = 4;

function pickImage(images) {
    if (!Array.isArray(images) || !images.length) return '';
    const best = images[images.length - 1];
    return best?.url || best?.link || '';
}

function pickAudioUrl(downloadUrl) {
    if (!Array.isArray(downloadUrl) || !downloadUrl.length) return '';
    const preferred = downloadUrl.find(item => item.quality === '160kbps') || downloadUrl[downloadUrl.length - 1];
    return preferred?.url || preferred?.link || '';
}

function pickArtist(item) {
    const names = item.artists?.primary?.map(artist => artist.name).filter(Boolean);
    if (names?.length) return names.join(', ');
    return item.primaryArtists || item.subtitle || 'Unknown artist';
}

const HTML_ENTITIES = { '&quot;': '"', '&amp;': '&', '&#039;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>' };
function decodeHtmlEntities(text) {
    if (!text) return text;
    return text.replace(/&quot;|&amp;|&#039;|&apos;|&lt;|&gt;/g, match => HTML_ENTITIES[match]);
}

async function searchSongs(req, res) {
    const query = req.query.query?.trim();
    if (!query) return res.status(400).json({ message: 'A search query is required' });

    let response;
    try {
        response = await fetch(`${SAAVN_API_BASE_URL}/search/songs?query=${encodeURIComponent(query)}&limit=15`, {
            signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS)
        });
    } catch (error) {
        const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError';
        return res.status(502).json({ message: timedOut ? 'Song search is taking too long to respond. Please try again in a moment.' : 'Song search is temporarily unavailable' });
    }

    if (!response.ok) return res.status(502).json({ message: 'Song search is temporarily unavailable' });

    const payload = await response.json().catch(() => null);
    const results = payload?.data?.results || payload?.results || [];

    const songs = results
        .map(item => ({
            id: item.id,
            title: decodeHtmlEntities(item.name || item.title || 'Untitled'),
            artist: decodeHtmlEntities(pickArtist(item)),
            image: pickImage(item.image),
            previewUrl: pickAudioUrl(item.downloadUrl),
            duration: item.duration ? Number(item.duration) : null
        }))
        .filter(song => song.previewUrl);

    res.json({ songs });
}

// "[01:23.45] line" (one or more timestamps per line) → [{ time, text }] sorted by time.
function parseLrc(text) {
    const lines = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
        const stamps = [...raw.matchAll(/\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\]/g)];
        if (!stamps.length) continue;
        const content = raw.replace(/\[[^\]]*\]/g, '').trim();
        for (const stamp of stamps) lines.push({ time: Number(stamp[1]) * 60 + Number(stamp[2]), text: content });
    }
    return lines.sort((a, b) => a.time - b.time).slice(0, 400);
}

// "Kesariya (From \"Brahmastra\")" → "Kesariya" — LRCLIB titles don't carry these suffixes.
const cleanTitle = title => String(title || '').replace(/\(.*?\)|\[.*?\]/g, '').replace(/\s+-\s+.*$/, '').replace(/\s+/g, ' ').trim();

async function lrclibSearch(params) {
    const response = await fetch(`${LRCLIB_API_BASE_URL}/search?${new URLSearchParams(params)}`, {
        headers: { 'User-Agent': 'ZomaFeeds (food reels app)' },
        signal: AbortSignal.timeout(LYRICS_TIMEOUT_MS)
    });
    if (!response.ok) return [];
    const data = await response.json().catch(() => []);
    return Array.isArray(data) ? data : [];
}

// GET /api/songs/lyrics?title=&artist=&duration= → { lines: [{ time, text }] } (empty when the
// track has no synced lyrics or the provider is unreachable — lyrics are optional).
async function getLyrics(req, res) {
    const title = cleanTitle(req.query.title);
    if (!title) return res.status(400).json({ message: 'A song title is required' });
    const artists = String(req.query.artist || '').split(',').map(name => name.trim().toLowerCase()).filter(Boolean);
    const duration = Number(req.query.duration) || null;

    try {
        let results = await lrclibSearch({ track_name: title });
        if (!results.some(item => item.syncedLyrics) && artists[0]) results = await lrclibSearch({ q: `${title} ${artists[0]}` });

        const candidates = results
            .filter(item => item.syncedLyrics && !item.instrumental)
            .map(item => {
                const name = String(item.artistName || '').toLowerCase();
                const artistMatch = artists.some(artist => name.includes(artist) || artist.includes(name));
                const gap = duration && item.duration ? Math.abs(Number(item.duration) - duration) : null;
                return { item, artistMatch, gap };
            })
            // Same song: a matching artist and/or (when both durations are known) the same length.
            .filter(candidate => candidate.gap == null ? candidate.artistMatch : candidate.gap <= MAX_DURATION_GAP_SECONDS)
            .sort((a, b) => Number(b.artistMatch) - Number(a.artistMatch) || (a.gap ?? 99) - (b.gap ?? 99));

        const best = candidates[0]?.item;
        res.json({ lines: best ? parseLrc(best.syncedLyrics) : [] });
    } catch (error) {
        console.warn('[getLyrics] lyrics lookup failed:', error.message);
        res.json({ lines: [], unavailable: true });
    }
}

module.exports = { searchSongs, getLyrics, parseLrc };
