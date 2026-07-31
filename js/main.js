/* ===================================================================
   main.js — bootstrap: wire menus, boot the engine
   =================================================================== */
(function (G) {
  "use strict";

  function boot() {
    if (!window.THREE) {
      G.fatal(new Error("Three.js failed to load (vendor/three.min.js). Serve the folder over HTTP (see README) rather than opening the file directly."));
      return;
    }
    try { G.game.init(); } catch (e) { G.fatal(e); return; }
    wireButtons();

    var lt = G.$id("loading-text");
    var steps = ["Calibrating nav computer…", "Spooling reactor…", "Arming ordnance…", "Ready."];
    var i = 0;
    var iv = setInterval(function () {
      i++;
      if (i < steps.length) { if (lt) lt.textContent = steps[i]; }
      else { clearInterval(iv); G.game.showMenu(); }
    }, 360);
  }

  function on(id, fn) { var el = G.$id(id); if (el) el.addEventListener("click", fn); }

  function wireButtons() {
    // Menu
    on("btn-start", function () { G.audio.init(); G.audio.resume(); G.game.showCampaign(); });
    on("btn-howto", function () { G.$id("howto").classList.toggle("hidden"); });
    var wipe = G.$id("wipe-link");
    if (wipe) wipe.addEventListener("click", function (e) {
      e.preventDefault();
      if (window.confirm("Wipe all campaign progress, credits, and unlocks?")) { G.progression.wipe(); }
    });

    // Campaign map
    on("btn-armory", function () { G.armory._returnTo = "campaign"; G.game.showArmory(); });
    on("btn-back-menu", function () { G.game.showMenu(); });

    // Briefing
    on("btn-deploy", function () { G.game.startMission(); });
    on("btn-brief-armory", function () { G.armory._returnTo = "briefing"; G.game.showArmory(); });
    on("btn-brief-back", function () { G.game.showCampaign(); });

    // Armory
    on("btn-armory-done", function () {
      if (G.armory._returnTo === "briefing" && G.game.def) G.game.showBriefing(G.game.def.id);
      else G.game.showCampaign();
    });

    // Pause
    on("btn-resume", function () { G.game.resume(); });
    on("btn-abandon", function () { G.game.abandon(); });
    on("btn-quit", function () { G.game.abandon(); G.game.showMenu(); });

    // Results
    on("btn-next-mission", function () { G.game.nextMission(); });
    on("btn-results-armory", function () { G.armory._returnTo = "campaign"; G.game.showArmory(); });
    on("btn-results-map", function () { G.game.showCampaign(); });

    // Game over
    on("btn-respawn", function () { G.game.retryMission(); });
    on("btn-death-armory", function () { G.armory._returnTo = "campaign"; G.game.showArmory(); });
    on("btn-menu", function () { G.game.showCampaign(); });
  }

  window.addEventListener("error", function (e) {
    if (G.game && G.game.state === "loading") G.fatal(e.error || e.message);
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window.GAME);
