// The Taylor series of r·e^(ix), one arrow for each term. Multiplying by i is a quarter of a turn, so the terms
// point right, up, left, down and right again: the even ones are real, the odd ones imaginary.

const MOST = 40; // terms: enough for any x here

const state = { x: 2, r: 1, terms: MOST, grid: true, angle: true, sorted: false };
const save = remember('complexp_state_v1', state);
for (const [name, min, max] of [['x', -4 * Math.PI, 4 * Math.PI], ['r', 0, 10], ['terms', 1, MOST]]) {
    const sent = parseFloat(arrival.get(name));
    if (Number.isFinite(sent)) state[name] = limit(sent, min, max);
}
share.link = () => `x=${+state.x.toFixed(4)}&r=${state.r}&terms=${state.terms}`;

const DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const colour = n => n % 2 ? C.second : C.accent;
let terms = [];     // { n, size, from, to }, in the order in which they are drawn
let lit = null;     // the term under the pointer

function compute() {
    let size = state.r;
    terms = Array.from({ length: state.terms }, (_, n) => {
        if (n) size *= state.x / n;
        return { n, size };
    });
    if (state.sorted) terms.sort((a, b) => a.n % 2 - b.n % 2 || a.n - b.n);
    let at = [0, 0];
    for (const term of terms) {
        term.from = at;
        term.to = at = [0, 1].map(c => at[c] + DIRECTIONS[term.n % 4][c] * term.size);
    }
}

const end = () => [state.r * Math.cos(state.x), state.r * Math.sin(state.x)];

/* ---- Plane ---- */

const plot = plane($('plane-canvas'), {
    half: 3.2,
    grid: () => state.grid,
    // The point can be dragged: round the origin for x, away from it for r
    grab(point, reach) {
        const [a, b] = end();
        if (Math.hypot(point[0] - a, point[1] - b) > reach * 1.5) return null;
        play(null);
        return to => {
            if (!to) return save();
            const turn = Math.atan2(to[1], to[0]) - state.x;
            set('x', limit(state.x + turn - TURN * Math.round(turn / TURN), -2 * TURN, 2 * TURN));
            set('r', limit(Math.round(Math.hypot(...to) * 10) / 10, 0.1, 10));
        };
    },
    draw(ctx, p) {
        const o = p.at([0, 0]), tip = p.at(end());
        if (state.angle) {
            ring(ctx, o, state.r * p.scale, fade(C.muted, 0.5));
            trail(ctx, [o, tip], C.muted, 1);
            // The angle x, wound as many times as it takes
            const winds = Math.ceil(Math.abs(state.x) * 24);
            trail(ctx, Array.from({ length: winds + 1 }, (_, i) => {
                const a = state.x * i / winds, far = 20 + 5 * Math.abs(a) / TURN * 2;
                return [o[0] + far * Math.cos(a), o[1] - far * Math.sin(a)];
            }), C.ink, 1.5);
        }
        for (const { n, size, from, to } of terms) {
            if (Math.abs(size) * p.scale < 0.5) continue;
            arrow(ctx, p.at(from), p.at(to), lit === null || lit === n ? colour(n) : fade(colour(n), 0.3), lit === n ? 4.5 : 2.5, 11);
        }
        dot(ctx, tip, 5, C.ink);
    }
});

/* ---- Terms ---- */

const bars = sheet($('terms-canvas'), (ctx, w, h) => {
    const foot = h - 20, wide = (w - 16) / MOST, every = Math.max(1, gridStep(wide, 20)), sizes = terms.map(({ n, size }) => [n, Math.abs(size)]);
    const highest = Math.max(...sizes.map(([, size]) => size), 1e-9);
    ctx.font = '11px "Space Mono", monospace';
    ctx.textAlign = 'center';
    for (let n = 0; n < MOST; n++) {
        const size = sizes.find(([m]) => m === n)?.[1], x = 8 + (n + 0.5) * wide;
        ctx.fillStyle = lit === n ? C.ink : C.muted;
        if (n % every === 0) ctx.fillText(n, x, h - 6);
        if (size === undefined) continue;
        const high = size / highest * (foot - 22);
        ctx.fillStyle = lit === null || lit === n ? colour(n) : fade(colour(n), 0.3);
        ctx.fillRect(x - wide * 0.3, foot - high, wide * 0.6, high);
    }
    trail(ctx, [[0, foot + 0.5], [w, foot + 0.5]], C.thumb, 1);
    ctx.textAlign = 'left';
    const term = terms.find(({ n }) => n === lit);
    $('term-info').textContent = term ? `n = ${term.n}   ${['', '−'][+(term.size * [1, 1, -1, -1][term.n % 4] < 0)]}${Math.abs(term.size).toFixed(3)}${term.n % 2 ? 'i' : ''}` : '';
});
const termAt = e => limit(Math.floor((bars.at(e)[0] - 8) / (bars.w - 16) * MOST), 0, MOST - 1);
bars.canvas.addEventListener('pointermove', e => {
    lit = termAt(e);
    if (e.buttons) set('terms', lit + 1);
    redraw();
});
bars.canvas.addEventListener('pointerleave', () => { lit = null; redraw(); });
bars.canvas.addEventListener('pointerdown', e => {
    bars.canvas.setPointerCapture(e.pointerId);
    set('terms', termAt(e) + 1);
});
bars.canvas.addEventListener('pointerup', save);

/* ---- Controls ---- */

const round = v => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3);
const complex = ([a, b]) => minus(`${round(a)} ${b < -5e-4 ? '-' : '+'} ${round(Math.abs(b))}i`);

function set(name, value) {
    state[name] = value;
    compute();
    show();
}

function show() {
    const { x, r } = state, sum = terms.length ? terms.at(-1).to : [0, 0], goal = end();
    $('x-slider').value = x;
    $('r-slider').value = r;
    $('terms-slider').value = state.terms;
    $('x-value').textContent = minus(`${(x / Math.PI).toFixed(2)}π`);
    $('r-value').textContent = r.toFixed(1);
    $('terms-value').textContent = state.terms;
    $('sum-value').textContent = complex(sum);
    $('goal-value').textContent = complex(goal);
    const far = Math.hypot(sum[0] - goal[0], sum[1] - goal[1]);
    $('distance-value').textContent = far < 5e-4 ? '0.000' : far < 1000 ? far.toFixed(3) : far.toExponential(1);
    for (const button of document.querySelectorAll('[data-x]')) button.setAttribute('aria-pressed', Math.abs(x - button.dataset.x * Math.PI) < 1e-3);
    redraw();
}

for (const name of ['x', 'r', 'terms']) {
    $(name + '-slider').addEventListener('input', e => {
        play(null);
        set(name, +e.target.value);
        save();
    });
}
for (const button of document.querySelectorAll('[data-x]')) {
    button.addEventListener('click', () => {
        play(null);
        set('x', button.dataset.x * Math.PI);
        save();
    });
}
document.querySelector('[data-shows="sorted"]').addEventListener('change', () => { compute(); show(); });

// One of x and r goes up and down between its limits
const RANGE = { x: [-2 * TURN, 2 * TURN, 0.9], r: [0, 10, 1.2] };
let playing = null, way = 1, last = 0;
function play(name) {
    playing = name;
    last = performance.now();
    time.on = !!name;
    for (const other of ['x', 'r']) {
        const button = $(other + '-play'), on = other === playing;
        button.innerHTML = icon(on ? 'pause' : 'play');
        button.title = on ? 'Pause' : `Play ${other}`;
        button.setAttribute('aria-label', button.title);
    }
    redraw();
}
for (const name of ['x', 'r']) $(name + '-play').addEventListener('click', () => { play(playing === name ? null : name); save(); });
onFrame = () => {
    if (!playing) return;
    const now = performance.now(), [min, max, speed] = RANGE[playing];
    let value = state[playing] + way * speed * Math.min(0.1, (now - last) / 1000);
    last = now;
    if (value >= max || value <= min) way = value >= max ? -1 : 1;
    set(playing, limit(value, min, max));
};

compute();
play(null);
show();
