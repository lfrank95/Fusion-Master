<img src="Icon.png" alt="FusionMaster Icon" width="120">
# FusionMaster

**FusionMaster** is a web-based control center for Hypex FusionAmps, running directly in your browser on **Windows, macOS, and Linux**—no installation required.

## Key Features
* **Multi-Amp Management & Stereo-Linking (Global vs. Local):** Connect and manage multiple amplifiers simultaneously. Centrally edit crossovers and shared filters across a stereo pair instead of duplicating work, while keeping individual adjustments (such as room EQ or channel delays) local to each amp.
* **IIR/FIR Hybrid Workflow:** Purpose-built for the strengths of the FusionAmp platform—using IIR filters for steep crossover slopes while dedicating the 1,500 FIR taps (at 93.75 kHz) specifically to phase linearization.
* **FIR Design & Pre-Ringing Analysis:** Integrated visual analysis tools, including graphs that indicate the risk of audible pre-ringing.
* **On-Amp Metadata Storage:** Stores preset names, group configurations, and FIR recipes directly in the unused 2 KB Flash padding area on the amplifier—so your project metadata travels with the hardware.

## Requirements
* **Browser:** A Chromium-based browser (Chrome, Edge, Brave, Opera) with **WebHID** support. Firefox and Safari are currently not supported.
* **Linux users:** You may need to add a `udev` rule to grant your browser read/write access to the FusionAmp USB HID device.

## Development Status & Help Wanted
This project is currently in active development. Since I only have my own **FA253** modules available for testing, I would greatly appreciate feedback from tests with other FusionAmp models—and ideally **USB packet captures via Wireshark** to help improve compatibility across the entire lineup.

## Disclaimer
This project is an independent open-source effort and is **not affiliated with or endorsed by Hypex Electronics**. Use at your own risk—always verify and test new filter configurations at low volume to avoid damaging your drivers.
