// From the notes to a signal, from the signal to its Gabor transform, and back again without what was cut.
// Each step is done again only when something before it changed: see `steps`.

const LONGEST = 16;                     // seconds
const LOWEST = 33, HIGHEST = 107;       // pitches: A1, and the B under the highest frequency there is
const SNAP = 0.5;                       // beats, for the notes written by hand

const EXAMPLES = {
    chords: { score: 'a#/1 a1/2:2 a2/1.5:0.5; f1/2:1.5 _/1.5 g&1/0.5', tempo: 60, beats: 5, noise: 0.1, width: 25 },
    joy: { score: 'e/1 e/1 f/1 g/1 g/1 f/1 e/1 d/1 c/1 c/1 d/1 e/1 d/1.5 c/0.5 c/2', tempo: 120, beats: 16, noise: 0.05, width: 40 },
    toccata: { score: 'a2/2 g1/2 a2/3 _/2 g1/1 f1/1 e1/1 d1/1 c#1/3 _/2 d1/8 _/8 a1/2 g/2 a1/3 _/2 e/2 f/2 c#/2 d/8', tempo: 240, beats: 61, noise: 0, width: 30 },
    empty: { score: '', tempo: 120, beats: 16, noise: 0, width: 30, low: 55, high: 84, tool: 'write' }
};

const state = {
    ...EXAMPLES.chords, tone: 'pure', edges: 0.6,
    second: false, width2: 80, denoise: 0,
    low: 52, high: 88, volume: 0.5, grid: true, spectrum: true,
    tool: 'move', at: 2,
    parts: []           // what was cut or kept: { keep, from, to } in seconds, { low, high } in Hz
};
const save = remember('gabor_state_v1', state);

// A link carries the notes and what was done to them
const CARRIED = ['score', 'tempo', 'beats', 'tone', 'edges', 'noise', 'width', 'second', 'width2', 'denoise', 'low', 'high', 'parts'];
share.link = () => 'g=' + toAddress(JSON.stringify(Object.fromEntries(CARRIED.map(name => [name, state[name]]))));
try {
    const sent = JSON.parse(fromAddress(arrival.get('g') || ''));
    for (const name of CARRIED) if (typeof sent[name] === typeof state[name]) state[name] = sent[name];
    state.parts = state.parts.filter(part => [part.from, part.to, part.low, part.high].every(Number.isFinite));
} catch (e) { /* no link, or a broken one */ }

const sound = soundInput({
    button: $('mic-btn'), back: $('mic-back'), label: $('mic-label'),
    changed() {
        stopPlaying();
        state.parts = [];
        history.length = 0;
        if (sound.on) Object.assign(state, { low: 40, high: HIGHEST, tool: state.tool === 'write' ? 'move' : state.tool });
        else fitPitches();
        update('signal');
    }
});

/* ---- What is computed ---- */

let notes = [], seconds = 1;
let signal = new Float32Array(1), again = signal;
let first, strength, strongest = 1;     // the transform, how strong each bin is, and the most of all
let mask;                               // 1 for the bins that are still there
let left = 1;                           // how much energy they have

const beat = () => 60 / state.tempo;
const samplesOf = ms => ms / 1000 * SOUND.RATE;

const steps = {
    signal() {
        if (sound.on) {
            seconds = SOUND.SECONDS;
            signal = sound.data.slice();
        } else {
            const { wrong, notes: found, end } = readScore(state.score);
            $('score').setAttribute('aria-invalid', !!wrong);
            $('score-wrong').hidden = !wrong;
            if (wrong) $('score-wrong').textContent = `“${wrong}” is not a note`;
            else {
                notes = found;
                state.beats = limit(Math.max(state.beats, Math.ceil(end)), 2, 64);
            }
            seconds = Math.min(LONGEST, state.beats * beat());
            signal = playScore(notes, beat(), seconds, state);
        }
        state.at = limit(state.at, 0, seconds);
    },
    window() {
        const width = samplesOf(state.width);
        first = gabor(signal, width, Math.floor(width * 0.8));
        strength = magnitudes(first);
        if (state.second) {
            // Strong only where both windows agree
            const other = gabor(signal, samplesOf(state.width2), Math.floor(samplesOf(state.width2) * 0.8));
            const wide = magnitudes(other);
            const across = first.hop / other.hop, up = other.size / first.size;
            for (let frame = 0, i = 0; frame < first.frames; frame++) {
                for (let bin = 0; bin < first.bins; bin++, i++) {
                    strength[i] = Math.sqrt(strength[i] * between(wide, other, frame * across, bin * up));
                }
            }
        }
        strongest = strength.reduce((most, value) => Math.max(most, value), 1e-6);
    },
    parts() {
        const { frames, bins, hop, size } = first, kept = state.parts.some(({ keep }) => keep);
        mask = new Uint8Array(strength.length).fill(kept ? 0 : 1);
        for (const part of [...state.parts].sort((a, b) => b.keep - a.keep)) {
            const from = Math.max(0, Math.ceil(part.from * SOUND.RATE / hop)), to = Math.min(frames - 1, part.to * SOUND.RATE / hop);
            const low = Math.max(0, Math.ceil(part.low * size / SOUND.RATE)), high = Math.min(bins - 1, part.high * size / SOUND.RATE);
            for (let frame = from; frame <= to; frame++) mask.fill(+part.keep, frame * bins + low, frame * bins + Math.floor(high) + 1);
        }
        let all = 0, there = 0;
        const least = state.denoise * strongest;
        for (let i = 0; i < mask.length; i++) {
            const energy = first.re[i] * first.re[i] + first.im[i] * first.im[i];
            if (strength[i] < least) mask[i] = 0;
            all += energy;
            if (mask[i]) there += energy;
        }
        left = all ? there / all : 1;
        again = rebuild(first, mask, signal.length);
    }
};

// The value between the four nearest bins
function between(values, { frames, bins }, x, y) {
    x = limit(x, 0, frames - 1);
    y = limit(y, 0, bins - 1);
    const i = Math.min(x | 0, frames - 2), j = Math.min(y | 0, bins - 2), u = x - i, v = y - j, at = i * bins + j;
    return (values[at] * (1 - v) + values[at + 1] * v) * (1 - u) + (values[at + bins] * (1 - v) + values[at + bins + 1] * v) * u;
}

// Does a step and those after it, at the next frame
const ORDER = ['signal', 'window', 'parts', 'view'];
let waiting = null, version = 0;
function update(step) {
    if (waiting === null || ORDER.indexOf(step) < ORDER.indexOf(waiting)) waiting = step;
    redraw();
}
onFrame = () => {
    if (waiting !== null) {
        for (const step of ORDER.slice(ORDER.indexOf(waiting), 3)) steps[step]();
        waiting = null;
        version++;
        show();
        save();
    }
    movePlaying();
};

/* ---- Drawing ---- */

const STRIP = 72;                       // pixels, for the frequencies under the window
const strip = w => state.spectrum && w > 260 ? STRIP : 0;
const timeWidth = w => w - strip(w);    // all the plots have the same time under each other

// What takes long is drawn once, and then copied
const drawn = new Map();
function once(name, ctx, w, h, colours, draw) {
    const scale = ctx.getTransform().a, key = [version, w, h, scale, ...colours].join();
    let kept = drawn.get(name);
    if (kept?.key !== key) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const inside = canvas.getContext('2d');
        inside.scale(scale, scale);
        draw(inside);
        drawn.set(name, kept = { key, canvas });
    }
    ctx.drawImage(kept.canvas, 0, 0, w, h);
}

// The same scale for both signals, or what was cut would not show
let peak = 1;
function wave(ctx, samples, w, h, colour) {
    const middle = h / 2, scale = (h / 2 - 8) / peak, each = samples.length / w;
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
        let low = Infinity, high = -Infinity;
        for (let i = Math.floor(x * each); i < (x + 1) * each + 1 && i < samples.length; i++) {
            low = Math.min(low, samples[i]);
            high = Math.max(high, samples[i]);
        }
        if (low > high) break;
        ctx.lineTo(x, middle - high * scale);
        ctx.lineTo(x, middle - low * scale);
    }
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1;
    ctx.stroke();
}

function line(ctx, x, h, colour) {
    ctx.fillStyle = colour;
    ctx.fillRect(Math.round(x), 0, 1, h);
}

const signalPlot = sheet($('signal-canvas'), (ctx, w, h) => {
    const wide = timeWidth(w), x = state.at / seconds * wide;
    peak = signal.reduce((most, value) => Math.max(most, Math.abs(value)), 0.05);
    once('signal', ctx, wide, h, [C.thumb], inside => wave(inside, signal, wide, h, C.thumb));

    // What the window lets through, and the window
    for (const [ms, colour] of [...state.second ? [[state.width2, C.accent]] : [], [state.width, C.second]]) {
        const width = ms / 1000 / seconds * wide, from = Math.max(0, x - 4 * width), to = Math.min(wide, x + 4 * width);
        const at = place => Math.exp(-0.5 * ((place - x) / width) ** 2);
        const each = signal.length / wide, scale = (h / 2 - 8) / peak;
        ctx.beginPath();
        for (let place = from; place <= to; place += 0.5) {
            let low = 0, high = 0;
            for (let i = Math.floor(place * each); i < (place + 0.5) * each && i < signal.length; i++) {
                low = Math.min(low, signal[i]);
                high = Math.max(high, signal[i]);
            }
            ctx.lineTo(place, h / 2 - high * at(place) * scale);
            ctx.lineTo(place, h / 2 - low * at(place) * scale);
        }
        ctx.strokeStyle = fade(colour, 0.7);
        ctx.lineWidth = 1;
        ctx.stroke();
        trail(ctx, Array.from({ length: 81 }, (_, i) => {
            const place = x + (i / 40 - 1) * 4 * width;
            return [place, h / 2 - at(place) * (h / 2 - 5)];
        }), colour, 2);
    }
    line(ctx, x, h, fade(C.second, 0.5));
});

const spectrogram = sheet($('spectrogram-canvas'), (ctx, w, h) => {
    const wide = timeWidth(w);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, wide, h);
    ctx.clip();
    once('spectrogram', ctx, wide, h, [C.bg, C.accent, C.ink, state.low, state.high], inside => paint(inside.canvas, wide, h));

    if (state.grid) names(ctx, wide, h);
    if (state.tool === 'write') sheetOfNotes(ctx, wide, h);

    // The parts, with a thin outline
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    for (const part of [...state.parts, ...drag?.part ? [drag.part] : []]) {
        ctx.strokeStyle = part.keep ? C.accent : C.second;
        const [x1, x2] = [part.from, part.to].map(t => t / seconds * wide), [y1, y2] = [part.high, part.low].map(hertz => heightOf(toPitch(Math.max(hertz, 1)), h));
        if (part === drag?.part) {
            ctx.fillStyle = fade(part.keep ? C.accent : C.second, 0.15);
            ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
        }
        ctx.strokeRect(x1 + 0.5, y1 + 0.5, x2 - x1, y2 - y1);
    }
    ctx.setLineDash([]);
    line(ctx, state.at / seconds * wide, h, C.second);
    ctx.restore();
    if (state.grid) times(ctx, wide, h);
    if (strip(w)) spectrum(ctx, wide, w, h);
});

const againPlot = sheet($('again-canvas'), (ctx, w, h) => {
    const wide = timeWidth(w);
    once('again', ctx, wide, h, [C.accent], inside => wave(inside, again, wide, h, C.accent));
    line(ctx, state.at / seconds * wide, h, fade(C.second, 0.5));
});

const heightOf = (pitch, h) => (state.high + 0.5 - pitch) / (state.high - state.low + 1) * h;
const pitchAt = (y, h) => state.high + 0.5 - y / h * (state.high - state.low + 1);
const binOf = pitch => toHertz(pitch) * first.size / SOUND.RATE;

// Column by column, from the background to the accent, and to the ink where it is strongest
function paint(canvas, wide, h) {
    const { width, height } = canvas, ctx = canvas.getContext('2d'), image = ctx.createImageData(width, height);
    const pixels = new Uint32Array(image.data.buffer), [bg, accent, ink] = [C.bg, C.accent, C.ink].map(rgb);
    const colours = Uint32Array.from({ length: 256 }, (_, i) => {
        const u = (i / 255) ** 0.8, [from, to, v] = u < 0.75 ? [bg, accent, u / 0.75] : [accent, ink, (u - 0.75) / 0.5];
        const [r, g, b] = from.map((value, c) => Math.round(value + (to[c] - value) * v));
        return (255 << 24 | b << 16 | g << 8 | r) >>> 0;
    });
    const seen = strength.map((value, i) => mask[i] ? value : 0);
    const { bins } = first, across = (first.frames > 1 ? seconds * SOUND.RATE / first.hop : 0) / width;
    for (let row = 0; row < height; row++) {
        const top = binOf(pitchAt(row / height * h, h)), bottom = binOf(pitchAt((row + 1) / height * h, h));
        for (let column = 0; column < width; column++) {
            const x = (column + 0.5) * across;
            let value;
            if (top - bottom < 1) value = between(seen, first, x, (top + bottom) / 2);
            else {
                // Many bins in a pixel: none of them has to get lost
                value = 0;
                const at = Math.min(first.frames - 1, Math.round(x)) * bins;
                for (let bin = Math.floor(bottom); bin <= top && bin < bins; bin++) value = Math.max(value, seen[at + bin]);
            }
            pixels[row * width + column] = colours[Math.min(255, value / strongest * 255) | 0];
        }
    }
    ctx.putImageData(image, 0, 0);
}

// Numbers under the spectrogram, and names of the notes at their side
function times(ctx, wide, h) {
    const step = [0.5, 1, 2, 4].find(step => step / seconds * wide > 60) || 4;
    ctx.font = '11px "Space Mono", monospace';
    ctx.textAlign = 'center';
    for (let t = step; t < seconds - step / 4; t += step) {
        const x = t / seconds * wide;
        ctx.fillStyle = C.thumb;
        ctx.fillRect(Math.round(x), h - 4, 1, 4);
        write(ctx, `${t} s`, x, h - 7);
    }
    ctx.textAlign = 'left';
}
function names(ctx, wide, h) {
    ctx.font = '11px "Space Mono", monospace';
    for (let pitch = Math.ceil(state.low / 12) * 12; pitch <= state.high; pitch += 12) {
        const y = Math.round(heightOf(pitch, h));
        ctx.fillStyle = fade(C.muted, 0.35);
        ctx.fillRect(0, y, wide, 1);
        write(ctx, nameOf(pitch), 5, y - 4);
    }
}
function write(ctx, text, x, y) {
    ctx.strokeStyle = C.bg;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = C.muted;
    ctx.fillText(text, x, y);
}

// To write: a line for each beat, and the notes that are there
function sheetOfNotes(ctx, wide, h) {
    const each = beat() / seconds * wide, tall = h / (state.high - state.low + 1);
    ctx.fillStyle = fade(C.muted, 0.18);
    if (each > 6) for (let x = each; x < wide; x += each) ctx.fillRect(Math.round(x), 0, 1, h);
    for (const note of [...notes, ...drag?.note ? [drag.note] : []]) {
        const x = note.start * each, y = heightOf(note.pitch + 0.5, h);
        ctx.fillStyle = fade(C.second, note === lit ? 0.45 : 0.15);
        ctx.fillRect(x, y, note.beats * each, tall);
        ctx.strokeStyle = C.second;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, note.beats * each - 1, Math.max(1, tall - 1));
    }
}

// The frequencies in the window, along the same axis
function spectrum(ctx, from, w, h) {
    const frame = state.at * SOUND.RATE / first.hop, size = w - from - 10;
    ctx.beginPath();
    ctx.moveTo(from + 6, h);
    for (let y = h; y >= 0; y--) {
        const value = between(strength, first, frame, binOf(pitchAt(y, h)));
        ctx.lineTo(from + 6 + value / strongest * size, y);
    }
    ctx.lineTo(from + 6, 0);
    ctx.fillStyle = fade(C.second, 0.18);
    ctx.fill();
    ctx.strokeStyle = C.second;
    ctx.lineWidth = 1.5;
    ctx.stroke();
}

/* ---- Pointer ---- */

const history = [];
function change(what) {
    history.push(JSON.stringify([state.score, state.beats, state.parts]));
    if (history.length > 50) history.shift();
    what();
}
function undo() {
    if (!history.length) return;
    [state.score, state.beats, state.parts] = JSON.parse(history.pop());
    update('signal');
}

const TOOLS_SAY = {
    move: 'drag the window', write: 'drag to write a note · press one to take it away',
    cut: 'drag over what to cut', keep: 'drag over what to keep'
};

let drag = null, lit = null;            // what is being done, and the note under the pointer
const timeAt = (plot, e) => limit(plot.at(e)[0] / timeWidth(plot.w) * seconds, 0, seconds);

for (const plot of [signalPlot, againPlot]) {
    const { canvas } = plot;
    const move = e => { stopPlaying(); state.at = timeAt(plot, e); redraw(); };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); move(e); });
    canvas.addEventListener('pointermove', e => { if (canvas.hasPointerCapture(e.pointerId)) move(e); });
    canvas.addEventListener('pointerup', save);
}

const board = spectrogram.canvas;
const pitchOf = e => limit(pitchAt(limit(spectrogram.at(e)[1], 0, spectrogram.h), spectrogram.h), state.low - 0.49, state.high + 0.49);
const noteAt = e => {
    const start = timeAt(spectrogram, e) / beat(), pitch = Math.round(pitchOf(e));
    return notes.find(note => note.pitch === pitch && start >= note.start && start < note.start + note.beats) || null;
};

board.addEventListener('pointerdown', e => {
    if (e.button || drag) return;
    board.setPointerCapture(e.pointerId);
    const time = timeAt(spectrogram, e), pitch = pitchOf(e);
    if (state.tool === 'move') {
        drag = { move: true };
        stopPlaying();
        state.at = time;
    } else if (state.tool === 'write') {
        const old = noteAt(e), start = Math.floor(time / beat() / SNAP + 1e-6) * SNAP;
        drag = old ? { old } : { note: { pitch: Math.round(pitch), start, beats: SNAP, volume: 1 }, start };
        if (!old) beep(drag.note.pitch);
    } else {
        drag = { keep: state.tool === 'keep', time, pitch };
    }
    redraw();
});
board.addEventListener('pointermove', e => {
    const time = timeAt(spectrogram, e), pitch = pitchOf(e), rounded = Math.round(pitch);
    $('place-info').textContent = `${nameOf(rounded)} · ${toHertz(pitch).toFixed(0)} Hz · ${time.toFixed(2)} s`;
    if (state.tool === 'write' && !drag) {
        lit = noteAt(e);
        board.style.cursor = lit ? 'pointer' : '';
    }
    if (drag?.move) state.at = time;
    if (drag?.note) {
        // In both directions from where it started
        const end = Math.floor(time / beat() / SNAP) * SNAP;
        drag.note.start = Math.min(drag.start, end);
        drag.note.beats = Math.abs(end - drag.start) + SNAP;
        if (drag.note.pitch !== rounded) beep(drag.note.pitch = rounded);
    }
    if (drag && 'keep' in drag) {
        const [low, high] = [drag.pitch, pitch].sort((a, b) => a - b), [from, to] = [drag.time, time].sort((a, b) => a - b);
        const big = Math.abs(high - low) > 0.4 && to - from > seconds / 200;
        drag.part = big ? { keep: drag.keep, from, to, low: toHertz(low), high: toHertz(high) } : null;
    }
    if (state.tool === 'write' || drag) redraw();
});
const finish = e => {
    if (!drag) return;
    const { note, old, part, move } = drag, done = e.type === 'pointerup';
    drag = lit = null;
    if (done && note) {
        note.beats = Math.min(note.beats, state.beats - note.start);
        change(() => { state.score = writeScore([...notes, note]); });
        update('signal');
    } else if (done && old && noteAt(e) === old) {
        change(() => { state.score = writeScore(notes.filter(other => other !== old)); });
        update('signal');
    } else if (done && part) {
        change(() => state.parts.push(part));
        update('parts');
    } else if (move) save();
    redraw();
};
board.addEventListener('pointerup', finish);
board.addEventListener('pointercancel', finish);
board.addEventListener('pointerleave', () => { lit = null; $('place-info').textContent = ''; redraw(); });

/* ---- Sound ---- */

let audio = null, playing = null;       // { name, source, began, before }
const context = () => {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    return audio;
};

function play(name) {
    const was = playing?.name;
    stopPlaying();
    if (was === name || sound.recording) return;
    const samples = name === 'signal' ? signal : again, out = context();
    const buffer = out.createBuffer(1, samples.length, SOUND.RATE);
    // As loud as the whole signal, not more: after a cut there is less to hear
    buffer.copyToChannel(samples.map(value => value / peak * 0.9), 0);
    const volume = new GainNode(out, { gain: state.volume }), source = new AudioBufferSourceNode(out, { buffer });
    source.connect(volume).connect(out.destination);
    source.onended = () => { if (playing?.source === source) stopPlaying(true); };
    source.start();
    playing = { name, source, volume, began: out.currentTime, before: state.at };
    time.on = true;
    playButtons();
    redraw();
}
// The window goes along with the sound, and at the end it goes back
function movePlaying() {
    if (playing) state.at = limit(audio.currentTime - playing.began, 0, seconds);
}
function stopPlaying(goBack = false) {
    if (!playing) return;
    const { source, before } = playing;
    playing = null;
    time.on = false;
    source.stop();
    if (goBack) state.at = before;
    playButtons();
    redraw();
}
function playButtons() {
    for (const button of document.querySelectorAll('[data-play]')) {
        const on = playing?.name === button.dataset.play, what = button.dataset.play === 'signal' ? 'the signal' : 'what is left';
        button.innerHTML = icon(on ? 'stop' : 'play');
        button.title = on ? 'Stop' : `Play ${what}`;
        button.setAttribute('aria-label', button.title);
    }
}

// A note that is being written
function beep(pitch) {
    const out = context(), now = out.currentTime;
    const volume = new GainNode(out, { gain: 0 }), source = new OscillatorNode(out, { frequency: toHertz(pitch) });
    volume.gain.linearRampToValueAtTime(state.volume * 0.4, now + 0.01);
    volume.gain.linearRampToValueAtTime(0, now + 0.18);
    source.connect(volume).connect(out.destination);
    source.start();
    source.stop(now + 0.2);
}

// 16 bits, one channel
function saveSound() {
    const bytes = new DataView(new ArrayBuffer(44 + 2 * again.length)), text = (at, word) => [...word].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF'); bytes.setUint32(4, 36 + 2 * again.length, true);
    text(8, 'WAVEfmt '); bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true);
    bytes.setUint32(24, SOUND.RATE, true); bytes.setUint32(28, 2 * SOUND.RATE, true); bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true);
    text(36, 'data'); bytes.setUint32(40, 2 * again.length, true);
    again.forEach((value, i) => bytes.setInt16(44 + 2 * i, limit(value / peak * 0.9, -1, 1) * 32767, true));
    download(new Blob([bytes], { type: 'audio/wav' }), 'gabor.wav');
}

/* ---- Controls ---- */

const SLIDERS = { // which step comes after, and how the value is written
    tempo: ['signal', value => value],
    beats: ['signal', value => `${value} beats`],
    edges: ['signal', value => value < 0.25 ? 'soft' : value < 0.75 ? 'medium' : 'sharp'],
    noise: ['signal', value => value.toFixed(2)],
    width: ['window', value => `${value} ms`],
    width2: ['window', value => `${value} ms`],
    denoise: ['parts', value => value ? `< ${Math.round(value * 100)}%` : 'off'],
    volume: [null, value => value.toFixed(2)]
};

function show() {
    for (const [name, [, words]] of Object.entries(SLIDERS)) {
        $(name + '-slider').value = state[name];
        $(name + '-value').textContent = words(state[name]);
    }
    if (document.activeElement !== $('score')) $('score').value = state.score;
    $('width2-row').hidden = !state.second;
    $('low-input').value = state.low;
    $('high-input').value = state.high;
    const place = pitch => (pitch - LOWEST) / (HIGHEST - LOWEST) * 100;
    $('pitch-fill').style.left = place(state.low) + '%';
    $('pitch-fill').style.width = place(state.high) - place(state.low) + '%';
    $('pitch-value').textContent = `${nameOf(state.low)}–${nameOf(state.high)}`;
    for (const button of document.querySelectorAll('[data-tone]')) button.setAttribute('aria-pressed', button.dataset.tone === state.tone);
    for (const button of document.querySelectorAll('.tools [data-tool]')) button.setAttribute('aria-pressed', button.dataset.tool === state.tool);
    $('spectrogram-container').dataset.tool = state.tool;
    $('tool-label').textContent = TOOLS_SAY[state.tool];
    $('undo-btn').disabled = !history.length;
    $('left-info').textContent = left > 0.9995 ? '' : `${(left * 100).toFixed(left > 0.99 ? 1 : 0)}% left`;
}

for (const [name, [step]] of Object.entries(SLIDERS)) {
    $(name + '-slider').addEventListener('input', e => {
        // What was cut keeps its place among the notes
        if (name === 'tempo') for (const part of state.parts) for (const end of ['from', 'to']) part[end] *= state.tempo / e.target.value;
        state[name] = +e.target.value;
        if (step === 'signal' || name === 'denoise') stopPlaying();
        if (playing) playing.volume.gain.value = state.volume;
        update(step || 'view');
    });
}

for (const [id, name] of [['low-input', 'low'], ['high-input', 'high']]) {
    $(id).addEventListener('input', e => {
        // At least an octave
        const value = +e.target.value;
        state[name] = name === 'low' ? limit(value, LOWEST, state.high - 12) : limit(value, state.low + 12, HIGHEST);
        update('view');
    });
}
document.querySelector('[data-shows="second"]').addEventListener('change', () => update('window'));

for (const button of document.querySelectorAll('[data-tone]')) {
    button.addEventListener('click', () => {
        stopPlaying();
        state.tone = button.dataset.tone;
        fitPitches();
        update('signal');
    });
}
for (const button of document.querySelectorAll('.tools [data-tool]')) {
    button.addEventListener('click', () => {
        state.tool = button.dataset.tool;
        board.style.cursor = '';
        update('view');
    });
}
for (const button of document.querySelectorAll('[data-play]')) button.addEventListener('click', () => play(button.dataset.play));

// All the notes, with some room around them
function fitPitches() {
    const { notes: found } = readScore(state.score);
    if (!found?.length) return;
    const pitches = found.map(({ pitch }) => pitch), more = state.tone === 'string' ? 26 : 7;
    state.low = limit(Math.min(...pitches) - 6, LOWEST, HIGHEST - 24);
    state.high = limit(Math.max(...pitches) + more, state.low + 24, HIGHEST);
}

$('examples').addEventListener('click', e => {
    const example = EXAMPLES[e.target.closest('[data-example]')?.dataset.example];
    if (!example) return;
    stopPlaying();
    change(() => Object.assign(state, { tool: 'move' }, example, { parts: [], denoise: 0 }));
    fitPitches();
    $('score').value = state.score;
    update('signal');
});

$('score').addEventListener('focus', () => { $('score').before = state.score; });
$('score').addEventListener('input', () => {
    stopPlaying();
    const text = $('score').value;
    // One step back for everything that was typed at once
    if ($('score').before === state.score) change(() => { state.score = text; });
    else state.score = text;
    const { notes: found } = readScore(text);
    if (found?.some(({ pitch }) => pitch < state.low || pitch > state.high)) fitPitches();
    update('signal');
});
$('score').addEventListener('blur', () => { $('score').value = state.score; });

$('undo-btn').addEventListener('click', undo);
$('save-btn').addEventListener('click', saveSound);
$('open-btn').addEventListener('click', () => $('file-input').click());
$('file-input').addEventListener('change', e => {
    if (e.target.files[0]) sound.open(e.target.files[0]);
    e.target.value = '';
});

document.addEventListener('keydown', e => {
    if (e.target.matches('textarea, input[type="text"]')) return;
    if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
        e.preventDefault();
        undo();
    } else if (e.key === ' ' && !e.target.matches('button, a')) {
        e.preventDefault();
        play(state.parts.length || state.denoise ? 'again' : 'signal');
    }
});

// The sound that is arriving is drawn a few times in a second
setInterval(() => { if (sound.recording) update('signal'); }, 200);

playButtons();
update('signal');
