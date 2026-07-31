/* ===================================================================
   main.js — bootstrap: wire menus, boot the engine
   =================================================================== */
(function (G) {
  "use strict";

  function boot() {
    if (!window.THREE) {
      G.fatal(new Error("Three.js failed to load (vendor/three.min.js). If you opened index.html directly via file://, serve the folder over HTTP instead — see README."));
      return;
    }

    try {
      G.game.init();
    } catch (e) {
      G.fatal(e);
      return;
    }

    wireButtons();

    // Simulate a short boot, then reveal the menu
    var lt = G.$id("loading-text");
    var steps = ["Calibrating nav computer…", "Spooling reactor…", "Arming ordnance…", "Ready."];
    var i = 0;
    var iv = setInterval(function () {
      i++;
      if (i < steps.length) { if (lt) lt.textContent = steps[i]; }
      else { clearInterval(iv); G.game.showMenu(); }
    }, 380);
  }

  function wireButtons() {
    // Menu
    G.$id("btn-start").addEventListener("click", function () {
      G.audio.init(); G.audio.resume();
      G.game.showStarMap();
    });
    G.$id("btn-howto").addEventListener("click", function () {
      G.$id("howto").classList.toggle("hidden");
    });

    // Pause
    G.$id("btn-resume").addEventListener("click", function () { G.game.resume(); });
    G.$id("btn-map").addEventListener("click", function () { G.game.abandon(); });
    G.$id("btn-quit").addEventListener("click", function () { G.game.abandon(); G.game.showMenu(); });

    // Cleared / between-wave
    G.$id("btn-next-wave").addEventListener("click", function () { G.game.nextWave(); });
    G.$id("btn-return-map").addEventListener("click", function () { G.game.abandon(); });

    // Game over
    G.$id("btn-respawn").addEventListener("click", function () { G.game.respawn(); });
    G.$id("btn-menu").addEventListener("click", function () { G.game.showMenu(); });
  }

  // Global error net — show something instead of a blank screen
  window.addEventListener("error", function (e) {
    if (G.game && G.game.state === "loading") G.fatal(e.error || e.message);
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window.GAME);
