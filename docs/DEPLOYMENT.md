# GitHub and Firebase deployment

## Confirmed project and current state

- Source: https://github.com/theeray/hwchess.
- Firebase project: **hwchess-ad447**, managed with the Digital Corps Google account.
- Primary Hosting destination: https://hwchess.web.app, site ID **hwchess**, created on December 21, 2026.
- Previous addresses: https://hwchess-ad447.web.app and https://hwchess-ad447.firebaseapp.com already redirect to the primary site. The optional `scripts/deploy-hosting.sh` helper refreshes those redirects after the club site publishes successfully.
- A commit in GitHub does not publish the website. A successful Hosting deployment is required for source changes to reach either site.
- `public/firebase-config.js` currently sets `window.HEADWATERS_FIREBASE = null`. Registration, cloud records, and administrator controls remain disconnected until the backend is configured and deployed.
- Authorized administrators pending activation and access verification: **Eric Carlson, Dan Batson, Yohan, and Chris Maloney**. Keep their personal sign-in contacts out of this public repository.

## Publish the public website

Current release scope is **free Spark Hosting only**. Keep billing disabled and do not deploy Functions, Firestore or Storage as part of this update. The Trompowsky course is static browser training and requires no account, paid service or backend activation.

Bot White/Black selection and Nahoy's off-script 1,760 engine target also run entirely in the browser and ship through Hosting. The member challenge color choice additionally updates the challenge callables; it becomes usable only with the matching account backend. That backend remains disconnected under the current no-payment requirement. A Hosting publication does not activate member challenges or their new color setting.

Use Node.js 24.12 or newer and an authenticated Firebase CLI or Cloud Shell opened under the Digital Corps Google account. From an up-to-date checkout, run:

```sh
npm ci --include=dev
FIREBASE_HOSTING_UPLOAD_CONCURRENCY=1 npm run deploy:public
```

This builds the website and uses the locked CLI to publish only `hosting:club`. The existing legacy redirects do not need to be republished for an ordinary website update. The optional `bash scripts/deploy-hosting.sh` helper also refreshes those redirects, in this order:

```sh
npm exec -- firebase deploy --project hwchess-ad447 --only hosting:club --non-interactive
npm exec -- firebase deploy --project hwchess-ad447 --only hosting:legacy --non-interactive
```

The mappings are stored in `.firebaserc`: `club → hwchess`, `legacy → hwchess-ad447`. Both are within the same Firebase project. The order keeps the previous site available if the new club deployment fails. The helper does not update Git, create Hosting sites, activate administrator claims, or provision backend services. It does not reset or overwrite an existing working tree.

After publication succeeds:

- Open https://hwchess.web.app/#play and confirm Babe, Lucette, Paul, and Nahoy appear. Open Nahoy and play several moves to verify the model and chess engine load.
- Check regular Sunday hours of 1–4 pm, the February 28, 2027 tournament's unchanged 1–5 pm time, and Dan Batson's name on Home and Visit.
- Open `#learn`; check all five courses, a guided line, a practice move, a plan exercise, and the Black-side Sicilian board. Open `#learn/trompowsky` and check its eight reply branches and eight plan checks. Lucette's card and game page link to her Hackensack statue.
- Open both previous domains and verify they reach the new address. Check the root, `#visit`, and a nested calendar/asset path. The explicit root redirect handles `/`; the second redirect preserves remaining paths. Firebase's reserved `/__/*` service routes are managed by Firebase and take precedence over these redirects.
- Reload any page that was already open. Only a successful deploy and live checks establish that the changes are published.

### Publish from Cloud Shell

Open Cloud Shell using **digitalcorps.bsu@gmail.com**. The account that opens Cloud Shell matters: signing into `gcloud` as another account does not necessarily change the default credentials Firebase uses. A new Cloud Shell session under the correct Google account may be needed after switching accounts.

Google manages Cloud Shell authorization; approve its authorization prompt if shown. `firebase login:list` lists separately stored Firebase CLI accounts only. An empty list does not mean Cloud Shell's managed credentials are unavailable.

At a normal `$` terminal prompt, copy and paste this entire single line. Visual wrapping on a phone is expected:

```bash
( hwchess_runner="$(mktemp /tmp/hwchess-run.XXXXXX)" && curl -fsSL --retry 3 https://raw.githubusercontent.com/theeray/hwchess/main/scripts/deploy-cloud-shell.sh -o "$hwchess_runner" && bash "$hwchess_runner" )
```

This downloads the repository's [`scripts/deploy-cloud-shell.sh`](../scripts/deploy-cloud-shell.sh) helper into a private temporary file before running it. The helper downloads official Node.js **v24.24.0** for Linux x64 or arm64 and verifies its exact archive entry against that release's official `SHASUMS256.txt` before extraction. Node, the npm cache, and a fresh `main` checkout all stay in a new private `/tmp` directory. It does not use NVM, install tools into HOME, change PREFIX or npm configuration, delete caches, or overwrite existing source work. The existing authentication environment is inherited.

The helper installs root development dependencies from the lockfile, checks access to the intended project's Hosting sites using the local locked Firebase CLI, then builds and publishes only `hosting:club`, with one upload at a time. A failed download, checksum, install, access check, or build stops the helper. It does not refresh legacy redirects or deploy backend services.

Keep the terminal open until it prints **Deploy complete!** and **Hosting URL: https://hwchess.web.app**. A site listing proves access to read the Hosting sites; only successful deployment output and live checks confirm publication.

If the prompt is `>` instead of `$`, the shell is waiting for an incomplete command. Send **Ctrl+C** once to cancel that incomplete paste, wait for the normal `$` prompt, then paste the complete single line above. Ctrl+C cancels a command; it does not copy text.

The temporary files disappear when the Cloud Shell VM ends. A later publication downloads a fresh copy again. This avoids consuming HOME's limited persistent storage without removing existing files. If a storage error remains, inspect `df -h "$HOME" /tmp` and `df -i "$HOME" /tmp`; both full storage and exhausted inodes can prevent writes. Do not delete credentials or existing projects to retry this helper.

If access is denied, check `gcloud auth list` and reopen Cloud Shell with the Digital Corps Google account. Do not assume changing the active gcloud account changed Firebase's default credentials. The helper does not start a new login or change accounts.

References: [Cloud Shell in the Firebase console](https://firebase.google.com/docs/cloud-shell), [default credentials in cloud development environments](https://cloud.google.com/docs/authentication/set-up-adc-cloud-dev-environment), [Cloud Shell temporary and persistent storage](https://docs.cloud.google.com/shell/docs/how-cloud-shell-works), [storage limits and recovery](https://docs.cloud.google.com/shell/docs/quotas-limits), [multiple Hosting sites](https://firebase.google.com/docs/hosting/multisites), and [the pinned official Node.js release](https://nodejs.org/dist/v24.24.0/).

### Publish from an iPhone

Install Google's [Google Cloud iPhone app](https://apps.apple.com/us/app/google-cloud/id1005120814). Sign in with **digitalcorps.bsu@gmail.com**, select **hwchess / hwchess-ad447**, then tap the **Cloud Shell (`>_`) icon** beside the profile picture. Google documents this terminal in its [mobile app guide](https://support.google.com/cloud/answer/6143581?hl=en).

Use the same single-line Cloud Shell command above. Copy the whole line with the code block's copy control, paste it once into the terminal, then press Return. If an earlier partial paste left a `>` prompt, cancel it with Ctrl+C before pasting. The site-access check stops on an authentication error.

This deploys the public website; the old-address redirects remain in place. Membership applications, editable Chess.com profile links, member sharing, and live Swiss administration still require the separate backend activation below. The current null Firebase configuration keeps those services disconnected; a successful Hosting deployment alone does not activate them.

### Local authentication

On a trusted computer, authenticate with:

```sh
npx -y firebase-tools@16.0.1 login
```

Use `--no-localhost` only when a remote login is needed and its final code can be entered directly into the CLI. Never place credentials or authorization codes in source control or chat. After authentication succeeds, use the Hosting-only `npm run deploy:public` command from an installed, up-to-date checkout.

## Backend activation

Hosting updates can be published while the backend remains disconnected. The following is a separate setup workflow; confirm billing and database/storage location before provisioning services.

1. Inspect the existing `hwchess-ad447` project before creating any resources. Use Standard edition Cloud Firestore for this implementation; confirm the production edition before database operations.
2. Enable the intended sign-in providers and configure their policies. Confirm that `hwchess.web.app` and any used `hwchess.firebaseapp.com` domain are listed in Authentication's authorized domains; adding a Hosting site does not by itself verify the sign-in setup. Email accounts require verification. Phone Authentication requires the intended SMS region policy and authorized Hosting domain; no SMS is sent until a user requests a code and completes reCAPTCHA.
3. Configure verification and password-reset email sender/templates. See `docs/EMAIL-DELIVERY.md` for the requested authenticated Gmail sender and the real-delivery test procedure; configuration and inbox placement must be verified separately from Hosting. Create or retrieve the web app's public Firebase config and put it in `public/firebase-config.js`. Client config is public; service-account credentials are not.
4. Configure Firestore, Storage, and Functions as needed. Functions use `us-central1`; update both backend options and `src/cloud.js` if a different region is chosen. Deploying these Functions requires the [Blaze billing plan](https://firebase.google.com/docs/functions/get-started); the current Spark plan cannot run the rating or membership callables. The account owner must approve/link billing before a production backend deployment. Do not upgrade billing as part of a Hosting-only update.
5. Deploy the included rules and indexes with the backend. Storage rules consult parent Firestore album/photo documents; enable the required cross-service rules permission during deployment. Configure bucket CORS from `docs/storage-cors.example.json` for the actual Hosting origins. Photo reads use authenticated blobs, not permanent public download tokens.
6. Run the complete emulator checks before the backend deployment:

Use Node.js 24.12 or newer and Java 25 or newer for the latest Firebase CLI's emulators.

```sh
npm ci
npm --prefix functions ci
npm test
npm run build
npm exec -- firebase emulators:exec --project demo-headwaters --only auth,firestore,storage,functions 'node --test tests/rules.test.js && node --test functions/integration.test.mjs'
```

After the project setup is complete and backend deployment is authorized:

```sh
npx -y firebase-tools@16.0.1 deploy --project hwchess-ad447 --only firestore,storage,functions,hosting
```

## Administrator activation

Activate **Eric Carlson, Dan Batson, Yohan, and Chris Maloney** only for their exact verified sign-in identities. Email administrators must register and verify their email first. Phone administrators must complete SMS sign-in and submit a membership application first.

Using Application Default Credentials for **hwchess-ad447**, install the Functions dependencies and run the bootstrap helper for each authorized administrator:

```sh
npm --prefix functions ci
node functions/bootstrap-admin.mjs hwchess-ad447 VERIFIED_EMAIL_OR_E164_PHONE
```

Replace the final argument with that administrator's verified identity; do not commit personal contacts to source. The helper checks the registered account and disabled status before granting a custom admin claim. Email accounts need verified email. Phone accounts need a server-recorded membership application from a completed Firebase phone sign-in matching the exact number. It sends no invitation and creates no user account. Sign out and back in after granting the claim. Administrators who also want to play member games should submit and approve their membership application.

Before declaring account features live, independently verify all four administrators' access. Test two real non-admin accounts: email verification, pending approval, admin review, member challenges, realtime moves, clocks, and completed results. Confirm nonmembers cannot read private games or contact details. Verify published/hidden album and photo access against the deployed rules and bucket, including CORS. Test phone sign-in on the actual authorized HTTPS domain; emulator tests send no real SMS.

## GitHub verification

`.github/workflows/verify.yml` runs dependency audits, unit tests, the build, and the complete Firebase emulator checks on Node 24, plus a separate Node 22 Functions import/authentication-gate smoke check. It does not publish to Hosting. No automatic deployment workflow or deployment credential is embedded in the repository.

## Swiss and Nahoy update

Hosting publishes the brighter board, promotion dialog, easier computer levels, Nahoy model and browser demos. Actual club Swiss tournaments also require deployment of the updated Functions codebase; a Hosting-only release cannot teach an older backend the new format/actions. Keep the frontend and Functions revisions together when activating the backend. Do not provision services or change billing as part of a Hosting-only content update. The existing configuration remains disconnected until backend setup is completed.

Rebuild Nahoy before publishing newer games with `npm run build:nahoy -- Yoham_123`; the browser removes individual games as they age out of the rolling year even between refreshes. The model is a statistical style profile with engine fallback, not a replica of Yohan’s judgment. See `docs/NAHOY.md`.

## Club ratings activation

Deploy the rating-aware `savePracticeGame` and `playMemberMove` Functions together with the matching frontend. Bot saves require a game’s original signed-in owner UID; older clients without this field cannot submit new rated results. Rules continue to deny all client writes to ratings, games and history. A Hosting-only deployment leaves cloud ratings unavailable while the public Firebase configuration is null.

Before declaring ratings live, use two verified, approved test members to complete a member game and a bot game, check each outcome and rating change in the dashboard, reload, and retry the same saved bot game ID. Confirm exactly one count and one rating update per game, private access from another account, and correct unsaved/retry behavior after a temporary connection failure. No old unrated record should be silently rated again. See [rating rules and storage](RATINGS.md).
