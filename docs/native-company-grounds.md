# Company Grounds (legacy scene reference)

> **December 26, 2026:** the public root and /company-grounds/interface now use a concise professional homepage instead of the 3D launch. Older, explicit grounds routes remain available for compatibility; they are not linked from the homepage. The following describes the former entrance and is retained for historical reference.

Reuse the existing official 3D Company Grounds, including its real building meshes, roles, and routes. This is not the artwork panorama and not the separate System Switch File Folder world. The app-native directory is its entrance and fallback, not a second homepage. Select **Enter Company Grounds in 3D** to load the existing scene. Before that, the directory and sign-in work without any model download, image decode, or 3D code.

- In a staged build, try `/company-grounds/interface` (no index). The root is the official online address and uses the new Company Grounds by default once this code is deployed. In a release recovery, set `WEAVE_NATIVE_GROUNDS=0` to retain the previous panorama. No deployment or flag change is part of this pull request.
- In the world, tap Hope, Stability, A Time, or Dream Lovely and open the building. A visitor is sent to the correct sign-in; a signed-in member can enter their own department, while other departments retain the current denial path. The 3D directory also links to the real published company buildings, separate from the main campuses.
- The homepage uses on-demand frames and a lower-resolution render instead of continuously animating the scene; the dedicated 3D route keeps its existing presentation. The exit to the directory sits outside the canvas and stays usable while the model loads or a rendering error occurs.
- Before production deployment, verify on an actual phone: enter one real building, check the denial/own-department flow, open a published company building, try a slow/offline connection, then leave 3D and sign in directly. Check touchscreen and keyboard separately.

The bakery reference illustrates the reason for a real address: a person can discover an open Customer Door, while staff and Clients still reach the workspaces they are permitted to use. The public **Customer Market** opens the existing catalogue of selling, published Client shops. The reference video itself does not load on the homepage.
