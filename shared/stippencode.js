// Stippencode: a pairing code drawn as rings of big and small dots, instead of a QR code.
// The frame draws it in its light disc (shared/koppelbeeld.js); the app reads it with the camera
// (app/src/lib/stippencode.ts, which has the same layout and must stay in step with this file).
//
// The 8-character code (alphabet of 31 characters, so one 5-bit symbol per character) gets 6 Reed-Solomon
// check symbols over GF(32): 14 symbols, 70 dots, and any 3 wrongly read symbols are put right. Each symbol's
// 5 dots sit next to each other on a ring, so a smudge or a reflection usually costs one symbol, not several.
// 12 fixed dots (the sync) tell the right way up. Every place holds a dot (big is 1, small is 0), so the
// reader always finds the rings, whatever the code.
// Plain ES2017 for older Android WebViews; works in a browser (window.Stippencode) and in Node (module.exports).
(function (root) {
  'use strict';
  var TEKENS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';  // the hub's CODE_CHARACTERS
  // The rings, from the inside out: radius (part of the disc's radius), number of dots, which symbols, the sync dots
  var RINGEN = [
    { r: 0.40, n: 18, symbolen: [0, 1, 2], sync: [1, 0, 1] },
    { r: 0.60, n: 28, symbolen: [3, 4, 5, 6, 7], sync: [0, 1, 1] },
    { r: 0.80, n: 36, symbolen: [8, 9, 10, 11, 12, 13], sync: [1, 1, 0, 1, 0, 0] },
  ];
  var GROOT = 0.052, KLEIN = 0.021;  // dot radius, part of the disc's radius
  var LOGO = 0.26;                   // the middle up to here is free (koppelbeeld puts moving dots there)

  // GF(32), x^5 + x^2 + 1
  var EXP = [], LOG = [];
  (function () { var x = 1; for (var i = 0; i < 31; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 32) x ^= 37; } for (i = 31; i < 62; i++) EXP[i] = EXP[i - 31]; })();
  function mul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
  // Generator with roots alpha^0 .. alpha^5, highest power first
  var GEN = (function () {
    var g = [1];
    for (var i = 0; i < 6; i++) {
      var h = g.concat([0]);
      for (var j = 0; j < g.length; j++) h[j + 1] ^= mul(g[j], EXP[i]);
      g = h;
    }
    return g;
  })();

  function schoon(code) { return String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); }

  // The 14 symbols for a code: the 8 characters, then 6 check symbols
  function symbolen(code) {
    var c = schoon(code);
    if (c.length !== 8) throw new Error('een code heeft 8 tekens');
    var msg = [];
    for (var i = 0; i < 8; i++) {
      var v = TEKENS.indexOf(c[i]);
      if (v < 0) throw new Error('onbekend teken ' + c[i]);
      msg.push(v);
    }
    var rest = msg.concat([0, 0, 0, 0, 0, 0]);
    for (i = 0; i < 8; i++) {
      var f = rest[i];
      if (f) for (var j = 1; j < GEN.length; j++) rest[i + j] ^= mul(GEN[j], f);
    }
    return msg.concat(rest.slice(8));
  }

  // Per ring, from the top going clockwise: 1 for a big dot, 0 for a small one
  function stippen(code) {
    var s = symbolen(code);
    return RINGEN.map(function (ring) {
      var uit = [];
      ring.symbolen.forEach(function (t) { for (var b = 4; b >= 0; b--) uit.push((s[t] >> b) & 1); });
      return uit.concat(ring.sync);
    });
  }

  var api = { TEKENS: TEKENS, RINGEN: RINGEN, GROOT: GROOT, KLEIN: KLEIN, LOGO: LOGO, schoon: schoon, symbolen: symbolen, stippen: stippen };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Stippencode = api;
})(this);
