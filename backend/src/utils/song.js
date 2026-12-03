const mongoose = require('mongoose');

// Song attached to a reel or a story: a JioSaavn track (searched via /api/songs/search), the 5–30 s
// clip of it that plays, and how it is shown on screen (Instagram-style lyrics or a music sticker).
// Shared by the food (reel) and story controllers.
const MIN_CLIP_SECONDS = 5;
const MAX_CLIP_SECONDS = 30;
const MAX_LYRIC_LINES = 80;
const STICKER_STYLES = ['lyrics-bold', 'lyrics-typewriter', 'lyrics-karaoke', 'lyrics-italic', 'sticker-compact', 'sticker-art', 'none'];

const lyricLineSchema = new mongoose.Schema({ time: Number, text: String }, { _id: false });
const stickerSchema = new mongoose.Schema({
    style: { type: String, enum: STICKER_STYLES },
    x: { type: Number, min: 0, max: 100 },
    y: { type: Number, min: 0, max: 100 }
}, { _id: false });

const songSchemaDefinition = {
    type: {
        id: String,
        title: String,
        artist: String,
        image: String,
        url: String,
        duration: Number,
        startTime: { type: Number, default: 0, min: 0 },
        clipDuration: { type: Number, default: MAX_CLIP_SECONDS, min: MIN_CLIP_SECONDS, max: MAX_CLIP_SECONDS },
        // Synced lyric lines (absolute seconds in the track) covering the clip — stored with the song so
        // viewers never call the lyrics provider. Empty when the track has no synced lyrics.
        lyrics: { type: [lyricLineSchema], default: undefined },
        sticker: stickerSchema
    },
    default: undefined
};

const clamp = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

function parseLyrics(rawLyrics) {
    if (!Array.isArray(rawLyrics)) return [];
    return rawLyrics
        .filter(line => Number.isFinite(Number(line?.time)))
        .slice(0, MAX_LYRIC_LINES)
        .map(line => ({ time: Math.max(0, Number(line.time)), text: String(line.text ?? '').slice(0, 200) }))
        .sort((a, b) => a.time - b.time);
}

// Accepts a JSON string (multipart form field) or an object. Returns undefined when no song is
// attached; throws on malformed JSON so callers can answer 400.
function parseSong(rawSong) {
    if (!rawSong) return undefined;
    const song = typeof rawSong === 'string' ? JSON.parse(rawSong) : rawSong;
    if (!song?.title || !song?.url) return undefined;
    const clipDuration = clamp(song.clipDuration, MIN_CLIP_SECONDS, MAX_CLIP_SECONDS, MAX_CLIP_SECONDS);
    const startTime = Math.max(0, Number(song.startTime) || 0);
    const lyrics = parseLyrics(song.lyrics);

    let style = STICKER_STYLES.includes(song.sticker?.style) ? song.sticker.style : undefined;
    if (style?.startsWith('lyrics-') && !lyrics.some(line => line.text)) style = 'sticker-compact';
    const sticker = style ? { style, x: clamp(song.sticker.x, 5, 95, 50), y: clamp(song.sticker.y, 8, 92, 45) } : undefined;
    const duration = Number(song.duration) > 0 ? Number(song.duration) : undefined;

    return { id: song.id, title: song.title, artist: song.artist, image: song.image, url: song.url, duration, startTime, clipDuration, lyrics: lyrics.length ? lyrics : undefined, sticker };
}

module.exports = { parseSong, songSchemaDefinition, STICKER_STYLES, MIN_CLIP_SECONDS, MAX_CLIP_SECONDS };
