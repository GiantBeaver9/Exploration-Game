/* ===================================================================
   input.js — keyboard + mouse + pointer-lock look controls
   =================================================================== */
(function (G) {
  "use strict";

  function Input() {
    this.keys = {};
    this.mouse = { down: false, rightDown: false };
    this.look = { dx: 0, dy: 0 };   // consumed each frame by player
    this.locked = false;
    this.sensitivity = 0.0022;
    this.enabled = false;           // only true while in a live mission
    this._bound = false;
  }

  Input.prototype.attach = function (canvasEl) {
    if (this._bound) return;
    this._bound = true;
    var self = this;

    window.addEventListener("keydown", function (e) {
      if (!self.enabled) return;
      self.keys[e.code] = true;
      // Prevent page scrolling on space / arrows
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].indexOf(e.code) >= 0) e.preventDefault();
      G.bus.emit("key", e.code);
    });
    window.addEventListener("keyup", function (e) { self.keys[e.code] = false; });

    // Pointer lock is requested against the canvas
    this.canvas = canvasEl;

    document.addEventListener("pointerlockchange", function () {
      self.locked = (document.pointerLockElement === self.canvas);
      G.bus.emit("pointerlock", self.locked);
    });

    document.addEventListener("mousemove", function (e) {
      if (!self.locked) return;
      self.look.dx += e.movementX || 0;
      self.look.dy += e.movementY || 0;
    });

    document.addEventListener("mousedown", function (e) {
      if (!self.enabled || !self.locked) return;
      if (e.button === 0) self.mouse.down = true;
      if (e.button === 2) self.mouse.rightDown = true;
    });
    document.addEventListener("mouseup", function (e) {
      if (e.button === 0) self.mouse.down = false;
      if (e.button === 2) self.mouse.rightDown = false;
    });
    // No context menu on right click (aim)
    document.addEventListener("contextmenu", function (e) { if (self.enabled) e.preventDefault(); });
  };

  Input.prototype.requestLock = function () {
    if (this.canvas && this.canvas.requestPointerLock) this.canvas.requestPointerLock();
  };
  Input.prototype.exitLock = function () {
    if (document.exitPointerLock) document.exitPointerLock();
  };

  Input.prototype.isDown = function (code) { return !!this.keys[code]; };

  // Consume accumulated mouse look and reset
  Input.prototype.consumeLook = function () {
    var l = { dx: this.look.dx, dy: this.look.dy };
    this.look.dx = 0; this.look.dy = 0;
    return l;
  };

  Input.prototype.reset = function () {
    this.keys = {}; this.mouse.down = false; this.mouse.rightDown = false;
    this.look.dx = 0; this.look.dy = 0;
  };

  G.input = new Input();
})(window.GAME);
