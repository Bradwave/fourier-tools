// The Gabor transform and its inverse. A frame is the transform of the signal under a Gaussian window, and there is
// one every `hop` samples. All in Float32Arrays: the bins of the first frame, then those of the second...

// Only as long as the window needs: 3 times its width on each side
const sizeFor = width => 2 ** Math.ceil(Math.log2(Math.max(256, 6 * width)));
const bell = (size, width) => Float32Array.from({ length: size }, (_, i) => Math.exp(-0.5 * ((i - size / 2) / width) ** 2));

// width and hop are in samples. size can be longer than needed, to have the same bins as another window
function gabor(samples, width, hop, size = sizeFor(width)) {
    const bins = size / 2 + 1, frames = Math.ceil(samples.length / hop) + 1, window = bell(size, width);
    const result = { width, hop, size, bins, frames, re: new Float32Array(frames * bins), im: new Float32Array(frames * bins) };
    const re = new Float64Array(size), im = new Float64Array(size);
    const fill = (into, frame) => {
        const from = frame * hop - size / 2;
        for (let i = 0; i < size; i++) into[i] = (samples[from + i] || 0) * window[i];
    };
    // Real signals: two frames at a time, one in each part
    for (let frame = 0; frame < frames; frame += 2) {
        fill(re, frame);
        fill(im, frame + 1);
        transform(re, im);
        const a = frame * bins, b = a + bins, both = frame + 1 < frames;
        for (let k = 0; k < bins; k++) {
            const m = (size - k) % size;
            result.re[a + k] = (re[k] + re[m]) / 2;
            result.im[a + k] = (im[k] - im[m]) / 2;
            if (!both) continue;
            result.re[b + k] = (im[k] + im[m]) / 2;
            result.im[b + k] = (re[m] - re[k]) / 2;
        }
    }
    return result;
}

function magnitudes({ re, im }) {
    const all = new Float32Array(re.length);
    for (let i = 0; i < all.length; i++) all[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
    return all;
}

// The signal again, from the bins where mask is 1
function rebuild({ width, hop, size, bins, frames, re, im }, mask, length) {
    const samples = new Float32Array(length), weight = new Float32Array(length), window = bell(size, width);
    const x = new Float64Array(size), y = new Float64Array(size);
    for (let frame = 0; frame < frames; frame += 2) {
        const a = frame * bins, b = a + bins, both = frame + 1 < frames;
        for (let k = 0; k < bins; k++) {
            const m = (size - k) % size;
            const ar = mask[a + k] ? re[a + k] : 0, ai = mask[a + k] ? im[a + k] : 0;
            const br = both && mask[b + k] ? re[b + k] : 0, bi = both && mask[b + k] ? im[b + k] : 0;
            // The two parts are swapped: this makes the transform go back
            y[m] = ar + bi; x[m] = br - ai;
            y[k] = ar - bi; x[k] = br + ai;
        }
        transform(x, y);
        for (let i = 0; i < size; i++) {
            const n = frame * hop - size / 2 + i, next = n + hop;
            if (n >= 0 && n < length) {
                samples[n] += y[i] / size * window[i];
                weight[n] += window[i] * window[i];
            }
            if (both && next >= 0 && next < length) {
                samples[next] += x[i] / size * window[i];
                weight[next] += window[i] * window[i];
            }
        }
    }
    for (let n = 0; n < length; n++) samples[n] /= weight[n] || 1;
    return samples;
}
