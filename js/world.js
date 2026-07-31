/* ===================================================================
   world.js — planets, terrain, skybox, obstacles, pickups
   =================================================================== */
(function (G) {
  "use strict";
  var THREE = window.THREE;

  // The star map. Order = mission progression.
  var PLANETS = [
    { id: "kharon", name: "KHARON-4", biome: "Rust Desert", threat: "LOW",
      sky: 0x2a1810, ground: 0x6b3a24, fog: 0x3a2416, rock: 0x4a2a1a, accent: 0xff8844,
      gravity: 22, ambient: 46, waves: 3, obstacles: 26, sun: 0xffd9a0 },
    { id: "veles", name: "VELES PRIME", biome: "Frozen Wastes", threat: "MODERATE",
      sky: 0x0a1a2a, ground: 0x9fc4d6, fog: 0x6a8ca0, rock: 0xbfe0ee, accent: 0x88ddff,
      gravity: 18, ambient: 58, waves: 4, obstacles: 30, sun: 0xd0f0ff },
    { id: "xanadu", name: "XANADU", biome: "Alien Jungle", threat: "HIGH",
      sky: 0x0a2014, ground: 0x1e4a2a, fog: 0x143a24, rock: 0x2a5a3a, accent: 0x55ff88,
      gravity: 26, ambient: 52, waves: 4, obstacles: 40, sun: 0xc0ffd0 },
    { id: "erebus", name: "EREBUS IX", biome: "Volcanic Hell", threat: "SEVERE",
      sky: 0x1a0808, ground: 0x2a1010, fog: 0x3a1008, rock: 0x401515, accent: 0xff4422,
      gravity: 30, ambient: 40, waves: 5, obstacles: 34, sun: 0xff6030 },
    { id: "maw", name: "THE MAW", biome: "Void Anomaly", threat: "EXTREME",
      sky: 0x05040a, ground: 0x100a1a, fog: 0x0a0614, rock: 0x1a1030, accent: 0xaa66ff,
      gravity: 16, ambient: 34, waves: 6, obstacles: 44, sun: 0x8850ff },
  ];

  function World() {
    this.scene = null;
    this.planet = null;
    this.obstacles = [];   // {x, z, r} for collision + radar
    this.blockers = [];    // meshes that block shots (raycast occlusion)
    this.pickups = [];     // {mesh, type, x, z}
    this.hazards = [];     // {x, z, r, dps, mesh}
    this.groundSize = 320;
    this._objects = [];    // everything added for the current planet (to clear)
    this.ship = null;
  }

  World.prototype.planets = function () { return PLANETS; };
  World.prototype.planetById = function (id) {
    for (var i = 0; i < PLANETS.length; i++) if (PLANETS[i].id === id) return PLANETS[i];
    return null;
  };

  World.prototype.init = function (scene) { this.scene = scene; };

  World.prototype.clear = function () {
    var self = this;
    this._objects.forEach(function (o) {
      self.scene.remove(o);
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); });
        else o.material.dispose();
      }
    });
    this._objects = [];
    this.obstacles = [];
    this.blockers = [];
    this.pickups = [];
    this.hazards = [];
    this.ship = null;
  };

  World.prototype._track = function (obj) { this._objects.push(obj); this.scene.add(obj); return obj; };

  World.prototype.load = function (planet) {
    this.clear();
    this.planet = planet;

    // Background + fog
    this.scene.background = new THREE.Color(planet.sky);
    this.scene.fog = new THREE.Fog(planet.fog, 60, 260);

    // Lighting
    var hemi = new THREE.HemisphereLight(planet.sky, planet.ground, 0.7);
    this._track(hemi);
    var sun = new THREE.DirectionalLight(planet.sun, 1.1);
    sun.position.set(60, 90, 40);
    this._track(sun);
    var ambient = new THREE.AmbientLight(0xffffff, 0.25);
    this._track(ambient);

    // Ground
    var groundGeo = new THREE.PlaneGeometry(this.groundSize * 2, this.groundSize * 2, 64, 64);
    // gentle noise displacement for a non-flat look
    var pos = groundGeo.attributes.position;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i);
      var h = Math.sin(x * 0.04) * Math.cos(y * 0.04) * 1.6
            + Math.sin(x * 0.13 + 1.3) * Math.cos(y * 0.11) * 0.5;
      pos.setZ(i, h);
    }
    groundGeo.computeVertexNormals();
    var groundMat = new THREE.MeshStandardMaterial({ color: planet.ground, roughness: 0.95, metalness: 0.05, flatShading: true });
    var ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    this._track(ground);

    // Grid overlay for a tech feel
    var grid = new THREE.GridHelper(this.groundSize * 2, 80, planet.accent, planet.accent);
    grid.material.opacity = 0.08; grid.material.transparent = true;
    grid.position.y = 0.05;
    this._track(grid);

    // Starfield skybox (points)
    this._buildStars(planet);

    // Distant planet/moon in the sky for flavor
    this._buildSkyBody(planet);

    // Obstacles (cover / scenery)
    this._buildObstacles(planet);

    // The landed player ship (a landmark + objective marker)
    this._buildShip(planet);

    return planet;
  };

  World.prototype._buildStars = function (planet) {
    var count = 1400;
    var geo = new THREE.BufferGeometry();
    var arr = new Float32Array(count * 3);
    for (var i = 0; i < count; i++) {
      // On a large sphere
      var r = 800;
      var theta = Math.random() * Math.PI * 2;
      var phi = Math.acos(2 * Math.random() - 1);
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = Math.abs(r * Math.cos(phi)) * 0.9 + 20; // keep above horizon
      arr[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    var mat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0.9 });
    var stars = new THREE.Points(geo, mat);
    this._track(stars);
  };

  World.prototype._buildSkyBody = function (planet) {
    var geo = new THREE.SphereGeometry(70, 24, 24);
    var mat = new THREE.MeshStandardMaterial({ color: planet.accent, emissive: planet.accent, emissiveIntensity: 0.25, roughness: 1 });
    var body = new THREE.Mesh(geo, mat);
    body.position.set(-260, 160, -340);
    this._track(body);
  };

  World.prototype._buildObstacles = function (planet) {
    var n = planet.obstacles;
    var rockMat = new THREE.MeshStandardMaterial({ color: planet.rock, roughness: 0.9, metalness: 0.1, flatShading: true });
    var accentMat = new THREE.MeshStandardMaterial({ color: planet.accent, emissive: planet.accent, emissiveIntensity: 0.5, roughness: 0.4 });

    for (var i = 0; i < n; i++) {
      // Keep a clear radius around spawn (origin)
      var angle = Math.random() * Math.PI * 2;
      var dist = G.util.rand(14, this.groundSize * 0.85);
      var x = Math.cos(angle) * dist;
      var z = Math.sin(angle) * dist;

      var kind = Math.random();
      var group = new THREE.Group();
      var radius, height;

      if (kind < 0.5) {
        // Rocky spire (cluster of boxes)
        var chunks = G.util.randInt(2, 4);
        radius = G.util.rand(1.8, 3.4);
        height = 0;
        for (var c = 0; c < chunks; c++) {
          var s = G.util.rand(2, 5);
          var box = new THREE.Mesh(new THREE.BoxGeometry(s, s * G.util.rand(0.8, 1.8), s), rockMat);
          box.position.set(G.util.rand(-1.5, 1.5), s * 0.4, G.util.rand(-1.5, 1.5));
          box.rotation.y = Math.random() * Math.PI;
          group.add(box);
          height = Math.max(height, box.position.y + s);
        }
      } else if (kind < 0.8) {
        // Supply crate / structure with glowing trim
        radius = 2.2;
        var base = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 4), rockMat);
        base.position.y = 1.5;
        group.add(base);
        var trim = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 4.2), accentMat);
        trim.position.y = 2.6;
        group.add(trim);
        height = 3;
      } else {
        // Alien pillar
        radius = 1.6;
        var h = G.util.rand(6, 12);
        var pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.8, h, 6), rockMat);
        pillar.position.y = h / 2;
        group.add(pillar);
        var cap = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 8), accentMat);
        cap.position.y = h;
        group.add(cap);
        height = h;
      }

      group.position.set(x, 0, z);
      group.rotation.y = Math.random() * Math.PI * 2;
      this._track(group);
      this.obstacles.push({ x: x, z: z, r: radius });
      this.blockers.push(group);
    }
  };

  World.prototype._buildShip = function (planet) {
    var group = new THREE.Group();
    var hullMat = new THREE.MeshStandardMaterial({ color: 0x8894a0, metalness: 0.8, roughness: 0.35 });
    var glowMat = new THREE.MeshStandardMaterial({ color: 0x46e6ff, emissive: 0x46e6ff, emissiveIntensity: 0.8 });

    var hull = new THREE.Mesh(new THREE.CapsuleGeometry(2.2, 6, 6, 12), hullMat);
    hull.rotation.z = Math.PI / 2;
    hull.position.y = 4;
    group.add(hull);

    var wingL = new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 6), hullMat);
    wingL.position.set(0, 3, 2.2); wingL.rotation.x = 0.2;
    group.add(wingL);
    var wingR = wingL.clone(); wingR.position.z = -2.2; wingR.rotation.x = -0.2;
    group.add(wingR);

    var glow = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 12), glowMat);
    glow.position.set(-4.5, 4, 0);
    group.add(glow);

    // Landing legs
    for (var k = 0; k < 3; k++) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3, 6), hullMat);
      var a = (k / 3) * Math.PI * 2;
      leg.position.set(Math.cos(a) * 2.2, 1.5, Math.sin(a) * 2.2);
      group.add(leg);
    }

    // A point light under the ship
    var light = new THREE.PointLight(0x46e6ff, 1.4, 40);
    light.position.set(0, 6, 0);
    group.add(light);

    // Place the ship off to one side of spawn
    group.position.set(18, 0, -10);
    this._track(group);
    this.ship = { x: 18, z: -10 };
    this.obstacles.push({ x: 18, z: -10, r: 5 });
    return group;
  };

  // Ground height sampling (matches the displacement above)
  World.prototype.groundHeight = function (x, z) {
    return Math.sin(x * 0.04) * Math.cos(z * 0.04) * 1.6
         + Math.sin(x * 0.13 + 1.3) * Math.cos(z * 0.11) * 0.5;
  };

  // Resolve XZ collision vs obstacles; returns adjusted {x, z}
  World.prototype.collide = function (x, z, playerR) {
    for (var i = 0; i < this.obstacles.length; i++) {
      var o = this.obstacles[i];
      var dx = x - o.x, dz = z - o.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      var min = o.r + playerR;
      if (d < min && d > 0.0001) {
        var push = (min - d);
        x += (dx / d) * push;
        z += (dz / d) * push;
      }
    }
    // World bounds
    var b = this.groundSize - 4;
    x = G.util.clamp(x, -b, b);
    z = G.util.clamp(z, -b, b);
    return { x: x, z: z };
  };

  // ---- Pickups (health / ammo) ----
  World.prototype.spawnPickup = function (type, x, z) {
    var color = type === "health" ? 0x55ff88 : 0xffcc44;
    var geo = new THREE.OctahedronGeometry(0.7);
    var mat = new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.7, metalness: 0.4, roughness: 0.3 });
    var mesh = new THREE.Mesh(geo, mat);
    var y = this.groundHeight(x, z) + 1.2;
    mesh.position.set(x, y, z);
    this._track(mesh);
    var p = { mesh: mesh, type: type, x: x, z: z, baseY: y };
    this.pickups.push(p);
    return p;
  };

  World.prototype.removePickup = function (p) {
    var i = this.pickups.indexOf(p);
    if (i >= 0) this.pickups.splice(i, 1);
    this.scene.remove(p.mesh);
    if (p.mesh.geometry) p.mesh.geometry.dispose();
    if (p.mesh.material) p.mesh.material.dispose();
    var j = this._objects.indexOf(p.mesh);
    if (j >= 0) this._objects.splice(j, 1);
  };

  World.prototype.updatePickups = function (t) {
    for (var i = 0; i < this.pickups.length; i++) {
      var p = this.pickups[i];
      p.mesh.rotation.y += 0.03;
      p.mesh.position.y = p.baseY + Math.sin(t * 2 + i) * 0.2;
    }
  };

  // Pick an open position (not on the player spawn, not inside an obstacle)
  World.prototype.openPosition = function (minR, maxR) {
    for (var tries = 0; tries < 40; tries++) {
      var a = Math.random() * Math.PI * 2;
      var d = G.util.rand(minR || 24, maxR || this.groundSize * 0.7);
      var x = Math.cos(a) * d, z = Math.sin(a) * d;
      var ok = true;
      for (var i = 0; i < this.obstacles.length; i++) {
        var o = this.obstacles[i], dx = x - o.x, dz = z - o.z;
        if (dx * dx + dz * dz < (o.r + 3) * (o.r + 3)) { ok = false; break; }
      }
      if (ok) return { x: x, z: z };
    }
    return { x: G.util.rand(-40, 40), z: G.util.rand(-40, 40) };
  };

  // ---- Objective props -------------------------------------------------
  // Terminal / beacon the player must hack (hold position near it)
  World.prototype.buildTerminal = function (x, z) {
    var group = new THREE.Group();
    var bodyMat = new THREE.MeshStandardMaterial({ color: 0x223344, metalness: 0.6, roughness: 0.4 });
    var accent = new THREE.MeshStandardMaterial({ color: 0x46e6ff, emissive: 0x46e6ff, emissiveIntensity: 0.8 });
    var base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 0.5, 8), bodyMat);
    base.position.y = 0.25; group.add(base);
    var post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.4, 0.5), bodyMat);
    post.position.y = 1.5; group.add(post);
    var panel = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 0.2), accent);
    panel.position.set(0, 2.2, 0.3); group.add(panel);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.08, 8, 28), accent);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; group.add(ring);
    var light = new THREE.PointLight(0x46e6ff, 1.2, 20); light.position.y = 3; group.add(light);
    group.position.set(x, this.groundHeight(x, z), z);
    this._track(group);
    this.obstacles.push({ x: x, z: z, r: 1.6 });
    return { group: group, x: x, z: z, ring: ring, panel: panel, light: light };
  };

  // Nest = alien spawner the player must destroy (returned hitbox is shootable)
  World.prototype.buildNest = function (x, z, color) {
    var group = new THREE.Group();
    var c = color || 0xaa3355;
    var shellMat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true });
    var coreMat = new THREE.MeshStandardMaterial({ color: 0xffdd66, emissive: 0xffaa33, emissiveIntensity: 0.9 });
    var mound = new THREE.Mesh(new THREE.IcosahedronGeometry(3.2, 0), shellMat);
    mound.scale.set(1, 0.7, 1); mound.position.y = 1.6; group.add(mound);
    var core = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 12), coreMat);
    core.position.y = 2.2; group.add(core);
    for (var k = 0; k < 5; k++) {
      var tendril = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3, 5), shellMat);
      var a = (k / 5) * Math.PI * 2;
      tendril.position.set(Math.cos(a) * 2.6, 1.4, Math.sin(a) * 2.6);
      tendril.rotation.z = Math.cos(a) * 0.5; tendril.rotation.x = -Math.sin(a) * 0.5;
      group.add(tendril);
    }
    var light = new THREE.PointLight(0xffaa33, 1.4, 24); light.position.y = 2.4; group.add(light);
    group.position.set(x, this.groundHeight(x, z), z);
    this._track(group);
    this.obstacles.push({ x: x, z: z, r: 3.2 });
    core.userData.nest = true;
    return { group: group, hitbox: core, core: core, x: x, z: z };
  };

  World.prototype.buildExtraction = function (x, z) {
    var group = new THREE.Group();
    var padMat = new THREE.MeshStandardMaterial({ color: 0x224422, emissive: 0x55ff88, emissiveIntensity: 0.3, roughness: 0.5 });
    var pad = new THREE.Mesh(new THREE.CylinderGeometry(6, 6.5, 0.4, 24), padMat);
    pad.position.y = 0.2; group.add(pad);
    var beamMat = new THREE.MeshBasicMaterial({ color: 0x55ff88, transparent: true, opacity: 0.18, side: THREE.DoubleSide });
    var beam = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 40, 24, 1, true), beamMat);
    beam.position.y = 20; group.add(beam);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.12, 8, 32), new THREE.MeshBasicMaterial({ color: 0x55ff88 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.5; group.add(ring);
    var light = new THREE.PointLight(0x55ff88, 1.6, 40); light.position.y = 6; group.add(light);
    group.position.set(x, this.groundHeight(x, z), z);
    this._track(group);
    return { group: group, x: x, z: z, ring: ring, beam: beam };
  };

  // ---- Hazards (lava pools / spore clouds) -----------------------------
  World.prototype.placeHazards = function (kind, count) {
    for (var i = 0; i < count; i++) {
      var p = this.openPosition(20, this.groundSize * 0.6);
      var r = G.util.rand(6, 12);
      this.addHazard(p.x, p.z, r, kind === "lava" ? 26 : 12, kind);
    }
  };

  World.prototype.addHazard = function (x, z, r, dps, kind) {
    var color = kind === "lava" ? 0xff5522 : 0x88ee55;
    var mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: kind === "lava" ? 0.7 : 0.3, side: THREE.DoubleSide });
    var disc = new THREE.Mesh(new THREE.CircleGeometry(r, 24), mat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, this.groundHeight(x, z) + 0.15, z);
    this._track(disc);
    if (kind === "lava") {
      var light = new THREE.PointLight(0xff5522, 1.2, r * 3); light.position.set(x, 2, z); this._track(light);
    }
    this.hazards.push({ x: x, z: z, r: r, dps: dps, mesh: disc, kind: kind });
  };

  // Returns damage-per-second at a location (0 if safe)
  World.prototype.hazardDamageAt = function (x, z) {
    for (var i = 0; i < this.hazards.length; i++) {
      var h = this.hazards[i], dx = x - h.x, dz = z - h.z;
      if (dx * dx + dz * dz < h.r * h.r) return h.dps;
    }
    return 0;
  };

  G.world = new World();
})(window.GAME);
