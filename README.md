# Vishwas OS

OS-style portfolio. **Frontend:** React 18 + Vite + TypeScript (the room is a canvas port of `mini_room.py`). **Backend:** Rust + Axum. **Image storage:** ImageKit.

## Run it
```bash
# 1. backend  (needs Rust)
cd backend && cp .env.example .env     # DATABASE_URL, AUTH_SECRET, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT
cargo run                              # http://localhost:8787

# 2. frontend (dev, proxies /api to :8787)
cd frontend && npm install && npm run dev   # http://localhost:5173

# production: npm run build, set FRONTEND_DIST=../frontend/dist, and the API serves everything
```
`Cargo.lock` is committed on purpose: it pins versions that build on Rust 1.75 and newer.

## Database (your existing Neon DB — no migration needed)
v3 uses the tables your v2 Drizzle migrations already created and creates none of its own:
| Table | Used for |
|---|---|
| `admins` | Admin login. Verifies the existing `scrypt$salt$hash` password (same parameters as v2's Node code). Password-only form; the single admin row is used. |
| `portfolio_content` (id 1, jsonb) | All portfolio content. Guests get it with every `published:false` record removed; admin gets the full draft document at `/api/admin/content` (GET/PUT). |
| `workspace_preferences` | Per-visitor desktop settings (keyed by an HMAC of an anonymous `vsh_visitor` cookie) and, under the key `__site_default__`, the site-wide defaults the admin saves. |
Keep managing the schema with Drizzle in v2. Use the **pooled** Neon string; the backend disables prepared-statement caching so PgBouncer is fine.

## Auth
- Same `AUTH_SECRET` and cookie format as v2 (`vsh_admin`, HMAC-signed, HttpOnly, SameSite=Strict, 8 h), so there is no separate JWT secret.
- Failed logins are limited to 8 per 15 minutes (in memory, per server process); every write route checks the cookie server-side.

## Files app (works like an OS file manager)
- **Admin** (real, saved to ImageKit): right-click → New Folder; per item Open, Cut, Copy, Rename (F2), Delete (Del), Copy link; **Ctrl+X / C / V**; drag items onto folders, the folder tree or the path bar to move them. **Uploading is only allowed inside the `Uploads` folder** (created automatically): drag files from your PC onto it, then cut/paste or drag them where they belong. Images, PDF, video and audio up to 250 MB.
- **Guest** (in memory, gone when the tab closes, never sent to the server): New Folder / New Text Document, rename, delete, cut/copy/paste and drag-move *their own* items. They can't change ImageKit files or anything other visitors see.
- **Public view:** guests only see the `projects` and `achievements` folders (no ImageKit sample images/videos, wallpapers or uploads), plus Socials. Admin also sees Wallpapers, Uploads and Analytics.
- Multi-select, history (Alt+←/→/↑), grid/list, sort, search, folder tree. Videos open in the Video Player (native controls; if a file can't be decoded, e.g. an HEVC phone video, it says so and links to the file).
- **Projects** (admin): right-click or “New project” to add, edit, publish/unpublish, delete (edits the `portfolio_content` row in Neon; creates `/projects/<name>` in ImageKit for images).

## Customisation: who can change what
- **Guest:** theme, wallpaper (from this device), brightness, menu-bar size, dock, room… all last only for the browser tab (sessionStorage).
- **Admin:** every change is saved automatically as the **site default** for everyone (stored in `workspace_preferences` under `__site_default__`).
- **Room:** right-click the room → Customize room…: theme, colours, RGB, lighting, day/night, character, plus **scale (+/−), rotate (±15°, flip) and move (drag)**. Click anywhere outside to close.
- **Menu bar:** battery %, Wi-Fi/network, control centre (brightness, warmth, volume, menu-bar size, theme), VSearch (Ctrl/⌘+K), and a power menu (Log out / Restart / Shut down).

## Web browser
The Browser app loads pages through `GET /api/browse?url=` in a sandboxed iframe (no `allow-same-origin`, CSP `sandbox`). The server refuses private/loopback/link-local addresses (including after redirects, with the DNS result pinned), only allows ports 80/443/8080/8443, caps pages at 12 MB, rate-limits per IP and only supports GET. Sites that need a login or heavy JavaScript (Google, YouTube, social networks) won't work. Set `BROWSER_PROXY=false` to disable it. Run the API behind a proxy that sets `X-Forwarded-For`, otherwise rate limits and analytics see the proxy's IP.

## Analytics (Admin → Analytics)
- Visitors are counted only after they accept the cookie notice. A first-party cookie identifies the browser; if it is cleared, the same IP + same device (UA, screen, timezone, language, cores) maps back to the same visitor, while a different device on the same IP is a new visitor. Raw IPs are never stored (keyed hash only). Your own visits while signed in as Admin are ignored; bots are filtered.
- Sources: tracked link (`/?c=code`) → UTM → referrer (Google, Bing, LinkedIn, Instagram, WhatsApp, X…) → in-app browser user-agent (Instagram, LinkedIn, Facebook, TikTok, Snapchat, WhatsApp…) → direct. WhatsApp and the in-app browsers often send no referrer, so create a tracked link per place you share (Links tab) for exact numbers. Google doesn't share search terms, so only the number of search visits is known.
- Also: sessions, returning visitors, time on site, devices/browsers/OS, apps opened, projects viewed, outbound clicks, games, countries (only if your host sends a country header). Set your domain in Analytics → Settings after you deploy.
- Tables are created automatically: `vos_visitors`, `vos_sessions`, `vos_events`, `vos_links` (Drizzle in v2 is unaffected).

## ImageKit folders
| Folder | Used by |
|---|---|
| `/projects/<Project Name>/` | Projects: file named `banner*` = banner, `logo*` = logo (else the first image). |
| `/achievements/<Category>/` | Achievements: one chip per sub-folder (e.g. `Certificates`). |
| `/wallpapers/` | Settings → Wallpaper gallery (admin uploads). |
| `/uploads/` | Staging area for uploads (admin only). |

## API
`POST /api/auth/login · POST /api/auth/logout · GET /api/auth/me · GET /api/files?path= · POST /api/files/upload?folder= · DELETE /api/files/:id · POST /api/files/move|rename · POST|DELETE /api/folders · POST /api/folders/move|rename · GET|PUT /api/settings · GET|PUT /api/content`
Content comes from the `portfolio_content` row. There is no content editor in v3 yet; v2’s `AdminDashboard.tsx` can edit the same document.

## Logo
`frontend/public/assets/icon.png` (your glass app icon) is used for boot, favicon, menu bar and login. The monogram is on a light card in About because it is white-on-white artwork; supply a transparent or dark-background version to use it on the desktop.

## Verified vs not verified
- Verified here: the backend against a local PostgreSQL 16 with the v2 tables and a password hash made by v2's own Node code (login, lockout, guest vs admin content, analytics identity rules: same IP + same device = one visitor, same IP + different device = two, no consent = nothing recorded, admin ignored, UTM / referrer / in-app / tracked-link classification) and Rust unit tests for the SSRF guard and the HTML rewriter. The frontend type-checks and builds, and about 70 automated jsdom checks cover the file manager (guest + admin, uploads-only rule, cut/copy/paste, API calls), terminal, arcade, browser, VSearch, settings, analytics, power menu and the room's right-click panel. The room renders to PNG correctly in day and night.
- **Not verified:** ImageKit calls (list, upload, delete, move, rename, copy; folder operations are asynchronous jobs on ImageKit's side), the Neon connection, real mouse drag-and-drop, video playback from ImageKit, the proxy against live websites (the sandbox here has no outbound access), the mobile layout, and browser support for `offsetX` hit-testing on the rotated/scaled room (Chrome/Edge/Firefox expected to work).
- Uploads are held in memory by the server, so very large videos need a bigger machine.

## Not ported from the earlier prototype
Jarvis, desktop icon dragging and desktop right-click menus.
