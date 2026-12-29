# ERROR 404 — public deployment

Deploy this as one Node.js **Web Service**. It uses Express and Socket.IO, so do not deploy it as a static site.

## Render setup

1. Create a GitHub repository and upload the contents of this folder to its root. `server.js`, `pool.js`, `cardgames.js`, `package.json`, `package-lock.json`, and `public/` must be at the repository root. Do not upload `node_modules`.
2. In Render, select **New → Blueprint**, connect the repository, and let Render read `render.yaml`. Or create a Node Web Service manually with build command `npm ci` and start command `npm start`.
3. After Render assigns the service URL, open its Environment settings and set `PUBLIC_URL` to that exact HTTPS URL (for example `https://error-404-games.onrender.com`, with no trailing slash). Save and redeploy. All lobby/game QR codes use this setting, so phones will connect to the public HTTPS site rather than the host PC's private LAN address.
4. Open the Render URL; `/` redirects to `/hub.html`. Scan the lobby QR with phones.

## Important limitations

- The included Blueprint uses Render's Free plan for initial testing. Free web services sleep after 15 minutes without inbound traffic and may restart. Wake-up can take about a minute.
- Game rooms, players, and current sessions are held in server memory. A restart, deploy, or sleep clears active rooms; players must rejoin. Keep the service at one instance because multiple instances would not share this in-memory state.
- For uninterrupted parties, use a paid always-on web service. Render currently lists paid web services from $7/month. If you later want multiple instances or durable player accounts, move room/session state to a shared datastore.
- The Render `onrender.com` URL is the permanent default service URL. A custom domain can be attached later; Render provides managed TLS and redirects HTTP to HTTPS for custom domains.

## Local development

Run `npm ci` and `npm start`. If `PUBLIC_URL` is not set, QR generation continues to use the local LAN address as before.
