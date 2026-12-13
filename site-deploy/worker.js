// Sends www.nuenzo.nl to the apex domain; everything else is served from the static assets.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === 'www.nuenzo.nl') {
      url.hostname = 'nuenzo.nl';
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
