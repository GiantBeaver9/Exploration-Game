/* ===================================================================
   weapons.js — weapon defs, first-person view models, fire logic.
   Applies progression unlocks + upgrades. Loadout = unlocked weapons.
   =================================================================== */
(function (G) {
  "use strict";
  var THREE = window.THREE;

  // Base definitions. Effective (scaled) copies are built each mission.
  var DEFS = [
    { id: "rifle",  name: "PULSE RIFLE",  type: "rifle",  auto: true,  damage: 24, mag: 30, reserve: 120, maxReserve: 240,
      rpm: 620, reload: 1.5, spread: 0.012, adsSpread: 0.003, pellets: 1, range: 300, color: 0x46e6ff, recoil: 0.014, kick: 0.05 },
    { id: "scatter", name: "SCATTER GUN", type: "shotgun", auto: false, damage: 12, mag: 6, reserve: 36, maxReserve: 72,
      rpm: 90, reload: 2.2, spread: 0.08, adsSpread: 0.05, pellets: 9, range: 60, color: 0xffcc44, recoil: 0.05, kick: 0.14 },
    { id: "smg",    name: "NEEDLER SMG",  type: "smg",     auto: true,  damage: 14, mag: 45, reserve: 200, maxReserve: 360,
      rpm: 900, reload: 1.6, spread: 0.03, adsSpread: 0.012, pellets: 1, range: 160, color: 0x55ff88, recoil: 0.009, kick: 0.03 },
    { id: "rail",   name: "RAILGUN",      type: "sniper",  auto: false, damage: 150, mag: 5, reserve: 24, maxReserve: 48,
      rpm: 55, reload: 2.6, spread: 0.02, adsSpread: 0.0002, pellets: 1, range: 600, color: 0xff3b5c, recoil: 0.06, kick: 0.2 },
    { id: "plasma", name: "NOVA LANCE",   type: "plasma",  auto: false, damage: 90, mag: 4, reserve: 16, maxReserve: 32,
      rpm: 48, reload: 3.0, spread: 0.004, adsSpread: 0.002, pellets: 1, range: 420, color: 0xaa66ff, recoil: 0.07, kick: 0.22, blast: 7 },
    // ARC PHASER: continuous beam. `damage` is damage-PER-SECOND. No reload —
    // instead it builds heat and overheats if held too long.
    { id: "phaser", name: "ARC PHASER",   type: "beam",    auto: true,  damage: 260, mag: 1, reserve: 0, maxReserve: 0,
      rpm: 1, reload: 0, spread: 0.005, adsSpread: 0.002, pellets: 1, range: 115, color: 0x66ffee, recoil: 0.002, kick: 0.02,
      heatUp: 0.34, heatDown: 0.55 },
    // RIOT SHOTGUN: full-auto scattergun — wider, faster, bigger mag than the Scatter Gun.
    { id: "autosg",  name: "RIOT SHOTGUN", type: "shotgun", auto: true,  damage: 11, mag: 10, reserve: 60, maxReserve: 120,
      rpm: 260, reload: 2.1, spread: 0.11, adsSpread: 0.07, pellets: 12, range: 55, color: 0xff8844, recoil: 0.035, kick: 0.1 },
    // THUMPER GL: lobbed grenade rounds that explode on impact with splash.
    { id: "gl",      name: "THUMPER GL",   type: "launcher", auto: false, damage: 120, mag: 4, reserve: 24, maxReserve: 48,
      rpm: 75, reload: 2.5, spread: 0.01, adsSpread: 0.006, pellets: 1, range: 260, color: 0x88ff55, recoil: 0.05, kick: 0.16, blast: 9 },
    // DISCORD BEAM (anti-intelligence): turns an alien against its own kind.
    // Only 3 charges per mission, never refilled. Precise single-target hitscan.
    { id: "antiintel", name: "DISCORD BEAM", type: "special", auto: false, damage: 0, mag: 0, reserve: 0, maxReserve: 0,
      rpm: 40, reload: 0, spread: 0, adsSpread: 0, pellets: 1, range: 320, color: 0x66ff88, recoil: 0.01, kick: 0.05,
      charmTime: 12, maxCharges: 3 },
  ];

  function WeaponSystem() {
    this.defs = DEFS;
    this.effDefs = [];
    this.state = [];
    this.loadout = [0];    // indices into effDefs that are unlocked
    this.current = 0;      // index into loadout
    this.cooldown = 0; this.reloadT = 0; this.reloading = false;
    this.ads = false; this.adsBlend = 0;
    this.recoilPitch = 0; this.kickZ = 0; this.bob = 0;
    this.group = null; this.viewModels = []; this.muzzle = null; this.muzzleT = 0;
    this.heat = 0; this.overheated = false; this.beamFiring = false;
    this.antiCharges = 3;   // DISCORD BEAM charges — per mission, not refillable
  }

  WeaponSystem.prototype.isBeam = function () { return this.def().type === "beam"; };
  WeaponSystem.prototype.canBeam = function () { return this.isBeam() && !this.overheated; };

  WeaponSystem.prototype._buildEff = function () {
    var P = G.progression;
    this.effDefs = DEFS.map(function (d) {
      var e = Object.assign({}, d);
      e.damage = d.damage * P.weaponDamageMul(d.id);
      e.mag = Math.round(d.mag * P.weaponMagMul(d.id));
      e.reserve = Math.round(d.reserve * P.reserveMul());
      e.maxReserve = Math.round(d.maxReserve * P.reserveMul());
      var handling = P.weaponHandlingMul(d.id);      // <1 = better
      e.rpm = d.rpm / handling;
      e.reload = d.reload * handling * P.reloadMul();
      return e;
    });
  };

  WeaponSystem.prototype.reset = function () {
    this._buildEff();
    this.state = this.effDefs.map(function (d) { return { mag: d.mag, reserve: d.reserve }; });
    // Loadout = unlocked weapons, in DEFS order
    var P = G.progression;
    this.loadout = [];
    for (var i = 0; i < DEFS.length; i++) if (P.isUnlocked(DEFS[i].id)) this.loadout.push(i);
    if (!this.loadout.length) this.loadout = [0];
    this.current = 0;
    this.cooldown = 0; this.reloadT = 0; this.reloading = false;
    this.recoilPitch = 0; this.kickZ = 0; this.bob = 0;
    this.heat = 0; this.overheated = false; this.beamFiring = false;
    // Refresh the anti-intel charges for the new mission (respecting upgrades).
    var aidx = this._defIndexById("antiintel");
    this.antiCharges = aidx >= 0 ? (this.effDefs[aidx].maxCharges || 3) : 3;
    this._rebuild();
    this._show();   // sync HUD weapon name / ammo / heat-bar visibility
  };

  WeaponSystem.prototype._defIndexById = function (id) {
    for (var i = 0; i < this.effDefs.length; i++) if (this.effDefs[i].id === id) return i;
    return -1;
  };
  WeaponSystem.prototype.isSpecial = function () { return this.def().type === "special"; };

  WeaponSystem.prototype._defIndex = function () { return this.loadout[this.current]; };
  WeaponSystem.prototype.def = function () { return this.effDefs[this._defIndex()]; };
  WeaponSystem.prototype.cur = function () { return this.state[this._defIndex()]; };

  WeaponSystem.prototype.init = function (camera) {
    this.camera = camera;
    this.group = new THREE.Group();
    camera.add(this.group);
  };

  WeaponSystem.prototype._rebuild = function () {
    if (!this.group) return;
    for (var i = this.group.children.length - 1; i >= 0; i--) this.group.remove(this.group.children[i]);
    this.viewModels = [];
    var self = this;
    this.effDefs.forEach(function (d, idx) {
      var g = self._buildModel(d);
      g.visible = (idx === self._defIndex());
      self.group.add(g); self.viewModels[idx] = g;
    });
    this.muzzle = this.viewModels[this._defIndex()] ? this.viewModels[this._defIndex()].userData.muzzle : null;
  };

  WeaponSystem.prototype._buildModel = function (d) {
    var g = new THREE.Group();
    var bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a2530, metalness: 0.7, roughness: 0.4 });
    var accentMat = new THREE.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.3 });
    var bodyLen = d.type === "sniper" ? 1.5 : d.type === "shotgun" ? 0.9 : d.type === "smg" ? 0.8 : d.type === "plasma" ? 1.2 : 1.1;

    var body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, bodyLen), bodyMat);
    body.position.set(0, 0, -bodyLen / 2); g.add(body);
    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, bodyLen * 0.7, 12), bodyMat);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, -bodyLen * 0.85); g.add(barrel);
    var strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, bodyLen * 0.7), accentMat);
    strip.position.set(0.08, 0.06, -bodyLen / 2); g.add(strip);
    var grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.12), bodyMat);
    grip.position.set(0, -0.2, -0.15); grip.rotation.x = -0.25; g.add(grip);

    if (d.type === "sniper") {
      var scope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 12), bodyMat);
      scope.rotation.x = Math.PI / 2; scope.position.set(0, 0.14, -bodyLen * 0.4); g.add(scope);
    } else if (d.type === "plasma" || d.type === "beam" || d.type === "special") {
      var emitter = new THREE.Mesh(new THREE.SphereGeometry(d.type === "beam" ? 0.08 : 0.11, 12, 12), accentMat);
      emitter.position.set(0, 0.02, -bodyLen * 1.05); g.add(emitter);
      if (d.type === "beam" || d.type === "special") {
        var prong = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, bodyLen * 0.5, 6), accentMat);
        prong.rotation.x = Math.PI / 2; prong.position.set(0, 0.08, -bodyLen); g.add(prong);
      }
    } else if (d.type === "launcher") {
      var drum = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 8), accentMat);
      drum.rotation.z = Math.PI / 2; drum.position.set(0, 0, -bodyLen * 0.4); g.add(drum);
      var mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.22, 10), bodyMat);
      mouth.rotation.x = Math.PI / 2; mouth.position.set(0, 0.02, -bodyLen * 1.05); g.add(mouth);
    }

    var mflMat = new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    var mfl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), mflMat);
    mfl.position.set(0, 0.02, -bodyLen * 1.15); g.add(mfl); g.userData.muzzle = mfl;

    g.position.set(0.28, -0.28, -0.5);
    g.userData.hipPos = new THREE.Vector3(0.28, -0.28, -0.5);
    g.userData.adsPos = new THREE.Vector3(0, d.type === "sniper" ? -0.12 : -0.14, -0.35);
    return g;
  };

  WeaponSystem.prototype._show = function () {
    var di = this._defIndex();
    for (var i = 0; i < this.viewModels.length; i++) if (this.viewModels[i]) this.viewModels[i].visible = (i === di);
    this.muzzle = this.viewModels[di] ? this.viewModels[di].userData.muzzle : null;
    G.hud.setWeapon(this.def().name);
    if (this.isBeam()) { G.hud.setAmmoText("∞", ""); G.hud.showHeat(true); G.hud.setHeat(this.heat, this.overheated); }
    else if (this.isSpecial()) { G.hud.setAmmoText(this.antiCharges, ""); G.hud.showHeat(false); }
    else { G.hud.setAmmo(this.cur().mag, this.cur().reserve); G.hud.showHeat(false); }
    G.hud.setReloading(false);
  };

  WeaponSystem.prototype.switchSlot = function (slot) {
    if (slot < 0 || slot >= this.loadout.length || slot === this.current) return;
    this.current = slot;
    this.reloading = false; this.reloadT = 0; this.cooldown = 0.25;
    this._show();
  };
  WeaponSystem.prototype.nextWeapon = function (dir) {
    var n = this.loadout.length; if (n <= 1) return;
    this.switchSlot((this.current + dir + n) % n);
  };

  WeaponSystem.prototype.startReload = function () {
    var d = this.def(), s = this.cur();
    if (this.reloading || s.mag >= d.mag || s.reserve <= 0) return;
    this.reloading = true; this.reloadT = d.reload;
    G.hud.setReloading(true); G.audio.reload();
  };

  WeaponSystem.prototype.tryFire = function () {
    if (this.reloading || this.cooldown > 0) return null;
    var d = this.def();

    // DISCORD BEAM — charge-limited, precise single shot that charms (no mag).
    if (d.type === "special") {
      if (this.antiCharges <= 0) { G.audio.empty(); this.cooldown = 0.25; return null; }
      this.antiCharges--;
      this.cooldown = 60 / d.rpm;
      this.recoilPitch += d.recoil; this.kickZ = d.kick; this.muzzleT = 0.05;
      if (this.muzzle) { this.muzzle.material.opacity = 1; this.muzzle.rotation.z = Math.random() * Math.PI; }
      G.audio.warp();
      G.hud.setAmmoText(this.antiCharges, "");
      G.hud.crosshairKick();
      var pdir = new THREE.Vector3(0, 0, -1); // perfectly precise
      return { shots: [pdir], charm: true, charmTime: d.charmTime || 12, range: d.range, type: d.type };
    }

    var s = this.cur();
    if (s.mag <= 0) { G.audio.empty(); this.cooldown = 0.25; return null; }
    s.mag--;
    this.cooldown = 60 / d.rpm;
    var spread = this.ads ? d.adsSpread : d.spread;
    var shots = [];
    for (var i = 0; i < d.pellets; i++) {
      var dir = new THREE.Vector3(0, 0, -1);
      dir.x += (Math.random() * 2 - 1) * spread; dir.y += (Math.random() * 2 - 1) * spread; dir.normalize();
      shots.push(dir);
    }
    this.recoilPitch += d.recoil * (this.ads ? 0.5 : 1);
    this.kickZ = d.kick; this.muzzleT = 0.05;
    if (this.muzzle) { this.muzzle.material.opacity = 1; this.muzzle.rotation.z = Math.random() * Math.PI; }
    G.audio.shoot(d.type === "plasma" || d.type === "launcher" ? "shotgun" : d.type);
    G.hud.setAmmo(s.mag, s.reserve); G.hud.crosshairKick();
    if (s.mag === 0) this.startReload();
    return {
      shots: shots, damage: d.damage, range: d.range, type: d.type,
      projectile: d.type === "plasma", launcher: d.type === "launcher", blast: d.blast || 0,
    };
  };

  WeaponSystem.prototype.addAmmo = function (frac) {
    var self = this;
    this.effDefs.forEach(function (d, i) {
      self.state[i].reserve = Math.min(d.maxReserve, self.state[i].reserve + Math.ceil(d.maxReserve * frac));
    });
    G.hud.setAmmo(this.cur().mag, this.cur().reserve);
  };

  WeaponSystem.prototype.update = function (dt, moving, speed) {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.reloading) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        var d = this.def(), s = this.cur();
        var take = Math.min(d.mag - s.mag, s.reserve);
        s.mag += take; s.reserve -= take; this.reloading = false;
        G.hud.setReloading(false); G.hud.setAmmo(s.mag, s.reserve);
      }
    }
    if (this.muzzleT > 0) { this.muzzleT -= dt; if (this.muzzle) this.muzzle.material.opacity = Math.max(0, this.muzzleT / 0.05); }

    // Beam heat / overheat
    if (this.isBeam()) {
      var bd = this.def();
      if (this.beamFiring) { this.heat += dt * (bd.heatUp || 0.34); if (this.heat >= 1) { this.heat = 1; this.overheated = true; } }
      else { this.heat -= dt * (bd.heatDown || 0.55); if (this.heat < 0) this.heat = 0; }
      if (this.overheated && this.heat <= 0.02) this.overheated = false;
      G.hud.setHeat(this.heat, this.overheated);
    }

    var target = this.ads ? 1 : 0;
    this.adsBlend += (target - this.adsBlend) * Math.min(1, dt * 12);
    this.recoilPitch *= Math.max(0, 1 - dt * 8);
    this.kickZ *= Math.max(0, 1 - dt * 10);
    if (moving) this.bob += dt * speed * 1.4;
    var bobX = Math.cos(this.bob) * 0.012 * (1 - this.adsBlend);
    var bobY = Math.abs(Math.sin(this.bob)) * 0.016 * (1 - this.adsBlend);
    var vm = this.viewModels[this._defIndex()];
    if (vm) {
      var hip = vm.userData.hipPos, aim = vm.userData.adsPos, b = this.adsBlend;
      vm.position.x = G.util.lerp(hip.x, aim.x, b) + bobX;
      vm.position.y = G.util.lerp(hip.y, aim.y, b) + bobY;
      vm.position.z = G.util.lerp(hip.z, aim.z, b) + this.kickZ;
    }
  };

  G.weapons = new WeaponSystem();
})(window.GAME);
