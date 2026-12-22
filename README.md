# Concept Visual Thinking Workspace Beta

Svelte 5, TypeScript and Vite. Run commands from the extracted Concept folder.

## Bun

    bun install
    bun --bun run dev

Open the local URL printed by Vite. Build the static site with these commands.

    bun --bun x vite build
    bun cache.mjs

## Node.js 24 and npm

    npm ci
    npm run dev

Run the tests and create the production build with Node.js 24.

    npm test
    npm run build

Serve dist at the root of an HTTPS site for offline support. The cache script generates the service worker after Vite builds the assets.

Documents live in browser storage. To transfer them, use Settings > Back up library on the original site and Settings > Import or restore on the new site.
