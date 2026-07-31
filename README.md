# 🚀 STARFALL: Nova Command

**A Call of Duty × Starfield hybrid** — a first-person, wave-based space-combat
expedition that runs entirely in your web browser. Drop onto hostile alien
worlds, clear each sector wave by wave with a loadout of sci-fi weapons, then
jump across the **star map** to the next, deadlier planet.

No installation, no build step, no internet connection required after the first
download — everything (3D engine, audio, worlds) is self-contained.

![In-game](docs/ingame.png)

---

## ▶️ How to run

The game is a static web app. You just need to serve the folder over HTTP
(browsers block ES features and asset loading over `file://`).

Pick **any one** of these:

**Option A — Node (bundled zero-dependency server, recommended):**
```bash
npm start
# then open http://localhost:8080
```
or directly:
```bash
node serve.js 8080
```

**Option B — Python (no Node needed):**
```bash
python3 -m http.server 8080
# then open http://localhost:8080
```

**Option C — any static server** (`npx serve`, VS Code "Live Server", etc.)
pointed at this folder.

Then open the printed URL in **Chrome, Edge, or Firefox** and click **DEPLOY**.

> Tip: play in fullscreen with sound on. Click the game to capture the mouse
> (pointer lock); press **Esc** to release it and pause.

---

## 🎮 Controls

| Input | Action |
|-------|--------|
| `W A S D` | Move |
| `Mouse` | Look |
| `Left Click` | Fire |
| `Right Click` | Aim down sights |
| `R` | Reload |
| `Shift` | Sprint |
| `Space` | Jump |
| `1` `2` `3` / `Mouse Wheel` | Switch weapon |
| `Q` | Throw grenade |
| `Esc` | Pause / release mouse |

---

## 🪐 The game

- **5 explorable worlds** on the star map — Kharon-4 (rust desert), Veles Prime
  (frozen wastes), Xanadu (alien jungle), Erebus IX (volcanic hell), and The Maw
  (void anomaly). Each has its own biome, sky, **gravity**, and threat level.
- **Progression** — clear all of a planet's waves to unlock the next destination.
  Your progress, credits, and best score are saved locally.
- **3 weapons** — Pulse Rifle (automatic), Scatter Gun (shotgun), and Railgun
  (high-damage sniper), each with recoil, reloads, and aim-down-sights.
- **3 enemy types** — fast Skitter Drones, ranged Void Troopers, and hulking
  Brutes. Composition scales with planet difficulty and wave number.
- **Combat feel** — hitmarkers, **headshots** (2.2× damage), damage vignette,
  killfeed, radar, grenades with splash damage, health/ammo pickups, and health
  regen when you break contact.
- **Fully synthesized audio** via the Web Audio API (no sound files shipped).

---

## 🛠️ Tech

- **[Three.js](https://threejs.org/)** (r160, vendored in `vendor/` so it works
  offline) for WebGL 3D rendering.
- Plain ES5-compatible JavaScript, no framework, no bundler. Modules attach to a
  single `window.GAME` namespace and load in order via `<script>` tags.
- Web Audio API for procedural sound; `localStorage` for save data.

### Project layout
```
index.html          # markup + HUD + all menu screens
css/style.css       # HUD and UI styling
vendor/three.min.js # vendored 3D engine (offline)
serve.js            # zero-dependency static server
js/
  util.js       # namespace, helpers, event bus, fatal-error overlay
  audio.js      # synthesized Web Audio sound engine
  input.js      # keyboard + mouse + pointer-lock look controls
  hud.js        # DOM HUD updates (health, ammo, radar, killfeed…)
  weapons.js    # weapon defs + first-person view models + fire logic
  world.js      # planets, terrain, skybox, obstacles, pickups
  enemies.js    # enemy spawning, AI, attacks, projectiles, hit detection
  player.js     # first-person controller: move, shoot, grenades, health
  game.js       # renderer, main loop, state machine, waves, scoring
  main.js       # bootstrap + menu wiring
```

---

## Browser support

Any modern desktop browser with WebGL (Chrome, Edge, Firefox, Safari). A
keyboard and mouse are required. If WebGL is unavailable the game shows a clear
error instead of a blank screen.
