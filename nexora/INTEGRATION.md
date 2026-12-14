# Nexora source integration

Run `node nexora/import-sources.cjs` from the repository root with Node.js and Git installed. This checks out five pinned sources into isolated directories and adds a brand metadata file to each; it does not install dependencies, execute upstream code, rewrite interfaces, or deploy anything. Existing directories are never overwritten. Inspect the original build and security instructions before proceeding.

MIT projects must retain notices. AGPL projects require corresponding source availability as applicable, including modified network-served versions. Keep all original notices and review third-party licenses. Workspace remains blocked pending license verification. Existing Maya remains independent.

Integration order: Notes (local desktop), Business (Cloudflare plus Meta credentials), Agent (isolated runtime), Voice (desktop/backend), Studio (desktop/editor). Each needs its own build, UI branding patch, integration tests and release gate. Shared sign-in is not implemented. Never copy credentials between applications.
