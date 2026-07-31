/* ===================================================================
   enemies.js — enemy spawning, AI, attacks, projectiles, hit detection
   =================================================================== */
(function (G) {
  "use strict";
  var THREE = window.THREE;

  var TYPES = {
    drone: { hp: 50, speed: 9, dmg: 8, range: 2.2, melee: true, hover: 2.2, size: 0.9,
      color: 0xff5533, eye: 0xffdd44, score: 100, name: "SKITTER DRONE" },
    soldier: { hp: 90, speed: 5.5, dmg: 12, range: 34, melee: false, hover: 0, size: 1.0,
      color: 0x9955ff, eye: 0x66ffff, score: 175, name: "VOID TROOPER", shootCd: 1.6, projSpeed: 60 },
    brute: { hp: 260, speed: 3.4, dmg: 26, range: 3.0, melee: true, hover: 0, size: 1.7,
      color: 0xcc2222, eye: 0xff8800, score: 400, name: "HULK BRUTE" },
  };

  function EnemyManager() {
    this.scene = null;
    this.enemies = [];
    this.projectiles = [];
    this.hitMeshes = [];        // meshes to raycast against (rebuilt on spawn/death)
    this._particles = [];
  }

  EnemyManager.prototype.init = function (scene) { this.scene = scene; };

  EnemyManager.prototype.clear = function () {
    var self = this;
    this.enemies.forEach(function (e) { self.scene.remove(e.group); self._disposeGroup(e.group); });
    this.projectiles.forEach(function (p) { self.scene.remove(p.mesh); });
    this._particles.forEach(function (p) { self.scene.remove(p.mesh); });
    this.enemies = []; this.projectiles = []; this._particles = []; this.hitMeshes = [];
  };

  EnemyManager.prototype._disposeGroup = function (group) {
    group.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); }); else o.material.dispose(); }
    });
  };

  // Compose a wave composition from planet difficulty + wave number
  EnemyManager.prototype.spawnWave = function (planet, wave, playerPos) {
    var pIdx = G.world.planets().indexOf(planet);
    var diff = pIdx + 1;
    var total = 4 + wave * 2 + diff;
    var comp = [];
    for (var i = 0; i < total; i++) {
      var r = Math.random();
      // More brutes/soldiers on harder planets / later waves
      var soldierChance = 0.28 + diff * 0.04 + wave * 0.02;
      var bruteChance = 0.05 + diff * 0.03 + wave * 0.015;
      if (r < bruteChance) comp.push("brute");
      else if (r < bruteChance + soldierChance) comp.push("soldier");
      else comp.push("drone");
    }
    var self = this;
    comp.forEach(function (type, i) {
      // Spawn in a ring around the player, staggered outward
      var ang = Math.random() * Math.PI * 2;
      var dist = G.util.rand(40, 90);
      var x = playerPos.x + Math.cos(ang) * dist;
      var z = playerPos.z + Math.sin(ang) * dist;
      x = G.util.clamp(x, -G.world.groundSize + 6, G.world.groundSize - 6);
      z = G.util.clamp(z, -G.world.groundSize + 6, G.world.groundSize - 6);
      self.spawn(type, x, z);
    });
    this._rebuildHitMeshes();
    return this.enemies.length;
  };

  EnemyManager.prototype.spawn = function (type, x, z) {
    var def = TYPES[type];
    var group = new THREE.Group();
    var bodyMat = new THREE.MeshStandardMaterial({ color: def.color, metalness: 0.3, roughness: 0.6, flatShading: true });
    var eyeMat = new THREE.MeshBasicMaterial({ color: def.eye });

    var s = def.size;
    var hitbox;

    if (type === "drone") {
      // Floating orb with spikes
      var core = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), bodyMat);
      group.add(core);
      var eye = new THREE.Mesh(new THREE.SphereGeometry(s * 0.35, 8, 8), eyeMat);
      eye.position.z = s * 0.8;
      group.add(eye);
      for (var k = 0; k < 4; k++) {
        var spike = new THREE.Mesh(new THREE.ConeGeometry(s * 0.2, s * 0.8, 4), bodyMat);
        var a = (k / 4) * Math.PI * 2;
        spike.position.set(Math.cos(a) * s, 0, Math.sin(a) * s);
        spike.rotation.z = Math.PI / 2; spike.rotation.y = -a;
        group.add(spike);
      }
      hitbox = core;
    } else {
      // Bipedal figure: torso, head, legs
      var torso = new THREE.Mesh(new THREE.BoxGeometry(s * 1.1, s * 1.4, s * 0.7), bodyMat);
      torso.position.y = s * 1.4;
      group.add(torso);
      var head = new THREE.Mesh(new THREE.BoxGeometry(s * 0.7, s * 0.7, s * 0.7), bodyMat);
      head.position.y = s * 2.4;
      group.add(head);
      var eyeL = new THREE.Mesh(new THREE.BoxGeometry(s * 0.5, s * 0.15, s * 0.1), eyeMat);
      eyeL.position.set(0, s * 2.45, s * 0.36);
      group.add(eyeL);
      var legGeo = new THREE.BoxGeometry(s * 0.4, s * 1.2, s * 0.4);
      var legL = new THREE.Mesh(legGeo, bodyMat); legL.position.set(-s * 0.35, s * 0.6, 0); group.add(legL);
      var legR = new THREE.Mesh(legGeo, bodyMat); legR.position.set(s * 0.35, s * 0.6, 0); group.add(legR);
      var armGeo = new THREE.BoxGeometry(s * 0.3, s * 1.1, s * 0.3);
      var armL = new THREE.Mesh(armGeo, bodyMat); armL.position.set(-s * 0.75, s * 1.5, 0); group.add(armL);
      var armR = new THREE.Mesh(armGeo, bodyMat); armR.position.set(s * 0.75, s * 1.5, 0); group.add(armR);
      hitbox = torso;
      group.userData.legs = [legL, legR];
    }

    group.position.set(x, 0, z);
    this.scene.add(group);

    var enemy = {
      id: G.util.uid(),
      type: type, def: def,
      group: group, hitbox: hitbox,
      hp: def.hp, maxHp: def.hp,
      x: x, z: z,
      attackCd: Math.random() * (def.shootCd || 1),
      hover: def.hover,
      radius: def.size * 0.9,
      walk: Math.random() * 10,
      dead: false,
    };
    // Tag hitbox so raycasts map back to the enemy
    hitbox.userData.enemyRef = enemy;
    this.enemies.push(enemy);
    return enemy;
  };

  EnemyManager.prototype._rebuildHitMeshes = function () {
    this.hitMeshes = this.enemies.filter(function (e) { return !e.dead; }).map(function (e) { return e.hitbox; });
  };

  // Apply damage from a raycast hit. Returns {killed, enemy}.
  EnemyManager.prototype.damage = function (enemy, amount, hitPoint) {
    if (enemy.dead) return { killed: false };
    enemy.hp -= amount;
    // flash
    enemy.hitbox.material.emissive = new THREE.Color(0xffffff);
    enemy.hitbox.material.emissiveIntensity = 0.6;
    var hb = enemy.hitbox;
    setTimeout(function () { if (hb.material) hb.material.emissiveIntensity = 0; }, 60);

    if (enemy.hp <= 0) {
      this._kill(enemy);
      return { killed: true, enemy: enemy };
    }
    G.audio.hit();
    return { killed: false, enemy: enemy };
  };

  EnemyManager.prototype._kill = function (enemy) {
    enemy.dead = true;
    this._burst(enemy.group.position, enemy.def.color, enemy.type === "brute" ? 26 : 14);
    G.audio.explosion();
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
      this._particles.push({
        mesh: m,
        vx: G.util.rand(-8, 8), vy: G.util.rand(3, 12), vz: G.util.rand(-8, 8),
        life: G.util.rand(0.4, 0.9),
      });
    }
  };

  // Enemy ranged shot
  EnemyManager.prototype._enemyShoot = function (enemy, playerPos) {
    var from = enemy.group.position.clone(); from.y += enemy.def.size * 1.4;
    var dir = new THREE.Vector3(playerPos.x - from.x, playerPos.y - from.y, playerPos.z - from.z).normalize();
    // slight inaccuracy
    dir.x += G.util.rand(-0.04, 0.04); dir.y += G.util.rand(-0.03, 0.03); dir.z += G.util.rand(-0.04, 0.04);
    dir.normalize();
    var geo = new THREE.SphereGeometry(0.28, 8, 8);
    var mat = new THREE.MeshBasicMaterial({ color: enemy.def.eye });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.projectiles.push({ mesh: mesh, dir: dir, speed: enemy.def.projSpeed || 55, dmg: enemy.def.dmg, life: 4 });
    G.audio.shoot("rifle");
  };

  // Main update. onDamage(amount) called when the player is hit.
  EnemyManager.prototype.update = function (dt, playerPos, onDamage, canSee) {
    var i, e;
    // Enemies
    for (i = 0; i < this.enemies.length; i++) {
      e = this.enemies[i];
      if (e.dead) continue;
      var dx = playerPos.x - e.x, dz = playerPos.z - e.z;
      var dist = Math.sqrt(dx * dx + dz * dz) || 0.0001;
      var nx = dx / dist, nz = dz / dist;

      // Separation from other enemies (simple)
      var sepx = 0, sepz = 0;
      for (var j = 0; j < this.enemies.length; j++) {
        if (j === i) continue;
        var o = this.enemies[j]; if (o.dead) continue;
        var ox = e.x - o.x, oz = e.z - o.z;
        var od = ox * ox + oz * oz;
        if (od < 9 && od > 0.001) { var d2 = Math.sqrt(od); sepx += ox / d2; sepz += oz / d2; }
      }

      var inRange = dist <= e.def.range;
      var moving = true;

      if (e.def.melee) {
        if (!inRange) {
          e.x += (nx * e.def.speed + sepx * 2) * dt;
          e.z += (nz * e.def.speed + sepz * 2) * dt;
        } else {
          moving = false;
          e.attackCd -= dt;
          if (e.attackCd <= 0) { e.attackCd = 1.0; onDamage(e.def.dmg); }
        }
      } else {
        // Ranged: keep a preferred distance
        var pref = 22;
        if (dist > e.def.range) { e.x += (nx * e.def.speed + sepx * 2) * dt; e.z += (nz * e.def.speed + sepz * 2) * dt; }
        else if (dist < pref) { e.x += (-nx * e.def.speed * 0.7 + sepx * 2) * dt; e.z += (-nz * e.def.speed * 0.7 + sepz * 2) * dt; }
        else { e.x += sepx * dt; e.z += sepz * dt; moving = Math.abs(sepx) + Math.abs(sepz) > 0.1; }
        // Shoot
        e.attackCd -= dt;
        if (e.attackCd <= 0 && dist <= e.def.range) {
          e.attackCd = e.def.shootCd;
          this._enemyShoot(e, playerPos);
        }
      }

      // Resolve against world obstacles too
      var col = G.world.collide(e.x, e.z, e.radius);
      e.x = col.x; e.z = col.z;

      // Position + facing
      var gy = G.world.groundHeight(e.x, e.z);
      e.group.position.x = e.x;
      e.group.position.z = e.z;
      if (e.type === "drone") {
        e.group.position.y = gy + e.hover + Math.sin(G.game.time * 3 + e.id) * 0.3;
        e.group.rotation.y = Math.atan2(dx, dz);
        e.group.rotation.x = Math.sin(G.game.time * 8 + e.id) * 0.1;
      } else {
        e.group.position.y = gy;
        e.group.rotation.y = Math.atan2(dx, dz);
        // Walk animation
        if (moving && e.group.userData.legs) {
          e.walk += dt * e.def.speed * 1.6;
          var sw = Math.sin(e.walk) * 0.5;
          e.group.userData.legs[0].rotation.x = sw;
          e.group.userData.legs[1].rotation.x = -sw;
        }
      }
    }

    // Projectiles
    for (i = this.projectiles.length - 1; i >= 0; i--) {
      var p = this.projectiles[i];
      p.mesh.position.x += p.dir.x * p.speed * dt;
      p.mesh.position.y += p.dir.y * p.speed * dt;
      p.mesh.position.z += p.dir.z * p.speed * dt;
      p.life -= dt;
      // Hit player?
      var pdx = p.mesh.position.x - playerPos.x;
      var pdy = p.mesh.position.y - playerPos.y;
      var pdz = p.mesh.position.z - playerPos.z;
      var pd = pdx * pdx + pdy * pdy + pdz * pdz;
      var hitGround = p.mesh.position.y <= G.world.groundHeight(p.mesh.position.x, p.mesh.position.z);
      if (pd < 1.6) { onDamage(p.dmg); this._removeProj(i); continue; }
      if (p.life <= 0 || hitGround) { this._removeProj(i); continue; }
    }

    // Particles
    for (i = this._particles.length - 1; i >= 0; i--) {
      var pa = this._particles[i];
      pa.vy -= 30 * dt;
      pa.mesh.position.x += pa.vx * dt;
      pa.mesh.position.y += pa.vy * dt;
      pa.mesh.position.z += pa.vz * dt;
      pa.mesh.rotation.x += dt * 6; pa.mesh.rotation.y += dt * 6;
      pa.life -= dt;
      if (pa.life <= 0 || pa.mesh.position.y < 0) {
        this.scene.remove(pa.mesh);
        pa.mesh.geometry.dispose(); pa.mesh.material.dispose();
        this._particles.splice(i, 1);
      }
    }
  };

  EnemyManager.prototype._removeProj = function (i) {
    var p = this.projectiles[i];
    this.scene.remove(p.mesh);
    p.mesh.geometry.dispose(); p.mesh.material.dispose();
    this.projectiles.splice(i, 1);
  };

  EnemyManager.prototype.alive = function () { return this.enemies.length; };

  EnemyManager.prototype.blips = function () {
    return this.enemies.map(function (e) { return { x: e.x, z: e.z, type: "enemy" }; });
  };

  G.enemies = new EnemyManager();
})(window.GAME);
