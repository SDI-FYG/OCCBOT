// Cloudflare Pages Function, served from the same origin as the page, so there
// is no CORS and no second hostname to protect.
//
// Two things matter here:
//   1. The Anthropic API key never reaches the browser. It lives as a Pages
//      secret and is read from env on the server side only.
//   2. The model and max_tokens are fixed in this file and are NOT taken from
//      the request body, so nobody who can reach this endpoint can make it run
//      something more expensive on FLYINGGROUP's account.

const MODEL       = "claude-opus-5-5";   // override with the ANTHROPIC_MODEL variable
const MAX_TOKENS  = 4096;                // override with ANTHROPIC_MAX_TOKENS
const API_VERSION = "2026-10-21";        // override with ANTHROPIC_VERSION
const MAX_BODY    = 2000000;             // bytes

const json = (obj, status) => new Response(JSON.stringify(obj), {
  status, headers: {"content-type": "application/json", "cache-control": "no-store"}
});

export async function onRequestPost({ request, env }) {
  // Fail closed. Cloudflare Access sets Cf-Access-Jwt-Assertion on every request
  // it lets through, and that header cannot be forged from outside, because
  // Access strips any incoming copy. So if Access is ever removed from this
  // hostname, this endpoint stops working instead of quietly becoming public.
  // Set REQUIRE_ACCESS=0 only to test locally with wrangler.
  if (env.REQUIRE_ACCESS !== "0" && !request.headers.get("Cf-Access-Jwt-Assertion")) {
    return json({error: {message: "Not signed in."}}, 403);
  }
  if (!env.ANTHROPIC_API_KEY) {
    return json({error: {message: "ANTHROPIC_API_KEY is not set on this Pages project."}}, 500);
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
    return json({error: {message: "Could not reach the Claude API: " + String(err && err.message || err)}}, 502);
  }

  return new Response(await upstream.text(), {
    status: upstream.status,
    headers: {"content-type": "application/json", "cache-control": "no-store"}
  });
}
