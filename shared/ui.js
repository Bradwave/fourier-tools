// Shared by all the Fourier tools: light and dark, colours for the plots, icons, controls panel.
// Loaded first thing in the body, so theme and icons are ready before the page is drawn.

// Without storage (some embedded pages) the tools still work, they just forget
const store = (() => { try { localStorage.getItem(''); return localStorage; } catch (e) { return { getItem: () => null, setItem() {}, removeItem() {} }; } })();

const THEME_KEY = 'bradwave-theme'; // shared with bradwave.github.io
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const C = {}; // colours of the plots, from the stylesheet
let onTheme = () => {}; // each tool redraws here what is not redrawn at every frame

{
    const theme = store.getItem(THEME_KEY);
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
}
readColours();

function readColours() {
    const css = getComputedStyle(document.documentElement);
    for (const name of ['bg', 'border', 'muted', 'ink', 'accent', 'second']) C[name] = css.getPropertyValue('--' + name).trim();
}

function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
}

function fade(hex, alpha) {
    return `rgba(${rgb(hex).join(', ')}, ${alpha})`;
}

function toggleTheme() {
    const now = document.documentElement.dataset.theme || (darkQuery.matches ? 'dark' : 'light');
    const theme = now === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    store.setItem(THEME_KEY, theme);
    readColours();
    onTheme();
}

darkQuery.addEventListener('change', () => { readColours(); onTheme(); });

// Icons
document.body.insertAdjacentHTML('afterbegin', `
    <svg hidden>
        <symbol id="i-panel" class="line" viewBox="0 0 24 24"><path d="M3 4H21V20H3Z"/><path class="pane" d="M3 4H9.5V20H3Z"/></symbol>
        <symbol id="i-down" class="line" viewBox="0 0 24 24"><polyline points="5 9 12 16 19 9"/></symbol>
        <symbol id="i-close" class="line" viewBox="0 0 24 24"><path d="M5 5L19 19M19 5L5 19"/></symbol>
        <symbol id="i-plus" class="line" viewBox="0 0 24 24"><path d="M12 4V20M4 12H20"/></symbol>
        <symbol id="i-play" class="line" viewBox="0 0 24 24"><path d="M7 4L19 12L7 20Z"/></symbol>
        <symbol id="i-stop" class="line" viewBox="0 0 24 24"><path d="M6 6H18V18H6Z"/></symbol>
        <symbol id="i-center" class="line" viewBox="0 0 24 24"><path d="M12 2V7M12 17V22M2 12H7M17 12H22"/><path d="M9 9H15V15H9Z"/></symbol>
        <symbol id="i-full" class="line" viewBox="0 0 24 24"><path d="M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15"/></symbol>
        <symbol id="i-unfull" class="line" viewBox="0 0 24 24"><path d="M9 4V9H4M20 9H15V4M15 20V15H20M4 15H9V20"/></symbol>
        <symbol id="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" stroke-linejoin="miter"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"></path></symbol>
        <symbol id="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"><circle cx="12" cy="12" r="4"></circle> <line x1="12" y1="2" x2="12" y2="5"></line> <line x1="12" y1="19" x2="12" y2="22"></line> <line x1="2" y1="12" x2="5" y2="12"></line> <line x1="19" y1="12" x2="22" y2="12"></line> <line x1="4.9" y1="4.9" x2="7.1" y2="7.1"></line> <line x1="16.9" y1="16.9" x2="19.1" y2="19.1"></line> <line x1="4.9" y1="19.1" x2="7.1" y2="16.9"></line> <line x1="16.9" y1="7.1" x2="19.1" y2="4.9"></line></symbol>
        <symbol id="i-copy" class="line" viewBox="0 0 24 24"><path d="M8 8H20V20H8Z"/><path d="M4 15V4H15"/></symbol>
        <symbol id="i-array" class="line" viewBox="0 0 24 24"><path d="M8 4H4V20H8M16 4H20V20H16"/></symbol>
        ${Object.entries({
            fourier3d: '<path d="M0.2 35.6L1.1 35.5L1.9 35.3L2.7 35.2L3.5 35.0L4.2 34.8L4.8 34.7L5.4 34.6L5.9 34.7L6.4 34.9L6.9 35.2L7.3 35.7L7.8 36.4L8.4 37.4L9.1 38.5L9.9 39.9L11.0 41.3L12.4 42.9L14.1 44.4L16.0 45.8L18.3 46.9L20.9 47.6L23.6 47.8L26.5 47.4L29.4 46.3L32.3 44.5L34.8 42.0L37.1 38.9L38.8 35.3L40.0 31.4L40.6 27.3L40.4 23.3L39.7 19.6L38.3 16.4L36.5 14.0L34.3 12.5L32.0 12.0L29.7 12.5L27.5 14.0L25.7 16.4L24.3 19.6L23.6 23.3L23.4 27.3L24.0 31.4L25.2 35.3L26.9 38.9L29.2 42.0L31.7 44.5L34.6 46.3L37.5 47.4L40.4 47.8L43.1 47.6L45.7 46.9L48.0 45.8L49.9 44.4L51.6 42.9L53.0 41.3L54.1 39.9L54.9 38.5L55.6 37.4L56.2 36.4L56.7 35.7L57.1 35.2L57.6 34.9L58.1 34.7L58.6 34.6L59.2 34.7L59.8 34.8L60.5 35.0L61.3 35.2L62.1 35.3L62.9 35.5L63.8 35.6"/>',
            timefreq: '<path d="M10 25V39M21 17V47M32 9V55M43 17V47M54 25V39"/>',
            ftfilter: '<path d="M0 47H18V17H46V47H64"/>',
            drawxy: '<path d="M10 49C12 22 24 8 32 17S27 50 38 50 51 34 53 17"/><path d="M53 11V17"/>',
            tools: '<path d="M0 32C5 12 11 12 16 32S27 52 32 32 43 12 48 32 59 52 64 32"/>'
        }).map(([name, shape]) => `<symbol id="logo-${name}" viewBox="0 0 64 64"><rect width="64" height="64" fill="var(--accent)"/><g fill="none" stroke="var(--on-accent)" stroke-width="5" stroke-linejoin="round">${shape}</g></symbol>`).join('')}
    </svg>`);

// Icon that shows and hides the controls
function controlsIcon() {
    const btn = document.getElementById('toggle-sidebar-btn');
    const open = !document.body.classList.contains('sidebar-collapsed');
    btn.setAttribute('aria-expanded', open);
    btn.title = open ? 'Hide controls' : 'Show controls';
    btn.setAttribute('aria-label', btn.title);
}

// Buttons of which one is chosen
function press(id, on) {
    document.getElementById(id)?.setAttribute('aria-pressed', on);
}

// Rows of the controls panel: label, control, value
function componentSlider(comp, label, valueId, prop, value, text, min, max, step) {
    return `<label class="row"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" oninput="updateComponent('${comp.id}', '${prop}', this.value)"><span class="val" id="${valueId}-${comp.id}">${text}</span></label>`;
}

function choiceRow(label, handler, id, current, options) {
    const buttons = Object.entries(options).map(([key, text]) =>
        `<button type="button" class="btn" aria-pressed="${key === current}" onclick="${handler}('${id}', '${key}')">${text}</button>`).join('');
    return `<div class="row"><span>${label}</span><div class="choice">${buttons}</div></div>`;
}

function getEnvelopeControls(comp) {
    const type = comp.envelopeType || 'adsr';
    const params = comp.envelopeParams[type];
    const row = (label, key, min, max) => `<label class="row"><span>${label}</span><input type="range" min="${min}" max="${max}" step="0.01" value="${params[key]}" oninput="this.nextElementSibling.textContent = Number(this.value).toFixed(2); updateEnvParam('${comp.id}', '${type}', '${key}', this.value)"><span class="val">${Number(params[key]).toFixed(2)}</span></label>`;
    if (type === 'gaussian') return row('centre', 'center', 0, 1) + row('width', 'width', 0.05, 0.5);
    if (type === 'adsr') return row('attack', 'a', 0, 1) + row('decay', 'd', 0, 1) + row('sustain', 's', 0, 1) + row('release', 'r', 0, 1);
    return '';
}

// One wave or chirp in the panel. Without "timed" it lasts forever and has no envelope
function componentHTML(comp, index, timed = true) {
    return `
    <div class="component-head">
        <span>${comp.isChirp ? 'Chirp' : 'Wave'} ${index + 1}</span>
        <button type="button" class="icon-btn" aria-label="${comp.collapsed ? 'Expand' : 'Collapse'}" onclick="window.toggleCollapse('${comp.id}')">
            <svg class="ic ${comp.collapsed ? '' : 'flip'}"><use href="#i-down"></use></svg>
        </button>
        <button type="button" class="icon-btn" aria-label="Remove" onclick="removeComponent(${index})">
            <svg class="ic"><use href="#i-close"></use></svg>
        </button>
    </div>
    <canvas class="wave-prev" id="${comp.collapsed ? 'col-prev' : 'exp-col-prev'}-${comp.id}"></canvas>
    ${comp.collapsed ? '' : `
        ${comp.isChirp ? `
            ${componentSlider(comp, 'from', 'fs-val', 'freqStart', comp.freqStart, `${comp.freqStart} Hz`, 0.5, 50, 0.5)}
            ${componentSlider(comp, 'to', 'fe-val', 'freqEnd', comp.freqEnd, `${comp.freqEnd} Hz`, 0.5, 50, 0.5)}
        ` : `
            ${choiceRow('shape', 'setWaveType', comp.id, comp.waveType || 'sine', { sine: 'Sine', square: 'Square', triangle: 'Tri', sawtooth: 'Saw' })}
            ${componentSlider(comp, 'frequency', 'f-val', 'freq', comp.freq, `${comp.freq} Hz`, 0.5, 50, 0.5)}
        `}
        ${componentSlider(comp, 'amplitude', 'a-val', 'amp', comp.amp, comp.amp, 0, 2, 0.1)}
        ${componentSlider(comp, 'phase', 'p-val', 'phase', comp.phase || 0, `${(comp.phase || 0).toFixed(2)} rad`, 0, (2 * Math.PI).toFixed(4), (Math.PI / 16).toFixed(4))}
        <canvas class="in-column cycle-prev" id="preview-${comp.id}"></canvas>
        ${timed ? `<div class="row">
            <span>time</span>
            <div class="double-slider-wrapper">
                <div class="double-slider-track"></div>
                <div class="double-slider-fill" style="left: ${(comp.startTime / 5.0) * 100}%; width: ${((comp.endTime - comp.startTime) / 5.0) * 100}%"></div>
                <input type="range" class="double-slider-input" aria-label="Start time" min="0" max="5" step="0.1" value="${comp.startTime}" oninput="updateTimeConstraint('${comp.id}', 'start', this.value)">
                <input type="range" class="double-slider-input" aria-label="End time" min="0" max="5" step="0.1" value="${comp.endTime}" oninput="updateTimeConstraint('${comp.id}', 'end', this.value)">
            </div>
            <span class="val" id="time-label-${comp.id}">${comp.startTime.toFixed(1)}–${comp.endTime.toFixed(1)} s</span>
        </div>
        ${choiceRow('envelope', 'setEnvelopeType', comp.id, comp.envelopeType || 'adsr', { gaussian: 'Gauss', adsr: 'ADSR', hann: 'Hann', square: 'Square' })}
        <canvas class="in-column envelope-preview" id="env-prev-${comp.id}"></canvas>
        ${getEnvelopeControls(comp)}` : ''}
    `}`;
}

// Over a filled plot the labels get an outline, to stay readable. Without a yRange there is no y-axis
function drawAxis(ctx, w, h, xRange, yRange, suffixX, suffixY, filled = false) {
    const label = (text, x, y) => {
        if (filled) {
            ctx.save();
            ctx.strokeStyle = C.bg;
            ctx.lineWidth = 4;
            ctx.lineJoin = 'round';
            ctx.strokeText(text, x, y);
            ctx.restore();
        }
        ctx.fillText(text, x, y);
    };

    ctx.strokeStyle = C.border;
    ctx.lineWidth = 1;
    ctx.font = '11px "Space Mono", monospace';
    ctx.fillStyle = filled ? C.ink : C.muted;

    // X-Axis
    for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        const x = t * w;
        if (x < 2 || x > w - 2) continue;

        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x, h - 5);
        ctx.stroke();

        const val = xRange[0] + t * (xRange[1] - xRange[0]);
        const text = val.toFixed(1) + (suffixX || '');
        const tw = ctx.measureText(text).width;
        label(text, Math.min(w - tw - 2, Math.max(2, x - tw / 2)), h - 6);
    }

    if (!yRange) return;

    // Y-Axis
    const span = yRange[1] - yRange[0];
    const step = span > 60 ? 20 : span > 24 ? 10 : span > 12 ? 5 : span > 6 ? 2 : span > 3 ? 1 : 0.5;
    for (let v = Math.ceil(yRange[0] / step) * step; v <= yRange[1]; v += step) {
        const y = h - ((v - yRange[0]) / span) * h;
        if (y < 14 || y > h - 18) continue;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(5, y);
        ctx.stroke();
        label((Math.abs(v) < 1e-9 ? '0' : v.toFixed(step < 1 ? 1 : 0)) + (suffixY || ''), 8, y - 4);
    }
}
