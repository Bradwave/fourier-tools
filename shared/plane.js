// For the tools that draw on the complex plane: canvases, a plane to move and zoom, time, and the sums of rotating
// points. Points are pairs [x, y], with y going up.

const TURN = 2 * Math.PI;
const $ = id => document.getElementById(id);
const limit = (v, min, max) => Math.min(max, Math.max(min, v));
const minus = text => String(text).replace(/-/g, '−');

/* ---- Canvases ---- */

const plots = [];
let due = 0;
let onFrame = () => {}; // before the plots are drawn: what moves with time

// Draws every plot again, once a frame at most
function redraw() {
    if (due) return;
    due = requestAnimationFrame(() => {
        due = 0;
        time.pass();
        onFrame();
        for (const plot of plots) if (plot.w) plot.draw();
        if (time.on) redraw();
    });
}
onTheme = redraw;

// A canvas that follows the size of its box. draw(ctx, w, h) is in pixels of the page
function sheet(canvas, draw) {
    const self = {
        canvas, w: 0, h: 0,
        draw() {
            const ctx = canvas.getContext('2d'), scale = canvas.width / self.w;
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            ctx.clearRect(0, 0, self.w, self.h);
            draw(ctx, self.w, self.h);
        },
        at(e) {
            const box = canvas.getBoundingClientRect();
            return [e.clientX - box.left, e.clientY - box.top];
        }
    };
    new ResizeObserver(() => {
        const w = canvas.clientWidth, h = canvas.clientHeight, dpr = devicePixelRatio || 1;
        self.w = h && w;
        self.h = h;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        redraw();
    }).observe(canvas);
    plots.push(self);
    return self;
}

// A plane: drag moves it, the wheel or two fingers zoom. It shows at least `half` units from the origin to each side.
// draw(ctx, p) uses p.at(point) for a place on the canvas, p.scale for lengths.
// grab(point, reach) can take the drag for itself: it returns a function that gets the points that follow
function plane(canvas, { half, draw, grab = () => null, grid = () => true }) {
    let view = { x: 0, y: 0, zoom: 1 };
    const p = {
        get scale() { return Math.min(p.w, p.h) / 2 / half * view.zoom; },
        at: ([x, y]) => [p.w / 2 + (x - view.x) * p.scale, p.h / 2 - (y - view.y) * p.scale],
        point: ([x, y]) => [view.x + (x - p.w / 2) / p.scale, view.y - (y - p.h / 2) / p.scale],
        look(x, y) { view.x = x; view.y = y; },
        // One place of the plane stays where it is
        zoom(by, place = [p.w / 2, p.h / 2]) {
            const before = p.point(place);
            view.zoom = limit(view.zoom * by, 0.002, 200);
            const after = p.point(place);
            view.x += before[0] - after[0];
            view.y += before[1] - after[1];
            redraw();
        },
        reset() { view = { x: 0, y: 0, zoom: 1 }; redraw(); }
    };
    const page = sheet(canvas, (ctx, w, h) => {
        p.w = w;
        p.h = h;
        drawGrid(ctx, p, grid());
        draw(ctx, p);
    });

    const fingers = new Map();
    let taken = null;
    canvas.addEventListener('pointerdown', e => {
        if (e.button) return;
        canvas.setPointerCapture(e.pointerId);
        const place = page.at(e);
        fingers.set(e.pointerId, place);
        if (fingers.size === 1) taken = grab(p.point(place), (e.pointerType === 'mouse' ? 12 : 26) / p.scale);
        else taken = taken?.(null); // a second finger: it was a zoom
        canvas.classList.add('held');
    });
    canvas.addEventListener('pointermove', e => {
        const before = fingers.get(e.pointerId), place = page.at(e);
        if (!before) return;
        if (taken) {
            for (const move of e.getCoalescedEvents?.() || []) taken(p.point(page.at(move)));
            taken(p.point(place));
        } else if (fingers.size === 1) {
            view.x -= (place[0] - before[0]) / p.scale;
            view.y += (place[1] - before[1]) / p.scale;
        } else {
            const other = [...fingers].find(([id]) => id !== e.pointerId)[1], far = q => Math.hypot(q[0] - other[0], q[1] - other[1]);
            p.zoom(far(place) / Math.max(1, far(before)), other);
        }
        fingers.set(e.pointerId, place);
        redraw();
    });
    for (const type of ['pointerup', 'pointercancel']) {
        canvas.addEventListener(type, e => {
            if (!fingers.delete(e.pointerId)) return;
            if (fingers.size) return;
            taken?.(null);
            taken = null;
            canvas.classList.remove('held');
            redraw();
        });
    }
    canvas.addEventListener('wheel', e => {
        e.preventDefault();
        p.zoom(Math.exp(-limit(e.deltaY, -60, 60) * 0.006), page.at(e));
    }, { passive: false });

    for (const [what, by] of [['in', 1.4], ['out', 1 / 1.4]]) canvas.closest('.box').querySelector(`[data-zoom="${what}"]`)?.addEventListener('click', () => p.zoom(by));
    canvas.closest('.box').querySelector('[data-zoom="reset"]')?.addEventListener('click', p.reset);
    return p;
}

// The distance between two lines of a grid: 1, 2 or 5 times a power of ten, and not too close on the screen
function gridStep(scale, close = 45) {
    const least = close / scale, ten = 10 ** Math.floor(Math.log10(least));
    return ten * [1, 2, 5, 10].find(n => n * ten >= least);
}

function drawGrid(ctx, p, lines) {
    const step = gridStep(p.scale), [left, top] = p.point([0, 0]), [right, bottom] = p.point([p.w, p.h]), [ox, oy] = p.at([0, 0]);
    ctx.font = '11px "Space Mono", monospace';
    ctx.lineWidth = 1;
    ctx.fillStyle = C.muted;
    const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    const line = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    if (lines) {
        ctx.strokeStyle = C.border;
        for (let k = Math.ceil(left / step); k * step < right; k++) {
            const x = Math.round(p.at([k * step, 0])[0]) + 0.5;
            line(x, 0, x, p.h);
            if (k) ctx.fillText(minus((k * step).toFixed(digits)), x + 4, limit(oy + 14, 14, p.h - 6));
        }
        for (let k = Math.ceil(bottom / step); k * step < top; k++) {
            const y = Math.round(p.at([0, k * step])[1]) + 0.5, text = minus((k * step).toFixed(digits)).replace(/^(−?)1$/, '$1') + 'i';
            line(0, y, p.w, y);
            if (k) ctx.fillText(text, limit(ox + 4, 6, p.w - ctx.measureText(text).width - 6), y - 4);
        }
    }
    ctx.strokeStyle = C.thumb;
    line(0, Math.round(oy) + 0.5, p.w, Math.round(oy) + 0.5);
    line(Math.round(ox) + 0.5, 0, Math.round(ox) + 0.5, p.h);
}

/* ---- Marks ---- */

function trail(ctx, places, colour, width, closed = false) {
    ctx.beginPath();
    for (const [x, y] of places) ctx.lineTo(x, y);
    if (closed) ctx.closePath();
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.stroke();
}

function ring(ctx, [x, y], r, colour, width = 1) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TURN);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
}

function dot(ctx, [x, y], r, colour) {
    ctx.beginPath();
    ctx.arc(x, y, r + 2, 0, TURN);
    ctx.fillStyle = C.bg;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TURN);
    ctx.fillStyle = colour;
    ctx.fill();
}

function arrow(ctx, [x1, y1], [x2, y2], colour, width = 2.5, head = 10) {
    const long = Math.hypot(x2 - x1, y2 - y1);
    if (long < 0.5) return;
    const u = (x2 - x1) / long, v = (y2 - y1) / long, size = Math.min(head, long * 0.6);
    trail(ctx, [[x1, y1], [x2 - u * size * 0.8, y2 - v * size * 0.8]], colour, width);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - u * size - v * size * 0.45, y2 - v * size + u * size * 0.45);
    ctx.lineTo(x2 - u * size + v * size * 0.45, y2 - v * size - u * size * 0.45);
    ctx.fillStyle = colour;
    ctx.fill();
}

/* ---- Time: one turn every ten seconds, times the speed ---- */

const time = {
    t: 0, on: false, speed: 1, last: 0,
    pass() {
        const now = performance.now();
        if (time.on) time.t = (time.t + Math.min(0.1, (now - time.last) / 1000) * time.speed * TURN / 10) % TURN;
        time.last = now;
    },
    play(on) {
        time.on = on;
        time.last = performance.now();
        const button = $('play-btn');
        button.innerHTML = icon(on ? 'pause' : 'play');
        button.title = on ? 'Pause' : 'Play';
        button.setAttribute('aria-label', button.title);
        redraw();
    },
    step(by) {
        time.play(false);
        time.t = (time.t + by + TURN) % TURN;
    }
};

// The buttons of a plot that plays: play, and one step back or on, again and again while pressed
function timeButtons() {
    $('play-btn').addEventListener('click', () => time.play(!time.on));
    for (const [id, by] of [['back-btn', -1], ['next-btn', 1]]) {
        let every = 0;
        const stop = () => clearInterval(every);
        $(id).addEventListener('pointerdown', () => {
            stop();
            every = setInterval(() => time.step(by * TURN / 360), 50);
        });
        $(id).addEventListener('click', () => time.step(by * TURN / 360));
        for (const type of ['pointerup', 'pointerleave', 'pointercancel']) $(id).addEventListener(type, stop);
    }
    document.addEventListener('keydown', e => {
        if (e.key !== ' ' || e.target.closest('button, input, select')) return;
        e.preventDefault();
        time.play(!time.on);
    });
}

/* ---- Sums of rotating points: a list of { n, r, phase }, where n is the speed ---- */

// Where each point of the chain is at time t
function chain(list, t) {
    let x = 0, y = 0;
    return list.map(({ n, r, phase }) => [x += r * Math.cos(n * t + phase), y += r * Math.sin(n * t + phase)]);
}

function whole(list, steps) {
    return Array.from({ length: steps }, (_, k) => {
        const t = k / steps * TURN;
        let x = 0, y = 0;
        for (const { n, r, phase } of list) {
            x += r * Math.cos(n * t + phase);
            y += r * Math.sin(n * t + phase);
        }
        return [x, y];
    });
}

// Circles, arms and tip. The colour of an arm says which way it turns
function drawChain(ctx, p, list, t) {
    let from = p.at([0, 0]);
    chain(list, t).forEach((point, i) => {
        const { n, r } = list[i], to = p.at(point), size = r * p.scale;
        if (size > 1.5 && n) ring(ctx, from, size, fade(n > 0 ? C.accent : C.second, 0.4));
        if (n || list.length === 1) trail(ctx, [from, to], n > 0 ? C.accent : n ? C.second : C.muted, size > 6 ? 2.5 : 1.2);
        from = to;
    });
    return from;
}

// The coefficients of a closed curve, for the speeds 0, 1, −1, 2, −2… up to `most`
function coefficients(points, most) {
    const N = points.length, list = [];
    for (let k = 0; k <= Math.min(most, (N - 1) / 2); k++) {
        for (const n of k ? [k, -k] : [0]) {
            let re = 0, im = 0;
            points.forEach(([x, y], m) => {
                const a = -TURN * n * m / N, c = Math.cos(a), s = Math.sin(a);
                re += x * c - y * s;
                im += x * s + y * c;
            });
            list.push({ n, r: Math.hypot(re, im) / N, phase: Math.atan2(im, re) });
        }
    }
    return list;
}

// The same closed curve with n points, all at the same distance
function evenly(points, n) {
    const closed = [...points, points[0]], lengths = closed.map((p, i) => i ? Math.hypot(p[0] - closed[i - 1][0], p[1] - closed[i - 1][1]) : 0);
    const step = lengths.reduce((a, b) => a + b, 0) / n, result = [];
    for (let k = 0, i = 1, before = 0; k < n; k++) {
        while (i < closed.length - 1 && before + lengths[i] < k * step) before += lengths[i++];
        const u = lengths[i] ? Math.min(1, (k * step - before) / lengths[i]) : 0;
        result.push([0, 1].map(c => closed[i - 1][c] + u * (closed[i][c] - closed[i - 1][c])));
    }
    return result;
}

/* ---- Controls ---- */

// What a tool remembers: `state` is filled with what was saved, and with the sections that are closed
function remember(key, state) {
    try { Object.assign(state, JSON.parse(store.getItem(key))); } catch (e) { /* nothing yet */ }
    const save = () => store.setItem(key, JSON.stringify(state));

    window.toggleSidebar = () => {
        state.hidden = document.body.classList.toggle('sidebar-collapsed');
        controlsIcon();
        save();
    };
    document.body.classList.toggle('sidebar-collapsed', !!state.hidden);
    controlsIcon();

    state.closed ||= ['about-wrapper'];
    for (const header of document.querySelectorAll('.section-header-collapsible')) {
        const id = header.dataset.target;
        const show = () => {
            const open = !state.closed.includes(id);
            $(id).classList.toggle('expanded', open);
            header.querySelector('.dropdown-icon').classList.toggle('collapsed', !open);
            header.setAttribute('aria-expanded', open);
        };
        header.addEventListener('click', () => {
            state.closed = state.closed.includes(id) ? state.closed.filter(other => other !== id) : [...state.closed, id];
            show();
            save();
        });
        show();
    }

    // The things to show or hide
    for (const box of document.querySelectorAll('.toggles input')) {
        box.checked = !!state[box.dataset.shows];
        box.addEventListener('change', () => {
            state[box.dataset.shows] = box.checked;
            save();
            redraw();
        });
    }
    $('reset-btn')?.addEventListener('click', () => {
        store.removeItem(key);
        location.reload();
    });
    return save;
}
