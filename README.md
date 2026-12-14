# OCC Assistant — web build

The same assistant as the Claude artifact, deployed as a Cloudflare Pages site
behind Cloudflare Access.

| file | what it is |
|---|---|
| `index.html` | the whole thing: the corpus of the FLYINGGROUP operational documentation (gzipped and base64-encoded inside the page), the search tools, and the UI. Around 14 MB. Rebuilt every morning. |
| `functions/api/claude.js` | Pages Function that proxies to the Anthropic API. Holds the API key server-side and fixes the model and max_tokens. |
| `_headers` | security headers; `index.html` revalidates rather than caching, because it changes daily. |

## This site must stay behind Cloudflare Access

`index.html` contains the full text of the operations manuals for three AOCs.
There is no login inside the page and there cannot be one: the browser has to
download the whole file before any script runs. Access is the only thing
keeping it private.

`functions/api/claude.js` refuses every request that does not carry the
`Cf-Access-Jwt-Assertion` header, which only Cloudflare Access can set. If
Access is ever taken off this hostname, the assistant stops answering instead
of quietly becoming a public endpoint on FLYINGGROUP's Anthropic credits.

## Environment variables (Cloudflare Pages → Settings → Variables and Secrets)

| name | type | value |
|---|---|---|
| `ANTHROPIC_API_KEY` | **Secret** | the key from the Anthropic Console |
| `ANTHROPIC_MODEL` | Text, optional | defaults to `claude-opus-5-5` |
| `ANTHROPIC_VERSION` | Text, optional | defaults to `2026-10-21` |
| `ANTHROPIC_MAX_TOKENS` | Text, optional | defaults to `4096` |

Set a spend limit in the Anthropic Console. Everyone who can sign in can spend.

## Build settings

No build. Framework preset: none. Build command: empty. Output directory: `/`.

## What this build cannot do

The artifact version reaches the live SharePoint library through the Microsoft
365 connector, so it can check whether a document is still the current revision
and read inside documents it does not hold in full. A web page has no such
connector, so `check_current`, `read_document` and `search_document_text` are
not in this build. It answers from the embedded text and links to SharePoint
for the rest. The daily rebuild is what keeps the embedded text current.
