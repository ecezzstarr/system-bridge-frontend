# WEAVE company material standard — proposed source-level specification

## Authority and scope

The company's own approved architecture is the source, not a generic industrial theme. Use the official Company Grounds GLB and existing approved artwork without substituting invented logos, buildings or business activity. The shared identity derives from the official Plus white/gold architectural reference; Standard, Pro, Premium and Plus keep their individual approved environments and access rules.

Source references:
- docs/native-company-grounds.md
- docs/plus-file-folder-official-world.md (approved 2026-10-23)
- docs/premium-file-folder-official-world.md (approved 2026-10-24)
- docs/standard-file-folder-official-world.md
- lib/file-folder-world-presets.ts (Pro approved 2026-11-14)
- docs/file-folder-luxury-mechanization-phase-1.md

## Material hierarchy

| Material family | Purpose | Existing source / implementation |
| --- | --- | --- |
| Porcelain, marble, enamel | Company foundations and clean institutional architecture; workshop reading surfaces | public/weave/file-folder/assets/plus-porcelain-marble.svg; FileFolderLuxuryMaterial |
| Machined metal | Load-bearing frames, terminals, equipment rails, fabrication | city-material-atlas.png; CityMaterial; EnterpriseMaterial |
| Brushed gold | Restrained signature trim, connection points, important entrances | plus-brushed-gold.svg; FileFolderLuxuryMaterial |
| Architectural glazing | Visible interiors, partitions and instrument windows | EnterpriseMaterial glass; shared reflection lighting |
| Mineral stone and graphite | Terrain, heavy foundations, technical work and Premium-specific identity | city-material-atlas.png; approved tier palettes |
| Water and controlled light | Environmental continuity, movement and visible state | EnterpriseWaterMaterial and existing living shaders |

These are visual material families, not specifications for actual physical construction, metal alloys or chemical formulation. Use material appropriate to the function and scale; avoid gold on every surface, generic neon decoration, ungrounded gears and fake live status.

## Department interpretation

- Hope: clear public-facing studio and communications infrastructure; glazing and precision frames.
- Stability: practical production, storage, dispatch and physical-service work; durable mineral surfaces and metal equipment.
- Dream Lovely: owner-controlled business worlds and public Customer Doors; material identity follows purchased tier, not a single company palette.
- A Time: legible instrument panels, workbenches, code and operational control; matte surfaces and purposeful signals; preserve the actual workflows.
- Flame: continuous company intelligence and visible equipment only where appropriate; never imply operational activity without records.

## Rendering quality

The installed Plus assets are 512px procedural SVGs, and the city atlas is cropped to bounded tiles. They are useful first-party sources but not a full scanned PBR asset library. Deriving relief from color is an approximation, not measured surface topography. This change calibrates the roughness multiplier to avoid double attenuation and reuses bounded 64px reflection lighting in public estate and workshop scenes. It does not claim photographic parity or replace the existing texture artwork.

Future material acquisition should use reviewed first-party or licensed seamless base-color, normal, roughness and metalness maps, consistent physical scale, baked geometry where appropriate and compressed GPU formats with device-tier budgets. Keep color maps sRGB and normal/roughness maps linear. Avoid excessive transparent overlap and full-screen effects on phones. Preserve artwork provenance, role permissions, actual construction and business records.

## Release acceptance

Compare the actual Android and desktop scenes against the approved references, including grazing angles, reflection behavior, readable controls, tier distinction, slow-network fallback, reduced motion and GPU memory after repeated entry/exit. Verify CI and deployment separately. The existing Visual Systems Workshop controls Flame appearance and motion; it is not yet a general material import pipeline. No unsupported runtime import or publish capability is implied.


## Local architecture finish pass — 22 December 2026

Four generated photographic-style material swatches (porcelain, machined aluminum, limestone, champagne brass) are cut from one first-party ImageGen atlas, resized to 512 px and encoded as local WebP. These are authored visual base-color assets, **not measured scans or physical material specifications**. Total compressed material payload is 107,004 bytes. Used for the company chrome, department entrance housings and captions, workshop frames, File Folder preview surfaces and close-range 3D workshop floors, structure and equipment rails. Matte finishes receive readable dark text; dark controls retain high-contrast white text. Each tier still controls its own material tint. Existing official portraits, world meshes, tier palettes, permissions, operational records and payment flow stay unchanged.

The public 3D inspection was observed returning an empty fallback on a browser without WebGL. The fallback now shows the selected tier's existing artwork and an explicit status, and the model's orbit/workshop controls appear only after its first real frame. The artwork remains a public concept rather than a live operating environment. No extra animation or remote runtime image service is required.

The 3D finish uses the generated color maps with physically shaded roughness and metalness values, not calibrated normals or measured metallic response. Full visual acceptance still needs a real GPU browser on desktop and mobile; a source check or static layout fixture cannot establish photographic parity.

## Connected interface finish — 22 December 2026

The material library now also supplies opt-in component tokens to the native Company Grounds, department threshold, A Time job publishing (both routes), File Folder inspection and the actual Echo/Eight/River boards. The shared Flame face shows a compact metal/glass identity chamber, a single selector rail, opaque reading well and machined composer dock. The selected model is an identity, not a live health claim. No extra images or new WebGL instance are required. The signed-in sound control is in the global header, with the existing DJ playback owner retained; the floating mirror only remains outside the signed-in shell when no in-flow control is available. Private File Folder tier worlds, permissions, payment/role logic and official icon artwork are unchanged. The visual material recipe is not a claim of photorealistic parity with the rendered concept.

Acceptance: actual local Next application with synthetic role/API fixtures rendered Company Grounds, all four public tier images, A Time job publishing and each of Echo, Eight and River at 360, 393 and 1280 px. Confirmed decoded artwork, no document overflow, a visible phone identity and composer in the first dashboard viewport, keyboard focus, forced-color fallback, in-flow sound control with local silent test playback, and no duplicate DJ mirror. The browser suite is registered in presentation CI. Private tier world GPU fidelity, installed phone icon refresh, real paid operations and live user permissions were not tested by this visual pass.

### Recessed Flame instrument and newcomer orientation

The Flame reading channel is a cool frosted mineral surface inside a graphite/aluminum enclosure, with controlled inset relief and visible texture throughout the full reading well. Actual turns use rectangular enamel record strips, not paper-like bubbles. The composer remains a separate tactile hardware rail. Echo Activity, usage, notes and wallet reading channels use the same treatment. Human conversations and private tier worlds retain their designs. Grounds and Company Overview share a visible beginner role directory: online Bridger work, Agent product sales/distribution and approved physical jobs/services, Client businesses and authorized Administrations. Real entry links, job review and evidence steps, and no earnings guarantees. The separate registration terms remain unchanged; first-activity onboarding copy reflects Agent Work and regional physical jobs.
