# Adding a theme to Iconscape

A theme is just a web page. The Windows app shows it behind your desktop icons and tells it where every icon is. You can build and test a theme entirely in the browser, with no Windows build and no C#.

## 1. Get set up

You need [Node.js](https://nodejs.org) 20 or newer, and nothing else to install.

```powershell
git clone https://github.com/hyperhunterx/iconscape.git
cd iconscape
npm test        # should pass
npm run dev     # then open http://localhost:5190/dev/?theme=deep-space&dev=1
```

The dev page shows a theme under fake desktop icons that you can drag around. The buttons in the corner switch layouts (your layout, scattered, empty), add or remove an icon, and pause.

## 2. Create your theme

Make a folder `themes/<your-id>/` (lowercase, dashes, for example `ocean-islands`) with these files:

**`theme.json`**: the name shown in the tray's Theme menu.

```json
{ "id": "ocean-islands", "name": "Ocean Islands", "page": "index.html" }
```

**`index.html`**: your page. Fill the whole window and give the body a background colour.

```html
<!doctype html>
<html><head><meta charset="utf-8"><title>Ocean Islands</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#06243a}canvas{position:fixed;inset:0;width:100%;height:100%}</style>
</head><body><canvas id="c"></canvas><script type="module" src="./main.js"></script></body></html>
```

**`main.js`**: connect to the host and draw.

```js
import { connectHost, reportError } from '../shared/host-link.js';

connectHost({
  // Called whenever icons move, appear or disappear.
  // rects: [{ x, y, w, h }, ...] in CSS pixels, relative to the top-left of the screen.
  onIcons: (rects) => { /* rebuild your scene around the icons */ },
  // true when the wallpaper is hidden (a full-screen window, screen off, user paused): stop animating.
  onPause: (paused) => { /* cancel or restart requestAnimationFrame */ },
});
```

Then open `http://localhost:5190/dev/?theme=<your-id>`.

## 3. Rules every theme should follow

- **Keep icons readable.** Busy motion and bright colours directly under icons make the labels hard to read. Put the action in the empty space, like Deep Space does.
- **Be light on the PC.** A wallpaper runs all day. Cap the frame rate at about 30 fps, draw anything static once and reuse it, and really stop when `onPause(true)` arrives.
- **Handle any layout.** Test with *Empty*, *Scattered*, and a full screen of icons. Never crash on zero icons.
- **Animate changes.** When icons move, glide to the new scene instead of jumping.
- **Fail loudly.** If something essential is missing (for example WebGL), call `reportError('why')` so the app can log it.
- **Self-contained.** Load nothing from the internet. Keep every file inside your theme folder, apart from `themes/shared/`.
- **Original art only.** Don't copy code or assets you don't have the rights to.

## 4. Tests

Put pure logic (layout, grouping, maths) in plain modules without DOM access, and test it with Node's built-in runner in `tests/<your-id>-*.test.mjs`. `tests/helpers.mjs` has a real 60-icon desktop layout you can reuse. `npm test` must pass; GitHub runs it automatically on every pull request.

## 5. Try it on the real desktop (Windows)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File host\build.ps1
host\bin\Iconscape.exe
```

Right-click the tray icon, open **Theme**, and pick yours. After editing files, use **Reload** in the tray; there's no need to rebuild. Exit with the tray menu or `host\bin\Iconscape.exe --exit`.

## 6. Send it

1. Create a branch: `git checkout -b theme/ocean-islands`.
2. Commit your theme folder and tests.
3. Push and open a pull request. Include a screenshot or short GIF of the theme running in the dev page.
