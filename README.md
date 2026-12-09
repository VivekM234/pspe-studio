# PsPe Studio

A Photoshop-matched desktop photo editor powered by Photopea's Live Messaging API (`postMessage` + ExtendScript `.jsx` + binary `ArrayBuffer` I/O), wrapped in an Electron shell with native desktop workflows and WebGL2-accelerated companion modules.

## Features
- **Photoshop-Matched UI & Home Screen**: Frameless dark-gray workspace (`#1e1e1e` / `#2c2c2c`), native-style menus, Recent Files, and New Document presets.
- **Native Desktop File I/O**: Open & save `.psd`, `.png`, `.jpg`, `.webp`, `.svg`, and `.raw` directly on your local filesystem.
- **WebGL2 Camera Raw Studio**: Real-time GPU sliders for Temp, Tint, Exposure, Contrast, Highlights, Shadows, Whites, Blacks, Clarity, Dehaze, Vibrance, Saturation, Vignette, and Grain with Before/After preview.
- **3D LUT Studio**: Load `.cube` LUT files or built-in film looks with intensity control.
- **Export As (`1x` / `2x` / `3x`)**: Multi-scale PNG/JPG/WebP export to any local folder.
- **Batch Image Processor**: Folder-level format conversion, resizing, and custom `.jsx` action execution.
- **Local Asset Library & PSD Snapshots**: Store `.abr` brushes, `.pat` patterns, `.grd` gradients, fonts, and versioned `.psd` auto-save snapshots.

## Download & Run
Download the latest installer or standalone portable executable from **GitHub Releases**, or run from source:

```bash
npm install
npm run start
```
