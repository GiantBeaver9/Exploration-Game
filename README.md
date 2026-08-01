# 🚀 STARFALL: Nova Command — *The Reclamation*

**A Call of Duty × Starfield hybrid** — a first-person space-combat **campaign**
that runs entirely in your web browser. The Nova fleet has fallen to the alien
**Swarm**. Fight through **6 acts and 27 missions** across five worlds, earn
credits and XP, upgrade your arsenal and perks in the **Armory**, and reclaim
the frontier one sector at a time.

Roughly a **ten-hour campaign**. No installation, no build step, no internet
connection required after the first download — the 3D engine, audio, and every
world are self-contained. Progress saves automatically.

![Boss fight](docs/boss.png)

---

## ▶️ How to run

Serve the folder over HTTP (browsers block asset loading over `file://`). Pick
**any one**:

**Node (bundled zero-dependency server, recommended):**
```bash
npm start          # → http://localhost:8080
```

**Python (no Node needed):**
```bash
python3 -m http.server 8080
```

**Any static server** (`npx serve`, VS Code "Live Server", …) pointed at this folder.

Open the URL in **Chrome, Edge, or Firefox** and hit **CAMPAIGN**. Click the game
to capture the mouse (pointer lock); press **Esc** to pause and release it.

---

## 🎮 Controls

| Input | Action | Input | Action |
|-------|--------|-------|--------|
| `W A S D` | Move | `R` | Reload |
| `Mouse` | Look | `Shift` | Sprint |
| `Left Click` | Fire | `Space` | Jump |
| `Right Click` | Aim down sights | `1`–`9` / Wheel | Switch weapon |
| `Q` | Throw grenade | `Esc` | Pause |
| `A A` / `D D` (double-tap) | **Dodge dash** (brief i-frames; also breaks a mind-lock) | | |

---

## 🪖 The campaign

Six acts, each on its own world with its own biome, gravity, sky, enemy pool,
and an act **boss**. Every act mixes several **mission types**:

- **Survive** — hold out against escalating waves.
- **Terminals** — hack beacons (hold position) while under fire.
- **Destroy** — blow up alien nests that keep spawning until they're down.
- **Extract** — clear the zone, then reach and hold the evac pad.
- **Hunt** — find and kill an elite mini-boss amid the waves.
- **Boss** — topple a massive, multi-phase act boss with adds, volleys, and slams.

| Act | World | Biome | Boss |
|-----|-------|-------|------|
| I — Landfall | Kharon-4 | Rust Desert | The Harvester |
| II — Cold Front | Veles Prime | Frozen Wastes | Cryo-Warden |
| III — Green Hell | Xanadu | Alien Jungle (spore hazard) | The Broodmother |
| IV — Inferno | Erebus IX | Volcanic Hell (lava hazard) | Magma Colossus |
| V — The Maw | The Maw | Void Anomaly | The Nexus Mind |
| VI — Apex Predators | The Maw | Void Anomaly | **The Overmind** & **The Gorger** |

Two signature bosses close out the campaign:

- **The Overmind** — a colossal Psion that channels a **mind-beam** from across the
  arena, rooting you and draining your armor. Keep firing, or **dash** to break its
  grip.
- **The Gorger** — a giant Night Nibbler that **leaps into the sky** and slams down
  like a meteor (dash clear of its shadow!). Its armored hide shrugs off fire —
  only its **open mouth** is a weak point, exposed when it roars and while stunned.

![The Overmind mind-beam boss](docs/overmind.png)
![The Gorger — weak-point mouth](docs/gorger.png)

![Campaign map](docs/campaign.png)

## 📈 Progression & the Armory

Kills and missions grant **credits** and **XP**. Level up to earn **skill points**;
spend everything in the **Armory** between missions:

- **8 perks** — Vitality (max armor), Marksman (damage), Fleet-Footed (speed),
  Quickdraw (reload), Bandolier (reserve ammo), Nano-Medic (regen),
  Demolitions (grenades), Leech Field (heal on kill).
- **9 weapons** — Pulse Rifle, Scatter Gun, Needler SMG, Railgun, the explosive
  Nova Lance plasma launcher, the **Arc Phaser** (a continuous beam with a
  heat/overheat gauge instead of reloading), the full-auto **Riot Shotgun**, the
  **Thumper GL** grenade launcher (arcing explosive rounds), and the **Discord
  Beam** (see below). Unlock with credits, then upgrade each along **Damage /
  Mag Size / Handling** tracks.
- **The Discord Beam** — an *anti-intelligence* weapon that turns an alien
  against its own kind: the struck enemy fights for you and other aliens swarm
  it. Only **3 precise charges per mission** — a clean miss still burns a charge,
  so aim carefully.
- **4 difficulty tiers** — Recruit → Soldier → Veteran → Legend, scaling enemy
  health, damage, and rewards.

![Armory](docs/armory.png)

## 👾 Enemies

Fifteen hostile types plus seven bosses, drawn from each world's pool:

- **Skitter Drone** — fast melee flyer
- **Void Trooper** — ranged
- **Hulk Brute** — slow, heavily armored melee
- **Acid Spitter** — lobs splashing acid
- **Stalker** — very fast, erratic, deadly up close
- **Sentinel** — frontal energy shield; you must **flank** it
- **Hive Node** — heals nearby enemies; kill it first
- **Bomber** — rushes and self-detonates
- **Swarm Turret** — stationary heavy gun (guards nests)
- **Psion** — channels a **mind-beam** that *immobilizes you* and drains your
  armor over time. You can still aim and fire — **kill it to break free.**
- **Revenant** — splits into two Stalkers when it dies
- **Arc Wisp** — tiny, blisteringly fast erratic flyer
- **Jiggler** — a wobbling blob that rushes you
- **Digger** — burrows underground to close the gap; slower and **untargetable**
  while under, surfacing 2–3s later right on top of you
- **Night Nibbler** — tiny ground swarmers that spawn in packs and rush to eat you

![Psion mind-lock](docs/psion.png)
![Discord Beam charm](docs/discord-charm.png)
![Arc Phaser beam](docs/phaser.png)

## ⚔️ Combat depth

Headshots (2.2×), aim-down-sights, per-weapon recoil/reload, hitmarkers, a
damage vignette, killfeed, radar with boss/elite/objective blips, on-screen
objective **waypoints**, multiple kill methods (hitscan, projectile, splash
grenades, explosive plasma, and the continuous Arc Phaser **beam**), a **dodge
dash** with i-frames (double-tap a direction), the Psion's **mind-lock** that
roots you mid-fight, boss **weak-points** (the Gorger's mouth), health/ammo
pickups, armor regen when you break contact, and environmental **hazards** (lava
pools, spore clouds) that punish standing still.

---

## 🛠️ Tech

- **[Three.js](https://threejs.org/)** (r160, vendored in `vendor/` for offline use).
- Plain ES5-compatible JavaScript, no framework or bundler. Modules attach to a
  single `window.GAME` namespace and load in order via `<script>` tags.
- Web Audio API for fully procedural sound; `localStorage` for the save file.

### Project layout
```
index.html            # markup + HUD + every menu/screen
css/style.css         # HUD and UI styling
vendor/three.min.js   # vendored 3D engine (offline)
serve.js              # zero-dependency static server
js/
  util.js         # namespace, helpers, event bus, error overlay
  audio.js        # synthesized Web Audio sound engine
  input.js        # keyboard + mouse + pointer-lock look controls
  hud.js          # DOM HUD (health, ammo, radar, boss bar, waypoint, XP…)
  campaign.js     # acts, missions, objectives (the campaign data)
  progression.js  # XP/levels, perks, credits, unlocks/upgrades, save data
  weapons.js      # weapon defs, view models, fire logic, upgrades
  world.js        # planets, terrain, props (terminals/nests/evac), hazards
  enemies.js      # enemy roster, AI, projectiles, elites, bosses
  player.js       # first-person controller: move, shoot, grenades, plasma
  armory.js       # between-mission shop UI
  game.js         # renderer, main loop, campaign flow + mission controller
  main.js         # bootstrap + menu wiring
```

---

## Browser support

Any modern desktop browser with WebGL (Chrome, Edge, Firefox, Safari). Keyboard
and mouse required. If WebGL is unavailable the game shows a clear error instead
of a blank screen. Reset your campaign any time from the main menu.
