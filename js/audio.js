/* ===================================================================
   audio.js — fully synthesized sound via WebAudio (no external files)
   =================================================================== */
(function (G) {
  "use strict";

  function Audio() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._musicNodes = [];
  }

  Audio.prototype.init = function () {
    if (this.ctx) return;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) { this.muted = true; return; }
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.6;
    this.master.connect(this.ctx.destination);
  };

  // Browsers require a user gesture to start audio
  Audio.prototype.resume = function () {
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  };

  Audio.prototype._env = function (node, gain, attack, decay, when) {
    var t = when || this.ctx.currentTime;
    var g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    node.connect(g);
    g.connect(this.master);
    return g;
  };

  // Weapon fire — different flavor per weapon type
  Audio.prototype.shoot = function (type) {
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;
    // Noise burst
    var dur = type === "shotgun" ? 0.22 : type === "sniper" ? 0.3 : 0.09;
    var buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2);
    var src = this.ctx.createBufferSource(); src.buffer = buf;
    var filt = this.ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(type === "sniper" ? 1800 : 3400, t);
    filt.frequency.exponentialRampToValueAtTime(400, t + dur);
    src.connect(filt);
    this._env(filt, type === "shotgun" ? 0.9 : 0.55, 0.001, dur, t);
    src.start(t);
    // Tonal "pew" layer for the pulse rifle vibe
    var osc = this.ctx.createOscillator();
    osc.type = "square";
    var f0 = type === "sniper" ? 220 : type === "shotgun" ? 90 : 520;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.35, t + dur * 0.8);
    this._env(osc, 0.28, 0.001, dur * 0.9, t);
    osc.start(t); osc.stop(t + dur + 0.05);
  };

  Audio.prototype.reload = function () {
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;
    this._click(t, 900); this._click(t + 0.18, 500); this._click(t + 0.42, 1200);
  };

  Audio.prototype._click = function (t, freq) {
    var osc = this.ctx.createOscillator();
    osc.type = "triangle"; osc.frequency.setValueAtTime(freq, t);
    this._env(osc, 0.25, 0.001, 0.05, t);
    osc.start(t); osc.stop(t + 0.08);
  };

  Audio.prototype.hit = function () {
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;
    var osc = this.ctx.createOscillator();
    osc.type = "sawtooth"; osc.frequency.setValueAtTime(300, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.12);
    this._env(osc, 0.3, 0.001, 0.12, t);
    osc.start(t); osc.stop(t + 0.15);
  };

  Audio.prototype.explosion = function () {
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime, dur = 0.6;
    var buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.5);
    var src = this.ctx.createBufferSource(); src.buffer = buf;
    var filt = this.ctx.createBiquadFilter(); filt.type = "lowpass";
    filt.frequency.setValueAtTime(800, t);
    filt.frequency.exponentialRampToValueAtTime(60, t + dur);
    src.connect(filt);
    this._env(filt, 1.0, 0.005, dur, t);
    src.start(t);
  };

  Audio.prototype.hurt = function () {
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;
    var osc = this.ctx.createOscillator();
    osc.type = "sawtooth"; osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.25);
    this._env(osc, 0.4, 0.002, 0.25, t);
    osc.start(t); osc.stop(t + 0.3);
  };

  Audio.prototype.pickup = function () {
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;
    [523, 784, 1046].forEach(function (f, i) {
      var osc = this.ctx.createOscillator();
      osc.type = "sine"; osc.frequency.setValueAtTime(f, t + i * 0.06);
      this._env(osc, 0.3, 0.005, 0.14, t + i * 0.06);
      osc.start(t + i * 0.06); osc.stop(t + i * 0.06 + 0.2);
    }, this);
  };

  Audio.prototype.empty = function () {
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;
    this._click(t, 250);
  };

  Audio.prototype.jump = function () {
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;
    var osc = this.ctx.createOscillator();
    osc.type = "sine"; osc.frequency.setValueAtTime(300, t);
    osc.frequency.exponentialRampToValueAtTime(600, t + 0.12);
    this._env(osc, 0.12, 0.005, 0.12, t);
    osc.start(t); osc.stop(t + 0.16);
  };

  Audio.prototype.dash = function () {
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime, dur = 0.22;
    var buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.4);
    var src = this.ctx.createBufferSource(); src.buffer = buf;
    var filt = this.ctx.createBiquadFilter(); filt.type = "bandpass";
    filt.frequency.setValueAtTime(1800, t);
    filt.frequency.exponentialRampToValueAtTime(400, t + dur);
    filt.Q.value = 1.2;
    src.connect(filt);
    this._env(filt, 0.5, 0.002, dur, t);
    src.start(t);
  };

  Audio.prototype.warp = function () {
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime, dur = 1.4;
    var osc = this.ctx.createOscillator();
    osc.type = "sawtooth"; osc.frequency.setValueAtTime(80, t);
    osc.frequency.exponentialRampToValueAtTime(1200, t + dur);
    this._env(osc, 0.3, 0.02, dur, t);
    osc.start(t); osc.stop(t + dur + 0.1);
  };

  // Ambient drone bed (planet atmosphere). Call start/stop.
  Audio.prototype.startAmbient = function (baseFreq) {
    if (this.muted || !this.ctx) return;
    this.stopAmbient();
    var t = this.ctx.currentTime;
    var g = this.ctx.createGain(); g.gain.value = 0.0; g.connect(this.master);
    g.gain.setTargetAtTime(0.08, t, 2.0);
    var freqs = [baseFreq || 55, (baseFreq || 55) * 1.5, (baseFreq || 55) * 2.02];
    var nodes = [g];
    freqs.forEach(function (f) {
      var osc = this.ctx.createOscillator();
      osc.type = "sine"; osc.frequency.value = f;
      var lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.08 + Math.random() * 0.1;
      var lfoGain = this.ctx.createGain(); lfoGain.gain.value = f * 0.01;
      lfo.connect(lfoGain); lfoGain.connect(osc.frequency);
      osc.connect(g); osc.start(t); lfo.start(t);
      nodes.push(osc, lfo);
    }, this);
    this._musicNodes = nodes;
  };

  Audio.prototype.stopAmbient = function () {
    if (!this.ctx || !this._musicNodes.length) return;
    var t = this.ctx.currentTime;
    var g = this._musicNodes[0];
    try { g.gain.setTargetAtTime(0.0001, t, 0.4); } catch (e) {}
    var nodes = this._musicNodes; this._musicNodes = [];
    setTimeout(function () { nodes.forEach(function (n) { try { n.stop && n.stop(); } catch (e) {} }); }, 1200);
  };

  G.audio = new Audio();
})(window.GAME);
