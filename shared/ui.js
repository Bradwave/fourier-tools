// Shared by all the Fourier tools: light and dark, colours for the plots, icons and their labels, the top strip,
// links that carry a signal or a drawing. Loaded first thing in the body, so theme and icons are ready before the
// page is drawn. <script src="../shared/ui.js" data-tool="drawxy"> also writes the top strip of that tool.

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
    for (const name of ['bg', 'border', 'muted', 'ink', 'accent', 'second', 'thumb']) C[name] = css.getPropertyValue('--' + name).trim();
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

const ICONS = {
    undo: '<path d="M8 4L4 8L8 12M4 8H15A5 5 0 0 1 15 18H9"/>',
    redo: '<path d="M16 4L20 8L16 12M20 8H9A5 5 0 0 0 9 18H15"/>',
    link: '<path d="M10 14L14 10M8 11L5 14A3.5 3.5 0 0 0 10 19L13 16M11 8L14 5A3.5 3.5 0 0 1 19 10L16 13"/>',
    picture: '<path d="M3 5H21V19H3ZM3 16L9 10L15 16L18 13L21 16"/>',
    save: '<path d="M12 3V15M7 10L12 15L17 10M4 20H20"/>',
    open: '<path d="M12 15V3M7 8L12 3L17 8M4 20H20"/>',
    again: '<path d="M20 12A8 8 0 1 1 17 5.800M17.5 1.500V6.300H12.7"/>',
    bin: '<path d="M4 6H20M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17"/>',
    check: '<path d="M4 12.500L10 18L20 6"/>',
    pause: '<path d="M8 5V19M16 5V19"/>',
    next: '<path d="M6 5L15 12L6 19ZM18.5 5V19"/>',
    back: '<path d="M18 5L9 12L18 19ZM5.5 5V19"/>',
    minus: '<path d="M4 12H20"/>',
    time: '<circle cx="12" cy="12" r="9"/><path d="M12 6.500V12L16 14"/>',
    freq: '<path d="M1.5 12C2.5 4 4 4 5 12S7.5 20 8.5 12S11 4 12 12S14.5 20 15.5 12S18 4 19 12S21.5 20 22.5 12"/>',
    from: '<path d="M3 5V19M7 12H21M16 7L21 12L16 17"/>',
    to: '<path d="M21 5V19M3 12H17M12 7L17 12L12 17"/>',
    amp: '<path d="M12 2.500V21.500M7.5 7L12 2.500L16.5 7M7.5 17L12 21.500L16.5 17"/>',
    phase: '<path d="M2 14C4 5 8 5 10 14S16 23 18 14"/><path d="M13 4H22M19 1L22 4L19 7"/>',
    shape: '<path d="M2 16V7H8V16H13L18 7V16H22"/>',
    envelope: '<path d="M2 19L6 6L10 11H16L22 19"/>',
    width: '<path d="M3 5V19M21 5V19M7 12H17M9.5 9.500L7 12L9.5 14.500M14.5 9.500L17 12L14.5 14.5"/>',
    middle: '<path d="M12 3V21M2 12H8M22 12H16M5.5 9.500L8 12L5.5 14.500M18.5 9.500L16 12L18.5 14.5"/>',
    fine: '<path d="M4 4H9V9H4ZM15 4H20V9H15ZM4 15H9V20H4ZM15 15H20V20H15Z"/>',
    mic: '<path d="M9 3H15V13H9ZM5 11V17H19V11M12 17V21M8 21H16"/>',
    volume: '<path d="M3 9H7L12 4.500V19.500L7 15H3ZM16 8.500A5 5 0 0 1 16 15.500M18.5 5.500A9 9 0 0 1 18.5 18.5"/>',
    speed: '<path d="M3 17A9 9 0 1 1 21 17M12 16L16.5 9"/>',
    smooth: '<path d="M2 17C7 17 8 6 12 6S17 17 22 17"/>',
    turns: '<path d="M12 12A2 2 0 0 1 16 12A5 5 0 0 1 6 12A8 8 0 0 1 21 11"/>',
    grid: '<path d="M3 3H21V21H3ZM9 3V21M15 3V21M3 9H21M3 15H21"/>',
    plane: '<path d="M7 5H23L17 19H1Z"/>',
    parts: '<path d="M2 9C6 1 9 1 12 9S18 17 22 9"/><path stroke-dasharray="2 3" d="M2 15C6 23 9 23 12 15S18 7 22 15"/>',
    axes3: '<path d="M10 14V3M10 14L20 18M10 14L3 20"/>',
    surface: '<path d="M2 17C6 17 6 9 11 7S17 13 22 11M2 21C6 21 7 14 11 13S17 18 22 16"/>',
    circles: '<circle cx="9" cy="14" r="7"/><circle cx="17" cy="8" r="4.5"/><path d="M9 14L17 8"/>',
    line: '<path d="M3 19C6 7 10 5 12 11S16 19 21 5"/>',
    follow: '<circle cx="12" cy="12" r="4"/><path d="M12 2V8M12 16V22M2 12H8M16 12H22"/>',
    angle: '<path d="M20 19H4L16 4M12.5 19A9 9 0 0 0 9.5 12.3"/>',
    sort: '<path d="M3 17H12M9 14L12 17L9 20M17 17V4M14 7L17 4L20 7"/>',
    zero: '<path d="M12 4C8 4 7 8 7 12S8 20 12 20S17 16 17 12S16 4 12 4Z"/>',
    dice: '<path d="M4 4H20V20H4Z"/><path d="M8.5 8.500V8.600M15.5 8.500V8.600M12 12V12.100M8.5 15.500V15.600M15.5 15.500V15.6"/>',
    draw: '<path d="M4 20l1-4L16.5 4.500l3 3L8 19zM14 7l3 3"/>',
    cut: '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M7.8 15.500L17 3M16.2 15.500L7 3"/>',
    crop: '<path d="M6 2V18H22M2 6H18V22"/>',
    slide: '<path d="M12 3V21M7.5 8L3.500 12L7.5 16M16.5 8L20.5 12L16.5 16"/>',
    note: '<path d="M9 18V4L20 6.500V10L9 7.500"/><circle cx="6" cy="18" r="3"/>',
    select: '<path d="M6 3l12 9-5.5 1L9.5 19z"/>',
    erase: '<path d="M9 19L3.5 13.5 13 4l7 7-8 8zM8 9l7 7M9 19H21"/>',
    dot: '<circle cx="12" cy="12" r="5" fill="currentColor"/>',
    string: '<circle cx="18" cy="6" r="2.5" fill="currentColor"/><path d="M4 20C4 10 10 18 16 8"/>',
    drag: '<path d="M3 20H21M6 16H15V9H6ZM18 12.500H22"/>',
    size: '<path d="M4 4H20V20H4ZM14 14H20M14 14V20"/>',
    centred: '<path d="M12 2V22M2 12H22M9 5L12 2L15 5M19 9L22 12L19 15"/>',
    points: '<path d="M4 18L9 8L15 14L20 5"/><path stroke-width="4" d="M4 18V18.100M9 8V8.100M15 14V14.100M20 5V5.1"/>',
    sum: '<path d="M18 7V4H5L12 12L5 20H18V17"/>',
    ideal: '<path d="M0 12C1.5 5 3 5 4 12S7 19 8 12S11 5 12 12S15 19 16 12S19 5 20 12S23 19 24 12"/>',
    real: '<path d="M1 12H4C5 9 6 9 7 12S9 18 10 12S11.5 3 12.5 12S14 18 15.5 12S17 9 18.5 12H23"/>'
};

// The tools of the suite: name, logo, and what a tool can be handed by another one
const TOOLS = {
    timefreq: ['Time-Frequency', 'waves', '<path d="M10 25V39M21 17V47M32 9V55M43 17V47M54 25V39"/>'],
    gabor: ['Gabor', null, '<path d="M2 32.2L3 32.4L4 32.7L5 32.7L6 32.4L7 31.8L8 30.9L9 30L10 29.5L11 29.8L12 31.2L13 33.6L14 36.2L15 38.2L16 38.4L17 36.3L18 31.9L19 26.2L20 21.2L21 18.8L22 20.7L23 26.9L24 36L25 45.1L26 51.1L27 51.3L28 45.3L29 34.4L30 22.2L31 12.6L32 9L33 12.6L34 22.2L35 34.4L36 45.3L37 51.3L38 51.1L39 45.1L40 36L41 26.9L42 20.7L43 18.8L44 21.2L45 26.2L46 31.9L47 36.3L48 38.4L49 38.2L50 36.2L51 33.6L52 31.2L53 29.8L54 29.5L55 30L56 30.9L57 31.8L58 32.4L59 32.7L60 32.7L61 32.4L62 32.2"/>'],
    fourier3d: ['Fourier 3D', 'waves', '<path d="M0.2 35.6L1.1 35.5L1.9 35.3L2.7 35.2L3.5 35.0L4.2 34.8L4.8 34.7L5.4 34.6L5.9 34.7L6.4 34.9L6.9 35.2L7.3 35.7L7.8 36.4L8.4 37.4L9.1 38.5L9.9 39.9L11.0 41.3L12.4 42.9L14.1 44.4L16.0 45.8L18.3 46.9L20.9 47.6L23.6 47.8L26.5 47.4L29.4 46.3L32.3 44.5L34.8 42.0L37.1 38.9L38.8 35.3L40.0 31.4L40.6 27.3L40.4 23.3L39.7 19.6L38.3 16.4L36.5 14.0L34.3 12.5L32.0 12.0L29.7 12.5L27.5 14.0L25.7 16.4L24.3 19.6L23.6 23.3L23.4 27.3L24.0 31.4L25.2 35.3L26.9 38.9L29.2 42.0L31.7 44.5L34.6 46.3L37.5 47.4L40.4 47.8L43.1 47.6L45.7 46.9L48.0 45.8L49.9 44.4L51.6 42.9L53.0 41.3L54.1 39.9L54.9 38.5L55.6 37.4L56.2 36.4L56.7 35.7L57.1 35.2L57.6 34.9L58.1 34.7L58.6 34.6L59.2 34.7L59.8 34.8L60.5 35.0L61.3 35.2L62.1 35.3L62.9 35.5L63.8 35.6"/>'],
    ftfilter: ['FT Filter', 'waves', '<path d="M0 47H18V17H46V47H64"/>'],
    drawxy: ['drawxy', 'curve', '<path d="M10 49C12 22 24 8 32 17S27 50 38 50 51 34 53 17"/><path d="M53 11V17"/>'],
    freehandfourier: ['freehandfourier', 'curve', '<path stroke-width="4.2" d="M21 57C14 52 8 45 10 38S24 25 26 17 21 5 17 5 15 12 18 17 26 24 33 29 47 41 54 42 66 38 64 32 57 21 54 24 52 38 49 46 40 59 36 60 26 61 21 57Z"/>'],
    trigonopoly: ['TrigonoPoly', 'curve', '<circle cx="32" cy="32" r="18"/><path d="M32 32L45 19"/><circle cx="45" cy="19" r="4" fill="var(--on-accent)"/>'],
    complexp: ['ComplExp', null, '<path d="M8 46H42V16H22V34H33V28"/>']
};

document.body.insertAdjacentHTML('afterbegin', `
    <svg hidden>
        <symbol id="i-panel" class="line" viewBox="0 0 24 24"><path d="M3 4H21V20H3Z"/><path class="pane" d="M3 4H9.5V20H3Z"/></symbol>
        <symbol id="i-down" class="line" viewBox="0 0 24 24"><polyline points="5 9 12 16 19 9"/></symbol>
        <symbol id="i-close" class="line" viewBox="0 0 24 24"><path d="M5 5L19 19M19 5L5 19"/></symbol>
        <symbol id="i-points" fill="currentColor" viewBox="0 0 24 24"><circle cx="5" cy="17" r="2.2"/><circle cx="10" cy="7" r="2.2"/><circle cx="14" cy="14" r="2.2"/><circle cx="19" cy="5" r="2.2"/><circle cx="19" cy="19" r="2.2"/></symbol>
        <symbol id="i-plus" class="line" viewBox="0 0 24 24"><path d="M12 4V20M4 12H20"/></symbol>
        <symbol id="i-play" class="line" viewBox="0 0 24 24"><path d="M7 4L19 12L7 20Z"/></symbol>
        <symbol id="i-stop" class="line" viewBox="0 0 24 24"><path d="M6 6H18V18H6Z"/></symbol>
        <symbol id="i-center" class="line" viewBox="0 0 24 24"><path d="M12 2V7M12 17V22M2 12H7M17 12H22"/><path d="M9 9H15V15H9Z"/></symbol>
        <symbol id="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" stroke-linejoin="miter"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"></path></symbol>
        <symbol id="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"><circle cx="12" cy="12" r="4"></circle> <line x1="12" y1="2" x2="12" y2="5"></line> <line x1="12" y1="19" x2="12" y2="22"></line> <line x1="2" y1="12" x2="5" y2="12"></line> <line x1="19" y1="12" x2="22" y2="12"></line> <line x1="4.9" y1="4.9" x2="7.1" y2="7.1"></line> <line x1="16.9" y1="16.9" x2="19.1" y2="19.1"></line> <line x1="4.9" y1="19.1" x2="7.1" y2="16.9"></line> <line x1="16.9" y1="7.1" x2="19.1" y2="4.9"></line></symbol>
        ${Object.entries(ICONS).map(([name, shape]) => `<symbol id="i-${name}" class="line" viewBox="0 0 24 24">${shape}</symbol>`).join('')}
        <symbol id="i-copy" class="line" viewBox="0 0 24 24"><path d="M8 8H20V20H8Z"/><path d="M4 15V4H15"/></symbol>
        <symbol id="i-array" class="line" viewBox="0 0 24 24"><path d="M8 4H4V20H8M16 4H20V20H16"/></symbol>
        ${[...Object.entries(TOOLS).map(([name, [, , shape]]) => [name, shape]), ['tools', '<path d="M0 32C5 12 11 12 16 32S27 52 32 32 43 12 48 32 59 52 64 32"/>']].map(([name, shape]) =>
            `<symbol id="logo-${name}" viewBox="0 0 64 64"><rect width="64" height="64" fill="var(--accent)"/><g fill="none" stroke="var(--on-accent)" stroke-width="5" stroke-linejoin="round">${shape}</g></symbol>
            <symbol id="mark-${name}" viewBox="0 0 64 64"><g fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round">${shape.replace('var(--on-accent)', 'currentColor')}</g></symbol>`).join('')}
    </svg>`);

const icon = name => `<svg class="ic"><use href="#i-${name}"></use></svg>`;

/* ---- Top strip ---- */

const here = document.currentScript.dataset.tool;

// What a tool can hand on, as the end of an address: share.link is the whole of it, for a link to copy;
// share.waves and share.curve are for the other tools. Each is a function
const share = {};
const arrival = new URLSearchParams(location.hash.slice(1));

if (here) {
    document.currentScript.insertAdjacentHTML('afterend', `<header class="topbar">
        <button type="button" id="toggle-sidebar-btn" class="icon-btn" onclick="toggleSidebar()" aria-controls="main-sidebar">${icon('panel')}</button>
        <a href="../" title="All the Fourier tools" aria-label="All the Fourier tools"><svg class="logo"><use href="#logo-${here}"></use></svg></a>
        <h1>${TOOLS[here][0]}</h1>
        <nav>${Object.entries(TOOLS).filter(([name]) => name !== here).map(([name, [title]]) => `<a href="../${name}/" class="icon-btn" data-to="${name}" title="${title}" aria-label="${title}"><svg class="ic"><use href="#mark-${name}"></use></svg></a>`).join('')}</nav>
        <button type="button" id="link-btn" class="icon-btn" title="Copy a link to this" aria-label="Copy a link to this">${icon('link')}</button>
        <button type="button" id="theme-toggle" class="icon-btn" onclick="toggleTheme()" title="Light or dark" aria-label="Light or dark"><svg class="ic moon"><use href="#i-moon"></use></svg><svg class="ic sun"><use href="#i-sun"></use></svg></button>
    </header>`);

    document.getElementById('link-btn').addEventListener('click', e => copy(location.origin + location.pathname + '#' + share.link(), e.currentTarget));

    // A tool that can read what is here gets it with the click
    for (const link of document.querySelectorAll('.topbar [data-to]')) {
        const [title, takes] = TOOLS[link.dataset.to], base = link.getAttribute('href');
        for (const type of ['pointerdown', 'click']) {
            link.addEventListener(type, () => {
                const given = share[takes]?.();
                link.href = base + (given ? '#' + given : '');
            });
        }
        addEventListener('DOMContentLoaded', () => { if (share[takes]) link.title = `${title}, with this ${takes === 'waves' ? 'signal' : 'curve'}`; });
    }

    // Once read, what came with the address is not needed there; a new one pasted here starts again
    addEventListener('DOMContentLoaded', () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); });
    addEventListener('hashchange', () => { if (location.hash) location.reload(); });
}

// Copies, and says so on the button
function copy(text, button) {
    navigator.clipboard.writeText(text).then(() => {
        const use = button.querySelector('use'), before = use.getAttribute('href');
        if (before === '#i-check') return;
        use.setAttribute('href', '#i-check');
        setTimeout(() => use.setAttribute('href', before), 1200);
    });
}

// Text and numbers in an address
const toAddress = text => btoa(unescape(encodeURIComponent(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const fromAddress = text => decodeURIComponent(escape(atob(text.replace(/-/g, '+').replace(/_/g, '/'))));

// A closed curve, as points [x, y] with y going up, in at most 256 steps
function curveToAddress(points) {
    const all = points.length > 256 ? points.filter((p, i) => Math.floor(i * 256 / points.length) !== Math.floor((i - 1) * 256 / points.length)) : points;
    const size = Math.max(...all.flat().map(Math.abs), 1e-9), values = Int16Array.from(all.flat(), v => v / size * 32000);
    return toAddress(size.toPrecision(4) + ' ' + String.fromCharCode(...new Uint8Array(values.buffer)));
}
function curveFromAddress(text) {
    try {
        const all = fromAddress(text), cut = all.indexOf(' '), size = parseFloat(all.slice(0, cut));
        const values = new Int16Array(Uint8Array.from(all.slice(cut + 1), c => c.charCodeAt(0)).buffer);
        const points = Array.from({ length: values.length / 2 }, (_, i) => [values[2 * i] / 32000 * size, values[2 * i + 1] / 32000 * size]);
        return points.length > 2 && Number.isFinite(size) ? points : null;
    } catch (e) {
        return null; // a broken link
    }
}

/* ---- Labels of the icons ---- */

// The title of what is under the pointer, at once and in our own style
{
    const label = document.createElement('div');
    label.className = 'tip';
    label.popover = 'manual';
    label.setAttribute('aria-hidden', 'true');
    let of = null, title = '', timer = 0;

    const hide = () => {
        clearTimeout(timer);
        if (of && !of.title) of.title = title;
        of = null;
        if (label.matches(':popover-open')) label.hidePopover();
    };
    const show = target => {
        hide();
        if (!target?.title) return;
        of = target;
        title = target.title;
        if (!label.isConnected) document.body.append(label);
        timer = setTimeout(() => {
            target.title = ''; // or the browser would show its own as well
            label.textContent = title;
            label.showPopover();
            const box = target.getBoundingClientRect(), w = label.offsetWidth, h = label.offsetHeight;
            label.style.left = Math.max(4, Math.min(innerWidth - w - 4, box.left + box.width / 2 - w / 2)) + 'px';
            label.style.top = (box.bottom + h + 8 < innerHeight ? box.bottom + 6 : box.top - h - 6) + 'px';
        }, 250);
    };
    if (label.showPopover) {
        // With a finger a label only comes up when it is asked for, by keeping the button pressed: a tap shows nothing
        let touched = false, asking = 0, x = 0, y = 0, shown = false;
        document.addEventListener('pointerover', e => {
            if (e.pointerType === 'touch') return;
            const target = e.target.closest?.('[title]') || (of?.contains(e.target) ? of : null);
            if (target !== of) show(target);
        });
        document.addEventListener('pointerdown', e => {
            hide();
            clearTimeout(asking);
            shown = false;
            touched = e.pointerType === 'touch';
            const target = e.target.closest?.('[title]:not([data-key], a)');
            if (!touched || !target) return;
            [x, y] = [e.clientX, e.clientY];
            asking = setTimeout(() => { shown = true; show(target); }, 300);
        });
        document.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 8) clearTimeout(asking); });
        for (const type of ['pointerup', 'pointercancel']) {
            document.addEventListener(type, () => {
                clearTimeout(asking);
                if (shown) setTimeout(hide, 1200);
            });
        }
        // It was a question, not a press
        document.addEventListener('click', e => {
            if (!shown || !e.isTrusted) return;
            shown = false;
            e.preventDefault();
            e.stopPropagation();
        }, true);
        document.addEventListener('keydown', () => { touched = false; });
        document.addEventListener('focusin', e => { if (!touched && e.target.matches(':focus-visible')) show(e.target.closest('[title]')); });
        document.addEventListener('focusout', hide);
        document.addEventListener('scroll', hide, true);
    }
}

/* ---- Plots ---- */

// Saves a plot as a picture, on the background of the page
function savePicture(canvas, name) {
    const page = document.createElement('canvas'), ctx = page.getContext('2d');
    page.width = canvas.width;
    page.height = canvas.height;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, page.width, page.height);
    ctx.drawImage(canvas, 0, 0);
    page.toBlob(blob => download(blob, name + '.png'));
}

function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Every plot has the button for it, seen with the pointer on the plot
if (here) addEventListener('DOMContentLoaded', () => {
    for (const plot of document.querySelectorAll('.plot-container')) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'icon-btn picture-btn';
        button.title = 'Save as a picture';
        button.setAttribute('aria-label', button.title);
        button.innerHTML = icon('picture');
        button.addEventListener('click', () => savePicture(plot.querySelector('canvas'), `${here}-${plot.querySelector('h2').textContent.toLowerCase().replace(/\W+/g, '-')}`));
        const head = plot.querySelector('.box-head');
        head.insertBefore(button, head.querySelector('.icon-btn'));
    }
});

/* ---- Controls ---- */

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
        const text = val.toFixed(xRange[1] > 200 ? 0 : 1) + (suffixX || '');
        const tw = ctx.measureText(text).width;
        label(text, Math.min(w - tw - 2, Math.max(2, x - tw / 2)), h - 6);
    }

    if (!yRange) return;

    // Y-Axis
    const span = yRange[1] - yRange[0];
    const step = span > 2000 ? 1000 : span > 800 ? 500 : span > 300 ? 100 : span > 120 ? 50 : span > 60 ? 20 : span > 24 ? 10 : span > 12 ? 5 : span > 6 ? 2 : span > 3 ? 1 : 0.5;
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
