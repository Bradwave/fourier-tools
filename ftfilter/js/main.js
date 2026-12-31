class SignalComponent {
    constructor(freq, amp, phase = 0, waveType = 'sine') {
        this.freq = freq;
        this.amp = amp;
        this.phase = phase;
        this.waveType = waveType;
        this.id = Math.random().toString(36).substr(2, 9);
        // Real Mode Params
        this.startTime = 0;   // In seconds
        this.endTime = 5.0;   // Max duration (N=2048, Rate=256 -> 8s cap)
        this.envelopeParams = {
            gaussian: { center: 0.5, width: 0.2 },
            adsr: { a: 0.1, d: 0.1, s: 0.5, r: 0.2 },
            square: {}
        };
        this.collapsed = false;
        // Chirp
        this.isChirp = false;
        this.freqStart = 1;
        this.freqEnd = 5;
    }
}

// A saved wave, with whatever it lacks
function readWave(saved) {
    const comp = new SignalComponent(1, 1);
    return Object.assign(comp, saved, { id: saved.id || comp.id, envelopeType: saved.envelopeType || 'adsr', envelopeParams: { ...comp.envelopeParams, ...saved.envelopeParams } });
}

const state = {
    components: [
        new SignalComponent(2, 1.0),
        new SignalComponent(5, 0.5),
        new SignalComponent(15, 0.3)
    ],
    filterCenter: 5, // Hz
    filterWidth: 4,  // Hz
    // timeBase: 2,     // Samples per second - REMOVED
    sampleRate: 256, // Samples per second
    isDraggingFilter: false,
    showAxis: true,
    smoothing: 0,
    signalMode: 'ideal', // 'ideal' or 'real'
    filterType: 'square', // 'square' or 'gaussian'
    audioMultiplier: 50, // Scaling factor
    masterVolume: 0.5,
    // New zoom/pan state
    zoomStart: 0, // Start time of the visible window in seconds
    zoomEnd: 5,   // End time of the visible window in seconds
    isDragging: false, // For canvas pan interaction
    dragStartX: 0,     // Mouse X position when drag started
    dragStartTime: 0,  // Time at zoomStart when drag started
};

const elements = {
    componentsContainer: document.getElementById('components-container'),
    filterWidthSlider: document.getElementById('filter-width-slider'),
    filterCenterSlider: document.getElementById('filter-center-slider'),
    filterCenterDisplay: document.getElementById('filter-center-display'),
    timeBaseSlider: document.getElementById('time-base-slider'),
    smoothingSlider: document.getElementById('smoothing-slider'),
    axisToggle: document.getElementById('axis-toggle'),
    resetBtn: document.getElementById('reset-btn'),
    audioMultSlider: document.getElementById('audio-mult-slider'),
    audioMultDisplay: document.getElementById('audio-mult-display'),
    canvases: {
        signal: document.getElementById('signal-canvas'),
        freq: document.getElementById('frequency-canvas'),
        recon: document.getElementById('reconstructed-canvas')
    },
    ctx: {}
};

// Initialize contexts
elements.ctx.signal = elements.canvases.signal.getContext('2d');
elements.ctx.freq = elements.canvases.freq.getContext('2d');
elements.ctx.recon = elements.canvases.recon.getContext('2d');

const STORAGE_KEY = 'ftfilter_state_v2';
let audioCtx = null;
let currentSource = null;
let isPlaying = null;
let lastFilteredFFT = null;
let audioStartTime = 0; // New variable for sync

// Five seconds from the microphone, in place of the waves. The filter of the waves is kept for when they come back
let waveFilter = null;
const sound = soundInput({
    button: document.getElementById('mic-btn'),
    back: document.getElementById('mic-back'),
    label: document.getElementById('mic-label'),
    changed() {
        if (isPlaying) stopAudio();
        if (sound.on && !waveFilter) {
            waveFilter = [state.filterCenter, state.filterWidth];
            [state.filterCenter, state.filterWidth] = [600, 800];
        } else if (!sound.on && waveFilter) {
            [state.filterCenter, state.filterWidth] = waveFilter;
            waveFilter = null;
        }
        const most = sound.on ? SOUND.HIGHEST : 50, step = sound.on ? 10 : 0.5;
        for (const slider of [elements.filterCenterSlider, elements.filterWidthSlider]) Object.assign(slider, { max: most, step });
        updateFilterUI();
    }
});

// The highest frequency there is to see
const highest = () => sound.on ? SOUND.HIGHEST : state.sampleRate / 2;

// How much of a frequency goes through
function passes(f) {
    const away = Math.abs(f - state.filterCenter);
    if (state.filterType === 'square') return away <= state.filterWidth / 2 ? 1 : 0;
    const sigma = Math.max(0.1, state.filterWidth / 4);
    return Math.exp(-(away ** 2) / (2 * sigma ** 2));
}

function updateToggleUI() {
    for (const mode of ['ideal', 'real']) press('mode-' + mode, state.signalMode === mode);
    for (const type of ['square', 'gaussian']) press('filter-' + type, state.filterType === type);
}

window.setSignalMode = (mode) => {
    state.signalMode = mode;
    updateToggleUI();
    waves.render();
    saveState();
};

window.setFilterType = (type) => {
    state.filterType = type;
    updateToggleUI();
    saveState();
};

function saveState() {
    if (sound.on) return; // the sound is not kept, and it has a filter of its own
    const saved = {
        components: state.components,
        filterCenter: state.filterCenter,
        filterWidth: state.filterWidth,
        timeBase: state.timeBase,
        showAxis: state.showAxis,
        zoomStart: state.zoomStart,
        zoomEnd: state.zoomEnd,
        smoothing: state.smoothing,
        signalMode: state.signalMode,
        filterType: state.filterType,
        audioMultiplier: state.audioMultiplier,
        masterVolume: state.masterVolume,
        isSidebarCollapsed: document.body.classList.contains('sidebar-collapsed'),
        collapsedSections: Array.from(document.querySelectorAll('.collapsible-content')).filter(el => !el.classList.contains('expanded')).map(el => el.id)
    };
    store.setItem(STORAGE_KEY, JSON.stringify(saved));
}

function loadState() {
    const saved = store.getItem(STORAGE_KEY);
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            state.components = parsed.components.map(readWave);
            if (parsed.filterCenter !== undefined) state.filterCenter = parsed.filterCenter;
            if (parsed.filterWidth !== undefined) state.filterWidth = parsed.filterWidth;
            if (parsed.timeBase !== undefined) state.timeBase = parsed.timeBase;
            if (parsed.showAxis !== undefined) state.showAxis = parsed.showAxis;

            // New State
            if (parsed.zoomStart !== undefined) state.zoomStart = parsed.zoomStart;
            if (parsed.zoomEnd !== undefined) state.zoomEnd = parsed.zoomEnd;

            if (parsed.smoothing !== undefined) state.smoothing = parsed.smoothing;
            if (parsed.signalMode !== undefined) state.signalMode = parsed.signalMode;
            if (parsed.filterType !== undefined) state.filterType = parsed.filterType;
            if (parsed.audioMultiplier !== undefined) state.audioMultiplier = parsed.audioMultiplier;

            // Sync UI inputs
            elements.filterCenterSlider.value = state.filterCenter;
            elements.filterWidthSlider.value = state.filterWidth;
            // timeBaseSlider removed
            elements.axisToggle.checked = state.showAxis;
            elements.smoothingSlider.value = state.smoothing;
            updateFilterUI();
            if (elements.audioMultSlider) {
                elements.audioMultSlider.value = state.audioMultiplier;
                elements.audioMultDisplay.innerText = state.audioMultiplier;
            }
            if (parsed.masterVolume !== undefined) {
                state.masterVolume = parsed.masterVolume;
                const mv = document.getElementById('master-vol-slider');
                if (mv) {
                    mv.value = state.masterVolume;
                    document.getElementById('master-vol-display').innerText = state.masterVolume;
                }
            }
            if (parsed.masterVolume !== undefined) {
                state.masterVolume = parsed.masterVolume;
                const mv = document.getElementById('master-vol-slider');
                if (mv) {
                    mv.value = state.masterVolume;
                    document.getElementById('master-vol-display').innerText = state.masterVolume;
                }
            }
            
            if (parsed.isSidebarCollapsed) document.body.classList.add('sidebar-collapsed');

            // Restore Collapsed Sections
            if (parsed.collapsedSections && Array.isArray(parsed.collapsedSections)) {
                parsed.collapsedSections.forEach(id => {
                    const el = document.getElementById(id);
                    if (el) {
                        el.classList.remove('expanded');
                        const header = document.querySelector(`.section-header-collapsible[data-target="${id}"]`);
                        if(header) {
                            const icon = header.querySelector('.dropdown-icon');
                            if(icon) icon.classList.add('collapsed');
                        }
                    }
                });
            }
        } catch (e) { console.error("Failed to load state", e); }
    }
}

function setupListeners() {
    // Generic Collapsible Logic
    document.querySelectorAll('.section-header-collapsible').forEach(header => {
        header.addEventListener('click', () => {
            const targetId = header.getAttribute('data-target');
            const content = targetId ? document.getElementById(targetId) : null;
            if (!content) return;

            const icon = header.querySelector('.dropdown-icon');
            content.classList.toggle('expanded');

            icon.classList.toggle('collapsed', !content.classList.contains('expanded'));
            saveState();
        });
    });

    // Master Volume
    const volSlider = document.getElementById('master-vol-slider');
    const volDisplay = document.getElementById('master-vol-display');
    if (volSlider && volDisplay) {
        volSlider.value = state.masterVolume;
        volDisplay.textContent = state.masterVolume;
        volSlider.addEventListener('input', (e) => {
            state.masterVolume = parseFloat(e.target.value);
            volDisplay.textContent = state.masterVolume;
            saveState();
        });
    }

    elements.axisToggle.addEventListener('change', (e) => {
        state.showAxis = e.target.checked;
        saveState();
    });

    elements.filterWidthSlider.addEventListener('input', (e) => {
        state.filterWidth = parseFloat(e.target.value);
        updateFilterUI();
        saveState();
    });

    elements.filterCenterSlider.addEventListener('input', (e) => {
        state.filterCenter = parseFloat(e.target.value);
        updateFilterUI();
        saveState();
    });

    elements.smoothingSlider.addEventListener('input', (e) => {
        state.smoothing = parseFloat(e.target.value);
        saveState();
    });

    if (elements.audioMultSlider) {
        elements.audioMultSlider.addEventListener('input', (e) => {
            state.audioMultiplier = parseInt(e.target.value);
            elements.audioMultDisplay.innerText = state.audioMultiplier;
            saveState();
        });
    }

    elements.resetBtn.addEventListener('click', () => {
        document.getElementById('mic-back').onclick();
        store.removeItem(STORAGE_KEY);
        // Reset Logic
        state.components = [
            new SignalComponent(1, 1.0)
        ];
        state.filterCenter = 5;
        state.filterWidth = 2;
        state.zoomStart = 0;
        state.zoomEnd = 5;
        state.showAxis = true;
        state.smoothing = 0;

        elements.filterCenterSlider.value = 5;
        elements.filterWidthSlider.value = 2;
        elements.axisToggle.checked = true;
        elements.smoothingSlider.value = 0;
        updateFilterUI();
        updateDisplaySliders();

        waves.render();
    });

    // Interaction on frequency canvas (freqCanvas logic remains the same)
    const freqCanvas = elements.canvases.freq;

    freqCanvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const rect = freqCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const width = rect.width;

        const maxFreq = highest();
        const clickedFreq = (x / width) * maxFreq;

        const halfWidth = state.filterWidth / 2;
        if (clickedFreq >= state.filterCenter - halfWidth && clickedFreq <= state.filterCenter + halfWidth) {
            state.isDraggingFilter = true;
        } else {
            state.filterCenter = clickedFreq;
            state.isDraggingFilter = true;
            updateFilterUI();
            saveState();
        }
    });

    window.addEventListener('pointermove', (e) => {
        if (!state.isDraggingFilter) return;
        e.preventDefault();
        const rect = freqCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const width = rect.width;

        const maxFreq = highest();
        let newFreq = (x / width) * maxFreq;

        newFreq = Math.max(0, Math.min(newFreq, maxFreq));

        state.filterCenter = newFreq;
        updateFilterUI();
    });

    window.addEventListener('pointerup', () => {
        if (state.isDraggingFilter) {
            saveState();
        }
        state.isDraggingFilter = false;
    });
}

function updateFilterUI() {
    const digits = sound.on ? 0 : 1;
    elements.filterCenterSlider.value = state.filterCenter;
    elements.filterWidthSlider.value = state.filterWidth;
    elements.filterCenterDisplay.innerText = state.filterCenter.toFixed(digits) + " Hz";
    document.getElementById('filter-width-display').innerText = state.filterWidth.toFixed(digits) + " Hz";
}

// FFT Implementation (Simple Radix-2 DIT)
function fft(data) {
    const N = data.length;
    if (N <= 1) return data;

    const even = [];
    const odd = [];
    for (let i = 0; i < N; i++) {
        if (i % 2 === 0) even.push(data[i]);
        else odd.push(data[i]);
    }

    const evenFFT = fft(even);
    const oddFFT = fft(odd);

    const result = new Array(N);
    for (let k = 0; k < N / 2; k++) {
        const angle = -2 * Math.PI * k / N;
        const re = Math.cos(angle);
        const im = Math.sin(angle);

        const oddRe = oddFFT[k].re * re - oddFFT[k].im * im;
        const oddIm = oddFFT[k].re * im + oddFFT[k].im * re;

        result[k] = {
            re: evenFFT[k].re + oddRe,
            im: evenFFT[k].im + oddIm
        };
        result[k + N / 2] = {
            re: evenFFT[k].re - oddRe,
            im: evenFFT[k].im - oddIm
        };
    }
    return result;
}

// Inverse FFT
function ifft(data) {
    const N = data.length;
    // Conjugate input
    const conjugate = data.map(c => ({ re: c.re, im: -c.im }));

    // Forward FFT
    const transform = fft(conjugate);

    // Conjugate result and scale
    return transform.map(c => ({
        re: c.re / N,
        im: -c.im / N // Conjugate again (and / N)
    }));
}

function animate() {
    requestAnimationFrame(animate);

    // Resize canvases with DPI Support
    const dpr = window.devicePixelRatio || 1;

    Object.values(elements.canvases).forEach(canvas => {
        const rect = canvas.parentElement.getBoundingClientRect();
        const ctx = canvas.getContext('2d');
        // Check if resize needed
        if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
            canvas.width = Math.round(rect.width * dpr);
            canvas.height = Math.round(rect.height * dpr);
        }
        // Always reset and scale to avoid drift
        ctx.resetTransform();
        ctx.scale(dpr, dpr);
    });

    if (sound.on) return drawFromSound();

    // 1. Generate Signal
    const N = 2048;
    const signalData = [];
    const timeData = [];

    for (let i = 0; i < N; i++) {
        const t = i / state.sampleRate;
        let val = 0;

        for (const comp of state.components) val += waveAt(comp, t, timed());
        signalData.push({ re: val, im: 0 });
        timeData.push({ t, val });
    }

    // 2. Compute FFT
    const fftData = fft(signalData);

    // 3. Apply Filter
    const filteredFFT = [];
    const freqs = [];

    for (let k = 0; k < N; k++) {
        let f = k * state.sampleRate / N;
        if (k > N / 2) f = (k - N) * state.sampleRate / N;

        const mag = Math.sqrt(fftData[k].re ** 2 + fftData[k].im ** 2);
        const absF = Math.abs(f);

        const displayMag = state.signalMode === 'real' ? mag * 2.5 : mag;
        freqs.push({ f: absF, mag: displayMag });

        const response = passes(absF);
        filteredFFT.push({
            re: fftData[k].re * response,
            im: fftData[k].im * response
        });
    }

    // 4. Compute Inverse FFT
    const reconstructedData = ifft(filteredFFT);

    // Capture for Audio
    lastFilteredFFT = filteredFFT;

    const reconPlotData = reconstructedData.map((c, i) => ({
        t: i / state.sampleRate,
        val: c.re
    }));

    // Audio Playback Time Sync
    let pbTimeOriginal = null;
    let pbTimeRecon = null;
    if (isPlaying && audioCtx) {
        const t = audioCtx.currentTime - audioStartTime;
        if (t <= 5.0) { // Max duration
            if (isPlaying === 'original') pbTimeOriginal = t;
            else if (isPlaying === 'reconstructed') pbTimeRecon = t;
        }
    }

    // 5. Apply Smoothing (to visual data only)
    if (state.smoothing > 0) {
        smoothData(timeData, state.smoothing);
        smoothData(reconPlotData, state.smoothing);
    }

    // 6. Draw
    drawSignalNew(elements.ctx.signal, timeData, false, pbTimeOriginal);
    drawSpectrum(elements.ctx.freq, freqs, N);

    drawSignalNew(elements.ctx.recon, reconPlotData, true, pbTimeRecon);
}

// The same three plots for a sound. The transforms are taken again only when the sound or the filter changed; while it is
// still arriving, as often as there is time for
const heard = { key: '', nextTime: 0, spectrum: null, filtered: null };

function filterSound() {
    const N = 2 ** Math.ceil(Math.log2(sound.data.length));
    const re = new Float64Array(N), im = new Float64Array(N), each = sound.rate / N;
    re.set(sound.data);
    transform(re, im);
    heard.spectrum = re.slice(0, N / 2).map((value, k) => Math.hypot(value, im[k]));
    for (let k = 0; k < N; k++) {
        const through = passes(Math.min(k, N - k) * each);
        re[k] *= through;
        im[k] *= through;
    }
    transform(im, re);
    heard.filtered = Float32Array.from(re.subarray(0, sound.length), value => value / N);
}

function drawFromSound() {
    const now = performance.now();
    const key = [sound.length, state.filterType, state.filterCenter, state.filterWidth].join();
    if (key !== heard.key && now > heard.nextTime) {
        filterSound();
        heard.key = key;
        heard.nextTime = performance.now() + 2 * (performance.now() - now);
    }

    const size = ctx => [ctx.canvas.width, ctx.canvas.height].map(length => length / (window.devicePixelRatio || 1));
    const time = [state.zoomStart, state.zoomEnd];
    for (const [ctx, samples, colour, type] of [
        [elements.ctx.signal, sound.data.subarray(0, sound.length), C.ink, 'original'],
        [elements.ctx.recon, heard.filtered, C.accent, 'reconstructed']
    ]) {
        const [w, h] = size(ctx);
        ctx.clearRect(0, 0, w, h);
        if (state.showAxis) drawAxis(ctx, w, h, time, null, ' s');
        drawSound(ctx, samples, time, w, h, colour);
        if (isPlaying !== type) continue;
        const x = (audioCtx.currentTime - audioStartTime - time[0]) / (time[1] - time[0]) * w;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.strokeStyle = C.ink;
        ctx.stroke();
    }

    const ctx = elements.ctx.freq, [w, h] = size(ctx), base = state.showAxis ? h - 22 : h;
    ctx.clearRect(0, 0, w, h);
    if (state.showAxis) drawAxis(ctx, w, h, [0, highest()], null, ' Hz');
    drawFilter(ctx, w, base);
    // In each column of the screen, the strongest of its frequencies
    const each = heard.spectrum.length * 2 / sound.rate * highest() / w;
    const columns = Array.from({ length: Math.floor(w) }, (_, x) => heard.spectrum.subarray(Math.floor(x * each), Math.ceil((x + 1) * each)).reduce((most, value) => Math.max(most, value), 0));
    const top = Math.max(...columns, 1e-6);
    columns.forEach((value, x) => {
        ctx.fillStyle = passes(x / w * highest()) > 0.1 ? C.accent : C.muted;
        ctx.fillRect(x, base - value / top * base * 0.9, 1, value / top * base * 0.9);
    });
}

function smoothData(data, factor) {
    if (!data || data.length === 0) return;
    let smoothedVal = data[0].val;
    for (let i = 1; i < data.length; i++) {
        smoothedVal = smoothedVal * factor + data[i].val * (1 - factor);
        data[i].val = smoothedVal;
    }
}

function drawFilter(ctx, w, base) {
    ctx.beginPath();
    ctx.moveTo(0, base);
    for (let x = 0; x <= w; x++) ctx.lineTo(x, base - passes(x / w * highest()) * base);
    ctx.lineTo(w, base);
    ctx.fillStyle = fade(C.accent, 0.12);
    ctx.fill();
    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 1;
    ctx.stroke();
}

function drawSpectrum(ctx, data, N) {
    const currentDPR = window.devicePixelRatio || 1;
    const w = ctx.canvas.width / currentDPR;
    const h = ctx.canvas.height / currentDPR;

    ctx.clearRect(0, 0, w, h);

    // We only plot 0 to Fs/2
    const maxFreq = highest();
    // Actually our 'data' array has N entries, with freqs from 0 to Fs centered?
    // We populated 'freqs' with abs(f). It has N entries, with many duplicates (pos/neg).
    // Let's just plot the first N/2 + 1 indices which correspond to 0...Fs/2

    const plotData = data.slice(0, N / 2);

    // Axis
    const base = state.showAxis ? h - 22 : h; // room for the labels under the bars
    if (state.showAxis) drawAxis(ctx, w, h, [0, maxFreq], null, ' Hz');

    drawFilter(ctx, w, base);

    // Draw Magnitude Bars
    ctx.beginPath();
    const barWidth = w / (N / 2);
    const normalization = (N / 2);
    const maxVisibleAmp = 2.5;

    for (let i = 0; i < plotData.length; i++) {
        const d = plotData[i];
        const x = (d.f / maxFreq) * w;

        const amp = d.mag / normalization;
        const barH = (amp / maxVisibleAmp) * base;

        ctx.fillStyle = passes(d.f) > 0.1 ? C.accent : C.muted;
        ctx.fillRect(x, base - barH, Math.max(1, barWidth - 0.5), barH);
    }
    waves.markLit(ctx, f => f / maxFreq * w, base);
}

// Start
// init(); <-- Moving init to end after audio functions

// Audio Logic ----------------------------------------------------

window.toggleAudio = (type) => {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }

    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    // Capture previous state BEFORE stop
    const wasPlayingType = isPlaying;

    // Stop if currently playing
    if (isPlaying) {
        stopAudio();
    }

    // If we just stopped the same type, return (toggle off)
    if (wasPlayingType === type) {
        return;
    }

    // Start New
    isPlaying = type;
    updatePlayButtons();

    const buffer = sound.on
        ? soundBuffer(audioCtx, type === 'original' ? sound.data.slice(0, sound.length) : heard.filtered, state.masterVolume)
        : generateAudioBuffer(type);

    currentSource = audioCtx.createBufferSource();
    currentSource.buffer = buffer;
    currentSource.connect(audioCtx.destination);

    // Set Start Time
    audioStartTime = audioCtx.currentTime;

    currentSource.onended = () => {
        // Only if we are still the registered player (avoids race condition)
        if (isPlaying === type) {
            isPlaying = null;
            updatePlayButtons();
        }
    };
    currentSource.start();
};

function stopAudio() {
    if (currentSource) {
        try { currentSource.stop(); } catch (e) { }
        currentSource = null;
    }
    isPlaying = null;
    updatePlayButtons();
}

function updatePlayButtons() {
    for (const [id, type] of [['btn-play-original', 'original'], ['btn-play-recon', 'reconstructed']]) {
        document.querySelector(`#${id} use`).setAttribute('href', isPlaying === type ? '#i-stop' : '#i-play');
    }
}

function generateAudioBuffer(type) {
    const duration = 5.0; // Fixed duration
    const sr = audioCtx.sampleRate;
    const totalSamples = sr * duration;
    const buffer = audioCtx.createBuffer(1, totalSamples, sr);
    const data = buffer.getChannelData(0);

    const K = state.audioMultiplier;

    if (type === 'original') {
        for (let i = 0; i < totalSamples; i++) {
            const t = i / sr; // Audio Time
            let val = 0;
            for (const comp of state.components) val += waveAt(comp, t, timed(), K);
            data[i] = Math.tanh(val * 0.5) * state.masterVolume;
        }
    } else {
        // Reconstructed Audio: Additive Synthesis Strategy
        // This avoids FFT bin artifacts ("pulsating") and accurately reflects the filter's effect on harmonic series.

        // 1. Pre-calculate active harmonics for each component
        const activeHarmonics = [];
        state.components.forEach(comp => {
            if (comp.isChirp || comp.off) return; // Skip chirps for reconstructed audio (additive synthesis model)
            
            // Get harmonic series (up to Nyquist of Audio Rate)
            const nyquist = sr / 2;
            const harmonics = getHarmonics(comp.freq * K, comp.waveType || 'sine', nyquist);

            harmonics.forEach(h => {
                // Calculate Filter Response for this harmonic
                // Note: Filter operates in Visual Frequency domain.
                // We know AudioFreq = VisualFreq * K
                // So VisualFreq = AudioFreq / K = h.freq / K = (comp.freq * K * n) / K = comp.freq * n
                // Wait, h.freq is already scaled by K? Yes, getHarmonics takes baseFreq.
                // So we need to reverse scale to check filter response.
                const visualFreq = h.freq / K;

                const response = passes(visualFreq);

                // If response is significant, add to list
                if (response > 0.001) {
                    activeHarmonics.push({
                        freq: h.freq, // Audio Freq
                        amp: comp.amp * h.amp * response,
                        phase: comp.phase || 0, // Fundamental phase shifts harmonics? 
                        // Yes, harmonic N has phase N*phi? 
                        // Actually for simple waves: sin(w*t + phi).
                        // Square = sin(x) + 1/3 sin(3x) + ...
                        // If x -> x+phi => sin(x+phi) + 1/3 sin(3(x+phi)) = sin(x+phi) + 1/3 sin(3x + 3phi)
                        // So harmonic N gets N*phi phase shift.
                        n: h.n,
                        // Component Reference for Envelope Logic
                        startTime: comp.startTime,
                        endTime: comp.endTime,
                        envelopeType: comp.envelopeType,
                        envelopeParams: comp.envelopeParams
                    });
                }
            });
        });

        // 2. Synthesize
        for (let i = 0; i < totalSamples; i++) {
            const t = i / sr;
            let val = 0;

            for (let h of activeHarmonics) {
                // Basic Osc
                // Phase: The getHarmonics usually assumes sin(n*w*t).
                // Phase shift: we must apply n * phase.
                const angle = 2 * Math.PI * h.freq * t + (h.phase * h.n);
                let oscVal = h.amp * Math.cos(angle); // Cosine base for consistency with getWaveValue default

                // Note: getHarmonics usually returns relative amps assuming Sine base?
                // Let's ensure getHarmonics returns math consistent with 'cosine' or 'sine' base.
                // Standard getWaveValue uses Math.cos(angle).
                // Square: sign(cos(x)). Expansion of sign(cos(x)) is 4/pi * (cos(x) - 1/3 cos(3x) + 1/5 cos(5x)...)
                // So alternating signs for cosine series of square wave.

                // Let's trust getHarmonics to handle sign/phase offsets if possible, 
                // OR we just sum them. 
                // If getHarmonics returns signed amplitude, we just use cos.

                // Real Mode Envelope
                if (state.signalMode === 'real') {
                    if (t < h.startTime || t > h.endTime) {
                        oscVal = 0;
                    } else {
                        const dur = h.endTime - h.startTime;
                        if (dur > 0.01) {
                            const tNorm = (t - h.startTime) / dur;
                            oscVal *= getEnvelopeValue(tNorm, h.envelopeType, h.envelopeParams);
                        }
                    }
                }
                val += oscVal;
            }
            data[i] = Math.tanh(val * 0.5) * state.masterVolume;
        }
    }
    return buffer;
}

// IO Logic
window.exportComponents = () => {
    const data = JSON.stringify(state.components, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ftfilter_components.json';
    a.click();
    URL.revokeObjectURL(url);
};

window.triggerImport = () => {
    const inp = document.getElementById('import-file');
    if (inp) inp.click();
};

window.importComponents = (input) => {
    const file = input.files[0];
    if (!file) return;
    if (file.type.startsWith('audio/')) {
        sound.open(file);
        input.value = '';
        return;
    }

    if (state.components.length > 0) {
        if (!confirm("This will replace all current signal components. Are you sure?")) {
            input.value = '';
            return;
        }
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);
            if (Array.isArray(data)) {
                // Compatible import logic
                state.components = data.map(readWave);
                waves.render();
                saveState();
            } else {
                alert("Invalid file format: format needs to be an array of component objects.");
            }
        } catch (err) {
            alert("Error parsing JSON: " + err.message);
        }
    };
    reader.readAsText(file);
    input.value = '';
};

function getHarmonics(freq, type, nyquist) {
    const harmonics = [];
    let n = 1;

    // Safety
    if (freq <= 0) return [];

    while (freq * n < nyquist) {
        let amp = 0;

        switch (type) {
            case 'sine':
                if (n === 1) amp = 1;
                break;
            case 'square':
                // Square (odd harmonics only): 4/pi * 1/n 
                // However, our getWaveValue 'square' returns +/- 1 amplitude.
                // The fundamental of a +/-1 square wave has amplitude 4/pi approx 1.27.
                // We should normalize so the peak matches or the energy matches?
                // Visual graph Square amplitude (controlled by slider) is peak-to-peak/2.
                // getWaveValue returns +/- 1.
                // So we use standard expansion: 1/n for odd n.
                // Signs: cos(x) - 1/3 cos(3x) + 1/5 cos(5x) ...
                if (n % 2 !== 0) {
                    // Alternating signs: 1, -1, 1, -1 for n=1, 3, 5, 7
                    // n=1 (idx0) -> +, n=3 (idx1) -> -, n=5 (idx2) -> +
                    // ((n-1)/2) % 2 === 0 ? 1 : -1
                    const sign = (((n - 1) / 2) % 2 === 0) ? 1 : -1;
                    amp = (4 / Math.PI) * (1 / n) * sign;
                }
                break;
            case 'triangle':
                // Triangle (odd harmonics): 8/pi^2 * (-1)^k * 1/n^2
                // series: cos(x) + 1/9 cos(3x) + ... ?? 
                // Standard Triangle (0 start, peak at pi/2): 8/pi^2 * (sin(x) - 1/9 sin(3x) + ...)
                // Our getWaveValue 'triangle' is (2/pi)*asin(cos(x)). 
                // This is a triangle wave in phase with Cosine (starts at 1, goes down).
                // Expansion: 8/pi^2 * (cos(x) + 1/9 cos(3x) + 1/25 cos(5x) ...)
                // All positives? Let's verify.
                // cos(0) + 1/9 + 1/25 = sum(1/odd^2) = pi^2/8.
                // So yes, all positive cosine terms for a "Cosine-phase" triangle.
                if (n % 2 !== 0) {
                    amp = (8 / (Math.PI * Math.PI)) * (1 / (n * n));
                }
                break;
            case 'sawtooth':
                // Sawtooth (all harmonics): 2/pi * (sin(x) - 1/2 sin(2x) + 1/3 sin(3x) ...)
                // Our getWaveValue 'sawtooth' is 2*(x - floor(x+0.5)). Ramps up.
                // If we align to Cosine? Sawtooth is usually defined via sine.
                // Let's just use 1/n scaling.
                // If we want to match our visual sawtooth (which centers at 0 and goes -1 to 1 per period),
                // The expansion is -2/pi * sum ( (-1)^k / k * sin(kx) )
                // Audio quality: phase of harmonics affects timbre very little (Helmholtz).
                // So amplitude 2/pi * 1/n is sufficient.
                amp = (2 / Math.PI) * (1 / n);
                break;
        }

        if (amp !== 0) {
            harmonics.push({ n, freq: freq * n, amp });
        }

        n++;
        // Limit to reasonable number to avoid performance hit (e.g. 50? or full spectra?)
        // 50 x 3 comps = 150 oscs. Safe.
        // If low freq (50Hz), nyquist 22k -> 400 harmonics. 400*3 = 1200. Might be slow.
        // Limit to 100 harmonics.
        if (n > 100) break;
    }
    return harmonics;
}


function drawSignalNew(ctx, data, isRecon, pbTime = null) {
    const currentDPR = window.devicePixelRatio || 1;
    const w = ctx.canvas.width / currentDPR;
    const h = ctx.canvas.height / currentDPR;

    // Clear
    ctx.clearRect(0, 0, w, h);

    // Zoom/Pan State
    const tStart = state.zoomStart;
    const tEnd = state.zoomEnd;
    const tRange = tEnd - tStart;

    // Safety
    if (tRange <= 0.0001) return;

    // Scale Y (Fixed or Dynamic)
    const maxPossibleAmp = 5;
    const scaleY = (h / 2 - 20) / maxPossibleAmp;

    // Axis
    const yMax = h / 2 / scaleY;
    if (state.showAxis) drawAxis(ctx, w, h, [tStart, tEnd], [-yMax, yMax], ' s', '');

    // Grid alignment
    ctx.translate(0.5, 0.5);

    // Center Line
    ctx.strokeStyle = C.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (!data || data.length === 0) {
        ctx.translate(-0.5, -0.5);
        return;
    }

    if (!isRecon) waves.drawLit(ctx, t => (t - tStart) / tRange * w, v => h / 2 - v * scaleY, tStart, tEnd, w);

    ctx.beginPath();
    ctx.strokeStyle = isRecon ? C.accent : C.ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';

    // Optimization: Find start index
    // Data is sorted by time usually? Yes, generated sequentially.
    // dt = 5 / 2048 typically. 
    // We can just iterate or binary search. Iteration is fast enough for 2048 points.

    let started = false;
    for (let i = 0; i < data.length; i++) {
        const pt = data[i];
        if (pt.t < tStart - 0.1) continue; // Margin
        if (pt.t > tEnd + 0.1) break;      // Margin

        const x = ((pt.t - tStart) / tRange) * w;
        const y = h / 2 - pt.val * scaleY;

        if (!started) {
            ctx.moveTo(x, y);
            started = true;
        } else {
            ctx.lineTo(x, y);
        }
    }
    ctx.stroke();

    // Playback Line
    if (pbTime !== null && pbTime >= tStart && pbTime <= tEnd) {
        const x = ((pbTime - tStart) / tRange) * w;
        ctx.beginPath();
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
    }

    ctx.translate(-0.5, -0.5);
}

function setupCanvasInteractions(canvas) {
    if (!canvas) return;

    // Mouse
    canvas.addEventListener('mousedown', startDrag);
    window.addEventListener('mousemove', drag);
    window.addEventListener('mouseup', endDrag);

    // Touch
    canvas.addEventListener('touchstart', (e) => startDrag(e.touches[0]));
    window.addEventListener('touchmove', (e) => drag(e.touches[0]));
    window.addEventListener('touchend', endDrag);

    // Wheel (Zoom)
    canvas.addEventListener('wheel', handleWheel, { passive: false });

    function startDrag(e) {
        // Only if target is canvas
        if (e.target !== canvas && e instanceof MouseEvent) return;
        // For touch, e is Touch object which doesn't have target same way?
        // Actually e.target is fine.

        state.isDragging = true;
        const rect = canvas.getBoundingClientRect();
        state.dragStartX = (e.clientX - rect.left);
        state.dragStartTime = state.zoomStart;
        state.dragRange = state.zoomEnd - state.zoomStart;
        state.dragLastX = state.dragStartX;
    }

    function drag(e) {
        if (!state.isDragging) return;
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const w = rect.width;

        const dxPixels = x - state.dragLastX;
        state.dragLastX = x;

        const range = state.zoomEnd - state.zoomStart;
        // pixelToTime = range / w
        const dt = -(dxPixels / w) * range;

        let newStart = state.zoomStart + dt;
        let newEnd = state.zoomEnd + dt;

        // Clamp 0..5
        if (newStart < 0) {
            newStart = 0;
            newEnd = range;
        }
        if (newEnd > 5) {
            newEnd = 5;
            newStart = 5 - range;
        }

        state.zoomStart = newStart;
        state.zoomEnd = newEnd;
    }

    function endDrag() {
        state.isDragging = false;
    }

    function handleWheel(e) {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const w = rect.width;

        const tHover = state.zoomStart + (mouseX / w) * (state.zoomEnd - state.zoomStart);

        const zoomSpeed = 0.1;
        const factor = e.deltaY > 0 ? (1 + zoomSpeed) : (1 - zoomSpeed);

        let newRange = (state.zoomEnd - state.zoomStart) * factor;

        // Clamp Range
        if (newRange < 0.1) newRange = 0.1;
        if (newRange > 5.0) newRange = 5.0;

        // Adjust start/end to keep tHover fixed
        const ratio = (mouseX / w);
        let newStart = tHover - newRange * ratio;
        let newEnd = tHover + newRange * (1 - ratio);

        // Clamp Boundary
        if (newStart < 0) {
            newStart = 0;
            newEnd = newRange;
        }
        if (newEnd > 5) {
            newEnd = 5;
            newStart = 5 - newRange;
        }
        state.zoomStart = newStart;
        state.zoomEnd = newEnd;
        updateDisplaySliders(); // Sync UI
    }
}

// Global Display Slider Logic
window.updateDisplaySegment = (type, value) => {
    value = parseFloat(value);
    const MAX = 5.0;

    if (type === 'start') {
        if (value >= state.zoomEnd) {
            state.zoomEnd = Math.min(value + 0.1, MAX);
            if (state.zoomEnd === MAX) {
                if (value > MAX - 0.1) value = MAX - 0.1;
            }
        }
        state.zoomStart = value;
    } else {
        if (value <= state.zoomStart) {
            state.zoomStart = Math.max(value - 0.1, 0);
            if (state.zoomStart === 0) {
                if (value < 0.1) value = 0.1;
            }
        }
        state.zoomEnd = value;
    }

    // Sync UI visually (fill, label, other slider)
    updateDisplaySliders();
};

function updateDisplaySliders() {
    const startInput = document.getElementById('display-start-input');
    const endInput = document.getElementById('display-end-input');
    const fill = document.getElementById('display-segment-fill');
    const label = document.getElementById('display-segment-label');

    if (startInput && endInput && fill && label) {
        // Update input values if they aren't the focused element (avoid jitter while dragging)
        if (document.activeElement !== startInput) startInput.value = state.zoomStart;
        if (document.activeElement !== endInput) endInput.value = state.zoomEnd;

        const MAX = 5.0;
        const left = (state.zoomStart / MAX) * 100;
        const width = ((state.zoomEnd - state.zoomStart) / MAX) * 100;

        fill.style.left = left + '%';
        fill.style.width = width + '%';

        label.innerText = `${state.zoomStart.toFixed(1)}–${state.zoomEnd.toFixed(1)} s`;
    }
}

const timed = () => state.signalMode === 'real';
const waves = wavesPanel({
    root: elements.componentsContainer,
    get: () => state.components,
    set: all => { state.components = all; },
    make: (freq, amp) => new SignalComponent(freq, amp),
    changed: saveState,
    timed,
    needTimed: () => { state.signalMode = 'real'; updateToggleUI(); }
});

function init() {
    setupCanvasInteractions(elements.canvases.signal);
    setupCanvasInteractions(elements.canvases.recon);

    loadState();
    updateToggleUI();
    waves.render();
    setupListeners();
    updateDisplaySliders(); // Init Sync

    animate();
}

init();

function toggleSidebar() {
    const hidden = document.body.classList.toggle('sidebar-collapsed');
    controlsIcon();
    saveState();
    if (!hidden) waves.render(); // draws the small previews again
}
controlsIcon();
updateFilterUI();
onTheme = waves.render;

// The small previews are drawn once, so draw them again when the panel changes width or reappears
let panelWidth = 0;
new ResizeObserver(([entry]) => {
    const width = Math.round(entry.contentRect.width);
    if (width && width !== panelWidth) waves.render();
    panelWidth = width;
}).observe(elements.componentsContainer);
