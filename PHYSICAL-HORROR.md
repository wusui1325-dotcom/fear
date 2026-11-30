# Physical horror rebuild

Branch: `overhaul/physical-horror`

## Implemented

- Locally hosted CC0 photographic floor and plaster albedo, OpenGL normal and roughness maps from Poly Haven. Exact URLs and SHA-256 hashes: `public/materials/SOURCES.json`.
- Handheld spotlight shadows, shadow-receiving architecture, muted non-emissive supplies and medical fixtures.
- Lightweight filmic render pass with restrained peripheral falloff; no chromatic aberration or heavy blur. Low-quality mode bypasses the pass.
- Four motorized corridor barriers, animated vertically with collision and line-of-sight occlusion. Both player and monster are blocked while closed; the monster can force a nearby barrier open. Operating one produces an investigable sound.
- Photographic materials use existing procedural textures as fallback if their images fail to load.
- Reduced neon/glitch presentation and more subdued threat feedback.
- Existing directional perception, last-known-position investigation, surface-dependent footfalls and timed escape gate retained.

## Verification

`browser-smoke.mjs` runs Chromium with software WebGL in GitHub Actions, starts peaceful and horror sessions, loads the physical materials, checks barrier occlusion/opening and captures desktop/mobile screenshots. These are smoke tests, not a performance benchmark or subjective art-direction approval.

## Known boundaries

The hospital and creature remain procedural geometry, not scanned models. The floorplan and medical props are not a physically exhaustive architectural simulation. Doors are vertical security barriers, not swinging doors. Browser screenshots and real-device playtesting are required before promoting this branch to production.