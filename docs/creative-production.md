# WEAVE Creative Production

A Time is the Weave department that provides Flame. Administrations develops and carries the Flames and authorizes optional external production tools. A tool processes a permitted brief; it does not become the Flame, set workshop permissions, or authorize publication. Administrations can see the same configuration gates used by Echo, File Folder Flame and Creative Production in Origin Systems → Flame Registry. A configured tool is not proof of a successful generation.
The existing Image House originals, template licensing, customer doors and material editor remain independent of providers. The new /image-workshop/production workshop and its authenticated API share one generation engine with Personal Flame and File Folder Flame.

## Activation
Administrations must deliberately enable the engine using WEAVE_CREATIVE_ENABLED=true and a separate server-only WEAVE_CREATIVE_API_KEY. Configure WEAVE_CREATIVE_IMAGE_MODEL (supported existing Flare or Sunburst model identifiers) and WEAVE_CREATIVE_TEXT_MODEL with a permitted text model. Verify API organization/model access and project budget first. No ChatGPT consumer subscription or internal tool is transferred. The legacy provider generation route remains retired; stale general OPENAI_API_KEY credentials do not enable the new service.

The initial proposed tariffs are 50 Flame units for one image and 5 for written content; Administrations is exempt from units, not upstream API expense. Confirm pricing and provider budget before activation. The company-wide daily attempt limits are 30 image jobs and 150 text jobs; per-account limits are 3 image and 15 text jobs, including failures and Administrations. No automatic renewal or publishing. A request UUID identifies each manual job; a repeated request cannot dispatch the provider again. Unconfirmed running records require reconciliation, not automatic replay.

## Operating
Users choose image style and size or written content, supply a brief and explicitly authorize sending that brief to the provider. Flame accepts "generate image with provider: [brief]" and "write content with provider: [brief]" with a client request ID. The same service verifies role, consent, budget and usage. Only the explicit brief is sent; do not include private data or credentials. Images are saved under the private media namespace and displayed/downloaded through existing owner-checked routes. Written content is saved in the owner's production record. File Folder support conversation is shared with its assigned Bridger; private productions should use the manual workshop or Personal Flame. Upstream results are drafts requiring human review; they do not authorize publication or commercial claims.

## Verification and limits
Check no-key behavior, actual model calls with test credentials, failed and duplicate jobs, cross-account asset access, usage reconciliation, and backup/restore. This is prompt-to-image and text generation, not image editing, video generation, music generation, unlimited model capability or a Weave-trained model. No provider call or production configuration is performed by committing this source.

## Department visual briefs

Hope has a vertical social cover and a textured 3D outreach concept. Stability has a square 3D product render and a wide outlet layout. Dream Lovely has a wide 3D business-space render and Customer Door artwork. These are original, high-quality PNG concepts, not an interactive model, actual stock, existing property, a storefront publication, or a verified advertisement. The originals remain private.

Echo exposes only the signed-in role's shortcuts. Choose one and add a non-confidential brief, or type an explicit command such as `generate image stability-3d with provider: an unbranded carton on a stone studio plinth`. The server rejects another department’s recipe and retains the ordinary consent, private-media, retry, usage and budget rules. Each premium design uses one `quality: high` image request; A Time must account for its upstream cost when enabling the creative tool. Existing generic image commands retain their original quality and terms.

## Hope on Threads

A Bridger can say “Echo, amplify this post” in the work conversation or select Threads in Social Studio. Confirm a service from the person's own account or direct answer. When unknown, prepare a question first. Never infer a trade from a portrait. Check permission before selecting an adult portrait.

### DOT integration contract for verification

The Threads tool uses only the server-side WEAVE_DOT_URL and WEAVE_DOT_TOKEN. Leave both unset until Administrations verifies the machine's protocol. The registry reports configuration only. Missing settings, redirects, timeouts or invalid images cannot activate an external generator. The separate general workshop settings do not enable this path.

The adapter expects an HTTPS multipart POST (HTTP only for loopback), bearer authentication and an Idempotency-Key containing the job UUID. Fields are mode (scene or portrait), work, detail, direction, size (1024x1536) and optionally image (metadata-stripped JPEG). The response must be a 1024x1536 image/png within 120 seconds and 26 MiB. Test with a synthetic reference before using personal images. This contract has been tested against a simulated worker only.

The source upload is transient. A user-scoped digest and work brief are stored with the job. Creative image limits and Flame unit accounting still apply. Check the private PNG, accurate work details, likeness and disclosure. Save a draft, reload Studio history and check owner access. Obtain approval before manually replying and submitting the real Threads URL for review.
