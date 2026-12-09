# PsPe Studio 2.0 (Standalone Photoshop-Matched Desktop Editor)

A 100% standalone Electron desktop photo editor with no browser iframe dependency — combining native PSD reading/writing (`ag-psd`), GPU WebGL2 image processing, Three.js 3D modeling, and Adobe Photoshop-matched tools and workspaces.

## Key Features
- **True Standalone Photoshop UI**: Multi-tab document viewport, left vertical tool strip with Photoshop shortcuts, contextual Options Bar, dockable Layers / Brush Settings / History / Actions / Type & Glyphs / 3D LUTs / Assets / Snapshots panels, and saveable custom workspaces.
- **Painting & Brush Dynamics**: Standard Brush, **Mixer Brush** (Wetness, Load, Mix reservoir blending), **History Brush**, **Art History Brush**, **Color Replacement Brush**, **Clone Stamp**, **Dual Brush**, **Texture**, **Wet Edges**, and **Stylus Pose (Tilt/Pressure)**.
- **Selection & Masking**: Object Selection, Magic Wand, Marquee, Lasso, **Select > Color Range**, **Select > Focus Area**, and **Select & Mask (Refine Hair & Edges)**.
- **Camera Raw & Color**: Full WebGL2 **Camera Raw Studio** (Temp, Tint, Exposure, Contrast, Highlights, Shadows, Whites, Blacks, **Texture**, **Clarity**, **Dehaze**, Vibrance, Saturation, Vignette, Grain + **Local Radial/Linear Gradient Masks**), **32-Bit HDR Float**, and **CIE L\*a\*b\*** color mode.
- **AI, Retouching & Sky**: **Content-Aware Fill Workspace** (painted green sampling mask), **Sky Replacement** with foreground relighting, **Neural Filters** (Skin Smoothing, B&W Colorize, Depth Blur), and **Generative Fill** (offline local PatchMatch + optional Stable Diffusion / AI API endpoint).
- **3D Studio & Timeline Animation**: Real **Three.js 3D Studio** (primitives, active-layer texture mapping, PBR materials, render to raster layer) and **Timeline** frame-by-frame 2D animation with **WebM video export**.
- **Desktop Power Tools**: **Actions Recorder**, **Batch Image Processor**, **Export As (`1x`/`2x`/`3x`)**, **Local `.psd` Auto-Save Snapshots**, and **Desktop Plugin Manager** (`.js` pixel filters).

## Download & Run
Download `PsPe.Studio.Setup.2.0.0.exe` (Installer) or `PsPe.Studio.2.0.0.exe` (Portable) from **GitHub Releases**, or run from source:

```bash
npm install
npm run start
```
