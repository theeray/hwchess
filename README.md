# Headwaters Chess Club

A website and chess application for the Bemidji club, maintained in [theeray/hwchess](https://github.com/theeray/hwchess) and deployed with classic Firebase Hosting. The primary Hosting destination is [hwchess.web.app](https://hwchess.web.app), within Firebase project **hwchess-ad447**. The deployment helper publishes the club site first, then redirects the previous `hwchess-ad447.web.app` and `hwchess-ad447.firebaseapp.com` addresses to it.

## Current state

The public website is hosted, and the local website, computer chess, live opening guide, browser-session dashboard, photos, and bracket demo work without a Firebase connection. A repository update needs a separate Hosting deployment before it appears on the live site.

Real account registration, member play, administrator controls, and persistent records are implemented but intentionally unavailable while `public/firebase-config.js` sets the configuration to `null`. Activating these features requires the Firebase backend and verified administrator accounts. Eric Carlson, Dan Batson, Yohan, and Chris Maloney are the authorized administrator roster pending activation and access verification; their names alone do not grant account access.

## Included

- Babe the Blue Knight branding; white and black chessboards with the rounded traditional pieces requested in the latest reference.
- Sundays 1–4 pm, led by Dan Batson at Headwaters Performance Hall; equipment provided and all levels welcome.
- February 28, 2027 tournament, 1–5 pm Central, with a calendar download. Entry fees and tournament time controls remain unannounced.
- TAD website sponsorship and Headwaters space sponsorship. Watermark is held pending approval.
- User-supplied club photos, sponsor logos, and links to club news and Region 2 Arts Council.
- Email/password or SMS-code accounts, verified-identity applications, administrator approval, and private membership records.
- Per-division single-elimination or club Swiss tournaments for 2–128 entrants; independent rosters, automatic byes, results and CSV export. Open up to eight tournaments together in the tournament desk. Swiss uses 1/½/0 scoring, score-based pairings without repeat opponents, explicit next-round pairing, and Buchholz/Sonneborn–Berger standings; it is not a certified FIDE Dutch system. Elimination draws replay with colors switched; Swiss draws stand. Corrections clear dependent later rounds.
- Administrator albums with retained originals, optimized previews, captions, alt text, ordering, and separate album/photo visibility. Newly uploaded photos start hidden.
- Computer opponents: choose White or Black against Babe easy, relaxed Lucette intermediate, Paul advanced, or Nahoy. Nahoy follows Yoham_123’s recorded choices from the rolling past year, then uses Stockfish's 1,760 engine target off script. Explicit queen/rook/bishop/knight promotion, castling, en passant, checkmate and draws. The board uses white squares in place of blue and black squares in place of red, with a light corner on the right. See [Nahoy](docs/NAHOY.md) for its training window, refresh command, data, and limits.
- Interactive London System, English, Bishop’s Opening, Sicilian, and Trompowsky lessons at `#learn`: original move explanations, practice for your side, plan checks, and browser-only completion marks. The Trompowsky course covers eight branches, including the seven reply families in the supplied book contents, with its own explanations and exercises. See [lesson sources](docs/OPENING-SOURCES.md).
- 3,865 named opening lines from Lichess. Possibilities narrow by move sequence; recognized transpositions and out-of-book positions are identified.
- Approved-member challenges: choose your White or Black pieces and blitz 3+2, rapid 10+5, untimed, or 14 days **per move**. The invitation shows each player's color before acceptance. Server-validated moves and clocks, realtime game views, draw offers and resignation. Existing invitations without a color choice retain their original random-color acceptance behavior.
- One private Headwaters website rating for approved members, with completed member and computer games both counting. Overall, member, computer and per-opponent records; dated game history and rating changes; PGN downloads and opening suggestions. The first ten rated games are marked provisional. See [club ratings](docs/RATINGS.md).

## Run locally

Use Node.js **24.12 or newer** for the website build, Firebase client SDK and test tools. The undeployed Functions code retains its Node 22 runtime and has a separate compatibility check. Java 25 or newer is needed for the emulator suite.

```sh
npm ci
npm --prefix functions ci
npm run dev
```

Run `npm test` for domain tests and `npm run build` for the static build. A managed preview can use the root Vite project. For server tests:

```sh
npm exec -- firebase emulators:exec --project demo-headwaters --only auth,firestore,storage,functions 'node --test tests/rules.test.js && node --test functions/integration.test.mjs'
```

See [verification](docs/VERIFICATION.md) for completed checks and environment limitations, [deployment](docs/DEPLOYMENT.md) for setup, and [assets](docs/ASSETS.md) for provenance.

## Publish a website update

From an authenticated checkout using Node 24.12 or newer, publish only the public club site:

```sh
npm ci --include=dev
npm run deploy:public
```

`deploy:public` builds the site and uses the locked, tested Firebase CLI to publish only `hosting:club` at **hwchess.web.app**, within project **hwchess-ad447**. It does not activate accounts, billing or backend services. The optional `bash scripts/deploy-hosting.sh` helper also refreshes the existing legacy redirects. The [deployment guide](docs/DEPLOYMENT.md) includes a Firebase console Cloud Shell option that avoids transferring a sign-in code into chat.

## Practical limits

Swiss uses a club pairing system, not a certified FIDE Dutch implementation; its tiebreaks do not use FIDE virtual-opponent adjustments. Correspondence is 14 days per move. Challenges appear inside the app; email/push reminders are not enabled. A timeout is settled when a player submits a move or checks timeout. Computer results are submitted by the browser and validated for standard-start legal completed play; they count toward this website’s informal club rating. Bot reference ratings are calibration settings, not measured US Chess or Chess.com ratings. These records are not anti-cheat-certified tournament results. Opening suggestions are repertoire suggestions, not a full engine analysis or mistake review. Browser-only history lasts for the current browser session; approved members can sync completed games. Administrative list views are currently bounded to 300 records and album views to 500 photos.

The tournament desk is available at `#desk`. With the backend disconnected, it is clearly marked as a browser-session demo and does not publish club records. With a verified admin and configured backend, it opens independent live tournaments. Backend format/action changes require redeploying the Functions code as well as Hosting.

Membership applications include an optional Chess.com profile link. Adding one shares it with approved members in the club lobby; members can edit or remove it from My membership. Links open Chess.com, where the visitor chooses Add Friend. The site does not collect Chess.com passwords or send friend requests automatically. This feature requires the connected backend and the `updateMemberProfile` callable. See the [iPhone publishing instructions](docs/DEPLOYMENT.md#publish-from-an-iphone) for Hosting updates.

Dependency maintenance is documented in [DEPENDENCIES.md](docs/DEPENDENCIES.md). Run `npm run audit:dependencies` to check both lockfiles; CI runs the same full audit, regression tests and build before release.
