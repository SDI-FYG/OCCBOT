# OCC Assistant — occbot

The same assistant as the Claude artifact, deployed as a Cloudflare Worker with
static assets, behind Cloudflare Access.

| path | what it is |
|---|---|
| `public/index.html` | the whole thing: the corpus of the FLYINGGROUP operational documentation (gzipped and base64-encoded inside the page), the search tools, and the UI. Around 14 MB. Rebuilt every morning. |
| `public/_headers` | security headers; `index.html` revalidates rather than caching, because it changes daily. |
| `src/index.js` | the Worker. Serves everything in `public/`, and handles `POST /api/claude` by proxying to the Anthropic API with the key held server-side. |
| `wrangler.jsonc` | name, entry point, and the assets directory and binding. |

Build settings in Cloudflare: build command empty, deploy command `npx wrangler deploy`, root directory `/`.

## This Worker must stay behind Cloudflare Access

`public/index.html` contains the full text of the operations manuals for three
AOCs. There is no login inside the page and there cannot be one: the browser has
to download the whole file before any script runs. Access is the only thing
keeping it private.

`src/index.js` refuses every `/api/claude` request that carries neither the
`Cf-Access-Jwt-Assertion` header nor the `CF_Authorization` cookie, both of
which only Cloudflare Access sets. So if Access is ever taken off this Worker,
the assistant stops answering instead of quietly becoming a public endpoint on
FLYINGGROUP's Anthropic credits.

Turn Access on at Workers & Pages, occbot, Access tab, Protect this Worker
behind Access, All traffic. That covers the `workers.dev` hostname, any custom
domain, and previews.

## Variables and secrets (Settings, Variables and Secrets)

| name | type | value |
|---|---|---|
| `ANTHROPIC_API_KEY` | **Secret** | the key from the Anthropic Console |
| `ANTHROPIC_MODEL` | Text, optional | defaults to `claude-opus-5-5` |
| `ANTHROPIC_VERSION` | Text, optional | defaults to `2026-10-21` |
| `ANTHROPIC_MAX_TOKENS` | Text, optional | defaults to `4096` |
| `REQUIRE_ACCESS` | Text, optional | set to `0` only to bypass the sign-in check while testing |

Set a spend limit in the Anthropic Console. Everyone who can sign in can spend.

## What this build cannot do

The artifact version reaches the live SharePoint library through the Microsoft
365 connector, so it can check whether a document is still the current revision
and read inside documents it does not hold in full. A Worker has no such
connector, so `check_current`, `read_document` and `search_document_text` are
not in this build. It answers from the embedded text and links to SharePoint for
the rest. The daily rebuild is what keeps the embedded text current.
