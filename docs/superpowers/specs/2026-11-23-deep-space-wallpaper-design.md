# Deep Space — icon-aware live wallpaper (design)

Date: 2026-11-23 · Status: draft for approval

## Intent

A live Windows desktop wallpaper whose scene is shaped by where the desktop icons sit. The first theme is **Deep Space**: groups of icons become planets, lone icons become moons, a star settles in the emptiest part of the screen, and comets and small ships curve around the planets' gravity. Moving an icon reshapes the scene smoothly in real time.

It is a personal project. The user wants wallpapers that look **unique and cool**, and plans 2–3 themes. Deep Space comes first; the architecture must make adding a theme a matter of adding one folder.

Inspiration: [Deskland](https://github.com/BLEZZ0102/Deskland) (GPL-3.0), which proves the technique with a beach theme. We reuse its *ideas*, not its code, so this project is not bound to GPL-3.0 and carries its own name.

## Goals

- Wallpaper renders behind the desktop icons on the user's machine (Windows 11, build 26300, 24H2+ desktop structure; primary monitor 1536×864 logical, likely 1920×1080 physical at 125%).
- Reads real icon positions and updates the scene within ~0.5 s of an icon being moved, added or removed, with smooth (~0.8 s) animated transitions — never a hard cut.
- Deep Space looks polished: readable icons, rich but not busy, recognisably different from Deskland's beach/meadow.
- Light on resources: target 30 fps on integrated graphics; pauses automatically when a window is maximised or full-screen.
- Clean exit restores the normal Windows wallpaper.
- Themes are self-contained folders; the host doesn't know anything theme-specific.
- Themes can be developed in a normal browser with fake, draggable icons.

## Non-goals (v1)

- Multi-monitor (primary monitor only).
- Settings UI, installer, auto-update, sharing/export, translations.
- Themes 2 and 3 (architecture supports them; they're built later).
- Reacting to the mouse, audio or time of day.

## Anti-goals (failure even if it "works")

- Icon labels become hard to read over the scene.
- Noticeable CPU/GPU load or fan noise while the user is working.
- The wallpaper steals focus, appears above icons, or leaves a black/blank desktop after exit or an Explorer restart.
- A look-alike of Deskland's beach.

## Constraints

- No extra installs: build with the .NET Framework C# compiler shipped with Windows (`%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`, present) and the WebView2 runtime (present, v157). The build script downloads the WebView2 SDK DLLs from NuGet on first build. Node v22 is present for the browser dev server.
- Rendering in WebGL2 inside WebView2.
- The process is per-monitor DPI-aware; icon rects arrive in physical pixels and the page converts using `devicePixelRatio`.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Own small C# host + WebView2, themes as HTML/WebGL2 folders | We write the desktop-attach code ourselves (~400 lines, pattern known from Deskland); in return we own all code and keep only what we need. |
| B | Fork Deskland, add a theme | Fastest start; project becomes GPL-3.0 and carries their settings/i18n/share/installer baggage. |
| C | Lively Wallpaper + separate icon-reader helper | Lively handles layering but can't see icons; two moving parts and a dependency on Lively. |

User picked **A with Deep Space first**.

## Architecture

```
cool_Wallpaper/
  host/                C# host (WinForms + WebView2), build.ps1, app.manifest
  themes/
    deep-space/        index.html + js modules + assets, theme.json
  dev/                 browser dev harness: fake desktop with draggable icons, loads a theme in an iframe
  docs/
```

### Host (C#)

1. **Single instance** (named mutex). Running the exe again while it's running is a no-op (or toggles pause — builder's call).
2. **Attach under icons.** On 24H2+ (Progman has a `SHELLDLL_DefView` child): make our window a `WS_EX_LAYERED` (alpha 255) child of `Progman`, z-ordered directly below `SHELLDLL_DefView`; push any Progman `WorkerW` to the bottom. Requires `app.manifest` declaring Win8+ support and per-monitor DPI awareness. Older layout fallback: send `0x052C` to Progman once, then parent into the `WorkerW` after the one containing `SHELLDLL_DefView`. Hook `EVENT_OBJECT_CREATE..REORDER` on Explorer's process to re-assert z-order when Explorer reshuffles (wallpaper slideshow etc.).
3. **Explorer restart.** If Progman/list view handles become invalid, re-attach (poll-detected).
4. **Icon reading** every 400 ms: find `SysListView32` under `SHELLDLL_DefView`; `OpenProcess` on Explorer, `VirtualAllocEx` a 16-byte buffer, `LVM_GETITEMCOUNT`, then per item `LVM_GETITEMRECT` (LVIR_BOUNDS) + `ReadProcessMemory`; convert to primary-screen coordinates. If the list view is hidden ("Show desktop icons" off), send an empty list.
5. **Messages to the page** (JSON via `PostWebMessageAsString`), sent only on change:
   - `{"t":"icons","r":[[l,t,r,b],...]}` — physical px relative to primary screen
   - `{"t":"pause","v":true|false}`
   The page sends `{"t":"ready"}` on load; the host replies with the current icons and pause state.
6. **Auto-pause** every 1 s: pause when the foreground window (visible, not cloaked, not the shell's own windows) is maximised or covers the primary screen.
7. **Tray icon** menu: Pause/Resume · Theme ▸ (list of `themes/*/theme.json`) · Reload · Start with Windows (HKCU Run key) · Exit.
8. **Exit**: unparent/hide our window and `RedrawWindow` the parent so Explorer repaints the normal wallpaper. Wallpaper settings are never modified.
9. **Settings** persisted in `%LOCALAPPDATA%\<AppName>\settings.json` (selected theme, autostart). Log to `host.log` in the same folder.
10. Themes are served from disk through WebView2 virtual host mapping (e.g. `https://app.local/themes/deep-space/index.html`).

### Theme contract (any theme)

- A folder with `theme.json` (`{ "id", "name", "page": "index.html" }`) and its page.
- The page listens to `window.chrome.webview` messages *or* `window.postMessage` from a parent (dev harness) — same JSON either way.
- Without any host it falls back to a built-in sample icon layout so it can be opened standalone.
- Renders at physical resolution; stops its `requestAnimationFrame` loop while paused.

### Dev harness

`node dev/serve.mjs` → `http://localhost:<port>/` shows a fake desktop (dark background, grid of draggable fake icons with labels, buttons for "default Windows column", "scattered", "empty", "add/remove icon") with the theme in an iframe beneath. It emits the same `icons` messages as the host. A small FPS / frame-time readout is shown in dev only.

## Deep Space theme

### From icons to scene

1. **Cluster** icon rects by proximity (single-linkage: two icons join if their rect gap is under ~0.6 × the icon cell size).
2. **Classify** each cluster:
   - **Planet**: 3+ icons. Disc = smallest circle enclosing the cluster's icons, plus a margin.
   - **Moon**: 1–2 icons. Small rocky disc under the icon(s).
   - **Horizon planet**: a planet cluster touching a screen edge whose enclosing circle would be very large (e.g. the default left-hand icon column). Its centre is pushed off-screen beyond that edge so only a huge curved limb shows, like a gas giant's horizon. Every icon stays inside the visible disc.
3. **Stable identity**: when icons change, match new clusters to previous ones (largest overlap). A matched body keeps its seed, so its type, colours and rings persist when you nudge an icon. Unmatched new clusters get a fresh seed. The body list (centre, radius, seed, kind) is **persisted** and rematched on startup, so a restart or Explorer restart reproduces the same planets. Persistence: the page saves it to `localStorage` (WebView2 keeps it in the app's user-data folder, so it survives restarts). If nothing matches, the seed falls back to a hash of the quantised cluster centre.
3b. **Distant worlds** (user decision): 2–3 icon-free planets placed in the open space, away from icons and the sun. Placement is a greedy search for large empty circles (biggest first), so they move when the icons move. They are drawn smaller and slightly hazier (atmospheric perspective) than icon-bearing bodies, and they lens the background like the other bodies. Their seeds persist the same way. This keeps the scene rich when the whole desktop is one block.
4. **The star**: a sun is placed at the point farthest from all icons and screen edges (coarse grid search), within a margin. It is the light source for every body, so shading direction changes as the sun relocates. It glides there over ~1.5 s.
5. **Transitions**: bodies animate centre/radius with easing (~0.8 s). New bodies "accrete" (dust spiral condensing into the disc), removed bodies dissolve into dust. Scene recomputation happens only when icons change.

### Visual layers (back to front)

1. **Deep background**: very dark blue-violet gradient plus a seeded fbm **nebula** (2–3 colour hues, low saturation), rendered once to a texture at load / on resize.
2. **Starfield**: three parallax depth layers of points baked into textures; per-frame only a twinkle term in the shader.
3. **Gravitational lensing**: the shader bends background/starfield UVs toward each body (deflection ∝ mass / distance, clamped), producing visible star warping and an Einstein-ring hint near large planets. Up to 24 bodies passed as uniforms. More than 24 → the largest 24 lens, the rest don't.
4. **Bodies**, drawn as analytic spheres in the shader (no meshes):
   - Seeded type: **gas giant** (flowing latitude bands), **rocky/cratered**, **ice** (pale, cracked), **lava** (dark crust, glowing fissures). Large planets may get **rings** (tilted ellipse, shadowed by the planet).
   - Lit by the sun: terminator, rim atmosphere glow in the body's hue, slow surface rotation.
   - **Icon readability**: under icon rects the surface is darkened and desaturated by a soft mask so white labels with shadow stay readable. Maximum surface brightness is capped.
5. **Sun**: bright core, soft corona, slow subtle flares; lens-flare kept minimal.
6. **Moving objects** (2D canvas or instanced sprites, not full-screen shader work):
   - **Comets** (2–4): ballistic paths bent by body gravity, glowing tails pointing away from the sun. They respawn off-screen and never pass over icon rects (steer away).
   - **Ships** (2–3 tiny craft): fly between planets on curved routes, avoid icon rects, blink a navigation light.
   - **Dust motes / orbiting debris** near large planets.
   - Rare **shooting star** across empty space.

### Look & feel targets

- Calm: no fast motion near icons. Motion lives in the empty areas.
- Palette deep and cool; planets supply the colour. The sun is warm.
- Same icon layout + same seeds → same picture (deterministic, so screenshots are reproducible).

### Performance

- Static layers (nebula, star layers) are cached textures, redrawn only on resize.
- Field/cluster computation runs on icon change only (cheap: icons ≤ a few hundred).
- One full-screen pass + a small sprite pass per frame; cap at 30 fps; stop the loop entirely when paused.
- Budget: under ~5 % CPU and modest GPU on integrated graphics at 1080p (to be measured in dev harness and host).

## Verified on the user's machine (2026-11-23 probe)

- `Progman` contains `SHELLDLL_DefView` → `SysListView32` (24H2+ "raised desktop" layout). No `WorkerW` existed yet; the host must request it with `0x052C` before attaching.
- Cross-process icon read (`LVM_GETITEMCOUNT` / `LVM_GETITEMRECT` + `ReadProcessMemory`) works: 57 icons read.
- Physical screen 1920×1080 (125 % scaling). The icons form one dense block, 6 columns × 10 rows, x 0–570, y 5–1037: one large cluster touching the left, top and bottom edges. This is the primary real-world test layout.

## Decided by the user

- Approach A (own host + WebView2 themes).
- Deep Space is the first theme; 2–3 themes eventually. The next theme is designed after Deep Space works.
- A dense edge block stays **one horizon planet**. The empty space gets **2–3 reactive distant worlds** (not tied to icons) plus the sun, comets and ships.

## Calls made by Claude (open to correction)

- Working app name **"Iconscape"** (needed for the tray, settings folder and exe; Deskland's name can't be reused).
- Icon clusters → planets, lone icons → moons, edge-hugging large clusters → off-screen horizon planet; sun in the emptiest space.
- v1 scope excludes settings UI, multi-monitor and installer.
- Gravity lensing + comets/ships as the "unique" signature.

## Left to the builder

- Exact clustering threshold, margins, easing curves, colour values, counts of comets/ships.
- Whether running the exe a second time toggles pause or does nothing.
- Dev harness port and visual styling.
- JS module structure inside the theme folder.
- Testing approach for the pure logic (clustering, identity matching, sun placement) — these should have unit tests runnable with Node.
