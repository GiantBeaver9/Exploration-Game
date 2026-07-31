/* ===================================================================
   util.js — shared namespace + helpers
   =================================================================== */
window.GAME = window.GAME || {};

(function (G) {
  "use strict";

  G.util = {
    clamp: function (v, min, max) { return v < min ? min : v > max ? max : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    rand: function (min, max) { return min + Math.random() * (max - min); },
    randInt: function (min, max) { return Math.floor(min + Math.random() * (max - min + 1)); },
    pick: function (arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    deg: function (d) { return d * Math.PI / 180; },

    // A short unique id
    uid: (function () { var n = 0; return function () { return ++n; }; })(),

    // Format a number with commas
    commas: function (n) { return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); },
  };

  // Simple global event bus (menus <-> game communicate through this)
  G.bus = (function () {
    var listeners = {};
    return {
      on: function (evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
      emit: function (evt, data) { (listeners[evt] || []).forEach(function (fn) { try { fn(data); } catch (e) { console.error(e); } }); },
    };
  })();

  // DOM helpers
  G.$ = function (sel) { return document.querySelector(sel); };
  G.$id = function (id) { return document.getElementById(id); };

  // Show a fatal error overlay instead of a blank screen
  G.fatal = function (err) {
    console.error(err);
    var el = document.getElementById("fatal");
    var msg = document.getElementById("fatal-msg");
    if (el && msg) {
      msg.textContent = (err && err.stack) ? err.stack : String(err);
      document.querySelectorAll(".screen").forEach(function (s) { s.classList.add("hidden"); });
      var hud = document.getElementById("hud"); if (hud) hud.classList.add("hidden");
      el.classList.remove("hidden");
    }
  };
})(window.GAME);
