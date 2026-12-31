// Notes as text and as a list. "a/1 c#1/2:0.5 _/1; e1/4" are two voices: name and octave, beats, volume; _ is a rest.
// In the list a note is { pitch, start, beats, volume }: the pitch counts semitones as in MIDI (69 is the A at 440 Hz),
// start and beats are in beats. The a without a number is the one at 220 Hz, as in the first version.

const NAMES = ['a', 'a#', 'b', 'c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#'];
const STEPS = { a: 0, b: 2, c: 3, d: 5, e: 7, f: 8, g: 10 };
const ZERO = 57; // the pitch of a

const toHertz = pitch => 440 * 2 ** ((pitch - 69) / 12);
const toPitch = hertz => 69 + 12 * Math.log2(hertz / 440);
// The usual name, for the plots: C4 is the one in the middle of a piano
const nameOf = pitch => NAMES[((pitch - ZERO) % 12 + 12) % 12].toUpperCase().replace('#', '♯') + (Math.floor(pitch / 12) - 1);

// { notes, end } or { wrong }, the first word that is not a note
function readScore(text) {
    const notes = [];
    let end = 0;
    for (const voice of text.split(';')) {
        let at = 0;
        for (const word of voice.replace(/[\[\]]/g, ' ').split(/\s+/).filter(Boolean)) {
            const found = /^(?:([a-g])([#&]?)(-?\d)?|_)(?:\/(\d*\.?\d+))?(?::(\d*\.?\d+))?$/i.exec(word);
            if (!found) return { wrong: word };
            const [, name, sign, octave = 0, beats = 1, volume = 1] = found;
            if (+beats === 0) return { wrong: word };
            if (name) {
                const pitch = ZERO + STEPS[name.toLowerCase()] + ({ '#': 1, '&': -1 }[sign] || 0) + 12 * octave;
                notes.push({ pitch, start: at, beats: +beats, volume: Math.min(+volume, 4) });
            }
            at += +beats;
        }
        end = Math.max(end, at);
    }
    return { notes, end };
}

// Every note goes to the first voice that is free
function writeScore(notes) {
    const voices = [], short = value => +value.toFixed(3);
    for (const { pitch, start, beats, volume } of [...notes].sort((a, b) => a.start - b.start || b.pitch - a.pitch)) {
        let voice = voices.find(({ at }) => at <= start + 1e-6);
        if (!voice) voices.push(voice = { at: 0, words: [] });
        if (start - voice.at > 1e-6) voice.words.push(`_/${short(start - voice.at)}`);
        const octave = Math.floor((pitch - ZERO) / 12);
        voice.words.push(`${NAMES[pitch - ZERO - 12 * octave]}${octave || ''}/${short(beats)}${volume === 1 ? '' : ':' + short(volume)}`);
        voice.at = start + beats;
    }
    return voices.map(({ words }) => words.join(' ')).join('; ');
}

// The sound of the notes: { tone, edges, noise } and how many seconds a beat lasts
function playScore(notes, beat, seconds, { tone, edges, noise }) {
    const { RATE, HIGHEST } = SOUND, samples = new Float32Array(Math.round(seconds * RATE));
    const overtones = tone === 'string' ? [1, 0.55, 0.4, 0.25, 0.18, 0.12] : [1];
    for (const { pitch, start, beats, volume } of notes) {
        const from = Math.round(start * beat * RATE), many = Math.round(beats * beat * RATE);
        // From a bell as long as the note to an almost sudden start, never sudden: it would click
        const rise = Math.max(0.004 * RATE, many / 2 * (1 - edges) ** 2);
        overtones.forEach((size, i) => {
            const hertz = toHertz(pitch) * (i + 1);
            if (hertz > HIGHEST) return;
            const turn = TURN * hertz / RATE;
            for (let n = 0; n < many && from + n < samples.length; n++) {
                const edge = Math.min(1, n / rise, (many - n) / rise);
                samples[from + n] += size * volume * (1 - Math.cos(Math.PI * edge)) / 2 * Math.sin(turn * n);
            }
        });
    }
    // The same noise every time, or it would tremble while a control moves
    let seed = 7;
    if (noise) for (let n = 0; n < samples.length; n++) {
        seed = (seed * 16807) % 2147483647;
        samples[n] += noise * (seed / 1073741823.5 - 1);
    }
    return samples;
}
