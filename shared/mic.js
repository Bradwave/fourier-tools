// The microphone: five seconds of sound to look at in place of the waves. They stay in the page, nobody gets them.
// const sound = soundInput({ button, back, label, changed }): sound.on says if there is one, sound.recording if it is
// still arriving; sound.data are the samples, sound.length how many have arrived, sound.rate how many in a second.

const SOUND = { SECONDS: 5, RATE: 8192, HIGHEST: 4000 }; // Hz; above it there is little voice, and little to see

function soundInput({ button, back, label, changed }) {
    const said = label.textContent;
    const sound = {
        on: false, recording: false, length: 0, peak: 0, rate: SOUND.RATE,
        data: new Float32Array(SOUND.SECONDS * SOUND.RATE)
    };
    let stream = null, context = null;

    function show(text) {
        label.textContent = text;
        button.querySelector('use').setAttribute('href', sound.recording ? '#i-stop' : '#i-mic');
        button.title = sound.recording ? 'Stop recording' : 'Record from the microphone';
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-pressed', sound.recording);
        back.hidden = !sound.on;
        if (document.body.classList.toggle('with-sound', sound.on) !== was) tabs();
        was = sound.on;
    }

    // On a phone the boxes are tabs: the one of the waves goes away with them
    let was = false;
    function tabs() {
        const all = [...document.querySelectorAll('.sidebar [role="tab"]')];
        document.querySelectorAll('.sidebar > .box').forEach((box, i) => { if (all[i]) all[i].hidden = sound.on && 'waves' in box.dataset; });
        const chosen = all.find(tab => tab.ariaSelected === 'true');
        if (chosen?.hidden) all.find(tab => !tab.hidden).click();
    }

    function start() {
        sound.data.fill(0);
        Object.assign(sound, { on: true, length: 0, peak: 0 });
    }

    // Samples at any rate become samples at ours, one every `step`, on the line between the two nearest
    let place = 0, last = 0;
    function add(samples, rate) {
        const step = rate / SOUND.RATE;
        for (; place < samples.length && sound.length < sound.data.length; place += step) {
            const i = Math.floor(place), before = i ? samples[i - 1] : last;
            const value = before + (samples[i] - before) * (place - i);
            sound.data[sound.length++] = value;
            sound.peak = Math.max(sound.peak, Math.abs(value));
        }
        place -= samples.length;
        last = samples.at(-1);
    }

    function stop() {
        stream?.getTracks().forEach(track => track.stop());
        context?.close();
        stream = context = null;
        sound.recording = false;
        show(`your sound · ${(sound.length / SOUND.RATE).toFixed(1)} s`);
        changed();
    }

    async function record() {
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
        } catch (error) {
            show(error.name === 'NotFoundError' ? 'no microphone found' : 'the microphone is not allowed');
            return;
        }
        context = new (window.AudioContext || window.webkitAudioContext)();
        await context.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('listen', class extends AudioWorkletProcessor {
            process([[samples]]) { if (samples) this.port.postMessage(samples.slice()); return true; }
        })`], { type: 'text/javascript' })));
        const listen = new AudioWorkletNode(context, 'listen');
        const { sampleRate } = context;
        start();
        place = last = 0;
        sound.recording = true;
        listen.port.onmessage = ({ data }) => {
            if (!sound.recording) return;
            add(data, sampleRate);
            show(`listening · ${(sound.length / SOUND.RATE).toFixed(1)} s`);
            if (sound.length === sound.data.length) stop();
        };
        tooHighAway(context, context.createMediaStreamSource(stream)).connect(listen);
        show('listening');
        changed();
    }

    // What our rate cannot tell would come back as a false low sound
    function tooHighAway(context, source) {
        return [0.54, 1.31].reduce((from, Q) => {
            const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: SOUND.HIGHEST * 0.9, Q: 20 * Math.log10(Q) });
            from.connect(filter);
            return filter;
        }, source);
    }

    // The first seconds of a sound file
    sound.open = async file => {
        if (sound.recording) stop();
        try {
            const read = new OfflineAudioContext(1, 1, 44100);
            const whole = await read.decodeAudioData(await file.arrayBuffer());
            const slow = new OfflineAudioContext(1, SOUND.SECONDS * 44100, 44100);
            const source = new AudioBufferSourceNode(slow, { buffer: whole });
            tooHighAway(slow, source).connect(slow.destination);
            source.start();
            const samples = (await slow.startRendering()).getChannelData(0);
            start();
            place = last = 0;
            add(samples.subarray(0, Math.ceil(Math.min(SOUND.SECONDS, whole.duration) * 44100)), 44100);
            stop();
        } catch (error) {
            show('this file is not a sound');
        }
    };

    button.onclick = () => sound.recording ? stop() : record();
    back.onclick = () => {
        if (sound.recording) stop();
        sound.on = false;
        show(said);
        changed();
    };
    return sound;
}

// To hear it again: as loud as it can be, times the volume
function soundBuffer(context, samples, volume) {
    const peak = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0) || 1;
    const buffer = context.createBuffer(1, samples.length, SOUND.RATE);
    buffer.copyToChannel(samples.map(value => value / peak * volume * 0.9), 0);
    return buffer;
}

// Thousands of samples in a few hundred pixels: for each one, from the lowest to the highest
function drawSound(ctx, samples, [from, to], w, h, colour) {
    let peak = 0.02;
    for (const value of samples) peak = Math.max(peak, Math.abs(value));
    const scale = h * 0.45 / peak, each = (to - from) * SOUND.RATE / w;
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
        const first = Math.floor(from * SOUND.RATE + x * each), end = Math.max(first + 2, first + each + 1);
        if (first >= samples.length) break;
        let low = Infinity, high = -Infinity;
        for (let i = first; i < end && i < samples.length; i++) {
            low = Math.min(low, samples[i]);
            high = Math.max(high, samples[i]);
        }
        ctx.lineTo(x, h / 2 - high * scale);
        ctx.lineTo(x, h / 2 - low * scale);
    }
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1;
    ctx.stroke();
    return value => h / 2 - value * scale;
}

// The Fourier transform of many samples, in place. Back again: swap the two parts, before and after, and divide by how many
function transform(re, im) {
    const N = re.length;
    for (let i = 1, j = 0; i < N; i++) {
        let bit = N >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) {
            [re[i], re[j]] = [re[j], re[i]];
            [im[i], im[j]] = [im[j], im[i]];
        }
    }
    for (let size = 2; size <= N; size *= 2) {
        const half = size / 2;
        for (let k = 0; k < half; k++) {
            const c = Math.cos(2 * Math.PI * k / size), s = -Math.sin(2 * Math.PI * k / size);
            for (let i = k; i < N; i += size) {
                const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c;
                re[j] = re[i] - x; im[j] = im[i] - y;
                re[i] += x; im[i] += y;
            }
        }
    }
}
