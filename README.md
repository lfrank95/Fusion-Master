<img src="Icon.png" alt="FusionMaster Icon" width="120">
# FusionMaster

**FusionMaster** is a web-based control center for Hypex FusionAmps, running directly in your browser on **Windows, macOS, and Linux**—no installation required.

## Key Features
* **System View (Stereo up to 7.1):** Connect several amps and run them as one system. Speakers of the same model share one tuning automatically; per speaker you only set role, trim, delay (ms, m or ft), polarity and master EQ. Presets switch on every amp at once, one system volume keeps the trims, and every speaker shows its output level, colour-coded per channel like an AV receiver.
* **Crossover Editor in Four Views:** Frequency (one filter list with IIR/FIR per row), Crossover (transitions from low to high, coupled automatically when both ends match), Time (delays, polarity, phase EQ per output) and FIR (windowing per output, pre-ringing per frequency, window and tap plots), plus the limiter.
* **IIR/FIR Hybrid Workflow:** Purpose-built for the strengths of the FusionAmp platform—using IIR filters for steep crossover slopes while dedicating the 1,500 FIR taps (at 93.75 kHz) specifically to phase linearization.
* **FIR Design & Pre-Ringing Analysis:** Integrated visual analysis tools, including graphs that indicate the risk of audible pre-ringing; filters the FIR can't follow are flagged right next to their frequency.
* **FIR Split per Preset:** IIR only, 3 × 1500 taps per way (linear-phase crossovers, phase EQ per driver) or 1 × 4500 taps at the input. The 4500-tap input FIR can be computed: it undoes the phase of the IIR crossover so the sum becomes linear-phase, and takes master-EQ bands set to FIR. Also a step in the setup assistant.
* **VituixCAD Import:** A small wizard reads a VituixCAD project (`.vxp`), follows each branch from the generator to its driver and writes it into a preset: crossovers, EQs, shelves and Linkwitz transforms (linear-phase blocks go into the FIR), plus gain, delay and polarity. It then shows how closely the amp's result matches VituixCAD. Best set VituixCAD's DSP to "Hypex FA".
* **On-Amp Metadata Storage:** Stores preset names, speaker models and groups, each speaker's trim, delay and polarity, the driver per output, and FIR recipes directly in unused Flash padding on the amplifier (2 KB behind the FIR taps of each way in 3×1500 mode, 2 KB at the end of the FIR area otherwise)—so your project metadata travels with the hardware. Plug in an FA253 without any project loaded and Fusion Master rebuilds the editor from the amp: filters, FIR recipes (window type, linear-phase filters, phase EQ), way names, model and group.

## Requirements
* **Browser:** A Chromium-based browser (Chrome, Edge, Brave, Opera) with **WebHID** support. Firefox and Safari are currently not supported.
* **Linux users:** You may need to add a `udev` rule to grant your browser read/write access to the FusionAmp USB HID device.

## Getting Started
Open `index.html` in Chrome or Edge – that's the whole app in one file. Close Hypex Filter Designer before connecting, since both can't talk to the amp at the same time. The UI is in English by default; switch to German with the EN/DE selector at the top right.

## Project Layout
* `index.html` – the built app (generated, don't edit by hand)
* `src/` – sources: `shell.html` (page and CSS), `app.js` (editor), `amp.js` (USB protocol, upload), `ws.js` (speaker models, linking), `infir.js` (FIR split, 4500-tap input FIR), `sys.js` (system view), `ui.js` (app shell), `xo.js` (crossover views), `firtab.js` (FIR view, phase EQ, preset names), `dd.js` (dropdowns, tooltips), `setup.js` (set-up assistant), `lim.js` (limiter), `sync.js` (sync), `fird.js` (FIR decomposition, phase EQ), `drv.js` (drivers & directivity), `dsp.js` (HFD-compatible biquads), `vx.js` (VituixCAD import), `i18n.js` (German translations)
* `build.py` – run `python3 build.py` to rebuild `index.html` from `src/`

UI text is written in English in the code and wrapped in `_t()`; the German versions live in `src/i18n.js`.

## Development Status & Help Wanted
This project is currently in active development. Since I only have my own **FA253** modules available for testing, I would greatly appreciate feedback from tests with other FusionAmp models—and ideally **USB packet captures via Wireshark** to help improve compatibility across the entire lineup.

## License
Fusion Master is free software under the [GNU General Public License v3.0](LICENSE): you may use, change and share it, and modified versions you distribute must stay under the GPL with their source code available.

## Disclaimer
This project is an independent open-source effort and is **not affiliated with or endorsed by Hypex Electronics**. Use at your own risk—always verify and test new filter configurations at low volume to avoid damaging your drivers.
