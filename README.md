# Carrot 18+ — v1.0.0 (UniFiles API v3)

A separate UniFiles Media Provider for the public XNXX catalogue. Provider ID `carrot18plus`, display name **Carrot 18+**. It does not use the MovieBox/John provider or the old API v2 contract.

## Contract

- Provider ID: `carrot18plus`
- UniFiles API: **3** (`apiVersion: 3`)
- Structured v3 fields: `artist`, `artworkAspect`, `expiresAt`
- HTTP hosts: `www.xnxx.com`, `r.jina.ai`
- Playback/artwork hosts: `*.xnxx-cdn.com`, `*.xnxx.com`

## Catalogue coverage

No category/title filtering:

- Home rows from Best of the month and Most viewed.
- Complete paginated search.
- All tag letters and every tag listing.
- Paginated pornstars/models and model video listings.
- Details, related videos, direct MP4/HLS resolution and signed URL expiry parsing.

## HTML transport

UniFiles API v3 documents `host.http.json(request)` as the HTTP method. Because XNXX catalogue pages are HTML, the provider uses a JSON HTML relay (`https://r.jina.ai/` with `Accept: application/json` and `X-Return-Format: html`) and parses public markup. If the host exposes `host.http.text`/`string`/`raw`, it uses that direct path first. The public model listing endpoint `/porn-maker/<slug>/videos/best/<page>` returns JSON and is requested directly from `www.xnxx.com`.

## Verification

`npm test` covers fixture home, search pagination, details, playback resolution/expiry, related, tags, pornstars and model pagination. Live catalogue checks were run separately. Actual UniFiles installation/player behavior still needs a device test.
