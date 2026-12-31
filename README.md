# fourier-tools

Small web apps about signals and the Fourier transform. The first four are from December 2025, merged into one repository with their original commit history preserved:

- [`timefreq/`](timefreq/) — time–frequency signal analysis
- [`fourier3d/`](fourier3d/) — Fourier transform with 3D complex curve
- [`ftfilter/`](ftfilter/) — frequency-domain filter visualization
- [`drawxy/`](drawxy/) — draw a curve to extract `(x, y)` coordinates and Fourier coefficients

The others are new versions of older projects, which are still where they were:

- [`gabor/`](gabor/) — write music, edit its spectrogram, hear the result ([first version](https://github.com/Bradwave/gabor))
- [`freehandfourier/`](freehandfourier/) — draw a closed line, see its Fourier series ([first version](https://github.com/Bradwave/freehandfourier))
- [`trigonopoly/`](trigonopoly/) — trigonometric polynomials as rotating points ([first version](https://github.com/Bradwave/trigonopoly))
- [`complexp/`](complexp/) — the Taylor series of the complex exponential ([first version](https://github.com/Bradwave/complexp))

The look they have in common (colours, fonts, icons, light and dark theme) is in [`shared/`](shared/). Phones, fingers, large plots, full screen and loading are in `view.js` and `view.css`, the same files as in stuff, motus and drawingfourier.

In Time-Frequency, FT Filter and Gabor the signal can also be a sound, five seconds from the microphone or from a file (`shared/mic.js`). It stays in the page.

Live index: [bradwave.github.io/fourier-tools](https://bradwave.github.io/fourier-tools/).
A newer unified version of the signal tools lives in [Signal Lab](https://labs.matephis.com/signal-lab/) (`Bradwave/labs`).
