/* ===================================================================
   enemies.js — enemy roster, AI, attacks, projectiles, elites, bosses.
   =================================================================== */
(function (G) {
  "use strict";
  var THREE = window.THREE;

  // ---- Enemy roster ---------------------------------------------------
  var TYPES = {
    drone:   { hp: 45,  speed: 9,   dmg: 8,  range: 2.2, melee: true,  hover: 2.4, size: 0.9,
               color: 0xff5533, eye: 0xffdd44, score: 100, xp: 8,  name: "SKITTER DRONE" },
    trooper: { hp: 85,  speed: 5.5, dmg: 12, range: 34,  melee: false, hover: 0,   size: 1.0,
               color: 0x9955ff, eye: 0x66ffff, score: 175, xp: 12, name: "VOID TROOPER",
               shootCd: 1.6, projSpeed: 60, projColor: 0x66ffff },
    brute:   { hp: 260, speed: 3.4, dmg: 26, range: 3.0, melee: true,  hover: 0,   size: 1.7,
               color: 0xcc2222, eye: 0xff8800, score: 400, xp: 30, name: "HULK BRUTE" },
    spitter: { hp: 70,  speed: 4.2, dmg: 15, range: 40,  melee: false, hover: 0,   size: 1.15,
               color: 0x66aa33, eye: 0xaaff44, score: 220, xp: 18, name: "ACID SPITTER",
               shootCd: 2.2, projSpeed: 34, projColor: 0xaaff44, projGravity: true, splash: 5 },
    stalker: { hp: 38,  speed: 12,  dmg: 18, range: 2.4, melee: true,  hover: 0,   size: 0.85,
               color: 0x22ffaa, eye: 0xff3366, score: 200, xp: 16, name: "STALKER" },
    sentinel:{ hp: 170, speed: 4.6, dmg: 16, range: 32,  melee: false, hover: 0,   size: 1.15,
               color: 0x3366cc, eye: 0xffee66, score: 320, xp: 26, name: "SENTINEL",
               shootCd: 1.9, projSpeed: 55, projColor: 0xffee66, shield: 0.22 },
    healer:  { hp: 100, speed: 4.0, dmg: 0,  range: 3,   melee: false, hover: 3.0, size: 1.0,
               color: 0xff66cc, eye: 0xffffff, score: 260, xp: 24, name: "HIVE NODE",
               heal: { radius: 16, rate: 14 } },
    bomber:  { hp: 42,  speed: 8.5, dmg: 45, range: 3.2, melee: true,  hover: 1.0, size: 1.0,
               color: 0xffaa22, eye: 0xff2200, score: 180, xp: 18, name: "BOMBER",
               bomb: { radius: 8 } },
    turret:  { hp: 220, speed: 0,   dmg: 18, range: 46,  melee: false, hover: 0,   size: 1.4,
               color: 0x777788, eye: 0xff4422, score: 300, xp: 22, name: "SWARM TURRET",
               shootCd: 0.7, projSpeed: 70, projColor: 0xff4422, stationary: true },
    // ---- Psion: immobilizes the player with a channeled mind-beam that
    //      slowly drains health. Counterplay: keep aiming and kill it. ----
    psion:   { hp: 120, speed: 3.6, dmg: 0,  range: 30,  melee: false, hover: 2.6, size: 1.1,
               color: 0x8844ff, eye: 0xff66ff, score: 360, xp: 34, name: "PSION",
               channel: { dps: 9, time: 3.0, cd: 4.5, windup: 0.7 } },
    // ---- Revenant: splits into two Stalkers when killed. ----
    revenant:{ hp: 150, speed: 5.0, dmg: 20, range: 3.0, melee: true,  hover: 0,   size: 1.2,
               color: 0x88aa77, eye: 0xbbff88, score: 280, xp: 24, name: "REVENANT",
               split: { type: "stalker", count: 2 } },
    // ---- Arc Wisp: fast, erratic flyer. ----
    wisp:    { hp: 30,  speed: 13,  dmg: 12, range: 2.2, melee: true,  hover: 2.6, size: 0.6,
               color: 0xffee66, eye: 0xffffff, score: 150, xp: 12, name: "ARC WISP" },
    // ---- Jiggler: a wobbling blob that rushes the player. ----
    jiggler: { hp: 70,  speed: 6.5, dmg: 14, range: 2.4, melee: true,  hover: 0,   size: 1.1,
               color: 0x55dd99, eye: 0xffffff, score: 160, xp: 14, name: "JIGGLER" },
    // ---- Digger: burrows underground to close the gap. Untargetable and
    //      slower while under, surfacing 2-3s later, right next to you. ----
    digger:  { hp: 110, speed: 6.0, dmg: 22, range: 2.8, melee: true,  hover: 0,   size: 1.1,
               color: 0x9c7b4a, eye: 0xffcc66, score: 240, xp: 22, name: "DIGGER",
               burrow: { under: 2.6, cd: 5.0, underSpeed: 0.6 } },
    // ---- Night Nibbler: tiny ground swarmer — spawns in packs and rushes to
    //      eat the player. Individually weak, dangerous in numbers. ----
    nibbler: { hp: 16,  speed: 11,  dmg: 5,  range: 1.8, melee: true,  hover: 0,   size: 0.5,
               color: 0x2e3f52, eye: 0xff5555, score: 60,  xp: 5,  name: "NIGHT NIBBLER", swarm: 4 },
  };

  var BOSSES = {
    harvester:   { name: "THE HARVESTER",   hp: 2600,  size: 6,  color: 0x884422, eye: 0xffaa33, xp: 500,  score: 1200, adds: "drone",   cadence: 1.0 },
    cryowarden:  { name: "CRYO-WARDEN",     hp: 3600,  size: 6.5, color: 0x66aadd, eye: 0xccffff, xp: 700,  score: 1600, adds: "stalker", cadence: 0.95 },
    broodmother: { name: "THE BROODMOTHER", hp: 5200,  size: 7,  color: 0xaa4488, eye: 0xff66cc, xp: 1000, score: 2200, adds: "drone",   cadence: 0.75 },
    colossus:    { name: "MAGMA COLOSSUS",  hp: 7000,  size: 8,  color: 0xdd4422, eye: 0xffcc00, xp: 1400, score: 2800, adds: "bomber",  cadence: 0.9 },
    nexus:       { name: "THE NEXUS MIND",  hp: 11000, size: 8.5, color: 0x9955ff, eye: 0x66ffff, xp: 3000, score: 5000, adds: "sentinel", cadence: 0.7, phases: 3 },
    // Mind-beam boss: channels a mass psychic lock that roots and drains you.
    overmind:    { name: "THE OVERMIND",    hp: 9000,  size: 8,  color: 0x8844ff, eye: 0xff66ff, xp: 2600, score: 4500, adds: "psion", cadence: 0.85, phases: 2, kind: "mind", mindDps: 16, mindTime: 3.0, mindWindup: 1.0 },
    // Giant Night Nibbler: leaps into the sky and slams down. Weak point = mouth,
    // only vulnerable while it roars (pre-leap) and while stunned (post-slam).
    gorger:      { name: "THE GORGER",      hp: 9500,  size: 7,  color: 0x33475e, eye: 0xff5555, xp: 2800, score: 5000, adds: "nibbler", cadence: 1.0, phases: 2, kind: "leaper", slamDmg: 55, slamRadius: 11 },
  };

  function EnemyManager() {
    this.scene = null;
    this.enemies = [];
    this.projectiles = [];
    this.hitMeshes = [];
    this._particles = [];
    this.boss = null;
  }
  EnemyManager.prototype.types = TYPES;
  EnemyManager.prototype.bossDefs = BOSSES;

  EnemyManager.prototype.init = function (scene) { this.scene = scene; };

  EnemyManager.prototype.clear = function () {
    var self = this;
    this.enemies.forEach(function (e) { if (e.beamMesh) self._clearPsionBeam(e); if (e.shadow) self._clearShadow(e); self.scene.remove(e.group); self._disposeGroup(e.group); });
    this.projectiles.forEach(function (p) { self.scene.remove(p.mesh); });
    this._particles.forEach(function (p) { self.scene.remove(p.mesh); });
    this.enemies = []; this.projectiles = []; this._particles = []; this.hitMeshes = []; this.boss = null;
    if (G.player) G.player.releaseMindLock();
    if (G.hud) G.hud.weakPoint(false);
  };

  EnemyManager.prototype._disposeGroup = function (group) {
    group.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); }); else o.material.dispose(); }
    });
  };

  // Difficulty-scaled stats
  EnemyManager.prototype._scaleHp = function (base, tier) {
    var d = G.progression.diff();
    return Math.round(base * d.hp * (1 + (tier - 1) * 0.06));
  };
  EnemyManager.prototype._scaleDmg = function (base) {
    return base * G.progression.diff().dmg;
  };

  // ---- Wave composition ----
  EnemyManager.prototype.buildWave = function (mission, wave) {
    var pool = mission.pool || ["drone", "trooper"];
    var tier = mission.tier || 1;
    var total = 4 + wave * 2 + Math.floor(tier * 1.2);
    var comp = [];
    for (var i = 0; i < total; i++) comp.push(G.util.pick(pool));
    // Guarantee at least one healer late if in pool
    if (pool.indexOf("healer") >= 0 && wave >= 2 && comp.indexOf("healer") < 0) comp[0] = "healer";
    return comp;
  };

  EnemyManager.prototype.spawnWave = function (mission, wave, playerPos) {
    var comp = this.buildWave(mission, wave);
    var self = this;
    comp.forEach(function (type) {
      var ang = Math.random() * Math.PI * 2;
      var dist = G.util.rand(42, 92);
      var x = G.util.clamp(playerPos.x + Math.cos(ang) * dist, -G.world.groundSize + 6, G.world.groundSize - 6);
      var z = G.util.clamp(playerPos.z + Math.sin(ang) * dist, -G.world.groundSize + 6, G.world.groundSize - 6);
      // Swarmers (nibblers) arrive as a small pack around the point
      var swarm = TYPES[type].swarm || 1;
      for (var k = 0; k < swarm; k++) {
        var ox = k ? G.util.rand(-5, 5) : 0, oz = k ? G.util.rand(-5, 5) : 0;
        self.spawn(type, x + ox, z + oz, mission.tier || 1);
      }
    });
    this._rebuildHitMeshes();
    return this.enemies.filter(function (e) { return !e.isAdd; }).length;
  };

  // Spawn a single enemy near a point (used by nests too)
  EnemyManager.prototype.spawnAt = function (type, x, z, tier) {
    var e = this.spawn(type, x, z, tier || 1);
    e.isAdd = true;
    this._rebuildHitMeshes();
    return e;
  };

  EnemyManager.prototype.spawn = function (type, x, z, tier) {
    var def = TYPES[type];
    var group = new THREE.Group();
    var bodyMat = new THREE.MeshStandardMaterial({ color: def.color, metalness: 0.3, roughness: 0.6, flatShading: true });
    var eyeMat = new THREE.MeshBasicMaterial({ color: def.eye });
    var s = def.size;
    var hitbox;

    if (type === "psion") {
      // floating robed psychic: cone robe + orb head + glowing eye
      var robe = new THREE.Mesh(new THREE.ConeGeometry(s * 0.9, s * 2.2, 7), bodyMat);
      robe.position.y = 0; group.add(robe);
      var phead = new THREE.Mesh(new THREE.SphereGeometry(s * 0.55, 12, 12), bodyMat);
      phead.position.y = s * 1.3; group.add(phead);
      var peye = new THREE.Mesh(new THREE.SphereGeometry(s * 0.25, 10, 10), eyeMat);
      peye.position.set(0, s * 1.35, s * 0.45); group.add(peye);
      var halo = new THREE.Mesh(new THREE.TorusGeometry(s * 0.9, 0.08, 8, 22), eyeMat);
      halo.rotation.x = Math.PI / 2; halo.position.y = s * 1.9; group.add(halo);
      group.userData.halo = halo; group.userData.psionEye = peye;
      hitbox = phead;
    } else if (type === "drone" || type === "healer" || type === "wisp") {
      var ico = type === "wisp" ? new THREE.TetrahedronGeometry(s, 0) : new THREE.IcosahedronGeometry(s, 0);
      var core = new THREE.Mesh(ico, bodyMat);
      group.add(core);
      var eye = new THREE.Mesh(new THREE.SphereGeometry(s * 0.35, 8, 8), eyeMat);
      eye.position.z = s * 0.8; group.add(eye);
      if (type === "wisp") {
        var glw = new THREE.Mesh(new THREE.SphereGeometry(s * 1.4, 10, 10),
          new THREE.MeshBasicMaterial({ color: def.eye, transparent: true, opacity: 0.25 }));
        group.add(glw); group.userData.glow = glw;
      } else if (type === "healer") {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(s * 1.6, 0.12, 8, 20), eyeMat);
        ring.rotation.x = Math.PI / 2; group.add(ring);
        group.userData.ring = ring;
      } else {
        for (var k = 0; k < 4; k++) {
          var spike = new THREE.Mesh(new THREE.ConeGeometry(s * 0.2, s * 0.8, 4), bodyMat);
          var a = (k / 4) * Math.PI * 2;
          spike.position.set(Math.cos(a) * s, 0, Math.sin(a) * s);
          spike.rotation.z = Math.PI / 2; spike.rotation.y = -a; group.add(spike);
        }
      }
      hitbox = core;
    } else if (type === "bomber") {
      var ball = new THREE.Mesh(new THREE.SphereGeometry(s * 0.9, 12, 12), bodyMat);
      group.add(ball);
      var glow = new THREE.Mesh(new THREE.SphereGeometry(s * 1.05, 12, 12),
        new THREE.MeshBasicMaterial({ color: def.eye, transparent: true, opacity: 0.35 }));
      group.add(glow); group.userData.glow = glow;
      hitbox = ball;
    } else if (type === "turret") {
      var base = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.9, s * 1.1, s * 0.6, 8), bodyMat);
      base.position.y = s * 0.3; group.add(base);
      var dome = new THREE.Mesh(new THREE.SphereGeometry(s * 0.7, 10, 10, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat);
      dome.position.y = s * 0.6; group.add(dome);
      var barrel = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.18, s * 0.18, s * 1.4, 8), bodyMat);
      barrel.rotation.z = Math.PI / 2; barrel.position.set(0, s * 0.7, s * 0.4); group.add(barrel);
      var teye = new THREE.Mesh(new THREE.SphereGeometry(s * 0.25, 8, 8), eyeMat);
      teye.position.set(0, s * 0.7, s * 0.2); group.add(teye);
      group.userData.turretHead = dome; group.userData.barrel = barrel; group.userData.teye = teye;
      hitbox = dome;
    } else if (type === "spitter") {
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(s * 0.9, 10, 8), bodyMat);
      bulb.scale.set(1, 0.8, 1.1); bulb.position.y = s * 0.9; group.add(bulb);
      var maw = new THREE.Mesh(new THREE.SphereGeometry(s * 0.4, 8, 8), eyeMat);
      maw.position.set(0, s * 0.9, s * 0.8); group.add(maw);
      for (var lg = 0; lg < 4; lg++) {
        var leg2 = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.12, s * 0.12, s * 1.0, 5), bodyMat);
        var la = (lg / 4) * Math.PI * 2;
        leg2.position.set(Math.cos(la) * s * 0.6, s * 0.4, Math.sin(la) * s * 0.6);
        leg2.rotation.z = Math.cos(la) * 0.5; leg2.rotation.x = Math.sin(la) * 0.5;
        group.add(leg2);
      }
      hitbox = bulb;
    } else if (type === "jiggler") {
      var blob = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), bodyMat);
      blob.scale.set(1.1, 0.85, 1.1); blob.position.y = s; group.add(blob);
      var je1 = new THREE.Mesh(new THREE.SphereGeometry(s * 0.22, 8, 8), eyeMat); je1.position.set(-s * 0.3, s * 1.15, s * 0.7); group.add(je1);
      var je2 = new THREE.Mesh(new THREE.SphereGeometry(s * 0.22, 8, 8), eyeMat); je2.position.set(s * 0.3, s * 1.15, s * 0.7); group.add(je2);
      group.userData.blob = blob;
      hitbox = blob;
    } else if (type === "digger") {
      var dbody = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), bodyMat);
      dbody.scale.set(1, 0.7, 1.3); dbody.position.y = s * 0.7; group.add(dbody);
      var snout = new THREE.Mesh(new THREE.ConeGeometry(s * 0.5, s * 1.0, 8), bodyMat);
      snout.rotation.x = Math.PI / 2; snout.position.set(0, s * 0.7, s * 1.1); group.add(snout);
      var de = new THREE.Mesh(new THREE.SphereGeometry(s * 0.18, 8, 8), eyeMat); de.position.set(0, s * 0.95, s * 0.9); group.add(de);
      // claws
      for (var cc = -1; cc <= 1; cc += 2) {
        var claw = new THREE.Mesh(new THREE.ConeGeometry(s * 0.18, s * 0.6, 5), eyeMat);
        claw.rotation.x = Math.PI / 2; claw.position.set(cc * s * 0.4, s * 0.4, s * 1.3); group.add(claw);
      }
      // dirt mound shown while burrowing (hidden by default)
      var mound = new THREE.Mesh(new THREE.ConeGeometry(s * 1.4, s * 0.9, 8),
        new THREE.MeshStandardMaterial({ color: def.color, roughness: 1, flatShading: true }));
      mound.rotation.x = Math.PI; mound.position.y = s * 0.45; mound.visible = false; group.add(mound);
      group.userData.mound = mound; group.userData.diggerBody = [dbody, snout, de];
      hitbox = dbody;
    } else if (type === "nibbler") {
      var nb = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), bodyMat);
      nb.scale.set(1.2, 0.8, 1.3); nb.position.y = s * 0.6; group.add(nb);
      var ne1 = new THREE.Mesh(new THREE.SphereGeometry(s * 0.2, 6, 6), eyeMat); ne1.position.set(-s * 0.28, s * 0.75, s * 0.7); group.add(ne1);
      var ne2 = new THREE.Mesh(new THREE.SphereGeometry(s * 0.2, 6, 6), eyeMat); ne2.position.set(s * 0.28, s * 0.75, s * 0.7); group.add(ne2);
      for (var nl = -1; nl <= 1; nl += 2) {
        var nleg = new THREE.Mesh(new THREE.BoxGeometry(s * 0.14, s * 0.5, s * 0.14), bodyMat);
        nleg.position.set(nl * s * 0.5, s * 0.25, 0); group.add(nleg);
      }
      group.userData.legs = group.children.slice(-2);
      hitbox = nb;
    } else {
      // Bipeds: trooper, brute, sentinel, stalker
      var torso = new THREE.Mesh(new THREE.BoxGeometry(s * 1.1, s * 1.4, s * 0.7), bodyMat);
      torso.position.y = s * 1.4; group.add(torso);
      var head = new THREE.Mesh(new THREE.BoxGeometry(s * 0.7, s * 0.7, s * 0.7), bodyMat);
      head.position.y = s * 2.4; group.add(head);
      var eyeL = new THREE.Mesh(new THREE.BoxGeometry(s * 0.5, s * 0.15, s * 0.1), eyeMat);
      eyeL.position.set(0, s * 2.45, s * 0.36); group.add(eyeL);
      var legGeo = new THREE.BoxGeometry(s * 0.4, s * 1.2, s * 0.4);
      var legL = new THREE.Mesh(legGeo, bodyMat); legL.position.set(-s * 0.35, s * 0.6, 0); group.add(legL);
      var legR = new THREE.Mesh(legGeo, bodyMat); legR.position.set(s * 0.35, s * 0.6, 0); group.add(legR);
      var armGeo = new THREE.BoxGeometry(s * 0.3, s * 1.1, s * 0.3);
      var armL = new THREE.Mesh(armGeo, bodyMat); armL.position.set(-s * 0.75, s * 1.5, 0); group.add(armL);
      var armR = new THREE.Mesh(armGeo, bodyMat); armR.position.set(s * 0.75, s * 1.5, 0); group.add(armR);
      if (type === "sentinel") {
        var shield = new THREE.Mesh(new THREE.BoxGeometry(s * 1.6, s * 2.2, s * 0.2),
          new THREE.MeshStandardMaterial({ color: def.eye, emissive: def.eye, emissiveIntensity: 0.4, transparent: true, opacity: 0.55 }));
        shield.position.set(0, s * 1.6, s * 0.7); group.add(shield);
      }
      hitbox = torso;
      group.userData.legs = [legL, legR];
    }

    group.position.set(x, 0, z);
    this.scene.add(group);

    var enemy = {
      id: G.util.uid(), type: type, def: def, group: group, hitbox: hitbox,
      hp: this._scaleHp(def.hp, tier || 1), maxHp: this._scaleHp(def.hp, tier || 1),
      x: x, z: z, attackCd: Math.random() * (def.shootCd || 1),
      hover: def.hover, radius: def.size * 0.9, walk: Math.random() * 10,
      dead: false, tier: tier || 1, isAdd: false, elite: false, boss: null,
      arm: 0, charmed: false, charmT: 0,
      underground: false, burrowState: "surface", burrowCd: G.util.rand(2, 4),
    };
    hitbox.userData.enemyRef = enemy;
    this.enemies.push(enemy);
    return enemy;
  };

  // Beef up an enemy into an elite mini-boss (for hunt missions)
  EnemyManager.prototype.makeElite = function (type, x, z, tier) {
    var e = this.spawn(type, x, z, tier);
    e.elite = true;
    e.hp = e.maxHp = Math.round(e.maxHp * 6);
    e.def = Object.assign({}, e.def, { dmg: e.def.dmg * 1.4, score: e.def.score * 5, xp: e.def.xp * 6, name: "ELITE " + e.def.name });
    e.group.scale.setScalar(1.6);
    e.hitbox.material.emissive = new THREE.Color(0xffffff);
    e.hitbox.material.emissiveIntensity = 0.3;
    this._rebuildHitMeshes();
    return e;
  };

  // ---- Boss ----
  EnemyManager.prototype.spawnBoss = function (bossId, x, z, tier) {
    var cfg = BOSSES[bossId];
    var group = new THREE.Group();
    var s = cfg.size;
    var bodyMat = new THREE.MeshStandardMaterial({ color: cfg.color, metalness: 0.4, roughness: 0.5, flatShading: true });
    var eyeMat = new THREE.MeshBasicMaterial({ color: cfg.eye });

    var core = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), bodyMat);
    core.position.y = s + 2; group.add(core);
    // menacing crown of spikes
    for (var k = 0; k < 8; k++) {
      var sp = new THREE.Mesh(new THREE.ConeGeometry(s * 0.25, s * 1.2, 5), bodyMat);
      var a = (k / 8) * Math.PI * 2;
      sp.position.set(Math.cos(a) * s * 1.1, s + 2, Math.sin(a) * s * 1.1);
      sp.rotation.z = Math.PI / 2; sp.rotation.y = -a; group.add(sp);
    }
    var eye = new THREE.Mesh(new THREE.SphereGeometry(s * 0.5, 16, 16), eyeMat);
    eye.position.set(0, s + 2, s * 0.9); group.add(eye);
    // legs / base
    for (var lg = 0; lg < 4; lg++) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.25, s * 0.4, s * 1.6, 6), bodyMat);
      var la = (lg / 4) * Math.PI * 2 + 0.4;
      leg.position.set(Math.cos(la) * s * 0.9, s * 0.8, Math.sin(la) * s * 0.9);
      group.add(leg);
    }
    var light = new THREE.PointLight(cfg.eye, 2, 60); light.position.y = s + 2; group.add(light);

    // Mind-beam boss gets a psychic halo
    var mouth = null;
    if (cfg.kind === "mind") {
      var halo = new THREE.Mesh(new THREE.TorusGeometry(s * 1.4, 0.15, 8, 24), eyeMat);
      halo.rotation.x = Math.PI / 2; halo.position.y = s + 2; group.add(halo);
    }
    // Giant nibbler: a huge maw as the weak point (its own hitbox)
    if (cfg.kind === "leaper") {
      var maw = new THREE.Mesh(new THREE.SphereGeometry(s * 0.7, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
        new THREE.MeshStandardMaterial({ color: 0x220808, emissive: 0xff2200, emissiveIntensity: 0.5, side: THREE.DoubleSide }));
      maw.rotation.x = Math.PI * 0.72; maw.position.set(0, s + 1.4, s * 0.92);
      group.add(maw); mouth = maw;
      // fangs
      for (var fg = 0; fg < 6; fg++) {
        var fang = new THREE.Mesh(new THREE.ConeGeometry(s * 0.09, s * 0.4, 4), new THREE.MeshStandardMaterial({ color: 0xffffff }));
        var fa = (fg / 6) * Math.PI * 2;
        fang.position.set(Math.cos(fa) * s * 0.5, s + 1.4, s * 0.95 + Math.sin(fa) * s * 0.2);
        group.add(fang);
      }
    }

    group.position.set(x, 0, z);
    this.scene.add(group);

    var hp = Math.round(cfg.hp * G.progression.diff().hp);
    var enemy = {
      id: G.util.uid(), type: "boss", def: { name: cfg.name, dmg: this._scaleDmg(30), score: cfg.score, xp: cfg.xp, size: s, range: 6 },
      group: group, hitbox: core, hp: hp, maxHp: hp, x: x, z: z,
      attackCd: 2, hover: 0, radius: s * 1.1, walk: 0, dead: false, tier: tier || 1,
      isAdd: false, elite: false, extraHits: [], mouth: mouth, mouthOpen: false,
      leapState: "ground", leapT: 2.5, airY: 0, shadow: null,
      boss: { cfg: cfg, id: bossId, mode: 0, modeT: 0, phase: 1, eye: eye, core: core, light: light },
    };
    core.userData.enemyRef = enemy;
    if (mouth) { mouth.userData.enemyRef = enemy; mouth.userData.weak = true; enemy.extraHits = [mouth]; }
    this.enemies.push(enemy);
    this.boss = enemy;
    this._rebuildHitMeshes();
    G.hud.showBoss(cfg.name, 1);
    return enemy;
  };

  EnemyManager.prototype._rebuildHitMeshes = function () {
    // Burrowed diggers are underground and cannot be shot.
    var out = [];
    this.enemies.forEach(function (e) {
      if (e.dead || e.underground) return;
      out.push(e.hitbox);
      if (e.extraHits) e.extraHits.forEach(function (m) { out.push(m); });
    });
    this.hitMeshes = out;
  };

  // ---- Anti-intelligence (Discord Beam) charm ----
  EnemyManager.prototype.charm = function (enemy, duration) {
    if (!enemy || enemy.dead || enemy.boss) return;
    enemy.charmed = true;
    enemy.charmT = duration || 12;
    // tint it friendly-green
    if (enemy.hitbox && enemy.hitbox.material && enemy.hitbox.material.emissive) {
      enemy._origEmissive = enemy.hitbox.material.emissive.getHex();
      enemy.hitbox.material.emissive.setHex(0x33ff66);
      enemy.hitbox.material.emissiveIntensity = 0.6;
    }
    if (!enemy._charmAura) {
      var aura = new THREE.Mesh(new THREE.TorusGeometry(enemy.def.size * 1.5, 0.09, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0x33ff66 }));
      aura.rotation.x = Math.PI / 2; aura.position.y = enemy.def.size * 1.2;
      enemy.group.add(aura); enemy._charmAura = aura;
    }
    G.audio.pickup();
  };
  EnemyManager.prototype._uncharm = function (enemy) {
    enemy.charmed = false; enemy.charmT = 0;
    if (enemy.hitbox && enemy.hitbox.material && enemy.hitbox.material.emissive) {
      enemy.hitbox.material.emissive.setHex(enemy._origEmissive || 0x000000);
      enemy.hitbox.material.emissiveIntensity = enemy.elite ? 0.3 : 0;
    }
    if (enemy._charmAura) { enemy.group.remove(enemy._charmAura); enemy._charmAura.geometry.dispose(); enemy._charmAura.material.dispose(); enemy._charmAura = null; }
  };

  // Nearest live enemy to `e` (optionally excluding charmed ones), skipping bosses.
  EnemyManager.prototype._nearestOther = function (e, excludeCharmed) {
    var best = null, bd = Infinity;
    for (var i = 0; i < this.enemies.length; i++) {
      var o = this.enemies[i];
      if (o === e || o.dead || o.boss) continue;
      if (excludeCharmed && o.charmed) continue;
      var dx = o.x - e.x, dz = o.z - e.z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  };
  // Nearest charmed enemy within range (normal foes get distracted by it).
  EnemyManager.prototype._nearestCharmed = function (e, range) {
    var best = null, bd = range * range;
    for (var i = 0; i < this.enemies.length; i++) {
      var o = this.enemies[i];
      if (o === e || o.dead || !o.charmed) continue;
      var dx = o.x - e.x, dz = o.z - e.z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  };
  // Who is this enemy currently fighting? (player, or another alien via charm)
  EnemyManager.prototype._resolveTarget = function (e, playerPos) {
    if (e.charmed) {
      var t = this._nearestOther(e, true);
      if (t) return { x: t.x, z: t.z, isPlayer: false, ref: t };
      return { x: playerPos.x, z: playerPos.z, isPlayer: true };
    }
    // Psion/Healer keep their player-centric abilities; others get distracted.
    if (e.type !== "psion" && e.type !== "healer") {
      var c = this._nearestCharmed(e, 26);
      if (c) return { x: c.x, z: c.z, isPlayer: false, ref: c };
    }
    return { x: playerPos.x, z: playerPos.z, isPlayer: true };
  };

  // amount already includes weapon/perk mult. dir = incoming shot direction.
  // silent = suppress the per-hit sound (used by the continuous phaser beam).
  EnemyManager.prototype.damage = function (enemy, amount, hitPoint, dir, silent) {
    if (enemy.dead) return { killed: false };

    // Sentinel frontal shield
    if (enemy.def.shield && dir && !enemy.boss) {
      var fwd = new THREE.Vector3(Math.sin(enemy.group.rotation.y), 0, Math.cos(enemy.group.rotation.y));
      var incoming = new THREE.Vector3(-dir.x, 0, -dir.z).normalize();
      if (fwd.dot(incoming) > 0.35) amount *= enemy.def.shield; // hitting the shield front
    }

    enemy.hp -= amount;
    if (enemy.hitbox.material.emissive) {
      enemy.hitbox.material.emissive = new THREE.Color(0xffffff);
      enemy.hitbox.material.emissiveIntensity = 0.7;
      var hb = enemy.hitbox;
      setTimeout(function () { if (hb.material) hb.material.emissiveIntensity = enemy.elite ? 0.3 : 0; }, 60);
    }
    if (enemy.boss) G.hud.showBoss(enemy.boss.cfg.name, Math.max(0, enemy.hp / enemy.maxHp));

    if (enemy.hp <= 0) { this._kill(enemy); return { killed: true, enemy: enemy }; }
    if (!silent) G.audio.hit();
    return { killed: false, enemy: enemy };
  };

  EnemyManager.prototype._kill = function (enemy) {
    enemy.dead = true;
    var big = enemy.boss || enemy.elite;
    this._burst(enemy.group.position, enemy.def.color || 0xffaa33, big ? 60 : (enemy.type === "brute" ? 26 : 14));
    G.audio.explosion();
    if (enemy.boss) {
      G.hud.hideBoss(); this.boss = null;
      // clean up special-boss visuals + release any effects on the player
      this._clearPsionBeam(enemy); this._clearShadow(enemy);
      G.hud.weakPoint(false); G.player.releaseMindLock();
    }
    // Psion: clean up its mind-beam and release the player if it was channeling
    if (enemy.type === "psion") { this._clearPsionBeam(enemy); if (enemy.channel > 0) G.player.releaseMindLock(); }
    // Revenant: split into smaller foes on death
    if (enemy.def.split && !enemy.isSplit) {
      var sp = enemy.def.split, px = enemy.x, pz = enemy.z, tier = enemy.tier, self = this;
      for (var q = 0; q < sp.count; q++) {
        var a = (q / sp.count) * Math.PI * 2;
        var child = this.spawn(sp.type, px + Math.cos(a) * 2, pz + Math.sin(a) * 2, tier);
        child.isSplit = true; child.isAdd = true;
      }
    }
    this.scene.remove(enemy.group);
    this._disposeGroup(enemy.group);
    var i = this.enemies.indexOf(enemy);
    if (i >= 0) this.enemies.splice(i, 1);
    this._rebuildHitMeshes();
  };

  EnemyManager.prototype._burst = function (pos, color, count) {
    for (var i = 0; i < count; i++) {
      var geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
      var mat = new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? color : 0xffdd88 });
      var m = new THREE.Mesh(geo, mat);
      m.position.copy(pos); m.position.y += 1;
      this.scene.add(m);
      this._particles.push({ mesh: m, vx: G.util.rand(-8, 8), vy: G.util.rand(3, 12), vz: G.util.rand(-8, 8), life: G.util.rand(0.4, 0.9) });
    }
  };

  EnemyManager.prototype._shootProj = function (from, dir, speed, dmg, color, gravity, splash) {
    var geo = new THREE.SphereGeometry(0.28, 8, 8);
    var mat = new THREE.MeshBasicMaterial({ color: color || 0x66ffff });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.projectiles.push({ mesh: mesh, vx: dir.x * speed, vy: dir.y * speed, vz: dir.z * speed, dmg: dmg, life: 5, gravity: !!gravity, splash: splash || 0 });
    G.audio.shoot("rifle");
  };

  EnemyManager.prototype._enemyShoot = function (enemy, playerPos) {
    var from = enemy.group.position.clone(); from.y += enemy.def.size * 1.4;
    var dir = new THREE.Vector3(playerPos.x - from.x, playerPos.y - from.y, playerPos.z - from.z);
    var dist = dir.length(); dir.normalize();
    if (enemy.def.projGravity) {
      // lob: add vertical component scaled by distance
      dir.y += G.util.clamp(dist / 120, 0.15, 0.6);
      dir.normalize();
    }
    dir.x += G.util.rand(-0.03, 0.03); dir.y += G.util.rand(-0.02, 0.02); dir.z += G.util.rand(-0.03, 0.03);
    dir.normalize();
    this._shootProj(from, dir, enemy.def.projSpeed || 55, this._scaleDmg(enemy.def.dmg), enemy.def.projColor, enemy.def.projGravity, enemy.def.splash);
  };

  EnemyManager.prototype._bomberBlow = function (enemy, tgt, hurt) {
    var pos = enemy.group.position.clone();
    this._burst(pos, 0xffaa33, 30);
    G.audio.explosion();
    var r = enemy.def.bomb.radius;
    var dx = tgt.x - pos.x, dz = tgt.z - pos.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    if (d < r) hurt(this._scaleDmg(enemy.def.dmg) * (1 - d / r));
    var light = new THREE.PointLight(0xffaa33, 6, 26); light.position.copy(pos); this.scene.add(light);
    var self = this; setTimeout(function () { self.scene.remove(light); }, 140);
    this._kill(enemy);
  };

  // ---- Digger: burrow underground to close distance safely, then surface ----
  EnemyManager.prototype._updateDigger = function (e, dt, dist, nx, nz, sepx, sepz, hurt) {
    var bd = e.def.burrow;
    if (e.burrowState === "under") {
      // slower while burrowed, untargetable, tunnels straight toward the target
      e.x += nx * e.def.speed * bd.underSpeed * dt;
      e.z += nz * e.def.speed * bd.underSpeed * dt;
      e.burrowT -= dt;
      if (e.burrowT <= 0) this._diggerSurface(e);
    } else {
      if (dist > e.def.range) { e.x += (nx * e.def.speed + sepx * 2) * dt; e.z += (nz * e.def.speed + sepz * 2) * dt; }
      else { e.attackCd -= dt; if (e.attackCd <= 0) { e.attackCd = 1.0; hurt(this._scaleDmg(e.def.dmg)); } }
      e.burrowCd -= dt;
      if (e.burrowCd <= 0 && dist > 7) this._diggerBurrow(e, bd.under);
    }
  };
  EnemyManager.prototype._diggerBurrow = function (e, dur) {
    e.underground = true; e.burrowState = "under"; e.burrowT = dur;
    if (e.group.userData.diggerBody) e.group.userData.diggerBody.forEach(function (m) { m.visible = false; });
    if (e.group.userData.mound) e.group.userData.mound.visible = true;
    this._burst(e.group.position, e.def.color, 12);
    G.audio.hit();
    this._rebuildHitMeshes();
  };
  EnemyManager.prototype._diggerSurface = function (e) {
    e.underground = false; e.burrowState = "surface"; e.burrowCd = e.def.burrow.cd; e.attackCd = 0.4;
    if (e.group.userData.diggerBody) e.group.userData.diggerBody.forEach(function (m) { m.visible = true; });
    if (e.group.userData.mound) e.group.userData.mound.visible = false;
    this._burst(e.group.position, e.def.color, 16);
    G.audio.hit();
    this._rebuildHitMeshes();
  };

  // ---- Psion: channel a mind-beam that roots + drains the player ----
  EnemyManager.prototype._updatePsion = function (e, dt, playerPos, dist, nx, nz, sepx, sepz) {
    if (e.channel === undefined) { e.channel = 0; e.channelCd = e.def.channel.cd * 0.6; e.windup = 0; }
    var ch = e.def.channel;

    // A charmed Psion stops channeling the player and just drifts toward its foes.
    if (e.charmed) {
      var t = this._nearestOther(e, true);
      if (t) { var ddx = t.x - e.x, ddz = t.z - e.z, dd = Math.sqrt(ddx * ddx + ddz * ddz) || 1; e.x += ddx / dd * e.def.speed * dt; e.z += ddz / dd * e.def.speed * dt; }
      if (e.channel > 0) { e.channel = 0; this._clearPsionBeam(e); G.player.releaseMindLock(); }
      return;
    }

    if (e.channel > 0) {
      // Channeling: hold position, telegraph then drain.
      e.channel -= dt;
      var from = new THREE.Vector3(e.x, G.world.groundHeight(e.x, e.z) + e.hover + e.def.size * 1.3, e.z);
      var to = new THREE.Vector3(playerPos.x, playerPos.y, playerPos.z);
      if (e.windup > 0) {
        e.windup -= dt;
        this._updatePsionBeam(e, from, to, false); // charging telegraph
      } else {
        // active drain: root + damage the player
        G.player.mindLock(this._scaleDmg(ch.dps) * dt, from);
        this._updatePsionBeam(e, from, to, true);
      }
      if (e.channel <= 0) { e.channel = 0; e.channelCd = ch.cd; this._clearPsionBeam(e); if (e.windup <= 0) G.player.releaseMindLock(); }
    } else {
      // Reposition to a psychic stand-off range, then re-channel.
      if (dist > 26) { e.x += (nx * e.def.speed + sepx) * dt; e.z += (nz * e.def.speed + sepz) * dt; }
      else if (dist < 16) { e.x += (-nx * e.def.speed + sepx) * dt; e.z += (-nz * e.def.speed + sepz) * dt; }
      else { e.x += (-nz * e.def.speed * 0.4 + sepx) * dt; e.z += (nx * e.def.speed * 0.4 + sepz) * dt; }
      e.channelCd -= dt;
      if (e.channelCd <= 0 && dist < e.def.range && dist > 8) {
        e.channel = ch.time; e.windup = ch.windup;
        G.audio.warp();
      }
    }
    // visuals
    if (e.group.userData.halo) e.group.userData.halo.rotation.z += dt * (e.channel > 0 ? 8 : 2);
    if (e.group.userData.psionEye) e.group.userData.psionEye.material.color.setHex(e.channel > 0 && e.windup <= 0 ? 0xffffff : e.def.eye);
  };

  EnemyManager.prototype._updatePsionBeam = function (e, a, b, active) {
    if (!e.beamMesh) {
      var mat = new THREE.MeshBasicMaterial({ color: 0xcc66ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
      e.beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), mat);
      this.scene.add(e.beamMesh);
    }
    e.beamMesh.visible = true;
    var radius = active ? 0.16 + Math.abs(Math.sin(G.game.time * 22)) * 0.06 : 0.05 + Math.abs(Math.sin(G.game.time * 30)) * 0.05;
    e.beamMesh.material.opacity = active ? 0.8 : 0.35;
    e.beamMesh.material.color.setHex(active ? 0xff66ff : 0x8844ff);
    this._orientBeam(e.beamMesh, a, b, radius);
  };

  EnemyManager.prototype._clearPsionBeam = function (e) {
    if (e.beamMesh) { this.scene.remove(e.beamMesh); e.beamMesh.geometry.dispose(); e.beamMesh.material.dispose(); e.beamMesh = null; }
  };

  // Orient a unit Y-cylinder to span from a -> b, with the given radius.
  EnemyManager.prototype._orientBeam = function (mesh, a, b, radius) {
    var dirv = new THREE.Vector3().subVectors(b, a);
    var len = dirv.length() || 0.001;
    mesh.position.copy(a).addScaledVector(dirv, 0.5);
    mesh.scale.set(radius, len, radius);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirv.normalize());
  };

  // ---- Main update ----
  EnemyManager.prototype.update = function (dt, playerPos, onDamage) {
    var i, e;
    var now = G.game.time;

    for (i = 0; i < this.enemies.length; i++) {
      e = this.enemies[i];
      if (e.dead) continue;

      // charm countdown (Discord Beam)
      if (e.charmed) { e.charmT -= dt; if (e.charmT <= 0) this._uncharm(e); }

      // separation from other enemies
      var sepx = 0, sepz = 0;
      for (var j = 0; j < this.enemies.length; j++) {
        if (j === i) continue; var o = this.enemies[j]; if (o.dead) continue;
        var ox = e.x - o.x, oz = e.z - o.z; var od = ox * ox + oz * oz;
        if (od < 9 && od > 0.001) { var d2 = Math.sqrt(od); sepx += ox / d2; sepz += oz / d2; }
      }

      // Who is this enemy fighting? (player by default; another alien if charmed/distracted)
      var tgt = this._resolveTarget(e, playerPos);
      var dx = tgt.x - e.x, dz = tgt.z - e.z;
      var dist = Math.sqrt(dx * dx + dz * dz) || 0.0001;
      var nx = dx / dist, nz = dz / dist;
      var self = this;
      var hurt = function (dmg) {
        if (tgt.isPlayer) onDamage(dmg);
        else if (tgt.ref && !tgt.ref.dead) { var r = self.damage(tgt.ref, dmg, tgt.ref.group.position, null, true); if (r.killed) G.game.onKill(tgt.ref, false); }
      };

      if (e.boss) { this._updateBoss(e, dt, playerPos, dist, nx, nz, onDamage); }
      else if (e.type === "healer") {
        if (dist < 20) { e.x += (-nx * e.def.speed + sepx * 2) * dt; e.z += (-nz * e.def.speed + sepz * 2) * dt; }
        else { e.x += (nx * e.def.speed * 0.5 + sepx) * dt; e.z += (nz * e.def.speed * 0.5 + sepz) * dt; }
        e.arm += dt;
        if (e.arm > 0.5 && !e.charmed) {
          e.arm = 0;
          for (var h = 0; h < this.enemies.length; h++) {
            var a = this.enemies[h]; if (a === e || a.dead || a.boss || a.charmed) continue;
            var hdx = a.x - e.x, hdz = a.z - e.z;
            if (hdx * hdx + hdz * hdz < e.def.heal.radius * e.def.heal.radius) a.hp = Math.min(a.maxHp, a.hp + e.def.heal.rate * 0.5);
          }
        }
        if (e.group.userData.ring) e.group.userData.ring.rotation.z += dt * 2;
      } else if (e.type === "digger") {
        this._updateDigger(e, dt, dist, nx, nz, sepx, sepz, hurt);
      } else if (e.type === "bomber") {
        e.x += (nx * e.def.speed + sepx * 2) * dt; e.z += (nz * e.def.speed + sepz * 2) * dt;
        if (e.group.userData.glow) e.group.userData.glow.material.opacity = 0.35 + Math.abs(Math.sin(now * 8)) * 0.4;
        if (dist <= e.def.range) { this._bomberBlow(e, tgt, hurt); continue; }
      } else if (e.type === "psion") {
        this._updatePsion(e, dt, playerPos, dist, nx, nz, sepx, sepz);
      } else if (e.def.stationary) {
        e.attackCd -= dt;
        if (e.attackCd <= 0 && dist <= e.def.range) { e.attackCd = e.def.shootCd; if (tgt.isPlayer) this._enemyShoot(e, playerPos); else hurt(this._scaleDmg(e.def.dmg)); }
        if (e.group.userData.barrel) e.group.userData.barrel.position.z = e.def.size * 0.4;
      } else if (e.def.melee) {
        if (dist > e.def.range) {
          var wob = (e.type === "stalker" || e.type === "wisp" || e.type === "jiggler" || e.type === "nibbler");
          var jitter = wob ? Math.sin(now * 6 + e.id) * (e.type === "wisp" ? 4.5 : e.type === "jiggler" ? 3.5 : 3) : 0;
          e.x += (nx * e.def.speed + sepx * 2 - nz * jitter * dt) * dt;
          e.z += (nz * e.def.speed + sepz * 2 + nx * jitter * dt) * dt;
        } else { e.attackCd -= dt; if (e.attackCd <= 0) { e.attackCd = e.type === "nibbler" ? 0.6 : 1.0; hurt(this._scaleDmg(e.def.dmg)); } }
      } else {
        // ranged (trooper, spitter, sentinel)
        var pref = 22;
        if (dist > e.def.range) { e.x += (nx * e.def.speed + sepx * 2) * dt; e.z += (nz * e.def.speed + sepz * 2) * dt; }
        else if (dist < pref) { e.x += (-nx * e.def.speed * 0.7 + sepx * 2) * dt; e.z += (-nz * e.def.speed * 0.7 + sepz * 2) * dt; }
        else { e.x += sepx * dt; e.z += sepz * dt; }
        e.attackCd -= dt;
        if (e.attackCd <= 0 && dist <= e.def.range) { e.attackCd = e.def.shootCd; if (tgt.isPlayer) this._enemyShoot(e, playerPos); else hurt(this._scaleDmg(e.def.dmg)); }
      }

      if (!e.def.stationary && !e.boss && !e.underground) { var col = G.world.collide(e.x, e.z, e.radius); e.x = col.x; e.z = col.z; }

      // place + face (toward current target)
      var gy = G.world.groundHeight(e.x, e.z);
      e.group.position.x = e.x; e.group.position.z = e.z;
      if (e.type === "wisp" && e.group.userData.glow) { e.group.userData.glow.material.opacity = 0.2 + Math.abs(Math.sin(now * 10 + e.id)) * 0.35; e.group.children[0].rotation.y += dt * 6; }
      if (e.type === "jiggler" && e.group.userData.blob) {
        var wobs = 1 + Math.sin(now * 12 + e.id) * 0.18;
        e.group.userData.blob.scale.set(1.1 / wobs, 0.85 * wobs, 1.1 / wobs);
      }
      if (e.hover) { e.group.position.y = gy + e.hover + Math.sin(now * 3 + e.id) * 0.3; e.group.rotation.y = Math.atan2(dx, dz); e.group.rotation.x = Math.sin(now * 8 + e.id) * 0.08; }
      else {
        e.group.position.y = gy; e.group.rotation.y = Math.atan2(dx, dz);
        if (e.type === "jiggler") e.group.rotation.z = Math.sin(now * 9 + e.id) * 0.25;
        if (e.group.userData.mound) e.group.userData.mound.position.y = e.def.size * 0.45 + Math.abs(Math.sin(now * 8 + e.id)) * 0.2;
        if (e.group.userData.legs && !e.def.stationary && !e.underground) {
          e.walk += dt * e.def.speed * 1.6; var sw = Math.sin(e.walk) * 0.5;
          e.group.userData.legs[0].rotation.x = sw; e.group.userData.legs[1].rotation.x = -sw;
        }
      }
    }

    this._updateProjectiles(dt, playerPos, onDamage);
    this._updateParticles(dt);
  };

  EnemyManager.prototype._updateBoss = function (e, dt, playerPos, dist, nx, nz, onDamage) {
    var b = e.boss;
    // phase by hp
    var frac = e.hp / e.maxHp;
    var phases = b.cfg.phases || 2;
    b.phase = Math.max(1, Math.ceil(frac * phases)) ;
    var speedUp = 1 + (phases - b.phase) * 0.5;

    if (b.cfg.kind === "mind") { this._updateMindBoss(e, dt, playerPos, dist, nx, nz, speedUp, onDamage); return; }
    if (b.cfg.kind === "leaper") { this._updateLeaperBoss(e, dt, playerPos, dist, nx, nz, speedUp, onDamage); return; }

    // slow approach, keep some distance
    if (dist > 16) { e.x += nx * 3.2 * speedUp * dt; e.z += nz * 3.2 * speedUp * dt; }
    else if (dist < 10) { e.x -= nx * 2 * dt; e.z -= nz * 2 * dt; }
    var col = G.world.collide(e.x, e.z, e.radius); e.x = col.x; e.z = col.z;

    // attack cycle: volley -> summon -> slam
    b.modeT -= dt;
    if (b.modeT <= 0) {
      b.mode = (b.mode + 1) % 3;
      b.modeT = (2.4 / (b.cfg.cadence)) / speedUp;
      var from = e.group.position.clone(); from.y += e.def.size + 2;
      if (b.mode === 0) {
        // radial volley aimed near player
        var base = Math.atan2(playerPos.x - e.x, playerPos.z - e.z);
        for (var a = -3; a <= 3; a++) {
          var ang = base + a * 0.18;
          var dir = new THREE.Vector3(Math.sin(ang), 0.05, Math.cos(ang));
          this._shootProj(from, dir, 44, this._scaleDmg(16), b.cfg.eye, false, 0);
        }
      } else if (b.mode === 1) {
        // summon adds
        var n = 2 + b.phase;
        for (var s = 0; s < n; s++) {
          var sa = Math.random() * Math.PI * 2, sd = G.util.rand(8, 16);
          this.spawnAt(b.cfg.adds, e.x + Math.cos(sa) * sd, e.z + Math.sin(sa) * sd, e.tier);
        }
      } else {
        // slam: damage if player close
        if (dist < 12) onDamage(this._scaleDmg(34));
        this._burst(e.group.position, b.cfg.eye, 24);
        G.audio.explosion();
      }
    }

    var gy = G.world.groundHeight(e.x, e.z);
    e.group.position.x = e.x; e.group.position.z = e.z; e.group.position.y = gy;
    e.group.rotation.y = Math.atan2(playerPos.x - e.x, playerPos.z - e.z);
    if (b.core) b.core.rotation.y += dt * 0.6;
    if (b.eye) b.eye.material.color.setHex(b.phase >= 2 ? b.cfg.eye : 0xff2222);
  };

  // ---- Mind-beam boss: channels a mass psychic lock (roots + drains). ----
  EnemyManager.prototype._updateMindBoss = function (e, dt, playerPos, dist, nx, nz, speedUp, onDamage) {
    var b = e.boss, cfg = b.cfg;
    // Lead with the signature mind-beam (mode 2 -> first cycle rolls to mode 0).
    if (b.channel === undefined) { b.channel = 0; b.windup = 0; b.modeT = 2.5; b.mode = 2; }

    if (b.channel > 0) {
      b.channel -= dt;
      var from = new THREE.Vector3(e.x, G.world.groundHeight(e.x, e.z) + e.def.size + 2, e.z);
      var to = new THREE.Vector3(playerPos.x, playerPos.y, playerPos.z);
      if (b.windup > 0) { b.windup -= dt; this._updatePsionBeam(e, from, to, false); }
      else { G.player.mindLock(this._scaleDmg(cfg.mindDps) * dt, from); this._updatePsionBeam(e, from, to, true); }
      if (b.channel <= 0) { b.channel = 0; this._clearPsionBeam(e); if (b.windup <= 0) G.player.releaseMindLock(); }
    } else {
      // hover at range, cycle: mind-beam -> summon psions -> volley
      if (dist > 22) { e.x += nx * 3 * speedUp * dt; e.z += nz * 3 * speedUp * dt; }
      else if (dist < 14) { e.x -= nx * 2 * dt; e.z -= nz * 2 * dt; }
      var col = G.world.collide(e.x, e.z, e.radius); e.x = col.x; e.z = col.z;
      b.modeT -= dt;
      if (b.modeT <= 0) {
        b.mode = (b.mode + 1) % 3; b.modeT = (3.0 / cfg.cadence) / speedUp;
        var from2 = e.group.position.clone(); from2.y += e.def.size + 2;
        if (b.mode === 0) { b.channel = cfg.mindTime; b.windup = cfg.mindWindup; G.audio.warp(); }
        else if (b.mode === 1) { var n = 2 + b.phase; for (var s = 0; s < n; s++) { var sa = Math.random() * Math.PI * 2, sd = G.util.rand(10, 18); this.spawnAt(cfg.adds, e.x + Math.cos(sa) * sd, e.z + Math.sin(sa) * sd, e.tier); } }
        else { var base = Math.atan2(playerPos.x - e.x, playerPos.z - e.z); for (var a = -3; a <= 3; a++) { var ang = base + a * 0.16; this._shootProj(from2, new THREE.Vector3(Math.sin(ang), 0.05, Math.cos(ang)), 46, this._scaleDmg(15), cfg.eye, false, 0); } }
      }
    }
    var gy = G.world.groundHeight(e.x, e.z);
    e.group.position.set(e.x, gy, e.z);
    e.group.rotation.y = Math.atan2(playerPos.x - e.x, playerPos.z - e.z);
    if (b.core) b.core.rotation.y += dt * (b.channel > 0 ? 3 : 0.6);
  };

  // ---- Giant Night Nibbler: leap into the sky, slam down. Weak point = mouth,
  //      exposed while roaring (pre-leap) and while stunned (post-slam). ----
  EnemyManager.prototype._updateLeaperBoss = function (e, dt, playerPos, dist, nx, nz, speedUp, onDamage) {
    var b = e.boss, cfg = b.cfg;
    e.leapT -= dt;
    var gy = G.world.groundHeight(e.x, e.z);

    if (e.leapState === "ground") {
      // stalk the player
      if (dist > 10) { e.x += nx * 5 * speedUp * dt; e.z += nz * 5 * speedUp * dt; }
      var c0 = G.world.collide(e.x, e.z, e.radius); e.x = c0.x; e.z = c0.z;
      e.mouthOpen = false;
      if (e.leapT <= 0) { e.leapState = "roar"; e.leapT = 1.6; e.mouthOpen = true; G.audio.hurt(); }
    } else if (e.leapState === "roar") {
      // telegraph: mouth open (VULNERABLE), then jump
      e.mouthOpen = true;
      if (e.mouth) e.mouth.material.emissiveIntensity = 0.5 + Math.abs(Math.sin(G.game.time * 12)) * 0.6;
      if (e.leapT <= 0) { e.leapState = "air"; e.leapT = 1.5; e.mouthOpen = false; e.landX = playerPos.x; e.landZ = playerPos.z; this._makeShadow(e); G.audio.jump(); }
    } else if (e.leapState === "air") {
      // high in the sky, hard to hit; track landing spot toward the player
      e.airY = Math.min(60, e.airY + 120 * dt);
      e.landX += (playerPos.x - e.landX) * Math.min(1, dt * 1.5);
      e.landZ += (playerPos.z - e.landZ) * Math.min(1, dt * 1.5);
      if (e.shadow) { e.shadow.position.set(e.landX, G.world.groundHeight(e.landX, e.landZ) + 0.2, e.landZ); var sc = 1 + (e.leapT / 1.5) * 1.5; e.shadow.scale.setScalar(sc); }
      if (e.leapT <= 0) { e.leapState = "slam"; e.x = e.landX; e.z = e.landZ; }
    } else if (e.leapState === "slam") {
      // crash down; big AoE at the landing spot (dodge with a dash!)
      e.airY -= 200 * dt;
      if (e.airY <= 0) {
        e.airY = 0;
        this._burst(new THREE.Vector3(e.x, gy, e.z), cfg.eye, 40); G.audio.explosion();
        var ddx = playerPos.x - e.x, ddz = playerPos.z - e.z;
        if (Math.sqrt(ddx * ddx + ddz * ddz) < cfg.slamRadius) onDamage(this._scaleDmg(cfg.slamDmg));
        // spawn a few nibblers on impact
        for (var q = 0; q < 3; q++) { var qa = Math.random() * Math.PI * 2; this.spawnAt("nibbler", e.x + Math.cos(qa) * 4, e.z + Math.sin(qa) * 4, e.tier); }
        this._clearShadow(e);
        e.leapState = "stunned"; e.leapT = 2.4; e.mouthOpen = true;
      }
    } else if (e.leapState === "stunned") {
      // recovering: mouth open (VULNERABLE)
      e.mouthOpen = true;
      if (e.mouth) e.mouth.material.emissiveIntensity = 0.5 + Math.abs(Math.sin(G.game.time * 10)) * 0.6;
      if (e.leapT <= 0) { e.leapState = "ground"; e.leapT = 3.0 / cfg.cadence; e.mouthOpen = false; }
    }

    // HUD weak-point callout (only for the live boss)
    G.hud.weakPoint(!!e.mouthOpen);

    // place (rise while airborne)
    e.group.position.set(e.x, gy + e.airY, e.z);
    e.group.rotation.y = Math.atan2(playerPos.x - e.x, playerPos.z - e.z);
    // wobble like a giant nibbler
    e.group.rotation.z = Math.sin(G.game.time * 6) * 0.12;
    if (e.mouth && !e.mouthOpen) e.mouth.material.emissiveIntensity = 0.5;
  };

  EnemyManager.prototype._makeShadow = function (e) {
    if (e.shadow) return;
    var sh = new THREE.Mesh(new THREE.CircleGeometry(e.boss.cfg.slamRadius, 24),
      new THREE.MeshBasicMaterial({ color: 0xff3311, transparent: true, opacity: 0.4, side: THREE.DoubleSide }));
    sh.rotation.x = -Math.PI / 2; sh.position.set(e.landX, G.world.groundHeight(e.landX, e.landZ) + 0.2, e.landZ);
    this.scene.add(sh); e.shadow = sh;
  };
  EnemyManager.prototype._clearShadow = function (e) {
    if (e.shadow) { this.scene.remove(e.shadow); e.shadow.geometry.dispose(); e.shadow.material.dispose(); e.shadow = null; }
  };

  EnemyManager.prototype._updateProjectiles = function (dt, playerPos, onDamage) {
    for (var i = this.projectiles.length - 1; i >= 0; i--) {
      var p = this.projectiles[i];
      if (p.gravity) p.vy -= 22 * dt;
      p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
      p.life -= dt;
      var pdx = p.mesh.position.x - playerPos.x, pdy = p.mesh.position.y - playerPos.y, pdz = p.mesh.position.z - playerPos.z;
      var pd = pdx * pdx + pdy * pdy + pdz * pdz;
      var hitGround = p.mesh.position.y <= G.world.groundHeight(p.mesh.position.x, p.mesh.position.z);
      if (pd < 1.7) { onDamage(p.dmg); this._removeProj(i); continue; }
      if (p.life <= 0 || hitGround) {
        if (p.splash) {
          var d = Math.sqrt(pd);
          if (d < p.splash) onDamage(p.dmg * 0.6 * (1 - d / p.splash));
          this._burst(p.mesh.position, 0xaaff44, 8);
        }
        this._removeProj(i); continue;
      }
    }
  };

  EnemyManager.prototype._updateParticles = function (dt) {
    for (var i = this._particles.length - 1; i >= 0; i--) {
      var pa = this._particles[i];
      pa.vy -= 30 * dt;
      pa.mesh.position.x += pa.vx * dt; pa.mesh.position.y += pa.vy * dt; pa.mesh.position.z += pa.vz * dt;
      pa.mesh.rotation.x += dt * 6; pa.mesh.rotation.y += dt * 6; pa.life -= dt;
      if (pa.life <= 0 || pa.mesh.position.y < 0) {
        this.scene.remove(pa.mesh); pa.mesh.geometry.dispose(); pa.mesh.material.dispose(); this._particles.splice(i, 1);
      }
    }
  };

  EnemyManager.prototype._removeProj = function (i) {
    var p = this.projectiles[i];
    this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); this.projectiles.splice(i, 1);
  };

  EnemyManager.prototype.alive = function () { return this.enemies.length; };
  EnemyManager.prototype.aliveWave = function () { return this.enemies.filter(function (e) { return !e.isAdd; }).length; };
  EnemyManager.prototype.blips = function () {
    return this.enemies.map(function (e) {
      return { x: e.x, z: e.z, type: e.boss ? "boss" : (e.elite ? "elite" : "enemy") };
    });
  };
  EnemyManager.prototype.getElite = function () {
    for (var i = 0; i < this.enemies.length; i++) if (this.enemies[i].elite && !this.enemies[i].dead) return this.enemies[i];
    return null;
  };

  G.enemies = new EnemyManager();
})(window.GAME);
