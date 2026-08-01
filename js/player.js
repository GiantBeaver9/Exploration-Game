/* ===================================================================
   player.js — first-person controller: look, move, shoot, health
   =================================================================== */
(function (G) {
  "use strict";
  var THREE = window.THREE;

  var EYE = 1.7;          // eye height above feet
  var RADIUS = 0.6;       // player collision radius
  var MAX_HP = 100;

  function Player() {
    this.camera = null;
    this.yaw = 0;
    this.pitch = 0;
    this.pos = new THREE.Vector3(0, EYE, 0);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.onGround = true;
    this.hp = MAX_HP;
    this.maxHp = MAX_HP;
    this.alive = true;
    this.grenades = 3;
    this.grenadeObjs = [];
    this.projObjs = [];      // player plasma projectiles
    this.rootedT = 0;        // >0 while mind-locked by a psion (cannot move)
    this._mindOn = false;
    this.beamMesh = null;    // ARC PHASER beam visual
    this._beamTick = 0;
    this.dashT = 0;          // >0 while dashing (dodge)
    this.dashCd = 0;         // dash cooldown remaining
    this.invulnT = 0;        // i-frames (dodge negates damage)
    this.dashDir = new THREE.Vector3();
    this._tap = { code: "", time: -1 };
    this._wasFiring = false;
    this._wasRegen = 0;
    this._hazTick = 0;
    this.raycaster = new THREE.Raycaster();
  }

  var DASH_DUR = 0.18, DASH_SPEED = 27, DASH_CD = 0.9, DASH_IFRAME = 0.32;

  Player.prototype.init = function (camera) {
    this.camera = camera;
    this.camera.rotation.order = "YXZ";
    var self = this;
    // Double-tap a movement key to dash/dodge in that direction.
    G.bus.on("key", function (code) { self._onKey(code); });
  };

  Player.prototype._onKey = function (code) {
    if (!this.alive) return;
    var dirs = { KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
    if (!dirs[code]) return;
    var now = G.game.time;
    if (this._tap.code === code && (now - this._tap.time) < 0.3) {
      this._tryDash(dirs[code][0], dirs[code][1]);
      this._tap.time = -1;
    } else {
      this._tap.code = code; this._tap.time = now;
    }
  };

  // localX/localZ: strafe (+right) / forward (-forward) in view space
  Player.prototype._tryDash = function (localX, localZ) {
    if (this.dashCd > 0 || this.dashT > 0) return;
    var sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    this.dashDir.set((-sinY * localZ) + (cosY * localX), 0, (-cosY * localZ) + (-sinY * localX));
    if (this.dashDir.lengthSq() < 0.0001) this.dashDir.set(cosY, 0, -sinY);
    this.dashDir.normalize();
    this.dashT = DASH_DUR; this.dashCd = DASH_CD; this.invulnT = DASH_IFRAME;
    // dashing shrugs off a psion's mind-lock
    if (this.rootedT > 0) this.releaseMindLock();
    G.audio.dash();
    G.hud.dashFlash();
  };

  Player.prototype.reset = function (spawnX, spawnZ) {
    this.yaw = 0; this.pitch = 0;
    this.pos.set(spawnX || 0, EYE + G.world.groundHeight(spawnX || 0, spawnZ || 0), spawnZ || 0);
    this.vel.set(0, 0, 0);
    this.onGround = true;
    this.maxHp = G.progression.maxHealth();
    this.hp = this.maxHp; this.alive = true;
    this.grenades = 3 + G.progression.grenadeBonus();
    this._wasFiring = false; this._wasRegen = 0; this._hazTick = 0;
    this.rootedT = 0; this._mindOn = false;
    this.dashT = 0; this.dashCd = 0; this.invulnT = 0; this._tap = { code: "", time: -1 };
    this._clearGrenades();
    this._clearProjectiles();
    this._hideBeam();
    G.hud.mindLock(false);
    G.hud.setHealth(this.hp, this.maxHp);
  };

  Player.prototype._clearGrenades = function () {
    this.grenadeObjs.forEach(function (g) { G.game.scene.remove(g.mesh); g.mesh.geometry.dispose(); g.mesh.material.dispose(); });
    this.grenadeObjs = [];
  };
  Player.prototype._clearProjectiles = function () {
    this.projObjs.forEach(function (p) { G.game.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); });
    this.projObjs = [];
  };

  Player.prototype.damage = function (amount) {
    if (!this.alive) return;
    if (this.invulnT > 0) { G.hud.dashFlash(); return; } // dodged
    this.hp -= amount;
    this._wasRegen = 0; // reset regen delay
    G.hud.damage();
    G.audio.hurt();
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      G.hud.setHealth(0, this.maxHp);
      G.bus.emit("player-died");
      return;
    }
    G.hud.setHealth(this.hp, this.maxHp);
  };

  Player.prototype.heal = function (amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
    G.hud.setHealth(this.hp, this.maxHp);
  };

  // Called each active frame by a channeling Psion: root the player and drain HP.
  Player.prototype.mindLock = function (dmgThisFrame, sourcePos) {
    if (!this.alive) return;
    this.rootedT = 0.2;            // refreshed while the beam is active
    this.hp -= dmgThisFrame;
    this._wasRegen = 0;
    if (!this._mindOn) { this._mindOn = true; G.hud.mindLock(true); }
    if (this.hp <= 0) {
      this.hp = 0; this.alive = false;
      G.hud.setHealth(0, this.maxHp); G.hud.mindLock(false); this._mindOn = false;
      G.bus.emit("player-died");
      return;
    }
    G.hud.setHealth(this.hp, this.maxHp);
  };
  Player.prototype.releaseMindLock = function () {
    this.rootedT = 0;
    if (this._mindOn) { this._mindOn = false; G.hud.mindLock(false); }
  };

  // Apply accumulated mouse-look
  Player.prototype._applyLook = function () {
    var look = G.input.consumeLook();
    this.yaw -= look.dx * G.input.sensitivity * (G.weapons.ads ? 0.55 : 1);
    this.pitch -= look.dy * G.input.sensitivity * (G.weapons.ads ? 0.55 : 1);
    var lim = Math.PI / 2 - 0.05;
    this.pitch = G.util.clamp(this.pitch, -lim, lim);
  };

  Player.prototype.update = function (dt) {
    if (!this.alive) return;
    var inp = G.input;

    this._applyLook();

    // --- Mind-lock: while rooted by a Psion, movement is disabled (you can
    //     still aim and fire — kill the Psion to break free). ---
    var rooted = this.rootedT > 0;
    if (rooted) { this.rootedT -= dt; if (this.rootedT <= 0) this.releaseMindLock(); }

    // --- Movement input relative to yaw ---
    var forward = rooted ? 0 : (inp.isDown("KeyW") ? 1 : 0) - (inp.isDown("KeyS") ? 1 : 0);
    var strafe = rooted ? 0 : (inp.isDown("KeyD") ? 1 : 0) - (inp.isDown("KeyA") ? 1 : 0);
    var sprint = !rooted && (inp.isDown("ShiftLeft") || inp.isDown("ShiftRight"));
    var speedMul = G.progression.speedMul();
    var baseSpeed = (G.weapons.ads ? 4.5 : (sprint ? 11 : 7)) * speedMul;

    // Direction vectors on the XZ plane
    var sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    // forward is -z in three.js
    var dirX = (-sinY * forward) + (cosY * strafe);
    var dirZ = (-cosY * forward) + (-sinY * strafe);
    var len = Math.hypot(dirX, dirZ);
    if (len > 0.0001) { dirX /= len; dirZ /= len; }

    this.vel.x = dirX * baseSpeed;
    this.vel.z = dirZ * baseSpeed;

    // --- Dodge dash (timers + velocity override) ---
    if (this.dashCd > 0) this.dashCd -= dt;
    if (this.invulnT > 0) this.invulnT -= dt;
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vel.x = this.dashDir.x * DASH_SPEED;
      this.vel.z = this.dashDir.z * DASH_SPEED;
    }
    G.hud.setDash(this.dashCd <= 0, this.dashCd > 0 ? 1 - this.dashCd / DASH_CD : 1);

    // --- Jump / gravity ---
    var gravity = (G.world.planet ? G.world.planet.gravity : 22);
    if (this.onGround && !rooted && inp.isDown("Space")) {
      this.vel.y = Math.sqrt(2 * gravity * 2.4); // jump height ~2.4
      this.onGround = false;
      G.audio.jump();
    }
    if (!this.onGround) this.vel.y -= gravity * dt;

    // Integrate
    var nx = this.pos.x + this.vel.x * dt;
    var nz = this.pos.z + this.vel.z * dt;
    var col = G.world.collide(nx, nz, RADIUS);
    this.pos.x = col.x; this.pos.z = col.z;

    this.pos.y += this.vel.y * dt;
    var groundY = G.world.groundHeight(this.pos.x, this.pos.z) + EYE;
    if (this.pos.y <= groundY) { this.pos.y = groundY; this.vel.y = 0; this.onGround = true; }

    // --- Environmental hazard damage (lava / spores) ---
    var dps = G.world.hazardDamageAt(this.pos.x, this.pos.z);
    if (dps > 0) {
      this._hazTick -= dt;
      this.hp -= dps * dt;
      this._wasRegen = 0;
      if (this._hazTick <= 0) { this._hazTick = 0.25; G.hud.damage(); }
      if (this.hp <= 0 && this.alive) { this.hp = 0; this.alive = false; G.hud.setHealth(0, this.maxHp); G.bus.emit("player-died"); return; }
      G.hud.setHealth(this.hp, this.maxHp);
    }

    // --- Armor regen (after not being hit for a while) ---
    var medic = G.progression.regenLevel();
    var regenDelay = 5 - medic * 1.2;
    var regenRate = 12 + medic * 8;
    if (this.hp < this.maxHp) {
      this._wasRegen += dt;
      if (this._wasRegen > regenDelay) { this.heal(regenRate * dt); }
    }

    // --- Weapon control ---
    G.weapons.ads = inp.mouse.rightDown;
    var moving = len > 0.001 && this.onGround;
    G.weapons.update(dt, moving, sprint ? 11 : 7);

    // --- Camera transform (BEFORE firing so shots use the current aim) ---
    this.camera.position.copy(this.pos);
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch - G.weapons.recoilPitch;
    // slight roll while strafing
    this.camera.rotation.z = -strafe * 0.02;

    // Firing — continuous beam (phaser) vs projectile/hitscan weapons
    var def = G.weapons.def();
    var firePressed = inp.mouse.down;
    if (def.type === "beam") {
      var firing = firePressed && G.weapons.canBeam();
      G.weapons.beamFiring = firing;
      if (firing) this._fireBeam(dt, def);
      else this._hideBeam();
    } else {
      G.weapons.beamFiring = false;
      this._hideBeam();
      if (firePressed && (def.auto || !this._wasFiring)) {
        var shot = G.weapons.tryFire();
        if (shot) this._doShot(shot);
      }
    }
    this._wasFiring = firePressed;

    // --- Grenades & plasma projectiles ---
    if (inp.isDown("KeyQ")) this._tryGrenade();
    this._updateGrenades(dt);
    this._updateProjectiles(dt);

    // --- Pickups ---
    this._checkPickups();
  };

  Player.prototype._doShot = function (shot) {
    var origin = this.camera.getWorldPosition(new THREE.Vector3());
    var quat = this.camera.getWorldQuaternion(new THREE.Quaternion());

    // DISCORD BEAM: precise single hitscan that turns an alien against its kind.
    if (shot.charm) {
      var cdir = shot.shots[0].clone().applyQuaternion(quat).normalize();
      this.raycaster.set(origin, cdir); this.raycaster.far = shot.range;
      var cHit = this.raycaster.intersectObjects(G.enemies.hitMeshes, false);
      var cWall = this.raycaster.intersectObjects(G.world.blockers, true);
      var wallD = cWall.length ? cWall[0].distance : Infinity;
      var endPt = origin.clone().addScaledVector(cdir, shot.range);
      if (cHit.length && cHit[0].distance < wallD) {
        var target = cHit[0].object.userData.enemyRef;
        endPt = cHit[0].point;
        if (target && !target.boss) {
          G.enemies.charm(target, shot.charmTime);
          G.hud.hitmarker(false);
          G.hud.toast("TARGET TURNED", target.def.name + " now fights for you");
        } else if (target && target.boss) {
          G.hud.toast("IMMUNE", "The boss resists mind-control");
        }
      } else {
        G.hud.toast("MISSED", "Discord charge wasted — aim precisely");
      }
      this._drawBeam(origin.clone().addScaledVector(cdir, 0.6), endPt, 0x66ff88);
      var self = this; clearTimeout(this._chBeamT);
      this._chBeamT = setTimeout(function () { self._hideBeam(); }, 140);
      return;
    }

    // Plasma launcher: spawn a travelling explosive projectile instead of hitscan
    if (shot.projectile) {
      var pdir = shot.shots[0].clone().applyQuaternion(quat).normalize();
      this._spawnPlasma(origin, pdir, shot.damage, shot.blast || 7);
      return;
    }

    // Grenade launcher: lob an arcing explosive round
    if (shot.launcher) {
      var gdir = shot.shots[0].clone().applyQuaternion(quat).normalize();
      this._spawnGLRound(origin, gdir, shot.damage, shot.blast || 9);
      return;
    }

    for (var i = 0; i < shot.shots.length; i++) {
      var dir = shot.shots[i].clone().applyQuaternion(quat).normalize();
      this.raycaster.set(origin, dir);
      this.raycaster.far = shot.range;

      var eHits = this.raycaster.intersectObjects(G.enemies.hitMeshes, false);
      var enemyHit = eHits.length ? eHits[0] : null;
      var nHits = this.raycaster.intersectObjects(G.game.nestHitMeshes(), false);
      var nestHit = nHits.length ? nHits[0] : null;
      var bHits = this.raycaster.intersectObjects(G.world.blockers, true);
      var blockDist = bHits.length ? bHits[0].distance : Infinity;

      // Pick nearest of enemy / nest, if closer than a wall
      var eD = enemyHit ? enemyHit.distance : Infinity;
      var nD = nestHit ? nestHit.distance : Infinity;

      if (enemyHit && eD <= nD && eD < blockDist) {
        var enemy = enemyHit.object.userData.enemyRef;
        if (enemy) {
          var dmg, head = false, weak = false;
          if (enemy.boss && enemy.boss.cfg.kind === "leaper") {
            // Giant nibbler: only the mouth (weak point) hurts it, and only when open
            if (enemyHit.object.userData.weak && enemy.mouthOpen) { weak = true; dmg = shot.damage * 4; }
            else dmg = shot.damage * 0.15; // armored hide
          } else {
            var localY = enemyHit.point.y - enemy.group.position.y;
            head = (enemy.type !== "drone" && enemy.type !== "healer" && !enemy.boss && localY > enemy.def.size * 2.0);
            dmg = shot.damage * (head ? 2.2 : 1);
          }
          var res = G.enemies.damage(enemy, dmg, enemyHit.point, dir);
          G.hud.hitmarker(res.killed || weak);
          if (res.killed) G.game.onKill(enemy, head);
          else if (head) G.game.onHeadshot();
        }
      } else if (nestHit && nD < blockDist) {
        G.game.damageNest(nestHit.object, shot.damage);
        G.hud.hitmarker(false);
      } else if (bHits.length && blockDist < shot.range) {
        this._spark(bHits[0].point, bHits[0].face ? bHits[0].face.normal : null);
      }
    }
  };

  // ---------------- Player explosive projectiles (plasma / grenade launcher) ----------------
  Player.prototype._spawnPlasma = function (origin, dir, damage, blast) {
    var geo = new THREE.SphereGeometry(0.35, 12, 12);
    var mat = new THREE.MeshBasicMaterial({ color: 0xcc88ff });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    G.game.scene.add(mesh);
    var light = new THREE.PointLight(0xaa66ff, 1.5, 12); mesh.add(light);
    this.projObjs.push({ mesh: mesh, vel: dir.clone().multiplyScalar(90), damage: damage, blast: blast, life: 4, gravity: false, color: 0xaa66ff });
  };

  // Grenade-launcher round: arcs under gravity, explodes on impact/ground/fuse.
  Player.prototype._spawnGLRound = function (origin, dir, damage, blast) {
    var geo = new THREE.SphereGeometry(0.3, 10, 10);
    var mat = new THREE.MeshStandardMaterial({ color: 0x224422, emissive: 0x88ff55, emissiveIntensity: 0.5 });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin).addScaledVector(dir, 0.6);
    G.game.scene.add(mesh);
    var vel = dir.clone().multiplyScalar(48); vel.y += 6; // launch arc
    this.projObjs.push({ mesh: mesh, vel: vel, damage: damage, blast: blast, life: 4, gravity: true, spin: true, color: 0x88ff55 });
  };

  Player.prototype._updateProjectiles = function (dt) {
    var grav = (G.world.planet ? G.world.planet.gravity : 22);
    for (var i = this.projObjs.length - 1; i >= 0; i--) {
      var p = this.projObjs[i];
      if (p.gravity) p.vel.y -= grav * dt;
      var from = p.mesh.position.clone();
      var stepVec = p.vel.clone().multiplyScalar(dt);
      var step = stepVec.length() || 0.001;
      var dir = stepVec.clone().normalize();
      p.mesh.position.add(stepVec);
      p.life -= dt;
      if (p.spin) { p.mesh.rotation.x += dt * 8; p.mesh.rotation.z += dt * 6; }

      this.raycaster.set(from, dir);
      this.raycaster.far = step + 0.5;
      var hit = null;
      var eH = this.raycaster.intersectObjects(G.enemies.hitMeshes, false);
      var nH = this.raycaster.intersectObjects(G.game.nestHitMeshes(), false);
      var bH = this.raycaster.intersectObjects(G.world.blockers, true);
      var best = Infinity;
      [eH[0], nH[0], bH[0]].forEach(function (h) { if (h && h.distance < best) { best = h.distance; hit = h; } });

      var groundY = G.world.groundHeight(p.mesh.position.x, p.mesh.position.z);
      if (hit) { this._plasmaExplode(hit.point, p.damage, p.blast, p.color); this._killProj(i); continue; }
      if (p.mesh.position.y <= groundY || p.life <= 0) { this._plasmaExplode(p.mesh.position.clone(), p.damage, p.blast, p.color); this._killProj(i); continue; }
    }
  };

  Player.prototype._killProj = function (i) {
    var p = this.projObjs[i];
    G.game.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose();
    this.projObjs.splice(i, 1);
  };

  Player.prototype._plasmaExplode = function (pos, damage, radius, color) {
    color = color || 0xaa66ff;
    G.audio.explosion();
    G.enemies._burst(pos, color, 24);
    var list = G.enemies.enemies.slice();
    for (var i = 0; i < list.length; i++) {
      var e = list[i]; if (e.dead) continue;
      var dx = e.x - pos.x, dz = e.z - pos.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d < radius) {
        var res = G.enemies.damage(e, damage * (1 - d / radius * 0.5), e.group.position, null);
        if (res.killed) G.game.onKill(e, false);
      }
    }
    G.game.splashNests(pos, radius, damage * 0.7);
    var light = new THREE.PointLight(color, 6, 30); light.position.copy(pos); G.game.scene.add(light);
    setTimeout(function () { G.game.scene.remove(light); }, 140);
  };

  Player.prototype._spark = function (point, normal) {
    // tiny impact flash
    var geo = new THREE.SphereGeometry(0.12, 6, 6);
    var mat = new THREE.MeshBasicMaterial({ color: 0xffddaa });
    var m = new THREE.Mesh(geo, mat);
    m.position.copy(point);
    G.game.scene.add(m);
    setTimeout(function () { G.game.scene.remove(m); geo.dispose(); mat.dispose(); }, 90);
  };

  // ---------------- ARC PHASER continuous beam ----------------
  Player.prototype._fireBeam = function (dt, def) {
    var origin = this.camera.getWorldPosition(new THREE.Vector3());
    var quat = this.camera.getWorldQuaternion(new THREE.Quaternion());
    var dir = new THREE.Vector3(0, 0, -1).applyQuaternion(quat).normalize();
    this.raycaster.set(origin, dir);
    this.raycaster.far = def.range;

    var eHits = this.raycaster.intersectObjects(G.enemies.hitMeshes, false);
    var nHits = this.raycaster.intersectObjects(G.game.nestHitMeshes(), false);
    var bHits = this.raycaster.intersectObjects(G.world.blockers, true);
    var eD = eHits.length ? eHits[0].distance : Infinity;
    var nD = nHits.length ? nHits[0].distance : Infinity;
    var bD = bHits.length ? bHits[0].distance : Infinity;

    var end = origin.clone().addScaledVector(dir, def.range);
    var dps = def.damage;               // effDefs.damage is damage-per-second for beams

    this._beamTick -= dt;
    var tick = this._beamTick <= 0;
    if (tick) this._beamTick = 0.09;

    if (eHits.length && eD <= nD && eD < bD) {
      end = eHits[0].point;
      var enemy = eHits[0].object.userData.enemyRef;
      if (enemy) {
        var res = G.enemies.damage(enemy, dps * dt, eHits[0].point, dir, true);
        if (res.killed) G.game.onKill(enemy, false);
        if (tick) { G.hud.hitmarker(res.killed); G.audio.hit(); }
      }
    } else if (nHits.length && nD < bD) {
      end = nHits[0].point;
      G.game.damageNest(nHits[0].object, dps * dt);
      if (tick) { G.hud.hitmarker(false); G.audio.hit(); }
    } else if (bHits.length && bD < def.range) {
      end = bHits[0].point;
      if (tick) this._spark(bHits[0].point);
    }

    // Beam originates from the muzzle for looks
    var start = origin.clone().addScaledVector(dir, 0.6);
    if (G.weapons.muzzle) start = G.weapons.muzzle.getWorldPosition(new THREE.Vector3());
    this._drawBeam(start, end, def.color);
  };

  Player.prototype._drawBeam = function (a, b, color) {
    if (!this.beamMesh) {
      var mat = new THREE.MeshBasicMaterial({ color: color || 0x66ffee, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      this.beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), mat);
      G.game.scene.add(this.beamMesh);
    }
    this.beamMesh.visible = true;
    this.beamMesh.material.color.setHex(color || 0x66ffee);
    var radius = 0.09 + Math.abs(Math.sin(G.game.time * 40)) * 0.05;
    G.enemies._orientBeam(this.beamMesh, a, b, radius);
  };

  Player.prototype._hideBeam = function () { if (this.beamMesh) this.beamMesh.visible = false; };

  // ---------------- Grenades ----------------
  Player.prototype._tryGrenade = function () {
    var now = G.game.time;
    if (this.grenades <= 0) return;
    if (this._lastGrenade && now - this._lastGrenade < 0.8) return;
    this._lastGrenade = now;
    this.grenades--;

    var origin = this.camera.getWorldPosition(new THREE.Vector3());
    var quat = this.camera.getWorldQuaternion(new THREE.Quaternion());
    var dir = new THREE.Vector3(0, 0.35, -1).applyQuaternion(quat).normalize();

    var geo = new THREE.SphereGeometry(0.28, 10, 10);
    var mat = new THREE.MeshStandardMaterial({ color: 0x225522, emissive: 0x55ff88, emissiveIntensity: 0.5 });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    G.game.scene.add(mesh);
    this.grenadeObjs.push({
      mesh: mesh,
      vx: dir.x * 34, vy: dir.y * 34 + 6, vz: dir.z * 34,
      fuse: 1.6,
    });
    G.hud.toast("GRENADE OUT", this.grenades + " remaining");
  };

  Player.prototype._updateGrenades = function (dt) {
    var gravity = (G.world.planet ? G.world.planet.gravity : 22);
    for (var i = this.grenadeObjs.length - 1; i >= 0; i--) {
      var g = this.grenadeObjs[i];
      g.vy -= gravity * dt;
      g.mesh.position.x += g.vx * dt;
      g.mesh.position.y += g.vy * dt;
      g.mesh.position.z += g.vz * dt;
      var groundY = G.world.groundHeight(g.mesh.position.x, g.mesh.position.z) + 0.28;
      if (g.mesh.position.y <= groundY) {
        g.mesh.position.y = groundY;
        g.vy *= -0.4; g.vx *= 0.6; g.vz *= 0.6;
        if (Math.abs(g.vy) < 1) g.vy = 0;
      }
      g.mesh.rotation.x += dt * 8; g.mesh.rotation.z += dt * 6;
      g.fuse -= dt;
      if (g.fuse <= 0) {
        this._explode(g.mesh.position.clone());
        G.game.scene.remove(g.mesh); g.mesh.geometry.dispose(); g.mesh.material.dispose();
        this.grenadeObjs.splice(i, 1);
      }
    }
  };

  Player.prototype._explode = function (pos) {
    G.audio.explosion();
    G.enemies._burst(pos, 0xffaa33, 30);
    var demo = G.progression.grenadeBonus();
    var radius = 9 + demo * 2;
    var power = 180 * (1 + demo * 0.25);
    // Damage enemies in radius
    var list = G.enemies.enemies.slice();
    for (var i = 0; i < list.length; i++) {
      var e = list[i]; if (e.dead) continue;
      var dx = e.x - pos.x, dz = e.z - pos.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d < radius) {
        var dmg = power * (1 - d / radius);
        var res = G.enemies.damage(e, dmg, e.group.position, null);
        if (res.killed) G.game.onKill(e, false);
      }
    }
    G.game.splashNests(pos, radius, power * 0.6);
    // Damage player if too close
    var pdx = this.pos.x - pos.x, pdz = this.pos.z - pos.z;
    var pd = Math.sqrt(pdx * pdx + pdz * pdz);
    if (pd < radius * 0.7) this.damage(40 * (1 - pd / (radius * 0.7)));

    // Flash light
    var light = new THREE.PointLight(0xffaa33, 6, 30);
    light.position.copy(pos);
    G.game.scene.add(light);
    setTimeout(function () { G.game.scene.remove(light); }, 140);
  };

  // ---------------- Pickups ----------------
  Player.prototype._checkPickups = function () {
    var list = G.world.pickups;
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      var dx = p.x - this.pos.x, dz = p.z - this.pos.z;
      if (dx * dx + dz * dz < 6.25) { // within 2.5 units
        if (p.type === "health") { this.heal(40); G.hud.toast("ARMOR RESTORED", "+40"); }
        else { G.weapons.addAmmo(0.4); G.hud.toast("AMMO RESUPPLY", ""); }
        G.audio.pickup();
        G.world.removePickup(p);
      }
    }
  };

  G.player = new Player();
})(window.GAME);
