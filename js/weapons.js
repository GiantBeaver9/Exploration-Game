/* ===================================================================
   weapons.js — weapon definitions + first-person view model
   Fire logic returns shot rays; the game does the raycasting.
   =================================================================== */
(function (G) {
  "use strict";
  var THREE = window.THREE;

  var DEFS = [
    {
      id: "rifle", name: "PULSE RIFLE", type: "rifle",
      auto: true, damage: 24, mag: 30, reserve: 120, maxReserve: 240,
      rpm: 620, reload: 1.5, spread: 0.012, adsSpread: 0.003, pellets: 1,
      range: 300, color: 0x46e6ff, recoil: 0.014, kick: 0.05,
    },
    {
      id: "scatter", name: "SCATTER GUN", type: "shotgun",
      auto: false, damage: 12, mag: 6, reserve: 36, maxReserve: 72,
      rpm: 90, reload: 2.2, spread: 0.08, adsSpread: 0.05, pellets: 9,
      range: 60, color: 0xffcc44, recoil: 0.05, kick: 0.14,
    },
    {
      id: "rail", name: "RAILGUN", type: "sniper",
      auto: false, damage: 140, mag: 5, reserve: 20, maxReserve: 40,
      rpm: 55, reload: 2.6, spread: 0.02, adsSpread: 0.0002, pellets: 1,
      range: 600, color: 0xff3b5c, recoil: 0.06, kick: 0.2,
    },
  ];

  function WeaponSystem() {
    this.defs = DEFS;
    this.state = [];   // per-weapon {mag, reserve}
    this.current = 0;
    this.cooldown = 0;
    this.reloadT = 0;
    this.reloading = false;
    this.ads = false;
    this.adsBlend = 0;   // 0 hip .. 1 aimed
    this.recoilPitch = 0;
    this.kickZ = 0;
    this.bob = 0;
    this.group = null;
    this.viewModels = [];
    this.muzzle = null;
    this.muzzleT = 0;
  }

  WeaponSystem.prototype.reset = function () {
    this.state = this.defs.map(function (d) { return { mag: d.mag, reserve: d.reserve }; });
    this.current = 0;
    this.cooldown = 0; this.reloadT = 0; this.reloading = false;
    this.recoilPitch = 0; this.kickZ = 0; this.bob = 0;
    this._rebuild();
  };

  WeaponSystem.prototype.def = function () { return this.defs[this.current]; };
  WeaponSystem.prototype.cur = function () { return this.state[this.current]; };

  // Build the first-person view models and attach to camera
  WeaponSystem.prototype.init = function (camera) {
    this.camera = camera;
    this.group = new THREE.Group();
    camera.add(this.group);
    this._rebuild();
  };

  WeaponSystem.prototype._rebuild = function () {
    if (!this.group) return;
    // clear
    for (var i = this.group.children.length - 1; i >= 0; i--) this.group.remove(this.group.children[i]);
    this.viewModels = [];
    var self = this;
    this.defs.forEach(function (d, idx) {
      var g = self._buildModel(d);
      g.visible = (idx === self.current);
      self.group.add(g);
      self.viewModels.push(g);
    });
    this.muzzle = this.viewModels[this.current] ? this.viewModels[this.current].userData.muzzle : null;
  };

  WeaponSystem.prototype._buildModel = function (d) {
    var g = new THREE.Group();
    var bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a2530, metalness: 0.7, roughness: 0.4 });
    var accentMat = new THREE.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.3 });

    // Main body
    var bodyLen = d.type === "sniper" ? 1.5 : d.type === "shotgun" ? 0.9 : 1.1;
    var body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, bodyLen), bodyMat);
    body.position.set(0, 0, -bodyLen / 2);
    g.add(body);

    // Barrel
    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, bodyLen * 0.7, 12), bodyMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -bodyLen * 0.85);
    g.add(barrel);

    // Glowing accent strip
    var strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, bodyLen * 0.7), accentMat);
    strip.position.set(0.08, 0.06, -bodyLen / 2);
    g.add(strip);

    // Grip
    var grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.12), bodyMat);
    grip.position.set(0, -0.2, -0.15);
    grip.rotation.x = -0.25;
    g.add(grip);

    // Sight (for sniper, a scope)
    if (d.type === "sniper") {
      var scope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 12), bodyMat);
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0, 0.14, -bodyLen * 0.4);
      g.add(scope);
    }

    // Muzzle flash sprite (a glowing plane, hidden by default)
    var mflMat = new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    var mfl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), mflMat);
    mfl.position.set(0, 0.02, -bodyLen * 1.15);
    g.add(mfl);
    g.userData.muzzle = mfl;

    // Hip-fire default placement (right-bottom of view)
    g.position.set(0.28, -0.28, -0.5);
    g.userData.hipPos = new THREE.Vector3(0.28, -0.28, -0.5);
    // Aim-down-sights: centered
    g.userData.adsPos = new THREE.Vector3(0, d.type === "sniper" ? -0.12 : -0.14, -0.35);
    return g;
  };

  WeaponSystem.prototype.switchTo = function (idx) {
    if (idx < 0 || idx >= this.defs.length || idx === this.current) return;
    this.current = idx;
    this.reloading = false; this.reloadT = 0; this.cooldown = 0.25;
    for (var i = 0; i < this.viewModels.length; i++) this.viewModels[i].visible = (i === idx);
    this.muzzle = this.viewModels[idx] ? this.viewModels[idx].userData.muzzle : null;
    G.hud.setWeapon(this.def().name);
    G.hud.setAmmo(this.cur().mag, this.cur().reserve);
    G.hud.setReloading(false);
  };

  WeaponSystem.prototype.nextWeapon = function (dir) {
    var n = this.defs.length;
    this.switchTo((this.current + dir + n) % n);
  };

  WeaponSystem.prototype.startReload = function () {
    var d = this.def(), s = this.cur();
    if (this.reloading || s.mag >= d.mag || s.reserve <= 0) return;
    this.reloading = true;
    this.reloadT = d.reload;
    G.hud.setReloading(true);
    G.audio.reload();
  };

  // Returns an array of shot directions (in camera space, forward = -z)
  // or null if it cannot fire. Applies ammo, cooldown, recoil, muzzle flash.
  WeaponSystem.prototype.tryFire = function () {
    if (this.reloading || this.cooldown > 0) return null;
    var d = this.def(), s = this.cur();
    if (s.mag <= 0) { G.audio.empty(); this.cooldown = 0.25; return null; }
    s.mag--;
    this.cooldown = 60 / d.rpm;
    var spread = this.ads ? d.adsSpread : d.spread;
    var shots = [];
    for (var i = 0; i < d.pellets; i++) {
      var dir = new THREE.Vector3(0, 0, -1);
      dir.x += (Math.random() * 2 - 1) * spread;
      dir.y += (Math.random() * 2 - 1) * spread;
      dir.normalize();
      shots.push(dir);
    }
    // Feedback
    this.recoilPitch += d.recoil * (this.ads ? 0.5 : 1);
    this.kickZ = d.kick;
    this.muzzleT = 0.05;
    if (this.muzzle) { this.muzzle.material.opacity = 1; this.muzzle.rotation.z = Math.random() * Math.PI; }
    G.audio.shoot(d.type);
    G.hud.setAmmo(s.mag, s.reserve);
    G.hud.crosshairKick();
    if (s.mag === 0) this.startReload();
    return { shots: shots, damage: d.damage, range: d.range, type: d.type };
  };

  WeaponSystem.prototype.addAmmo = function (frac) {
    // Refill reserve for all weapons by a fraction of their max
    var self = this;
    this.defs.forEach(function (d, i) {
      self.state[i].reserve = Math.min(d.maxReserve, self.state[i].reserve + Math.ceil(d.maxReserve * frac));
    });
    G.hud.setAmmo(this.cur().mag, this.cur().reserve);
  };

  WeaponSystem.prototype.update = function (dt, moving, speed) {
    // Cooldown
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    // Reload finish
    if (this.reloading) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        var d = this.def(), s = this.cur();
        var need = d.mag - s.mag;
        var take = Math.min(need, s.reserve);
        s.mag += take; s.reserve -= take;
        this.reloading = false;
        G.hud.setReloading(false);
        G.hud.setAmmo(s.mag, s.reserve);
      }
    }

    // Muzzle flash decay
    if (this.muzzleT > 0) {
      this.muzzleT -= dt;
      if (this.muzzle) this.muzzle.material.opacity = Math.max(0, this.muzzleT / 0.05);
    }

    // ADS blend
    var target = this.ads ? 1 : 0;
    this.adsBlend += (target - this.adsBlend) * Math.min(1, dt * 12);

    // Recoil recovery
    this.recoilPitch *= Math.max(0, 1 - dt * 8);
    this.kickZ *= Math.max(0, 1 - dt * 10);

    // View bob
    if (moving) this.bob += dt * speed * 1.4;
    var bobX = Math.cos(this.bob) * 0.012 * (1 - this.adsBlend);
    var bobY = Math.abs(Math.sin(this.bob)) * 0.016 * (1 - this.adsBlend);

    // Position the active view model
    var vm = this.viewModels[this.current];
    if (vm) {
      var hip = vm.userData.hipPos, ads = vm.userData.adsPos;
      var b = this.adsBlend;
      vm.position.x = G.util.lerp(hip.x, ads.x, b) + bobX;
      vm.position.y = G.util.lerp(hip.y, ads.y, b) + bobY;
      vm.position.z = G.util.lerp(hip.z, ads.z, b) + this.kickZ;
    }
  };

  G.weapons = new WeaponSystem();
})(window.GAME);
