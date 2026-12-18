// Pairing nearby checks the screen on the home wifi over plain http: the screen has no certificate for its address at
// home (kiosk Buurt.java). Android blocks plain http unless the app allows it; this sets that in the manifest.
// The hub itself is only reached over https. iOS needs no plugin: app.json has the "Lokaal netwerk" text and
// NSAllowsLocalNetworking.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function lokaalNetwerk(config) {
  return withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application?.[0];
    if (app) app.$['android:usesCleartextTraffic'] = 'true';
    return c;
  });
};
