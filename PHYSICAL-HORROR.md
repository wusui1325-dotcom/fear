# Physical horror rebuild

Branch: `overhaul/physical-horror`

## Implemented

- Locally hosted CC0 photographic floor and plaster albedo, OpenGL normal and roughness maps from Poly Haven, cached across restarts with subtle per-wing plaster tinting. Exact URLs and SHA-256 hashes: `public/materials/manifest.json`.
- Handheld spotlight shadows (1024px high, 512px balanced, off in low-quality or when light is off), shadow-receiving architecture, muted non-emissive supplies and medical fixtures.
- Lightweight filmic render pass with restrained peripheral falloff; no chromatic aberration or heavy blur. Low-quality mode bypasses both the pass and CSS backdrop blurs.
- Eight motorized corridor barriers, animated vertically with collision, interaction/sight occlusion, and spatial forced-door audio. Both player and monster are blocked while closed; the monster can force a nearby barrier open. Operating one produces an investigable sound.
- Photographic maps are served locally; failed image requests are checked by browser tests.
- Reduced neon/glitch presentation and more subdued threat feedback.
- Existing directional perception, last-known-position investigation, surface-dependent footfalls and timed escape gate retained.

## Verification

`browser-smoke.mjs` runs Chromium with software WebGL in GitHub Actions, starts peaceful and horror sessions, loads the physical materials, checks barrier occlusion/opening and captures desktop/mobile screenshots. These are smoke tests, not a performance benchmark or subjective art-direction approval.

## Known boundaries

The hospital and creature remain procedural geometry, not scanned models. The floorplan and medical props are not a physically exhaustive architectural simulation. Doors are vertical security barriers, not swinging doors. Browser screenshots and real-device playtesting are required before promoting this branch to production.