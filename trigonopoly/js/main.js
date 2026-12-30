// A trigonometric polynomial: the sum of points that rotate around one another, r·e^(i(nt+θ)) for some whole n.

const RANGE = 3, WIDEST = 8; // n goes from −RANGE to RANGE, or as far as WIDEST

const EXAMPLES = {
    'Fish': { '-1': [1], 1: [1], 2: [1] },
    'Ellipse': { '-1': [1], 1: [2.5] },
    'Segment': { '-1': [2], 1: [2] },
    'Cardioid': { 1: [2], 2: [1] },
    'Three petals': { '-2': [2], 1: [2] },
    'Triangle': { '-2': [0.7], 1: [2.8] },
    'Square': { '-3': [0.4], 1: [3] },
    'Five loops': { '-4': [1.2], 1: [2.4] },
    'Star': { '-2': [2.4], 3: [1.6] }
};

const state = { terms: EXAMPLES.Fish, range: RANGE, speed: 1, grid: true, circles: true, line: true };
const save = remember('trigonopoly_state_v1', state);

// { n: [r, θ] } with numbers within the limits, whatever is given
function clean(terms) {
    const result = {};
    for (const [n, [r, phase = 0]] of Object.entries(terms)) {
        const speed = Math.round(n);
        if (speed && Math.abs(speed) <= WIDEST && r > 0) result[speed] = [limit(+r, 0, 5), ((+phase || 0) % TURN + TURN) % TURN];
    }
    return result;
}

// From a link: the terms, or a curve from another tool, of which only the slowest points are kept
if (arrival.has('poly')) {
    state.terms = Object.fromEntries(arrival.get('poly').split(',').map(term => term.split(':')).map(([n, r, phase]) => [n, [parseFloat(r), parseFloat(phase)]]));
} else if (arrival.has('curve')) {
    const points = curveFromAddress(arrival.get('curve'));
    if (points) state.terms = Object.fromEntries(coefficients(evenly(points, 256), WIDEST).filter(({ n, r }) => n && r > 0.005).map(({ n, r, phase }) => [n, [r, phase]]));
}
try { state.terms = clean(state.terms); } catch (e) { state.terms = clean(EXAMPLES.Fish); }

share.link = () => 'poly=' + list.map(({ n, r, phase }) => `${n}:${+r.toFixed(3)}:${+phase.toFixed(3)}`).join(',');
share.curve = () => 'curve=' + curveToAddress(whole(list, 256));

let list = [], line = [];
function compute() {
    list = Object.entries(state.terms).map(([n, [r, phase]]) => ({ n: +n, r, phase })).sort((a, b) => a.n - b.n);
    line = whole(list, 1000);
    state.range = Math.max(state.range, ...list.map(({ n }) => Math.abs(n)));
}

/* ---- Plane ---- */

plane($('plane-canvas'), {
    half: 4.6,
    grid: () => state.grid,
    // The tip of an arm can be dragged: it sets r and θ of that term
    grab(point, reach) {
        const places = chain(list, time.t), near = places.map(([x, y]) => Math.hypot(point[0] - x, point[1] - y)), closest = near.indexOf(Math.min(...near));
        if (!state.circles || !(near[closest] < reach)) return null;
        const { n } = list[closest], wasOn = time.on;
        time.play(false);
        return to => {
            if (!to) {
                time.play(wasOn);
                return save();
            }
            const i = list.findIndex(term => term.n === n), [x, y] = i ? chain(list, time.t)[i - 1] : [0, 0];
            state.terms[n] = [limit(Math.hypot(to[0] - x, to[1] - y), 0.02, 5), ((Math.atan2(to[1] - y, to[0] - x) - n * time.t) % TURN + TURN) % TURN];
            change();
        };
    },
    draw(ctx, p) {
        const now = time.t / TURN * line.length, tip = p.at(chain(list, time.t).at(-1) || [0, 0]);
        if (state.line) {
            trail(ctx, line.map(p.at), fade(C.ink, 0.25), 2, true);
            trail(ctx, [...line.slice(0, Math.ceil(now)).map(p.at), tip], C.ink, 2.5);
        }
        if (state.circles) {
            drawChain(ctx, p, list, time.t);
            for (const place of chain(list, time.t)) dot(ctx, p.at(place), 2.5, C.muted);
        }
        dot(ctx, tip, 5, C.ink);
    }
});

/* ---- x and y against t ---- */

const coordinates = sheet($('time-canvas'), (ctx, w, h) => {
    const most = Math.max(0.5, ...line.flat().map(Math.abs)), x = k => k / line.length * w, y = v => h / 2 - 6 - v / most * (h / 2 - 22), now = time.t / TURN * w;
    ctx.font = '11px "Space Mono", monospace';
    ctx.fillStyle = C.muted;
    trail(ctx, [[0, y(0)], [w, y(0)]], C.border, 1);
    for (const [k, name] of [[1, 'π/2'], [2, 'π'], [3, '3π/2']]) {
        trail(ctx, [[k * w / 4, 0], [k * w / 4, h - 16]], C.border, 1);
        ctx.fillText(name, k * w / 4 - ctx.measureText(name).width / 2, h - 4);
    }
    for (const [c, colour] of [[0, C.accent], [1, C.second]]) trail(ctx, [...line, line[0]].map((point, k) => [x(k), y(point[c])]), colour, 1.75);
    trail(ctx, [[now, 0], [now, h - 16]], C.ink, 1);
    const at = chain(list, time.t).at(-1) || [0, 0];
    dot(ctx, [now, y(at[0])], 3.5, C.accent);
    dot(ctx, [now, y(at[1])], 3.5, C.second);
    $('time-info').textContent = `t = ${time.t.toFixed(2)}`;
});
const seek = e => { time.t = limit(coordinates.at(e)[0] / coordinates.w, 0, 0.9999) * TURN; redraw(); };
coordinates.canvas.addEventListener('pointerdown', e => {
    coordinates.canvas.setPointerCapture(e.pointerId);
    time.play(false);
    seek(e);
});
coordinates.canvas.addEventListener('pointermove', e => { if (e.buttons) seek(e); });

/* ---- Controls ---- */

const degrees = phase => Math.round(phase / TURN * 360) % 360;

function rows() {
    const speeds = Array.from({ length: 2 * state.range + 1 }, (_, i) => i - state.range).filter(n => n);
    $('terms').innerHTML = '<b>n</b><b>r</b><span></span><b>θ</b><span></span><span></span>' + speeds.map(n => `
        <b class="${n > 0 ? 'left' : 'right'}" title="${n > 0 ? 'Counterclockwise' : 'Clockwise'}">${n > 0 ? '+' : '−'}${Math.abs(n)}</b>
        <input type="range" min="0" max="5" step="0.05" data-n="${n}" data-part="0" aria-label="r for n = ${n}"><span class="val"></span>
        <input type="range" min="0" max="${TURN}" step="${TURN / 72}" data-n="${n}" data-part="1" aria-label="θ for n = ${n}"><span class="val"></span>
        <button type="button" class="icon-btn" data-remove="${n}" title="Remove" aria-label="Remove">${icon('close')}</button>`).join('');
}

function show() {
    for (const input of $('terms').querySelectorAll('input')) {
        const [r, phase] = state.terms[input.dataset.n] || [0, 0], first = input.dataset.part === '0';
        input.value = first ? r : phase;
        input.disabled = !first && !r;
        input.nextElementSibling.textContent = first ? r.toFixed(2) : degrees(phase) + '°';
        input.nextElementSibling.classList.toggle('mute', !r);
        if (!first) input.nextElementSibling.nextElementSibling.style.visibility = r ? '' : 'hidden';
    }
    $('more-btn').disabled = state.range >= WIDEST;
    // The formula: r e^(i(nt + θ)) for each term
    $('formula').innerHTML = `<math>${list.map(({ n, r, phase }, i) => {
        const one = Math.abs(r - 1) < 0.005 ? '' : `<mn>${+r.toFixed(2)}</mn>`, turn = +(phase % TURN).toFixed(2);
        const speed = `${n < 0 ? '<mo form="prefix">−</mo>' : ''}${Math.abs(n) === 1 ? '' : `<mn>${Math.abs(n)}</mn>`}<mi>t</mi>`;
        const exponent = turn ? `<mi>i</mi><mo stretchy="false">(</mo>${speed}<mo>+</mo><mn>${turn}</mn><mo stretchy="false">)</mo>` : n < 0 ? `<mo form="prefix">−</mo>${Math.abs(n) === 1 ? '' : `<mn>${Math.abs(n)}</mn>`}<mi>i</mi><mi>t</mi>` : `${n === 1 ? '' : `<mn>${n}</mn>`}<mi>i</mi><mi>t</mi>`;
        return `${i ? '<mo>+</mo>' : ''}${one}<msup><mi>e</mi><mrow>${exponent}</mrow></msup>`;
    }).join('') || '<mn>0</mn>'}</math>`;
}

function change() {
    $('examples').value = '';
    compute();
    show();
    redraw();
}

$('terms').addEventListener('input', e => {
    const { n, part } = e.target.dataset, term = state.terms[n] || [0, 0];
    term[part] = +e.target.value;
    if (term[0]) state.terms[n] = term;
    else delete state.terms[n];
    change();
    save();
});
$('terms').addEventListener('click', e => {
    const n = e.target.closest('[data-remove]')?.dataset.remove;
    if (!n) return;
    delete state.terms[n];
    change();
    save();
});
$('more-btn').addEventListener('click', () => {
    state.range++;
    rows();
    show();
    save();
});

function start(terms) {
    state.terms = clean(terms);
    state.range = RANGE;
    time.t = 0;
    compute();
    rows();
    change();
    save();
}
$('zero-btn').addEventListener('click', () => start({}));
$('chance-btn').addEventListener('click', () => {
    const speeds = [-4, -3, -2, -1, 1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, 2 + Math.floor(Math.random() * 3));
    start(Object.fromEntries(speeds.map((n, i) => [n, [+((i ? 1.5 : 2.2) / Math.sqrt(i + 1) * (0.5 + Math.random() / 2)).toFixed(2), Math.floor(Math.random() * 24) * TURN / 24]])));
});
$('examples').innerHTML = '<option value="">Examples</option>' + Object.keys(EXAMPLES).map(name => `<option>${name}</option>`).join('');
$('examples').addEventListener('change', e => {
    const name = e.target.value;
    if (!name) return;
    start(EXAMPLES[name]);
    e.target.value = name;
});

$('speed-slider').value = time.speed = state.speed;
const showSpeed = () => { $('speed-value').textContent = '×' + state.speed.toFixed(1); };
$('speed-slider').addEventListener('input', e => {
    state.speed = time.speed = +e.target.value;
    showSpeed();
    save();
});
showSpeed();

// Desmos reads LaTeX that is pasted
$('desmos-btn').addEventListener('click', e => {
    const part = name => list.map(({ n, r, phase }) => `${+r.toFixed(3)}\\${name}\\left(${n}\\cdot2\\pi t+${+phase.toFixed(3)}\\right)`).join('+') || '0';
    copy(`\\left(${part('cos')},${part('sin')}\\right)`, e.currentTarget);
});

compute();
rows();
show();
timeButtons();
time.play(!matchMedia('(prefers-reduced-motion: reduce)').matches);
