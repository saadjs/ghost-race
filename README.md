![Ghost Race](docs/ghost-race.png)

Finish a sprint to save your ghost in the browser. Race it over 100, 200, or 400 meters and hear how far ahead or behind you are.

After **GO**, alternate **A/D**, **←/→**, or the two on-screen buttons. Six green steps trigger a boost.

With Node.js 24+, run `npm ci` once.

- `npm run dev` starts the game locally.
- `npm run build:web` creates the production site in `dist/`.
- `npm run build` creates `dist/ghost-race.html` for offline play.
- `npm run deploy` builds and publishes the web game to [ghost-race.saad.sh](https://ghost-race.saad.sh) using the authenticated Cloudflare CLI (`cf`).

Cloudflare Workers Builds runs the unit tests and production build on every push to `main`, including merged pull requests. Successful builds deploy to [ghost-race.saad.sh](https://ghost-race.saad.sh).
