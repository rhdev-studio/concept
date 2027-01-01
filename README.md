# Concept v1.0.2

This snapshot includes the locally tested connector rendering optimization.

## Run the built app
From the extracted Concept directory, run `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` and open http://127.0.0.1:8080. For static hosting, serve the contents of dist at the site root.

## Development
Use Node.js 24 or newer with npm. Run `npm ci`, then `npm run dev`. Run `npm test` for tests and `npm run build` to regenerate dist.

Documents and preferences are stored in the browser. To move documents between sites, use Settings to back up your library and import it on the new site.
