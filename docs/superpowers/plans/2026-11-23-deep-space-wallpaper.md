# Iconscape — Deep Space Wallpaper Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Windows live wallpaper ("Iconscape") rendered behind the desktop icons, whose first theme (Deep Space) turns icon clusters into planets, places a sun and distant worlds in the empty space, and animates lensing, comets and ships.

**Architecture:** A small C# WinForms host embeds WebView2 as a layered child of `Progman` below `SHELLDLL_DefView`. It polls icon rects from Explorer's `SysListView32` and posts them as JSON to a theme page. The theme is plain ES modules: pure scene logic (clustering, layout, identity), tested with `node --test`, plus a WebGL2 renderer and a 2D sprite layer. A Node dev harness shows any theme with fake draggable icons.

**Tech Stack:** C# 5 / .NET Framework 4.x (`csc.exe` shipped with Windows), WebView2 SDK 1.0.4191.47 (NuGet, downloaded by build script), WebGL2, vanilla ES modules, Node 22 (`node:test`, static dev server). No npm dependencies.

**Spec:** `docs/superpowers/specs/2026-11-23-deep-space-wallpaper-design.md`

## Global Constraints

- App name **Iconscape**. Data folder `%LOCALAPPDATA%\Iconscape\` (`settings.json`, `host.log`, `WebView2\`).
- Windows 11 24H2+ primary target (user: build 26300, 1920×1080 physical, 125 % → 1536×864 CSS px). Primary monitor only.
- Build with `%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`; no .NET SDK, no npm packages.
- Icon poll every **400 ms**, post only on change. Foreground/pause poll every **1 s**.
- Frame cap **30 fps**; render loop fully stopped while paused.
- Body tween **800 ms** ease-in-out-cubic; sun glide **1500 ms**.
- At most **24** bodies are passed to the lensing shader (largest first).
- Cluster join gap = **0.6 × median icon cell size** (cell = max(w,h) of each icon rect).
- Planet ≥ **3** icons; moon = 1–2 icons. **2–3** distant worlds, **2–4** comets, **2–3** ships.
- Icon readability: surface under icons multiplied by **0.45** brightness and desaturated, through a blurred mask.
- Never modify the user's wallpaper setting; exit = unparent + `RedrawWindow` parent.
- Message protocol (JSON strings): host→page `{"t":"icons","r":[[l,t,r,b],...]}` (physical px, primary-screen relative), `{"t":"pause","v":bool}`; page→host `{"t":"ready"}`.
- Theme folder contract: `themes/<id>/theme.json` = `{ "id", "name", "page" }`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **No icons** (empty desktop or "Show desktop icons" off → `r: []`): expect sun + distant worlds + stars, no errors. Test in Task 3.
2. **Icons partly off-screen or overlapping** (negative coords, rects past the view edge): layout clamps, no NaN radii. Test in Task 3.
3. **Hundreds of icons** (300 rects): `buildLayout` under 50 ms, and lensing receives ≤ 24 bodies. Tests in Tasks 3 and 5.
4. **Corrupt or missing saved state** in `localStorage`: falls back to hashed seeds silently. Test in Task 4.
5. **Explorer restart / resolution or DPI change while running**: host re-attaches within ~1 s and the page re-lays out on resize. Verified in Task 8 and the Task 5 resize handler.

---

## File Structure

```
.gitignore                         host/bin, host/lib
package.json                       {"type":"module","scripts":{"test":"node --test tests/","dev":"node dev/serve.mjs"}}
themes/shared/host-link.js         message contract: connectHost, parseIconsMessage, sampleIcons
themes/deep-space/theme.json
themes/deep-space/index.html       two stacked canvases (#gl, #sprites), loads main.js
themes/deep-space/main.js          wiring: host-link → layout → tween → renderers; frame loop, pause, resize
themes/deep-space/scene/geometry.js   enclosingCircle, rectCorners, distToRect
themes/deep-space/scene/cluster.js    clusterIcons
themes/deep-space/scene/layout.js     buildLayout (classify, horizon, sun, distant worlds)
themes/deep-space/scene/identity.js   assignSeeds, seedFromCentre
themes/deep-space/scene/persist.js    loadBodies, saveBodies
themes/deep-space/scene/tween.js      tweenLayout, easeInOutCubic
themes/deep-space/render/gl.js        WebGL2 helpers (compile, fullscreen triangle, texture upload)
themes/deep-space/render/background.js  bakeBackground (nebula + 3 star layers → textures)
themes/deep-space/render/space.frag.js   fragment shader source string
themes/deep-space/render/space-renderer.js  createSpaceRenderer
themes/deep-space/render/sprites.js   createSprites, steer
dev/serve.mjs, dev/index.html, dev/harness.js
tests/*.test.mjs, tests/fixtures/user-desktop.json
host/Program.cs  host/Native.cs  host/DesktopAttach.cs  host/IconReader.cs
host/WallpaperForm.cs  host/TrayApp.cs  host/Settings.cs  host/app.manifest  host/build.ps1
```

Shared types (JS, documented in JSDoc in `scene/geometry.js`):
- `Rect = {x, y, w, h}` (CSS px)
- `Body = {id: string, kind: 'planet'|'moon'|'horizon'|'distant', x, y, r, seed: number, icons: Rect[]}`
- `Layout = {bodies: Body[], sun: {x, y, r}, view: {w, h}}`

---

### Task 1: Repo scaffold, host-link contract, dev harness

**Files:**
- Create: `.gitignore`, `package.json`, `themes/shared/host-link.js`, `dev/serve.mjs`, `dev/index.html`, `dev/harness.js`, `themes/deep-space/theme.json`, `themes/deep-space/index.html` (placeholder that fills the screen with a dark colour and draws the received rects as outlines)
- Test: `tests/host-link.test.mjs`

**Interfaces:**
- Produces: `parseIconsMessage(msg: object, dpr: number) -> Rect[]` · `sampleIcons(view: {w,h}) -> Rect[]` (6 cols × 10 rows starting at (0,4), pitch 76×84, size 75×54: the user's layout in CSS px) · `connectHost({onIcons(rects: Rect[]), onPause(paused: boolean)}) -> void`. This sends `{"t":"ready"}` via `chrome.webview.postMessage` or `parent.postMessage`. It accepts string or object messages. If it has neither host nor parent, it calls `onIcons(sampleIcons(...))` after 300 ms.
- Dev harness posts `{t:'icons', r}` to the iframe in **physical** px (CSS × `devicePixelRatio`), the same as the host.

- [ ] **Step 1:** `git init`. Write `.gitignore` (`host/bin/`, `host/lib/`, `node_modules/`) and `package.json`.
- [ ] **Step 2: failing test** `tests/host-link.test.mjs`:
  - `parseIconsMessage({t:'icons', r:[[0,5,94,72]]}, 1.25)` deep-equals `[{x:0, y:4, w:75.2, h:53.6}]`
  - `parseIconsMessage({t:'icons', r:[]}, 1)` → `[]`
  - `parseIconsMessage({t:'pause', v:true}, 1)` → `null`
  - `sampleIcons({w:1536, h:864}).length === 60`, and every rect is inside the view
- [ ] **Step 3:** `npm test` → FAIL (module not found).
- [ ] **Step 4:** Implement `themes/shared/host-link.js`. In node, guard `window` access so the pure functions import cleanly.
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6:** Write `dev/serve.mjs`: a static server for the repo root on port **5190** with correct MIME types for `.js/.mjs/.json/.html/.png`. Write `dev/index.html` + `harness.js`:
  - a full-viewport iframe `?theme=deep-space` loading `/themes/<id>/index.html`
  - absolutely positioned fake icons above it (75×54 tiles with a label, draggable; drop snaps to a 76×84 grid)
  - toolbar buttons: **User layout** (sampleIcons), **Scattered** (8 random clusters), **Empty**, **+ icon**, **− icon**, **Pause**
  - re-post icons on every change and on iframe `ready`.
- [ ] **Step 7: verify** `npm run dev` → open `http://localhost:5190/dev/`. The placeholder theme shows outlines matching the fake icons, and dragging an icon moves its outline.
- [ ] **Step 8:** Commit `feat: scaffold, theme message contract, dev harness`.

### Task 2: Geometry + clustering

**Files:** Create `themes/deep-space/scene/geometry.js`, `scene/cluster.js`, `tests/fixtures/user-desktop.json` (the 57 probed physical rects from the spec probe, as `[[l,t,r,b],...]`). Test: `tests/cluster.test.mjs`.

**Interfaces:**
- Produces: `rectCorners(r: Rect) -> {x,y}[4]` · `enclosingCircle(points: {x,y}[]) -> {x,y,r}` (Welzl, expected O(n)) · `distToRect(px, py, r: Rect) -> number` (0 inside) · `clusterIcons(rects: Rect[]) -> Rect[][]` (single-linkage with union-find; two rects join when their axis-aligned gap ≤ 0.6 × median cell).

- [ ] **Step 1: failing tests:**
  - `enclosingCircle` of the corners of `{x:0,y:0,w:100,h:100}` → centre (50,50), r ≈ 70.71 (±0.01)
  - `enclosingCircle([{x:0,y:0}])` → r = 0
  - two 75×54 rects 10 px apart → 1 cluster. 200 px apart → 2 clusters.
  - fixture ÷ 1.25 → `clusterIcons` returns exactly **1** cluster of 57
  - `clusterIcons([])` → `[]`
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS.
- [ ] **Step 5:** Commit `feat(deep-space): geometry and icon clustering`.

### Task 3: Layout — classify, horizon, sun, distant worlds

**Files:** Create `scene/layout.js`. Test: `tests/layout.test.mjs`.

**Interfaces:**
- Consumes: Task 2 functions.
- Produces: `buildLayout(rects: Rect[], view: {w,h}) -> Layout`. Bodies get `seed: 0` and `id: ''` here; Task 4 fills them in. Order: horizon/planets/moons by r descending, then distant.

Rules (values pinned):
- Clamp each rect to the view first; drop rects with zero area after clamping.
- **Moon** (1–2 icons): enclosing circle of the corners, r += 16.
- **Planet** (≥3): enclosing circle, r += 28.
- **Horizon**: a planet cluster whose bounding box is within 8 px of an edge **and** whose enclosing diameter > 0.45 × min(w,h). Algorithm:
  ```
  edge = the touched edge whose span along the cluster is longest (left/right use height, top/bottom use width)
  L    = cluster extent along that edge
  centre = cluster bbox midpoint along the edge, pushed outward from the edge by k = 1.2 × L
           (left edge: cx = bbox.minX − k, cy = bbox.midY)
  r    = max distance from centre to any icon corner + 48
  ```
- **Sun**: grid search, step 24 px, over points ≥ 80 px from view edges. Maximise clearance = min(distance to each body's disc edge, distance to view edge). Sun r = clamp(clearance × 0.18, 18, 42).
- **Distant worlds**: up to 3, greedy. Each pick maximises clearance from body discs, the sun disc + 120, view edges (≥ 40 px), and earlier distant worlds. r = min(clearance × 0.45, 0.09 × min(w,h)). Stop when r < 24.

- [ ] **Step 1: failing tests:**
  - user fixture (÷1.25, view 1536×864) → exactly one body with kind `horizon`, `x < 0`, every icon corner inside its circle, and its limb (`x + r`) between 470 and 620. Sun `x > 600`. Distant count 2 or 3. No distant circle overlaps the horizon disc or the sun.
  - 3 tight icons in the middle → one `planet`. A lone icon → one `moon` with r ≥ 16.
  - **Review 1:** `buildLayout([], view)` → 0 icon bodies, sun inside view, 2–3 distant worlds.
  - **Review 2:** a rect at `{x:-40, y:-20, w:75, h:54}` and two overlapping rects → all `r` finite and > 0.
  - **Review 3:** 300 random rects → completes in < 50 ms (`performance.now()`).
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS.
- [ ] **Step 5:** Commit `feat(deep-space): scene layout with horizon planet, sun and distant worlds`.

### Task 4: Identity, seeds, persistence, tween

**Files:** Create `scene/identity.js`, `scene/persist.js`, `scene/tween.js`. Test: `tests/identity.test.mjs`, `tests/tween.test.mjs`.

**Interfaces:**
- Produces:
  - `seedFromCentre(x, y, kind) -> number`: 32-bit FNV-1a of `${kind}:${round(x/64)}:${round(y/64)}`, mapped to [0,1)
  - `assignSeeds(prev: Body[], next: Body[]) -> Body[]`: same kind group (horizon≡planet), greedy by highest circle-overlap ratio (intersection area / smaller disc area) > 0.2. Distant worlds match the nearest prev distant within 2 × r. Matched → copy `id` + `seed`, unmatched → `seedFromCentre`, `id` = `b<counter>`.
  - `loadBodies(storage) -> Body[]` · `saveBodies(storage, bodies)`, key `iconscape.deep-space.bodies`, JSON with `version: 1`
  - `easeInOutCubic(t)` · `tweenLayout(from: Layout, to: Layout, tBodies: number, tSun: number) -> Layout`: bodies paired by `id`; new ones grow r from 0; removed ones shrink to 0 and are kept until t = 1.
- [ ] **Step 1: failing tests:**
  - nudging the moon by 10 px keeps its `seed` and `id`; a new far-away moon gets a fresh `id`
  - `seedFromCentre` is deterministic and in [0,1)
  - save → load round-trip with an in-memory `{getItem, setItem}` stub
  - **Review 4:** `getItem` returning `"{not json"` or `null` → `loadBodies` returns `[]` and doesn't throw
  - tween: at t = 0 it equals `from`, at t = 1 it equals `to`. A removed body has r = 0 at t = 1. `easeInOutCubic(0.5) === 0.5`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(deep-space): stable body identity, persistence and transitions`.

### Task 5: WebGL renderer — background, lensing, bodies, sun

**Files:** Create `render/gl.js`, `render/background.js`, `render/space.frag.js`, `render/space-renderer.js`, `main.js`. Replace the placeholder `themes/deep-space/index.html`. Test: `tests/renderer-pack.test.mjs` (pure packing function only).

**Interfaces:**
- Consumes: `connectHost`, `buildLayout`, `assignSeeds`, `loadBodies/saveBodies`, `tweenLayout`.
- Produces:
  - `packBodies(bodies: Body[], dpr: number) -> {count, a: Float32Array(96), b: Float32Array(96)}`: up to 24 bodies, largest r first. `a[i] = (x·dpr, y·dpr, r·dpr, mass = r²)`, `b[i] = (seed, typeIndex, ringTilt, haze)`. typeIndex = floor(seed × 4): 0 gas, 1 rocky, 2 ice, 3 lava. Rings when `kind !== 'moon' && r > 140 && fract(seed × 7.31) > 0.5`, with ringTilt = 0.25 + fract(seed × 3.7) × 0.35, else 0. haze = 0.35 for distant, else 0.
  - `createSpaceRenderer(canvas) -> {resize(wPx, hPx), setIconMask(rects: Rect[], dpr), render(layout, timeSec, dpr)}`
  - `main.js` exports nothing. It owns state and the loop.
- Shader (`space.frag.js`), one full-screen pass, in order:
  1. **Lensing:** `uv -= Σ dir·mass·0.9 / max(d², (r·1.05)²)`, total displacement clamped to 40 px. Background pixels only (outside every disc).
  2. **Background:** sample the baked nebula + 3 star textures with parallax offsets `(0.0, 0.004, 0.009) × sin(t·0.05)`. Twinkle = `0.75 + 0.25·sin(t·2 + hash(cell))` on the nearest layer only.
  3. **Bodies**, front-most = smallest r. For a pixel inside the disc: `p = (pix−c)/r`, normal `n = (p, sqrt(1−|p|²))`, rotate around y by `t·0.02·(1 + seed)`, and the sun light vector `L = normalize(vec3(sun−c, 0.6·r))`.
     - Surface per type: gas = bands from `fbm(lat·6 + fbm(n·3)·0.6)`; rocky = 3D Voronoi craters; ice = pale base + ridged-noise cracks; lava = dark crust + emissive `smoothstep(0.75, 0.9, ridged)` in orange.
     - Palette from seed (3 hues, HSV, saturation ≤ 0.6). Diffuse `max(dot(n,L),0)·0.9 + 0.08` ambient. Atmosphere rim `exp(−(1−|p|)·8)` in the body hue, outside the disc as well up to 1.12 r.
     - Rings: annulus 1.35–2.1 r in a plane tilted by ringTilt, hidden where behind the sphere, and shadowed by the sphere.
     - Distant: mix 35 % toward the background colour.
  4. **Icon mask:** `col *= mix(1.0, 0.45, mask)` and desaturate 40 % on body pixels.
  5. **Sun:** core `smoothstep(r, 0.0, d)` warm white, corona `exp(−d/(r·2.5))·0.6`, flare shimmer `0.05·sin(angle·12 + t)`.
- `bakeBackground(gl, wPx, hPx, seed)`: nebula = 2D canvas fbm at ¼ resolution in 2–3 hues (deep violet, teal, magenta, low saturation) over a gradient from `#05060f` to `#0b0a1f`, upscaled. Star layers hold 1200 / 500 / 150 points, larger and brighter toward the front. These are baked to textures on load and on resize only.
- Icon mask texture: a 2D canvas at ¼ resolution, rects expanded 6 px, `filter: blur(12px)`, white on black. Re-uploaded only on icon change.
- `main.js` loop:
  - `requestAnimationFrame`, and draw only when ≥ 33.3 ms have passed (30 fps cap)
  - on icons: `next = assignSeeds(current.bodies, buildLayout(...).bodies)`, save, start the tween
  - on pause: cancel rAF. On resume, restart it.
  - on window resize: resize, re-bake, re-layout
  - auto-quality: if the average frame time is > 28 ms for 2 s, set render scale to 0.75 (canvas size × 0.75, CSS stretched)
  - `?dev=1` shows an FPS / ms readout.
- [ ] **Step 1: failing test** `packBodies`: 30 bodies → `count === 24`, the largest first, `a[2] === r·dpr`, and a moon never has a ring.
- [ ] **Step 2–4:** FAIL → implement `packBodies` → PASS.
- [ ] **Step 5:** Implement the renderer, shader and `main.js`.
- [ ] **Step 6: verify in browser** (Playwright MCP): open `http://localhost:5190/dev/?theme=deep-space` at 1536×864 with DPR 1.25.
  - On **User layout**, a screenshot shows a huge planet limb on the left under the icons (icons readable), a sun and 2–3 distant worlds on the right, and visibly bent stars near the planets.
  - The console has no errors, and the readout shows ≥ 30 fps.
  - Switch to **Scattered**: planets/moons appear and animate in. Drag an icon: its planet glides.
  - Reload: same planet types and colours (persistence).
- [ ] **Step 7:** Commit `feat(deep-space): WebGL renderer with lensing, planets and sun`.

### Task 6: Sprites — comets, ships, dust, shooting stars

**Files:** Create `render/sprites.js`, modify `main.js` (draw the sprite canvas after GL, and call `sprites.burst` on added/removed bodies). Test: `tests/sprites.test.mjs`.

**Interfaces:**
- Produces:
  - `steer(p: {x,y,vx,vy}, bodies: Body[], icons: Rect[], dt: number) -> {vx, vy}`:
    - gravity `a = 900·r² / max(d², (1.3r)²)` toward each body
    - icon repulsion `a = 4000 / max(dist,8)²` away from the nearest point of any icon rect within 80 px
    - speed clamped to [30, 140] px/s
  - `createSprites(canvas) -> {update(layout, icons, dt, t), draw(dpr), burst(x, y, r, inward: boolean)}`
- Behaviour:
  - **Comets (3):** spawn off-screen on a random edge aimed toward the view centre ± 30°. Head glow 2 px, tail = trail of the last 40 positions fading, oriented away from the sun. Respawn when > 200 px off-screen.
  - **Ships (2):** pick a random target body, fly with `steer` plus seek toward a point at 1.6 r of the target. A 1.5 px hull with a red nav blink every 1.2 s. Retarget on arrival.
  - **Dust:** 40 motes per planet/horizon orbiting at 1.2–1.6 r, alpha 0.3.
  - **Shooting star:** random interval 20–45 s, 0.6 s streak in the largest empty area.
  - **burst:** 60 particles spiralling inward (accrete) or outward (dissolve) over 800 ms.
  - Nothing is drawn inside icon rects. Clip with an even-odd path of icon rects expanded by 4 px.
- [ ] **Step 1: failing tests:**
  - a particle at (0,0) moving +x toward a rect at x = 30 gets `vx` reduced and |vy| or −vx steering away
  - speed is clamped within [30, 140]
  - a particle 1000 px from everything keeps its heading.
- [ ] **Step 2–4:** FAIL → implement `steer` → PASS.
- [ ] **Step 5:** Implement the sprite layer and wire it into `main.js`.
- [ ] **Step 6: verify** with a Playwright screenshot sequence (3 frames, 1 s apart). Comets and ships visibly move, never overlap icons, and fps stays ≥ 30.
- [ ] **Step 7:** Commit `feat(deep-space): comets, ships, dust and accretion bursts`.

### Task 7: Host — build, attach under icons, icon reading, messaging

**Files:** Create `host/build.ps1`, `host/app.manifest`, `host/Native.cs`, `host/Settings.cs`, `host/IconReader.cs`, `host/DesktopAttach.cs`, `host/WallpaperForm.cs`, `host/Program.cs` (minimal: run `WallpaperForm`).

**Interfaces:**
- `build.ps1`:
  - download `microsoft.web.webview2.1.0.4191.47.nupkg` from `https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4191.47/...` into `host/lib/` (only `lib/net462/Microsoft.Web.WebView2.Core.dll`, `...WinForms.dll`, `runtimes/win-x64/native/WebView2Loader.dll`)
  - compile with csc `/target:winexe /platform:x64 /win32manifest:app.manifest /r:System.dll,System.Drawing.dll,System.Windows.Forms.dll,System.Web.Extensions.dll` plus the two WebView2 DLLs → `host/bin/Iconscape.exe`
  - copy the DLLs into `host/bin/`.
- `app.manifest`: `supportedOS` Win8/8.1/10 GUIDs (required for layered child windows), `<dpiAwareness>PerMonitorV2</dpiAwareness>`, `asInvoker`.
- `IconReader`: `List<RECT> Read(out bool visible)` (returns null on failure → reopen next poll). Uses `LVM_GETITEMCOUNT 0x1004`, `LVM_GETITEMRECT 0x100E` with LVIR_BOUNDS, and a buffer in Explorer from `VirtualAllocEx`. It is the pattern proven by the spec's probe.
- `DesktopAttach`:
  - `bool Attach(Form f, out string mode)`
  - `void EnsureZOrder()`
  - `bool StillValid()` (Progman + DefView handles still windows)
  - Raised layout (DefView under Progman): if Progman has no `WorkerW`, send `0x052C (0xD, 1)` once and wait ≤ 2 s. Make the form `WS_CHILD|WS_VISIBLE` + `WS_EX_LAYERED` (alpha 255) and `SetParent(progman)`. Then `SetWindowPos(insertAfter: defView)` covering the primary screen in physical px, and push Progman `WorkerW`s to `HWND_BOTTOM`.
  - Classic fallback: child of the `WorkerW` following the top-level window that holds `SHELLDLL_DefView`.
  - `SetWinEventHook(0x8000..0x8004)` on Explorer's pid → `EnsureZOrder`.
- `WallpaperForm`:
  - WebView2 with user data folder `%LOCALAPPDATA%\Iconscape\WebView2`
  - `SetVirtualHostNameToFolderMapping("iconscape.local", <repo root = exe dir\..\..>, Allow)`
  - navigates to `https://iconscape.local/themes/<settings.theme>/index.html`
  - background colour black, context menu and accelerator keys off, devtools only with `--dev`
  - on `{"t":"ready"}` → posts the last icons + pause state
  - icon timer 400 ms → `EnsureZOrder`, read, build JSON (rects minus primary-screen origin), post if different from the last one.
- `Settings`: `{ "theme": "deep-space", "autostart": false }` at `%LOCALAPPDATA%\Iconscape\settings.json` (JavaScriptSerializer). `Log.Write` appends a timestamped line to `host.log`.
- [ ] **Step 1:** `powershell -ExecutionPolicy Bypass -File host\build.ps1` → prints `Built host\bin\Iconscape.exe`, exit 0.
- [ ] **Step 2:** Run `host\bin\Iconscape.exe --dev`. `host.log` contains `attached mode=raised-layered` and `icons 57`.
- [ ] **Step 3: verify with the user:** press Win+D. The Deep Space scene shows behind the real icons, the icons are clickable, and the taskbar is unaffected. Moving one real icon reshapes the scene within ~0.5 s.
- [ ] **Step 4:** Commit `feat(host): attach WebView2 wallpaper under desktop icons and stream icon rects`.

### Task 8: Host — pause, tray, single instance, autostart, exit, recovery

**Files:** Create `host/TrayApp.cs` (ApplicationContext), modify `Program.cs`, `WallpaperForm.cs`.

**Interfaces:**
- Single instance: `Mutex("Local\\Iconscape.Singleton")`. A second launch with no args shows a tray balloon "Iconscape is already running" (via `EventWaitHandle "Local\\Iconscape.Show"`). `--exit` signals `EventWaitHandle "Local\\Iconscape.Exit"` and returns.
- Pause poll 1 s: the foreground window is visible, not cloaked (`DwmGetWindowAttribute 14`), and not `Progman/WorkerW/Shell_TrayWnd/Shell_SecondaryTrayWnd`, and it is zoomed or covers the primary screen → pause. Manual pause overrides. Post `{"t":"pause"}` on change only.
- Tray: icon drawn at runtime (a 32×32 ringed planet via `System.Drawing`). Menu:
  - **Pause / Resume**
  - **Theme ▸** (dirs in `themes/` with `theme.json`, excluding `shared`; checked = current; selecting saves and navigates)
  - **Reload** (WebView `Reload()`)
  - **Start with Windows** (HKCU `...\CurrentVersion\Run` value `Iconscape` = `"<exe>" --autostart`)
  - **Exit**
- Exit: stop timers, unhook, dispose WebView, `SetParent(handle, 0)`, hide, then `RedrawWindow(parent, 0, 0, RDW_INVALIDATE|RDW_ERASE|RDW_ALLCHILDREN|RDW_UPDATENOW = 0x185)`.
- Recovery: in the icon timer, if `!attach.StillValid()`, log `explorer restarted, reattaching`, re-run `Attach` and reset `lastIcons`. Also handle `SystemEvents.DisplaySettingsChanged` → resize to the new primary bounds + re-attach.
- [ ] **Step 1:** Build → exit 0.
- [ ] **Step 2: verify:**
  - Maximise a window → the log shows `pause true`, and Task Manager shows Iconscape's WebView CPU ≈ 0 %. Restore → `pause false`.
  - Run the exe again → a balloon appears and there's still only one tray icon.
  - Tray ▸ Start with Windows → the registry value exists. Untick → it's removed.
- [ ] **Step 3: Review 5:** `Stop-Process -Name explorer` (Explorer auto-restarts). Within ~2 s the log shows the re-attach, and the wallpaper is back behind the icons.
- [ ] **Step 4:** Tray ▸ Exit → the normal Windows wallpaper reappears, with no black desktop. `Iconscape.exe --exit` from a second launch does the same.
- [ ] **Step 5:** Commit `feat(host): auto-pause, tray menu, single instance, autostart and Explorer recovery`.

### Task 9: End-to-end polish pass on the real desktop

**Files:** Tuning in `scene/layout.js` constants and `render/space.frag.js` only. Add `README.md` (build, run, exit, dev harness, how to add a theme).
- [ ] **Step 1:** With the host running, measure over 60 s with Task Manager (Iconscape + msedgewebview2 processes): CPU < 5 %, and GPU modest. If over budget, lower the fbm octaves (4 → 3) or the default render scale before cutting features.
- [ ] **Step 2:** Screenshot review with the user: icon labels are readable everywhere, and the scene looks distinct from Deskland. Tune palette/brightness per feedback.
- [ ] **Step 3:** `npm test` → all pass. Build → exit 0.
- [ ] **Step 4:** Commit `docs: README and visual tuning for Deep Space`.
