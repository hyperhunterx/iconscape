# Iconscape

A live Windows wallpaper that turns your desktop icons into part of the scene.

**Deep Space** (first theme):
- Groups of 3+ icons become planets, and 1–2 icons become moons.
- A big block of icons along a screen edge becomes a giant planet horizon.
- The sun settles in the emptiest part of the screen, and 2–3 distant worlds fill the open space.
- Starlight bends around the planets.
- Comets and small ships curve through the open space and never cross your icons.
- When you move an icon, the scene glides to its new shape.

## Run it

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File host\build.ps1   # first build downloads the WebView2 SDK
host\bin\Iconscape.exe
```

- **Tray icon** (ringed planet, next to the clock):
  - Pause/Resume (double-click also toggles)
  - Theme
  - Reload
  - Start with Windows
  - Exit
- **Exit from the command line:** `host\bin\Iconscape.exe --exit`. Your normal wallpaper comes back. Iconscape never changes your wallpaper settings.
- **Auto-pause:** it pauses while a window is maximised or full-screen.
- **Logs and settings:** `%LOCALAPPDATA%\Iconscape\` (`host.log`, `settings.json`).

Requirements: Windows 10/11 x64 and the WebView2 runtime (built into Windows 11). Keep `host/` and `themes/` together, because the exe loads themes from `..\..\themes`.

## Develop a theme in the browser

```powershell
npm run dev     # http://localhost:5190/dev/?theme=deep-space&dev=1
npm test
```

The dev page shows the theme under fake icons you can drag. Buttons switch between your layout, scattered, empty, add/remove icon and pause. `&dev=1` shows an FPS readout. Theme changes need no rebuild: use **Reload** in the tray.

## Add a theme

A theme is just a web page in `themes/<id>/`. It receives the icon positions and draws whatever it likes around them. New themes show up in the tray's **Theme** menu automatically.

See **[CONTRIBUTING.md](CONTRIBUTING.md)** for the full step-by-step guide: setup, the theme contract, the rules every theme should follow, and how to send a pull request.

## How it works

- `host/`: a small C# app (built with the compiler that ships with Windows).
  - It hosts WebView2 as a layered child window of `Progman`, directly under the icon layer (`SHELLDLL_DefView`).
  - Every 400 ms it reads the icon rectangles from Explorer's `SysListView32`, and posts them to the page only when they change.
- `themes/deep-space/scene/`: pure logic, unit-tested with `node --test`: clustering, layout, identity/persistence and tweening.
- `themes/deep-space/render/`:
  - one WebGL2 full-screen shader (lensing, nebula, stars, planets, rings, sun)
  - a 2D sprite layer (comets, ships, dust, bursts)

Inspired by [Deskland](https://github.com/BLEZZ0102/Deskland). No code was copied.

## License

Copyright © 2026 hyperhunterx. All rights reserved. The source is public so you can read it and contribute themes through pull requests.
