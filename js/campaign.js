/* ===================================================================
   campaign.js — the campaign structure: acts, missions, objectives.
   Pure data + lookup helpers. ~5 acts x 5 missions (incl. bosses),
   designed as a ~10-hour escalating campaign.
   =================================================================== */
(function (G) {
  "use strict";

  // Objective/mission types:
  //   survive   — defend against `waves` waves of enemies
  //   eliminate — destroy `killTarget` hostiles (rolling spawns)
  //   terminals — hack `terminals` beacons (hold position) under fire
  //   destroy   — destroy `nests` alien spawners (they keep spawning until down)
  //   extract   — clear the zone, then reach the evac pad
  //   hunt      — find & kill an elite `elite` amidst waves
  //   boss      — defeat the act boss

  // Enemy pools flavor each region.
  var POOL = {
    kharon: ["drone", "trooper", "brute", "bomber", "wisp", "nibbler", "jiggler"],
    veles:  ["drone", "trooper", "stalker", "sentinel", "bomber", "revenant", "digger"],
    xanadu: ["drone", "spitter", "healer", "stalker", "brute", "psion", "wisp", "jiggler", "nibbler"],
    erebus: ["trooper", "brute", "sentinel", "turret", "bomber", "revenant", "digger"],
    maw:    ["drone", "trooper", "brute", "spitter", "stalker", "sentinel", "healer", "bomber", "psion", "revenant", "wisp", "jiggler", "digger", "nibbler"],
  };

  var ACTS = [
    {
      id: "act1", name: "ACT I — LANDFALL", planet: "kharon",
      intro: "The Nova fleet is ash. You drop alone onto Kharon-4, the first world the Swarm consumed. Reclaim it.",
      missions: [
        { id: "1-1", name: "Hard Landing", type: "survive", tier: 1, waves: 3, pool: POOL.kharon,
          brief: "Your drop-pod is down and the Swarm has your scent. Hold until the pod's shields recharge.",
          objText: "Survive 3 waves", reward: { credits: 400, xp: 120 } },
        { id: "1-2", name: "Signal Fire", type: "terminals", tier: 1, terminals: 3, waves: 3, pool: POOL.kharon,
          brief: "Three fleet beacons still stand. Hack them to map the Swarm's spread while they try to stop you.",
          objText: "Hack 3 beacons", reward: { credits: 550, xp: 160 } },
        { id: "1-3", name: "Cut the Roots", type: "destroy", tier: 2, nests: 2, pool: POOL.kharon,
          brief: "The hive grows from buried nests. Burn them out before they flood the sector.",
          objText: "Destroy 2 nests", reward: { credits: 650, xp: 200 } },
        { id: "1-4", name: "No Way But Through", type: "extract", tier: 2, waves: 3, pool: POOL.kharon,
          brief: "Command wants you off-world with the beacon data. Fight to the evac pad and hold for pickup.",
          objText: "Clear the zone, then reach evac", reward: { credits: 700, xp: 240 } },
        { id: "1-5", name: "The Harvester", type: "boss", tier: 2, boss: "harvester", pool: POOL.kharon,
          brief: "Something huge is stripping Kharon down to bedrock. Kill it and take back the first world.",
          objText: "Defeat THE HARVESTER", reward: { credits: 1200, xp: 500 } },
      ],
    },
    {
      id: "act2", name: "ACT II — COLD FRONT", planet: "veles",
      intro: "Veles Prime is a frozen tomb. The Swarm adapted to the ice — and so must you.",
      missions: [
        { id: "2-1", name: "Whiteout", type: "survive", tier: 3, waves: 4, pool: POOL.veles,
          brief: "Stalkers hunt in the blizzard. Keep moving, keep firing, and don't let them circle you.",
          objText: "Survive 4 waves", reward: { credits: 700, xp: 260 } },
        { id: "2-2", name: "Broken Relays", type: "terminals", tier: 3, terminals: 4, waves: 4, pool: POOL.veles,
          brief: "Restore the polar relay net so the fleet's ghosts can finally be counted.",
          objText: "Hack 4 relays", reward: { credits: 800, xp: 300 } },
        { id: "2-3", name: "Ghost Ship", type: "hunt", tier: 3, elite: "sentinel", waves: 3, pool: POOL.veles,
          brief: "A Swarm champion wears the armor of a fallen Nova warden. Hunt it through the wreck.",
          objText: "Find & kill the Warden-Elite", reward: { credits: 900, xp: 340 } },
        { id: "2-4", name: "Thin Ice", type: "destroy", tier: 4, nests: 3, pool: POOL.veles,
          brief: "Three nests fester beneath the glacier. Crack them open.",
          objText: "Destroy 3 nests", reward: { credits: 1000, xp: 380 } },
        { id: "2-5", name: "Cryo-Warden", type: "boss", tier: 4, boss: "cryowarden", pool: POOL.veles,
          brief: "The thing that froze the fleet still guards the pole. End it.",
          objText: "Defeat the CRYO-WARDEN", reward: { credits: 1600, xp: 700 } },
      ],
    },
    {
      id: "act3", name: "ACT III — GREEN HELL", planet: "xanadu",
      intro: "Xanadu teems with life the Swarm has twisted. Spitters, healers, and worse wait in the canopy.",
      missions: [
        { id: "3-1", name: "Overgrowth", type: "survive", tier: 5, waves: 5, pool: POOL.xanadu,
          brief: "The jungle itself is hostile. Healers keep the horde standing — kill them first.",
          objText: "Survive 5 waves", reward: { credits: 1000, xp: 420 }, hazard: "spore" },
        { id: "3-2", name: "Poison Wells", type: "destroy", tier: 5, nests: 3, pool: POOL.xanadu,
          brief: "Spore nests choke the valley. Destroy them and clear the air.",
          objText: "Destroy 3 spore nests", reward: { credits: 1100, xp: 460 }, hazard: "spore" },
        { id: "3-3", name: "Deep Canopy", type: "terminals", tier: 6, terminals: 4, waves: 5, pool: POOL.xanadu,
          brief: "Fleet science posts hold the key to the Swarm's biology. Hold each long enough to pull the data.",
          objText: "Hack 4 science posts", reward: { credits: 1250, xp: 520 }, hazard: "spore" },
        { id: "3-4", name: "The Long Walk", type: "extract", tier: 6, waves: 4, pool: POOL.xanadu,
          brief: "Carry the biology data to evac through the thickest of it.",
          objText: "Clear the zone, then reach evac", reward: { credits: 1400, xp: 560 }, hazard: "spore" },
        { id: "3-5", name: "Broodmother", type: "boss", tier: 6, boss: "broodmother", pool: POOL.xanadu,
          brief: "The heart of the jungle hive births the endless horde. Cut it out.",
          objText: "Defeat the BROODMOTHER", reward: { credits: 2200, xp: 1000 }, hazard: "spore" },
      ],
    },
    {
      id: "act4", name: "ACT IV — INFERNO", planet: "erebus",
      intro: "Erebus IX burns. The Swarm forged armor and turrets in its lava. This is where fleets die.",
      missions: [
        { id: "4-1", name: "Firewalk", type: "survive", tier: 7, waves: 5, pool: POOL.erebus,
          brief: "Lava pools split the field. Use them as walls — the Swarm won't cross what it can't survive.",
          objText: "Survive 5 waves", reward: { credits: 1400, xp: 620 }, hazard: "lava" },
        { id: "4-2", name: "Gun Line", type: "destroy", tier: 7, nests: 3, pool: POOL.erebus,
          brief: "Turret-nests rake the approach. Push through and gut them.",
          objText: "Destroy 3 turret-nests", reward: { credits: 1550, xp: 680 }, hazard: "lava" },
        { id: "4-3", name: "Foundry", type: "terminals", tier: 8, terminals: 5, waves: 5, pool: POOL.erebus,
          brief: "Override the Swarm's forge controls before it arms the whole hive.",
          objText: "Override 5 forge controls", reward: { credits: 1750, xp: 760 }, hazard: "lava" },
        { id: "4-4", name: "Molten Hunt", type: "hunt", tier: 8, elite: "brute", waves: 4, pool: POOL.erebus,
          brief: "A Colossus-spawn rampages ahead of its master. Put it down as a message.",
          objText: "Find & kill the Ember-Elite", reward: { credits: 1900, xp: 820 }, hazard: "lava" },
        { id: "4-5", name: "Magma Colossus", type: "boss", tier: 8, boss: "colossus", pool: POOL.erebus,
          brief: "The forge-lord itself. Everything you've earned comes down to this.",
          objText: "Defeat the MAGMA COLOSSUS", reward: { credits: 2800, xp: 1400 }, hazard: "lava" },
      ],
    },
    {
      id: "act5", name: "ACT V — THE MAW", planet: "maw",
      intro: "Beyond the last star lies the Maw — the mind that ate the fleet. Everything the Swarm is, waits here.",
      missions: [
        { id: "5-1", name: "Event Horizon", type: "survive", tier: 9, waves: 6, pool: POOL.maw,
          brief: "Gravity barely holds here. Every enemy the Swarm has, all at once. Just survive.",
          objText: "Survive 6 waves", reward: { credits: 2000, xp: 900 } },
        { id: "5-2", name: "Sever the Threads", type: "destroy", tier: 9, nests: 4, pool: POOL.maw,
          brief: "Four anchor-nests tether the Maw to our reality. Cut every one.",
          objText: "Destroy 4 anchor-nests", reward: { credits: 2200, xp: 980 } },
        { id: "5-3", name: "Cathedral of Eyes", type: "terminals", tier: 10, terminals: 5, waves: 6, pool: POOL.maw,
          brief: "The Maw's memory is written across five altars. Read them all and learn how to kill a god.",
          objText: "Hack 5 altars", reward: { credits: 2500, xp: 1100 } },
        { id: "5-4", name: "The Gauntlet", type: "extract", tier: 10, waves: 5, pool: POOL.maw,
          brief: "One corridor stands between you and the core. Nothing gets to walk it for free.",
          objText: "Clear the corridor, then reach the core-lift", reward: { credits: 2800, xp: 1200 } },
        { id: "5-5", name: "The Nexus Mind", type: "boss", tier: 11, boss: "nexus", pool: POOL.maw,
          brief: "The mind that killed the Nova fleet. Kill it, and the frontier is human again.",
          objText: "Defeat THE NEXUS MIND", reward: { credits: 5000, xp: 3000 } },
      ],
    },
    {
      id: "act6", name: "ACT VI — APEX PREDATORS", planet: "maw",
      intro: "The Swarm is broken — but two apex horrors still stalk the void. End them, and nothing is left to fear.",
      missions: [
        { id: "6-1", name: "The Overmind", type: "boss", tier: 11, boss: "overmind", pool: POOL.maw,
          brief: "A colossal Psion, the hive's shared mind. It will seize your body from across the field — dash to shrug off its grip, and put it down.",
          objText: "Defeat THE OVERMIND", reward: { credits: 5500, xp: 3200 } },
        { id: "6-2", name: "The Gorger", type: "boss", tier: 12, boss: "gorger", pool: POOL.maw,
          brief: "A Night Nibbler grown monstrous. It leaps miles into the sky and comes down like a meteor — DASH clear of its shadow. Its armored hide shrugs off fire; only its open maw is vulnerable, when it roars and when it's stunned.",
          objText: "Defeat THE GORGER — hit the mouth", reward: { credits: 6500, xp: 4000 } },
      ],
    },
  ];

  function Campaign() { this.acts = ACTS; }

  Campaign.prototype.allMissions = function () {
    var out = [];
    ACTS.forEach(function (a) { a.missions.forEach(function (m) { out.push({ act: a, mission: m }); }); });
    return out;
  };
  Campaign.prototype.findMission = function (id) {
    var all = this.allMissions();
    for (var i = 0; i < all.length; i++) if (all[i].mission.id === id) return all[i];
    return null;
  };
  Campaign.prototype.missionIndex = function (id) {
    var all = this.allMissions();
    for (var i = 0; i < all.length; i++) if (all[i].mission.id === id) return i;
    return -1;
  };
  Campaign.prototype.nextMissionId = function (id) {
    var idx = this.missionIndex(id);
    var all = this.allMissions();
    return (idx >= 0 && idx + 1 < all.length) ? all[idx + 1].mission.id : null;
  };
  Campaign.prototype.total = function () { return this.allMissions().length; };

  G.campaign = new Campaign();
})(window.GAME);
