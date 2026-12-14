// occbot, a Cloudflare Worker that serves the OCC Assistant and proxies Claude.
//
// public/ holds index.html (the assistant, with the whole corpus inside it) and
// _headers. Any path that matches a file in public/ is served directly and this
// script never runs. /api/claude matches no file, so it lands here.
//
// Two things matter here:
//   1. The Anthropic API key never reaches the browser. It is a Worker secret,
//      read from env on the server side only.
//   2. The model and max_tokens are fixed in this file and are NOT taken from
//      the request body, so nobody who can sign in can make this run something
//      more expensive on FLYINGGROUP's account.

const MODEL       = "claude-opus-5-5";   // override with the ANTHROPIC_MODEL variable
const MAX_TOKENS  = 4096;                // override with ANTHROPIC_MAX_TOKENS
const API_VERSION = "2026-10-21";        // override with ANTHROPIC_VERSION
const MAX_BODY    = 2000000;             // bytes

const json = (obj, status) => new Response(JSON.stringify(obj), {
  status, headers: {"content-type": "application/json", "cache-control": "no-store"}
});

// Cloudflare Access sets both of these on a protected hostname, and strips any
// copy that arrives from outside, so neither can be forged. Requiring one means
// that if Access is ever taken off this Worker, the assistant stops answering
// instead of quietly becoming a public endpoint on FLYINGGROUP's credits.
function signedIn(request){
  if (request.headers.get("Cf-Access-Jwt-Assertion")) return true;
  return /(^|;\s*)CF_Authorization=/.test(request.headers.get("cookie") || "");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/claude") return env.ASSETS.fetch(request);
    if (request.method !== "POST") return json({error: {message: "Method not allowed."}}, 405);

    if (env.REQUIRE_ACCESS !== "0" && !signedIn(request)) {
      return json({error: {message: "Not signed in."}}, 403);
    }
    if (!env.ANTHROPIC_API_KEY) {
      return json({error: {message: "ANTHROPIC_API_KEY is not set on this Worker."}}, 500);
    }

    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({error: {message: "Request too large."}}, 413);

    let body;
    try { body = JSON.parse(raw); }
    catch (_) { return json({error: {message: "Invalid JSON."}}, 400); }
    if (!Array.isArray(body.messages) || !body.messages.length) {
      return json({error: {message: "messages is required."}}, 400);
    }

    let upstream;
    try {
      upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": env.ANTHROPIC_API_KEY,
          "anthropic-version": env.ANTHROPIC_VERSION || API_VERSION,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model: env.ANTHROPIC_MODEL || MODEL,
          max_tokens: Number(env.ANTHROPIC_MAX_TOKENS) || MAX_TOKENS,
          messages: body.messages,
          tools: Array.isArray(body.tools) ? body.tools : []
        })
      });
    } catch (err) {
      return json({error: {message: "Could not reach the Claude API: " + String((err && err.message) || err)}}, 502);
    }

    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: {"content-type": "application/json", "cache-control": "no-store"}
    });
  }
};
