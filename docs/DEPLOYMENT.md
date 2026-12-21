# GitHub and Firebase deployment

## Confirmed project and current state

- Source: https://github.com/theeray/hwchess.
- Firebase project: **hwchess-ad447**, managed with the Digital Corps Google account.
- Existing live Hosting site: https://hwchess-ad447.web.app.
- **hwchess.web.app is not in use.** Do not create, reserve, or switch to that site during this update.
- A commit in GitHub does not publish the website. A successful Hosting deployment is required for source changes to reach the live site.
- `public/firebase-config.js` currently sets `window.HEADWATERS_FIREBASE = null`. Registration, cloud records, and administrator controls remain disconnected until the backend is configured and deployed.
- Authorized administrators pending activation and access verification: **Eric Carlson, Dan Batson, Yohan, and Chris Maloney**. Keep their personal sign-in contacts out of this public repository.

## Publish the public website

Use Node.js 22 and an authenticated Firebase CLI or the Firebase console's Cloud Shell. From an up-to-date checkout, run:

```sh
bash scripts/deploy-hosting.sh
```

The helper resolves the repository location from its own path, runs `npm ci` and `npm run build`, then publishes only Hosting:

```sh
npx -y firebase-tools@latest deploy --project hwchess-ad447 --only hosting --non-interactive
```

It does not update Git, create another Hosting site, activate administrator claims, or provision backend services. Review local changes before updating an existing checkout; the helper does not reset or overwrite the working tree.

After deployment, open https://hwchess-ad447.web.app and check the February 28, 2027 event, the 1–5 pm time, and Dan Batson's name on Home and Visit. Reload the page if it was already open.

### Cloud Shell from the Firebase console

1. Open https://console.firebase.google.com/project/hwchess-ad447/overview using the Digital Corps account.
2. Open the console's **Cloud Shell** terminal. Google manages authentication there; use its authorization prompt if shown. No authorization code or credential needs to be copied into chat.
3. In Cloud Shell, clone the repository into a new directory and run the helper:

```sh
git clone https://github.com/theeray/hwchess.git hwchess-redeploy
cd hwchess-redeploy
bash scripts/deploy-hosting.sh
```

If `hwchess-redeploy` already exists, choose another unused directory name or review and update that checkout before running the helper. Do not delete, reset, or overwrite existing work to deploy.

Start Cloud Shell from the Firebase console rather than a repository-cloning `cloudshell_git_repo` link. Such links can open an isolated environment without the account credentials needed to deploy.

Google's reference: [Cloud Shell in the Firebase console](https://firebase.google.com/docs/cloud-shell).

### Publish from an iPhone

Install Google's [Google Cloud iPhone app](https://apps.apple.com/us/app/google-cloud/id1005120814). Sign in with **digitalcorps.bsu@gmail.com**, select **hwchess / hwchess-ad447**, then tap the **Cloud Shell (`>_`) icon** beside the profile picture. Google documents this terminal in its [mobile app guide](https://support.google.com/cloud/answer/6143581?hl=en). This is another way to open Cloud Shell if the embedded browser panel fails to load.

Wait for a terminal prompt and authorize Cloud Shell if Google asks. In the mobile app, an empty `gcloud auth list` does not establish that the wrong Google account is selected. Authenticate the Firebase CLI directly before deploying. First paste these commands and press Return:

```bash
nvm install 22
nvm use 22
npx -y firebase-tools@latest login --no-localhost
```

Open the sign-in link printed in the terminal, select **digitalcorps.bsu@gmail.com**, and follow Google's instructions. If it provides an authorization code, enter it directly in the Cloud Shell terminal, never in chat. Wait for the CLI to confirm login before continuing. If the CLI says it is already logged into another account, run `npx -y firebase-tools@latest login:add --no-localhost` and add the Digital Corps account.

Then paste this entire deployment block and press Return:

```bash
(
  set -e
  nvm use 22
  npx -y firebase-tools@latest login:use digitalcorps.bsu@gmail.com
  hwchess_publish_dir="$(mktemp -d "$HOME/hwchess-publish.XXXXXX")"
  git clone --depth 1 --branch main https://github.com/theeray/hwchess.git "$hwchess_publish_dir"
  cd "$hwchess_publish_dir"
  bash scripts/deploy-hosting.sh
)
```

Keep the app open until it prints **Published: https://hwchess-ad447.web.app**. The block selects the explicitly authenticated Firebase account, uses Node.js 22, and creates a new checkout without replacing existing files. It publishes the current `main` branch to the existing Hosting site.

If Firebase reports **Failed to authenticate**, run `npx -y firebase-tools@latest login --no-localhost` in the same terminal. Follow Google's link, select the Digital Corps account, and enter any authorization code directly into that terminal; never put credentials or codes in chat. Then paste the deployment block again.

This deploys only the public website. Membership applications, editable Chess.com profile links, member sharing, and live Swiss administration still require the separate backend activation below. The current null Firebase configuration keeps those services disconnected; a successful Hosting deployment alone does not activate them.

### Local authentication

On a trusted computer, authenticate with:

```sh
npx -y firebase-tools@latest login
```

Use `--no-localhost` only when a remote login is needed and its final code can be entered directly into the CLI. Never place credentials or authorization codes in source control or chat. Run the Hosting helper after authentication succeeds.

## Backend activation

Hosting updates can be published while the backend remains disconnected. The following is a separate setup workflow; confirm billing and database/storage location before provisioning services.

1. Inspect the existing `hwchess-ad447` project before creating any resources. Use Standard edition Cloud Firestore for this implementation; confirm the production edition before database operations.
2. Enable the intended sign-in providers and configure their policies. Email accounts require verification. Phone Authentication requires the intended SMS region policy and authorized Hosting domain; no SMS is sent until a user requests a code and completes reCAPTCHA.
3. Configure verification and password-reset email sender/templates. Create or retrieve the web app's public Firebase config and put it in `public/firebase-config.js`. Client config is public; service-account credentials are not.
4. Configure Firestore, Storage, and Functions as needed. Functions use `us-central1`; update both backend options and `src/cloud.js` if a different region is chosen.
5. Deploy the included rules and indexes with the backend. Storage rules consult parent Firestore album/photo documents; enable the required cross-service rules permission during deployment. Configure bucket CORS from `docs/storage-cors.example.json` for the actual Hosting origins. Photo reads use authenticated blobs, not permanent public download tokens.
6. Run the complete emulator checks before the backend deployment:

Use Node.js 22 and Java 25 or newer for the latest Firebase CLI's emulators.

```sh
npm ci
npm --prefix functions ci
npm test
npm run build
npx -y firebase-tools@latest emulators:exec --project demo-headwaters --only auth,firestore,storage,functions 'node --test tests/rules.test.js && node --test functions/integration.test.mjs'
```

After the project setup is complete and backend deployment is authorized:

```sh
npx -y firebase-tools@latest deploy --project hwchess-ad447 --only firestore,storage,functions,hosting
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

`.github/workflows/verify.yml` runs unit tests, the build, and the complete Firebase emulator checks. It does not publish to Hosting. No automatic deployment workflow or deployment credential is embedded in the repository.

## Swiss and Nahoy update

Hosting publishes the brighter board, promotion dialog, easier computer levels, Nahoy model and browser demos. Actual club Swiss tournaments also require deployment of the updated Functions codebase; a Hosting-only release cannot teach an older backend the new format/actions. Keep the frontend and Functions revisions together when activating the backend. Do not provision services or change billing as part of a Hosting-only content update. The existing configuration remains disconnected until backend setup is completed.

Rebuild Nahoy before publishing newer games with `npm run build:nahoy -- Yoham_123`; the browser removes individual games as they age out of the rolling year even between refreshes. The model is a statistical style profile with engine fallback, not a replica of Yohan’s judgment. See `docs/NAHOY.md`.
