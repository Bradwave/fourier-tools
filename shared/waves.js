// The waves of a signal, for all the tools that build one: their maths, then their panel.
// In the panel every wave is a stick on a line of frequencies: a click on the line puts a new one there,
// sideways is frequency, up is amplitude. The open wave is shaped on its own picture.

const LAST = 5;                 // seconds
const LOW = 0.5, HIGH = 50;     // Hz
const LOUD = 2;                 // the highest amplitude
const TURN = 2 * Math.PI;

/* ---- Maths ---- */

function getWaveValue(t, freq, phase, type) {
    const angle = TURN * freq * t + phase;
    if (type === 'square') return Math.sign(Math.cos(angle));
    if (type === 'triangle') return (2 / Math.PI) * Math.asin(Math.cos(angle));
    if (type === 'sawtooth') {
        const turns = angle / TURN;
        return 2 * (turns - Math.floor(turns + 0.5));
    }
    return Math.cos(angle);
}

// tNorm goes from 0, where the wave starts, to 1, where it ends
function getEnvelopeValue(tNorm, type, params) {
    if (type === 'gaussian') {
        const { center, width } = params.gaussian;
        return Math.exp(-((tNorm - center) ** 2) / (2 * width ** 2));
    }
    if (type === 'hann') return 0.5 * (1 - Math.cos(TURN * tNorm));
    if (type === 'square') return 1;
    const { a, d, s, r } = params.adsr;
    if (tNorm < a) return tNorm / a;
    if (tNorm < a + d) return 1 - ((tNorm - a) / d) * (1 - s);
    if (tNorm < 1 - r || r === 0) return s;
    return Math.max(0, s * (1 - (tNorm - (1 - r)) / r));
}

// The value of a wave at time t. Not timed: it lasts forever and has no envelope (and a chirp cannot be).
// speed multiplies the frequencies, to hear them
function waveAt(comp, t, timed = true, speed = 1) {
    if (comp.off) return 0;
    if (!timed) return comp.isChirp ? 0 : comp.amp * getWaveValue(t, comp.freq * speed, comp.phase || 0, comp.waveType);
    const since = t - comp.startTime, duration = comp.endTime - comp.startTime;
    if (since < 0 || t > comp.endTime || duration <= 0) return 0;
    const envelope = getEnvelopeValue(since / duration, comp.envelopeType, comp.envelopeParams);
    if (!comp.isChirp) return comp.amp * envelope * getWaveValue(t, comp.freq * speed, comp.phase || 0, comp.waveType);
    const rate = (comp.freqEnd - comp.freqStart) / duration;
    return comp.amp * envelope * Math.cos(TURN * speed * (comp.freqStart * since + 0.5 * rate * since * since) + (comp.phase || 0));
}

/* ---- Panel ---- */

const SHAPES = {
    sine: ['Sine', 'M2 12C5 2 9 2 12 12S19 22 22 12'],
    square: ['Square', 'M2 18V6H12V18H22V6'],
    triangle: ['Triangle', 'M2 12L7 5L17 19L22 12'],
    sawtooth: ['Sawtooth', 'M2 18L12 6V18L22 6V18'],
    chirp: ['Chirp: the frequency changes along the way', 'M1 12C3 3 7 3 9 12S13 21 15 12S17.5 4 18.5 12S20.5 19 21.5 12']
};
const ENVELOPES = {
    square: ['Constant', 'M3 19V6H21V19'],
    gaussian: ['Gaussian: a bell', 'M2 19C8 19 9 5 12 5S16 19 22 19'],
    hann: ['Hann: smooth from start to end', 'M3 19C8 17 7 5 12 5S16 17 21 19'],
    adsr: ['ADSR: attack, decay, sustain, release', 'M3 19L7 5L11 11H17L21 19']
};
// The rest of a button with one of these on it
const picture = ([name, line]) => `title="${name}" aria-label="${name}"><svg class="line" viewBox="0 0 24 24"><path d="${line}"/></svg>`;
// The icon of a row and a short word; the whole name is in the label
const SIGNS = { shape: ['shape', 'shape'], envelope: ['envelope', 'env'], from: ['from', 'from'], to: ['to', 'to'], frequency: ['freq', 'freq'], amplitude: ['amp', 'amp'], phase: ['phase', 'phase'] };
const sign = name => `<span class="sign" title="${name[0].toUpperCase() + name.slice(1)}">${icon(SIGNS[name][0])}${SIGNS[name][1]}</span>`;
// Signals to start from. The timed ones need waves with a start and an end
const EXAMPLES = {
    'Two notes': { waves: [{ freq: 3 }, { freq: 8, amp: 0.6 }] },
    'Beats': { waves: [{ freq: 10 }, { freq: 11 }] },
    'Square from sines': { waves: [1, 3, 5, 7].map((n, i) => ({ freq: 2 * n, amp: +(4 / Math.PI / n).toFixed(2), phase: i % 2 * Math.PI })) },
    'One after the other': { timed: true, waves: [{ freq: 4, endTime: 2.5 }, { freq: 9, startTime: 2.5 }] },
    'Sweep': { timed: true, waves: [{ isChirp: true, freqStart: 2, freqEnd: 20 }] },
    'Short pulse': { timed: true, waves: [{ freq: 10, envelopeType: 'gaussian', envelopeParams: { gaussian: { center: 0.5, width: 0.05 } } }] }
};

const limit = (v, min, max) => Math.min(Math.max(min, max), Math.max(min, v));
const snap = (v, step) => +(Math.round(v / step) * step).toFixed(4);
const short = v => String(+v.toFixed(2));
const freqToLine = f => Math.log(f / LOW) / Math.log(HIGH / LOW);
const lineToFreq = u => limit(snap(LOW * (HIGH / LOW) ** u, 0.5), LOW, HIGH);
const pitch = comp => comp.isChirp ? `${short(comp.freqStart)}→${short(comp.freqEnd)} Hz` : `${short(comp.freq)} Hz`;

// get, set: the array of waves · make(freq, amp): a new wave · changed(): save · timed(): whether waves have a start
// and an end · needTimed(): called when waves that need it arrive from another tool
function wavesPanel({ root, get, set, make, changed: save, timed = () => true, needTimed = () => {} }) {
    root.innerHTML = `
        <div class="sticks">
            <div class="sticks-area" title="">
                ${[1, 2, 5, 10, 20, 50].map(f => `<span class="tick" style="left: ${freqToLine(f) * 100}%">${f}${f === 50 ? ' Hz' : ''}</span>`).join('')}
                <div class="stick ghost" hidden><i></i><b></b></div>
            </div>
        </div>
        <div class="wave-list"></div>
        <div class="box-body wave-tools">
            ${[['add', 'plus', 'Add a wave'], ['undo', 'undo', 'Undo'], ['redo', 'redo', 'Redo']].map(([what, look, name]) => `<button type="button" class="btn" data-do="${what}" title="${name}" aria-label="${name}">${icon(look)}</button>`).join('')}
            <select aria-label="Examples"></select>
        </div>`;
    const area = root.querySelector('.sticks-area'), ghost = area.querySelector('.ghost'), rows = root.querySelector('.wave-list'), examples = root.querySelector('select');
    const $ = key => root.querySelector(`[data-key="${key}"]`);
    const MINE = here + '_my_waves';
    let mine = null;        // the waves there were before the examples, or before those of a link
    try { mine = JSON.parse(store.getItem(MINE)); } catch (e) { /* none, then */ }
    const keep = waves => {
        mine = waves;
        if (mine) store.setItem(MINE, JSON.stringify(mine));
        else store.removeItem(MINE);
    };
    let lit = null;         // the wave under the pointer, shown in the plots too
    let held = null;        // the handle under the finger

    const find = id => get().find(c => c.id === id);
    const opened = () => get().find(c => !c.collapsed);
    const open = comp => get().forEach(c => { c.collapsed = c !== comp; });

    /* ---- Going back, and on ---- */

    // The waves as text, before every change. Changes close in time, like those of a slider, are one
    const past = [], future = [];
    let now = null, due = 0;
    const text = () => JSON.stringify(get(), (key, value) => key === 'collapsed' ? undefined : value);

    function note() {
        clearTimeout(due);
        due = 0;
        if (now === null || text() === now) return;
        past.push(now);
        if (past.length > 100) past.shift();
        future.length = 0;
        now = text();
        showHistory();
    }

    function changed() {
        save();
        clearTimeout(due);
        due = setTimeout(note, 400);
    }

    function goTo(from, to) {
        note();
        if (!from.length) return;
        to.push(now);
        now = from.pop();
        const last = opened()?.id;
        set(JSON.parse(now));
        for (const comp of get()) comp.collapsed = comp.id !== last;
        lit = null;
        render();
        save();
    }

    function showHistory() {
        root.querySelector('[data-do="undo"]').disabled = !past.length;
        root.querySelector('[data-do="redo"]').disabled = !future.length;
    }

    addEventListener('keydown', e => {
        if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.target.type === 'text') return;
        e.preventDefault();
        if (e.shiftKey) goTo(future, past);
        else goTo(past, future);
    });

    /* ---- Links ---- */

    // Waves that are not timed last as long as the plots
    share.link = share.waves = () => 'waves=' + toAddress(JSON.stringify(get().map(({ id, collapsed, envelopeParams, ...comp }) => ({
        ...comp,
        ...(timed() ? { envelopeParams: { [comp.envelopeType]: envelopeParams[comp.envelopeType] } } : { startTime: 0, endTime: LAST, envelopeType: 'square' })
    }))));

    // What comes from an address can be anything: only known names and numbers within the limits get in
    function read(text) {
        const number = (v, min, max, otherwise) => Number.isFinite(v) ? limit(v, min, max) : otherwise;
        return JSON.parse(fromAddress(text)).slice(0, 40).map(sent => {
            const comp = make(number(sent.freq, LOW, HIGH, 1), number(sent.amp, 0, LOUD, 1)), { gaussian, adsr } = comp.envelopeParams;
            const g = sent.envelopeParams?.gaussian || {}, a = sent.envelopeParams?.adsr || {}, start = number(sent.startTime, 0, LAST - 0.1, 0);
            return Object.assign(comp, {
                off: !!sent.off,
                isChirp: !!sent.isChirp,
                freqStart: number(sent.freqStart, LOW, HIGH, 1),
                freqEnd: number(sent.freqEnd, LOW, HIGH, 5),
                phase: number(sent.phase, 0, TURN, 0),
                waveType: sent.waveType in SHAPES ? sent.waveType : 'sine',
                startTime: start,
                endTime: number(sent.endTime, start + 0.1, LAST, LAST),
                envelopeType: sent.envelopeType in ENVELOPES ? sent.envelopeType : 'square',
                envelopeParams: {
                    ...comp.envelopeParams,
                    gaussian: { center: number(g.center, 0, 1, gaussian.center), width: number(g.width, 0.02, 0.5, gaussian.width) },
                    adsr: { a: number(a.a, 0, 1, adsr.a), d: number(a.d, 0, 1, adsr.d), s: number(a.s, 0, 1, adsr.s), r: number(a.r, 0, 1, adsr.r) }
                }
            });
        });
    }

    function readAddress() {
        const sent = arrival.get('waves');
        if (!sent) return;
        arrival.delete('waves');
        try {
            const waves = read(sent), always = c => !c.isChirp && c.envelopeType === 'square' && c.startTime === 0 && c.endTime === LAST;
            if (!mine) keep(get());
            set(waves);
            if (!waves.every(always)) needTimed();
        } catch (e) { /* a broken link: the waves stay as they were */ }
    }

    /* ---- What there is ---- */

    function render() {
        readAddress();
        const focus = root.contains(document.activeElement) && document.activeElement.dataset.key;
        open(opened());     // one at a time
        area.querySelectorAll('[data-id]').forEach(el => el.remove());
        area.insertAdjacentHTML('beforeend', get().map(comp => {
            const stick = part => `<div class="stick" data-id="${comp.id}" data-end="${part}"><button type="button" class="grip" data-key="${comp.id}-${part}" data-part="${part}"></button><b></b></div>`;
            return comp.isChirp ? `<div class="sweep" data-id="${comp.id}"></div>${stick('freqStart')}${stick('freqEnd')}` : stick('freq');
        }).join(''));
        rows.innerHTML = get().map(rowHTML).join('');
        examples.innerHTML = '<option value="">Examples</option>' + (mine ? '<option value="mine">Back to my waves</option>' : '')
            + Object.entries(EXAMPLES).filter(([, x]) => timed() || !x.timed).map(([name]) => `<option>${name}</option>`).join('');
        update();
        if (now === null) now = text();
        showHistory();
        if (focus) $(focus)?.focus();
    }

    function rowHTML(comp) {
        const mute = comp.isChirp && !timed();
        return `<div class="wave ${mute ? 'mute' : ''}" data-id="${comp.id}" ${mute ? 'title="Chirps are only heard and drawn in a real signal"' : ''}>
            <div class="wave-head">
                <button type="button" class="wave-open" data-key="${comp.id}-open" data-do="open" aria-expanded="${!comp.collapsed}" title="${comp.collapsed ? 'Open' : 'Close'}"><svg class="ic"><use href="#i-down"></use></svg><canvas></canvas><span></span></button>
                <input type="checkbox" data-key="${comp.id}-on" data-do="on" title="In the signal" aria-label="In the signal" ${comp.off ? '' : 'checked'}>
                <button type="button" class="icon-btn" data-do="remove" title="Remove" aria-label="Remove"><svg class="ic"><use href="#i-close"></use></svg></button>
            </div>
            ${comp.collapsed ? '' : editorHTML(comp)}
        </div>`;
    }

    function choice(label, what, options, current, id) {
        return `<div class="row">${sign(label)}<div class="choice">${Object.entries(options).map(([key, look]) =>
            `<button type="button" class="btn" data-key="${id}-${key}-${what}" data-do="${what}" data-value="${key}" aria-pressed="${key === current}" ${picture(look)}</button>`).join('')}</div></div>`;
    }

    const slider = (id, label, prop, unit, min, max, step, inside = '') => `<div class="row">
            ${sign(label)}
            <div class="slide">${inside}<input type="range" data-key="${id}-${prop}-range" data-set="${prop}" aria-label="${label}" min="${min}" max="${max}" step="${step}"></div>
            <label class="val"><input type="text" inputmode="decimal" data-key="${id}-${prop}-number" data-set="${prop}" aria-label="${label}">${unit}</label>
        </div>`;

    function editorHTML(comp) {
        const { id } = comp, line = (label, prop) => slider(id, label, prop, ' Hz', 0, 1, 'any');
        const grip = (part, name, kind = '') => `<button type="button" class="grip ${kind}" data-key="${id}-${part}" data-part="${part}" title="${name}" aria-label="${name}"></button>`;
        const type = comp.envelopeType || 'adsr';
        return `<div class="wave-editor">
            ${choice('shape', 'shape', SHAPES, comp.isChirp ? 'chirp' : comp.waveType || 'sine', id)}
            <div class="wave-plot"><canvas></canvas>
                ${timed() ? grip('start', 'Start', 'edge') + grip('end', 'End', 'edge') : ''}
                ${timed() && type === 'gaussian' ? grip('width', 'Width') : ''}
                ${timed() && type === 'adsr' ? grip('sustain', 'Decay and sustain') + grip('release', 'Release') : ''}
                ${grip('top', !timed() || type === 'hann' || type === 'square' ? 'Amplitude' : type === 'adsr' ? 'Attack and amplitude' : 'Centre and amplitude')}
            </div>
            ${timed() ? '<p class="wave-says"></p>' + choice('envelope', 'envelope', ENVELOPES, type, id) : ''}
            ${comp.isChirp ? line('from', 'freqStart') + line('to', 'freqEnd') : line('frequency', 'freq')}
            ${slider(id, 'amplitude', 'amp', '', 0, LOUD, 0.05)}
            ${slider(id, 'phase', 'phase', ' rad', 0, TURN, TURN / 48, '<canvas></canvas>')}
        </div>`;
    }

    // Everything that moves while a wave changes
    function update() {
        for (const comp of get()) {
            const on = !comp.collapsed;
            for (const el of area.querySelectorAll(`[data-id="${comp.id}"]`)) {
                el.classList.toggle('on', on);
                el.classList.toggle('off', !!comp.off || comp.isChirp && !timed());
                el.style.height = comp.amp / LOUD * 100 + '%';
                if (el.className.startsWith('sweep')) {
                    const [a, b] = [comp.freqStart, comp.freqEnd].map(freqToLine).sort((p, q) => p - q);
                    el.style.left = a * 100 + '%';
                    el.style.width = (b - a) * 100 + '%';
                    continue;
                }
                const f = comp[el.dataset.end], name = `${pitch(comp)}, amplitude ${short(comp.amp)}`;
                el.style.left = freqToLine(limit(f, LOW, HIGH)) * 100 + '%';
                el.querySelector('b').textContent = on ? short(f) + ' Hz' : '';
                el.querySelector('.grip').title = name;
                el.querySelector('.grip').setAttribute('aria-label', name);
            }
            const row = rows.querySelector(`[data-id="${comp.id}"]`);
            row.classList.toggle('off', !!comp.off);
            row.querySelector('.wave-open span').textContent = pitch(comp);
            drawLine(row.querySelector('.wave-open canvas'), comp);
            if (on) updateEditor(row, comp);
        }
    }

    function updateEditor(row, comp) {
        for (const input of row.querySelectorAll('[data-set]')) {
            const prop = input.dataset.set, v = comp[prop] || 0;
            if (input.type === 'range') {
                if (input !== document.activeElement || held) input.value = prop.startsWith('freq') ? freqToLine(v) : v;
                input.setAttribute('aria-valuetext', short(v));
            } else if (input !== document.activeElement) input.value = short(v);
        }
        drawPhase(row.querySelector('.slide canvas'), comp);
        const plot = drawPlot(row.querySelector('.wave-plot canvas'), comp);
        for (const [part, [t, v]] of Object.entries(places(comp))) {
            const el = $(`${comp.id}-${part}`);
            if (el) { el.style.left = plot.x(t) + 'px'; el.style.top = plot.y(v) + 'px'; }
        }
        const says = row.querySelector('.wave-says');
        if (says) says.textContent = sentence(comp);
    }

    // Where the handles of the picture are: time and value
    function places(comp) {
        const { startTime, endTime, amp } = comp, long = endTime - startTime, at = u => startTime + u * long, type = comp.envelopeType || 'adsr';
        const edges = { start: [startTime, 0], end: [endTime, 0] };
        if (!timed()) return { top: [LAST / 2, amp] };
        if (type === 'gaussian') {
            const { center, width } = comp.envelopeParams.gaussian, side = center + width > 0.98 ? -1 : 1;
            return { ...edges, top: [at(center), amp], width: [at(center + side * width), amp * Math.exp(-0.5)] };
        }
        if (type === 'adsr') {
            const { a, d, s, r } = comp.envelopeParams.adsr;
            return { ...edges, top: [at(a), amp], sustain: [at(Math.min(1, a + d)), amp * s], release: [at(1 - r), amp * s] };
        }
        return { ...edges, top: [at(0.5), amp] };
    }

    function sentence(comp) {
        const { startTime, endTime } = comp, long = endTime - startTime, s = v => (v * long).toFixed(2), type = comp.envelopeType || 'adsr';
        const when = `${startTime.toFixed(1)}–${endTime.toFixed(1)} s`;
        if (type === 'gaussian') return `${when} · centre ${(startTime + comp.envelopeParams.gaussian.center * long).toFixed(2)} · width ${s(comp.envelopeParams.gaussian.width)}`;
        if (type === 'adsr') {
            const p = comp.envelopeParams.adsr;
            return `${when} · A ${s(p.a)} D ${s(p.d)} S ${p.s.toFixed(2)} R ${s(p.r)}`;
        }
        return when;
    }

    /* ---- Pictures ---- */

    function fit(canvas) {
        const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        return { ctx, w, h };
    }

    // The curve of a wave from 0 to LAST seconds. Fast waves take more than one point per pixel
    function curve(ctx, comp, x, y, w) {
        const fast = comp.isChirp ? Math.max(comp.freqStart, comp.freqEnd) : comp.freq, n = w * Math.ceil(fast * LAST * 8 / w);
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
            const t = i / n * LAST;
            ctx.lineTo(x(t), y(waveAt({ ...comp, off: false }, t, timed())));
        }
        ctx.stroke();
    }

    function drawLine(canvas, comp) {
        const { ctx, w, h } = fit(canvas);
        ctx.strokeStyle = comp.off ? C.muted : C.accent;
        ctx.lineWidth = 1.25;
        curve(ctx, comp, t => t / LAST * w, v => h / 2 - v / (LOUD * 1.1) * h / 2, w);
    }

    const EDGE = 7, FOOT = 15;      // room for the handles at the sides, and for the seconds underneath
    function drawPlot(canvas, comp) {
        const { ctx, w, h } = fit(canvas), mid = (h - FOOT) / 2;
        const x = t => EDGE + t / LAST * (w - 2 * EDGE), y = v => mid - v / LOUD * (mid - EDGE);
        ctx.font = '10px "Space Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = C.muted;
        ctx.strokeStyle = C.border;
        ctx.beginPath();
        for (let t = 0; t <= LAST; t++) {
            const at = Math.round(x(t)) + 0.5;
            ctx.moveTo(at, 0);
            ctx.lineTo(at, h - FOOT);
            if (t && t < LAST) ctx.fillText(t + ' s', at, h - 3);
        }
        ctx.moveTo(x(0), Math.round(mid) + 0.5);
        ctx.lineTo(x(LAST), Math.round(mid) + 0.5);
        ctx.stroke();

        // the envelope, above and below
        const from = timed() ? comp.startTime : 0, to = timed() ? comp.endTime : LAST, top = [];
        for (let i = 0; i <= 160; i++) top.push([x(from + i / 160 * (to - from)), timed() ? comp.amp * getEnvelopeValue(i / 160, comp.envelopeType, comp.envelopeParams) : comp.amp]);
        ctx.beginPath();
        for (const [px, v] of top) ctx.lineTo(px, y(v));
        for (const [px, v] of [...top].reverse()) ctx.lineTo(px, y(-v));
        ctx.fillStyle = fade(C.accent, 0.12);
        ctx.fill();

        ctx.strokeStyle = comp.off ? C.muted : C.accent;
        ctx.lineWidth = 1.25;
        curve(ctx, comp, x, y, w - 2 * EDGE);
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const [px, v] of top) ctx.lineTo(px, y(v));
        ctx.stroke();
        return { x, y, mid, scale: (mid - EDGE) / LOUD, wide: w - 2 * EDGE };
    }

    // One cycle of the wave, and the point where it starts: it lies under a range input, which does the rest
    function drawPhase(canvas, comp) {
        const { ctx, w, h } = fit(canvas), r = 5.5, type = comp.isChirp ? 'sine' : comp.waveType;
        const y = turn => h / 2 - getWaveValue(0, 0, turn, type) * (h / 2 - r - 0.5), at = comp.phase || 0;
        ctx.strokeStyle = C.thumb;
        ctx.beginPath();
        for (let i = 0; i <= 100; i++) ctx.lineTo(r + i / 100 * (w - 2 * r), y(i / 100 * TURN));
        ctx.stroke();
        ctx.fillStyle = C.accent;
        ctx.fillRect(at / TURN * (w - 2 * r), y(at) - r, 2 * r, 2 * r);
    }

    /* ---- Hands ---- */

    // A change to a wave, by whatever means
    function change(comp, now) {
        Object.assign(comp, now);
        update();
        changed();
    }

    function add(freq, amp = 0.7) {
        const comp = make(freq, amp);
        get().push(comp);
        open(comp);
        render();
        changed();
        return comp;
    }

    const areaAt = e => {
        const box = area.getBoundingClientRect();
        return [(e.clientX - box.left) / box.width, (box.bottom - e.clientY) / box.height * LOUD];
    };

    // Moves a handle: to a time and a value on the picture, to a place and an amplitude on the line
    function move(comp, part, x, y) {
        const amp = limit(snap(y, 0.05), 0, LOUD);
        if (part.startsWith('freq')) return change(comp, { [part]: lineToFreq(x), amp });
        const long = comp.endTime - comp.startTime, u = (x - comp.startTime) / long, { gaussian, adsr } = comp.envelopeParams, type = comp.envelopeType || 'adsr';
        if (part === 'start') return change(comp, { startTime: limit(snap(x, 0.1), 0, comp.endTime - 0.1) });
        if (part === 'end') return change(comp, { endTime: limit(snap(x, 0.1), comp.startTime + 0.1, LAST) });
        if (part === 'width') gaussian.width = limit(snap(Math.abs(u - gaussian.center), 0.01), 0.02, 0.5);
        if (part === 'sustain') {
            adsr.d = limit(snap(u - adsr.a, 0.01), 0, 1 - adsr.r - adsr.a);
            if (comp.amp) adsr.s = limit(snap(y / comp.amp, 0.01), 0, 1);
        }
        if (part === 'release') adsr.r = limit(snap(1 - u, 0.01), 0, 1 - adsr.a - adsr.d);
        if (part !== 'top') return change(comp, {});
        if (timed() && type === 'gaussian') gaussian.center = limit(snap(u, 0.01), 0, 1);
        if (timed() && type === 'adsr') adsr.a = limit(snap(u, 0.01), 0, 1 - adsr.r - adsr.d);
        change(comp, { amp });
    }

    const spot = (comp, part) => part.startsWith('freq') ? [freqToLine(comp[part]), comp.amp] : places(comp)[part];
    function pointer(e, comp, part) {
        if (part.startsWith('freq')) return areaAt(e);
        const box = rows.querySelector(`[data-id="${comp.id}"] .wave-plot canvas`).getBoundingClientRect(), mid = (box.height - FOOT) / 2;
        return [(e.clientX - box.left - EDGE) / (box.width - 2 * EDGE) * LAST, (box.top + mid - e.clientY) / (mid - EDGE) * LOUD];
    }

    function hold(e, comp, part) {
        // the panel keeps the pointer: the handle itself is drawn again when another wave opens
        root.setPointerCapture(e.pointerId);
        e.preventDefault();
        const [x, y] = pointer(e, comp, part), [a, b] = spot(comp, part);
        held = { pointer: e.pointerId, comp, part, dx: a - x, dy: b - y };
        lit = comp;
        root.classList.add('holding');
    }

    root.addEventListener('pointerdown', e => {
        root.classList.add('by-hand');
        if (e.button) return;
        const grip = e.target.closest('.grip');
        if (grip) {
            const comp = find(grip.closest('[data-id]').dataset.id);
            if (comp.collapsed) { open(comp); render(); changed(); }
            $(`${comp.id}-${grip.dataset.part}`).focus({ preventScroll: true });
            hold(e, comp, grip.dataset.part);
        } else if (e.target === area && e.pointerType === 'mouse') {
            // with a mouse it can be dragged at once; a finger may be scrolling, so it waits for the click
            const [x, y] = areaAt(e), comp = add(lineToFreq(x), limit(snap(y, 0.05), 0.05, LOUD));
            ghost.hidden = true;
            hold(e, comp, 'freq');
        }
    });
    root.addEventListener('pointermove', e => {
        if (!held || e.pointerId !== held.pointer) return;
        const [x, y] = pointer(e, held.comp, held.part);
        move(held.comp, held.part, x + held.dx, y + held.dy);
    });
    const drop = e => {
        if (!held || e.pointerId !== held.pointer) return;
        held = lit = null;
        root.classList.remove('holding');
    };
    root.addEventListener('pointerup', drop);
    root.addEventListener('pointercancel', drop);
    area.addEventListener('click', e => {
        if (e.target !== area || e.pointerType === 'mouse') return;
        const [x, y] = areaAt(e);
        add(lineToFreq(x), limit(snap(y, 0.05), 0.05, LOUD));
    });

    // Where a click would put a wave
    area.addEventListener('pointermove', e => {
        ghost.hidden = !!held || e.pointerType !== 'mouse' || e.target !== area;
        if (ghost.hidden) return;
        const [x, y] = areaAt(e), f = lineToFreq(x);
        ghost.style.left = freqToLine(f) * 100 + '%';
        ghost.style.height = limit(y / LOUD, 0, 1) * 100 + '%';
        ghost.querySelector('b').textContent = short(f) + ' Hz';
    });
    area.addEventListener('pointerleave', () => { ghost.hidden = true; });

    // The wave under the pointer shows in the plots
    root.addEventListener('pointerover', e => { if (!held && e.pointerType === 'mouse') lit = find(e.target.closest('[data-id]')?.dataset.id) || null; });
    root.addEventListener('pointerleave', () => { if (!held) lit = null; });

    const todo = {
        undo() { goTo(past, future); },
        redo() { goTo(future, past); },
        add() { add([5, 8, 12, 3, 16, 7, 20, 1].find(f => get().every(c => c.isChirp || Math.abs(c.freq - f) > 0.6)) || 10); },
        on(comp, el) { change(comp, { off: !el.checked }); },
        open(comp) {
            if (comp.collapsed) open(comp);
            else comp.collapsed = true;
            render();
            changed();
        },
        remove(comp) {
            const all = get(), i = all.indexOf(comp);
            all.splice(i, 1);
            lit = null;
            if (!comp.collapsed && all.length) open(all[Math.min(i, all.length - 1)]);
            render();
            changed();
        },
        shape(comp, el) {
            const to = el.dataset.value;
            // the chirp starts from the frequency there was, and the other way round
            if (to === 'chirp' && !comp.isChirp) Object.assign(comp, { isChirp: true, freqStart: comp.freq, freqEnd: Math.min(HIGH, comp.freq * 3) });
            if (to !== 'chirp') Object.assign(comp, { isChirp: false, waveType: to, freq: comp.isChirp ? comp.freqStart : comp.freq });
            render();
            changed();
        },
        envelope(comp, el) {
            comp.envelopeType = el.dataset.value;
            render();
            changed();
        }
    };
    root.addEventListener('click', e => {
        const el = e.target.closest('[data-do]');
        if (el) todo[el.dataset.do](find(el.closest('[data-id]')?.dataset.id), el);
    });

    root.addEventListener('input', e => {
        const el = e.target, prop = el.dataset.set;
        if (!prop) return;
        const comp = find(el.closest('[data-id]').dataset.id), freq = prop.startsWith('freq');
        const v = el.type === 'range' && freq ? lineToFreq(+el.value) : parseFloat(el.value.replace(',', '.'));
        if (Number.isFinite(v)) change(comp, { [prop]: limit(v, freq ? LOW : 0, freq ? HIGH : prop === 'amp' ? LOUD : TURN) });
    });
    root.addEventListener('focusout', e => { if (e.target.type === 'text') setTimeout(update); });

    examples.addEventListener('change', () => {
        const name = examples.value;
        if (!name) return;
        if (name === 'mine') {
            set(mine);
            keep(null);
        } else {
            if (!mine) keep(get());
            set(EXAMPLES[name].waves.map(w => {
                const comp = make(w.freq || 1, w.amp ?? 1);
                return Object.assign(comp, { envelopeType: 'square' }, w, { envelopeParams: { ...comp.envelopeParams, ...structuredClone(w.envelopeParams) } });
            }));
        }
        render();
        changed();
    });

    root.addEventListener('keydown', e => {
        root.classList.remove('by-hand');
        if (e.key === 'Enter' && e.target.type === 'text') return e.target.blur();
        const x = { ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0, y = { ArrowDown: -1, ArrowUp: 1 }[e.key] || 0;
        const grip = e.target.closest('.grip'), slide = e.target.type === 'range' && e.target.dataset.set.startsWith('freq');
        if (!(x || y) || !grip && !slide) return;
        e.preventDefault();
        e.stopPropagation();        // the arrows move the cursors of the plots too
        const comp = find(e.target.closest('[data-id]').dataset.id), part = grip ? grip.dataset.part : e.target.dataset.set;
        if (part.startsWith('freq')) return change(comp, { [part]: limit(comp[part] + (slide ? x || y : x) * 0.5, LOW, HIGH), amp: limit(snap(comp.amp + (slide ? 0 : y) * 0.05, 0.05), 0, LOUD) });
        const [t, v] = spot(comp, part);
        move(comp, part, t + x * 0.1, v + y * 0.05);
    });

    return {
        render,
        // The wave under the pointer, alone, behind the whole signal. There is no need when it is the only one
        drawLit(ctx, x, y, from, to, w) {
            if (!lit || lit.off || get().filter(c => !c.off).length < 2) return;
            ctx.save();
            ctx.strokeStyle = C.muted;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let i = 0; i <= w * 2; i++) {
                const t = from + i / (w * 2) * (to - from);
                ctx.lineTo(x(t), y(waveAt(lit, t, timed())));
            }
            ctx.stroke();
            ctx.restore();
        },
        // Its frequency, as a square at the foot of a spectrum
        markLit(ctx, x, foot) {
            if (!lit) return;
            ctx.save();
            ctx.fillStyle = C.accent;
            for (const f of lit.isChirp ? [lit.freqStart, lit.freqEnd] : [lit.freq]) ctx.fillRect(x(f) - 4, foot - 4, 8, 8);
            ctx.restore();
        }
    };
}
