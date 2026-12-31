// A closed line drawn by hand, put back together by points that rotate around one another: its Fourier coefficients.

const POINTS = 512, MOST = 100, SIZE = 3, WINDING = 4.4; // points of the line, frequencies on each side, half the width of a drawing and of the winding

const state = { example: 'A cat', points: null, terms: 20, speed: 1, grid: true, circles: true, drawing: true, sorted: false, follow: false };
const save = remember('freehandfourier_state_v1', state);
state.follow = false;

const sent = arrival.has('curve') && curveFromAddress(arrival.get('curve'));
if (sent) Object.assign(state, { points: sent, example: '' });
if (parseInt(arrival.get('n')) >= 0) state.terms = Math.min(MOST, parseInt(arrival.get('n')));
share.link = () => `${share.curve()}&n=${state.terms}`;
share.curve = () => 'curve=' + curveToAddress(points);

let points = [];    // the drawing
let fine = [];      // the same with more points: only to look at, the coefficients do not use them
let all = [];       // its coefficients
let list = [];      // those in use
let line = [];      // what they draw
let wound = null;   // the drawing wound n times, until n or the drawing change
let sketch = null;  // the line being drawn
let drawing = false;
let chosen = 1, lit = null; // the n of the winding, and the one under the pointer

// The points of one of the drawings, ten for each Bézier curve, with y going up
function example(name, each = 10) {
    const p = DRAWINGS[name].split(' ').map(pair => pair.split(',').map(Number)), result = [];
    for (let i = 0; i + 3 < p.length; i += 3) {
        for (let k = 0; k < each; k++) {
            const t = k / each, u = 1 - t;
            result.push([0, 1].map(c => (c ? -1 : 1) * (u ** 3 * p[i][c] + 3 * u * u * t * p[i + 1][c] + 3 * u * t * t * p[i + 2][c] + t ** 3 * p[i + 3][c])));
        }
    }
    return result;
}

// In the middle, and as large as the plane. `like` is moved in the same way
function centred(line, like = line) {
    const [x, y] = [0, 1].map(c => line.map(p => p[c])).map(v => [Math.min(...v), Math.max(...v)]);
    const scale = 2 * SIZE / Math.max(x[1] - x[0], y[1] - y[0], 1e-9);
    return like.map(p => [(p[0] - (x[0] + x[1]) / 2) * scale, (p[1] - (y[0] + y[1]) / 2) * scale]);
}

function load(line, finer = line) {
    points = evenly(centred(line), POINTS);
    fine = evenly(centred(line, finer), 8 * POINTS);
    wound = null;
    all = coefficients(points, MOST);
    chosen = all.slice(1).reduce((a, b) => b.r > a.r ? b : a).n;
    if (near) closer(true);
    compute();
}

function compute() {
    list = all.filter(({ n }) => Math.abs(n) <= state.terms);
    if (state.sorted) list = [list[0], ...list.slice(1).sort((a, b) => b.r - a.r)];
    line = whole(list, 1000);
    show();
}

/* ---- Plane ---- */

const plot = plane($('plane-canvas'), {
    half: 3.7,
    grid: () => state.grid,
    // The brush stays a little behind the pointer, so the line comes out smooth
    grab(point) {
        if (!drawing) return null;
        const lazy = 10 / plot.scale;
        let brush = point;
        sketch = [point];
        return to => {
            if (to) {
                const far = Math.hypot(to[0] - brush[0], to[1] - brush[1]);
                if (far <= lazy) return;
                brush = [0, 1].map(c => brush[c] + (to[c] - brush[c]) * (1 - lazy / far));
                sketch.push(brush);
                return;
            }
            const done = sketch;
            sketch = null;
            if (done.length < 8) return; // a click, or a finger that wanted to zoom
            state.points = done.map(p => p.map(v => +v.toFixed(3)));
            state.example = '';
            $('examples').value = '';
            $('examples').dispatchEvent(new Event('change'));
            draw(false);
            load(done);
            time.t = 0;
            time.play(true);
            save();
        };
    },
    draw(ctx, p) {
        if (drawing) {
            if (sketch) {
                trail(ctx, sketch.map(p.at), C.ink, 2.5);
                trail(ctx, [sketch.at(-1), sketch[0]].map(p.at), C.thumb, 1);
            }
            return;
        }
        if (state.drawing) trail(ctx, fine.map(p.at), C.thumb, 1.5, true);
        const tip = p.at(chain(list, time.t).at(-1)), now = Math.ceil(time.t / TURN * line.length);
        trail(ctx, line.map(p.at), fade(C.ink, 0.18), 2, true);
        trail(ctx, [...line.slice(0, now).map(p.at), tip], C.ink, 2.5);
        if (state.circles) drawChain(ctx, p, list, time.t);
        dot(ctx, tip, 4, C.ink);
    }
});
onFrame = () => {
    if (state.follow && !drawing && list.length) plot.look(...chain(list, time.t).at(-1));
};

function draw(on) {
    drawing = on;
    sketch = null;
    press('draw-btn', on);
    document.body.classList.toggle('drawing', on);
    if (on) {
        time.play(false);
        if (state.follow) $('follow').click();
        plot.reset();
    }
    redraw();
}
$('draw-btn').addEventListener('click', () => draw(!drawing));

/* ---- One coefficient: the drawing wound n times, and its centre. The centres for the other n are small points ---- */

const colourOf = n => n > 0 ? C.accent : n ? C.second : C.muted;
const centreOf = ({ r, phase }) => [r * Math.cos(phase), r * Math.sin(phase)];

const winding = plane($('winding-canvas'), {
    half: WINDING,
    grid: () => state.grid,
    draw(ctx, p) {
        const n = lit ?? chosen, colour = colourOf(n);
        if (wound?.n !== n) {
            wound = { n, line: fine.map(([x, y], k) => {
                const a = -TURN * n * k / fine.length, c = Math.cos(a), s = Math.sin(a);
                return [x * c - y * s, x * s + y * c];
            }) };
        }
        trail(ctx, wound.line.map(p.at), fade(C.ink, 0.45), 1.2, true);
        const centre = p.at(centreOf(all.find(term => term.n === n)));
        arrow(ctx, p.at([0, 0]), centre, fade(colour, 0.5), 2, 10);
        // Faint those that are not among the terms, as in the bars; the slower ones are on top
        const size = limit(Math.min(p.w, p.h) / 130, 2, 3.5);
        for (const term of all.filter(({ n }) => Math.abs(n) <= reach()).reverse()) {
            const place = p.at(centreOf(term));
            ctx.beginPath();
            ctx.arc(...place, size, 0, TURN);
            ctx.fillStyle = fade(colourOf(term.n), Math.abs(term.n) <= state.terms ? 1 : 0.35);
            ctx.fill();
            ring(ctx, place, size + 0.5, C.bg); // apart from the one behind
        }
        dot(ctx, centre, 4, colour);
        $('winding-info').textContent = minus(`n = ${n}`);
    }
});

// Close enough to tell the points apart: all but the largest, which would keep the others in a corner
let near = false;
function closer(on) {
    near = on;
    press('near-btn', on);
    winding.reset();
    if (!on) return;
    const [, second] = all.map(({ r }) => r).sort((a, b) => b - a);
    winding.zoom(WINDING / Math.max(1.25 * second, 1e-3));
}
$('near-btn').addEventListener('click', () => closer(!near));
$('winding-canvas').closest('.box').querySelector('[data-zoom="reset"]').addEventListener('click', () => closer(false));

// A point under the pointer shows its winding, a click keeps it
{
    const canvas = $('winding-canvas');
    let from = null;
    const under = (e, near) => {
        const box = canvas.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
        const far = term => { const [a, b] = winding.at(centreOf(term)); return Math.hypot(a - x, b - y); };
        const best = all.filter(({ n }) => Math.abs(n) <= reach()).reduce((a, b) => far(b) < far(a) ? b : a);
        return far(best) <= near ? best.n : null;
    };
    const light = n => {
        if (n === lit) return;
        lit = n;
        canvas.style.cursor = n === null ? '' : 'pointer';
        redraw();
    };
    canvas.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; });
    canvas.addEventListener('pointermove', e => { if (!e.buttons) light(under(e, 8)); });
    canvas.addEventListener('pointerleave', () => light(null));
    canvas.addEventListener('click', e => {
        if (!from || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 5) return; // it moved the plane
        const n = under(e, e.pointerType === 'mouse' ? 8 : 18);
        if (n === null) return;
        chosen = n;
        redraw();
    });
}

/* ---- How large each coefficient is ---- */

const reach = () => Math.max(10, Math.min(MOST, state.terms + 5));
const bars = sheet($('sizes-canvas'), (ctx, w, h) => {
    const most = reach(), wide = (w - 16) / (2 * most + 1), foot = h - 20, highest = Math.max(...all.slice(1).map(({ r }) => r), 1e-9);
    const x = n => 8 + (n + most + 0.5) * wide, n = lit ?? chosen, every = gridStep(wide, 34);
    ctx.font = '11px "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = fade(C.accent, 0.12);
    ctx.fillRect(x(n) - wide / 2, 0, Math.max(wide, 2), foot);
    for (const term of all) {
        if (Math.abs(term.n) > most) continue;
        const high = Math.min(1, term.r / highest) * (foot - 16), colour = colourOf(term.n);
        ctx.fillStyle = Math.abs(term.n) <= state.terms ? colour : fade(colour, 0.25);
        ctx.fillRect(x(term.n) - wide * 0.35, foot - Math.max(1, high), Math.max(1, wide * 0.7), Math.max(1, high));
        if (term.n % Math.max(1, every) === 0) {
            ctx.fillStyle = term.n === n ? C.ink : C.muted;
            ctx.fillText(minus(term.n), x(term.n), h - 6);
        }
    }
    ctx.textAlign = 'left';
    trail(ctx, [[0, foot + 0.5], [w, foot + 0.5]], C.thumb, 1);
    const { r } = all.find(term => term.n === n);
    $('sizes-info').textContent = (bars.canvas.closest('.large') ? minus(`n = ${n}, `) : '') + `|c| = ${r.toFixed(3)}`;
});
const barAt = e => limit(Math.floor((bars.at(e)[0] - 8) / (bars.w - 16) * (2 * reach() + 1)) - reach(), -reach(), reach());
bars.canvas.addEventListener('pointerdown', e => {
    bars.canvas.setPointerCapture(e.pointerId);
    chosen = barAt(e);
    lit = null;
    redraw();
});
bars.canvas.addEventListener('pointermove', e => {
    if (e.buttons) chosen = barAt(e);
    else lit = barAt(e);
    redraw();
});
// One n at a time, for the large plots
for (const [id, by] of [['less-btn', -1], ['more-btn', 1]]) {
    $(id).addEventListener('click', () => {
        chosen = limit(chosen + by, -reach(), reach());
        lit = null;
        redraw();
    });
}
bars.canvas.addEventListener('pointerleave', () => { lit = null; redraw(); });

/* ---- Controls ---- */

function show() {
    $('terms-slider').value = state.terms;
    $('terms-value').textContent = `±${state.terms}`;
    $('speed-slider').value = time.speed = state.speed;
    $('speed-value').textContent = '×' + state.speed.toFixed(1);
    redraw();
}
$('terms-slider').addEventListener('input', e => { state.terms = +e.target.value; compute(); save(); });
$('speed-slider').addEventListener('input', e => { state.speed = +e.target.value; show(); save(); });
document.querySelector('[data-shows="sorted"]').addEventListener('change', compute);
$('follow').addEventListener('change', () => {
    plot.reset();
    if (state.follow) plot.zoom(6);
});

$('examples').innerHTML = '<option value="">Drawings</option>' + Object.keys(DRAWINGS).map(name => `<option>${name}</option>`).join('');
if (!(state.example in DRAWINGS)) state.example = '';
if (!state.example && !(Array.isArray(state.points) && state.points.length > 2)) state.example = 'A cat';
$('examples').value = state.example;
$('examples').addEventListener('change', e => {
    if (!e.target.value || e.target.value === state.example) return;
    state.example = e.target.value;
    state.points = null;
    draw(false);
    load(example(state.example), example(state.example, 40));
    time.t = 0;
    save();
});

if (state.example) load(example(state.example), example(state.example, 40));
else load(state.points);
timeButtons();
time.play(!matchMedia('(prefers-reduced-motion: reduce)').matches);
