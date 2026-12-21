# Dependency maintenance

## December 21, 2026 update

The website lockfile's 34 reported vulnerabilities (18 moderate, 12 high and 4 critical) are resolved. A separate audit of the inactive Functions package found 11 findings; those are resolved too. Both full audits, including development dependencies, now report zero known vulnerabilities. This is the registry's current advisory result, not a security certification.

| Direct dependency | Previous locked version | Updated version |
| --- | --- | --- |
| Firebase web SDK | 12.19.0 | 13.5.1 |
| Firebase rules test library | 5.0.2 | 6.0.0 |
| Firebase CLI | 14.27.0 | 16.0.1 |
| Vite | 7.3.7 | 7.3.8 |
| Firebase Admin SDK, inactive backend | 13.10.0 | 14.7.0 |
| Firebase Functions SDK, inactive backend | 6.6.0 | 7.4.1 |

The SDK and CLI updates remove affected dependency branches. Compatible transitive updates complete the fixes. The selected versions are pinned and both lockfiles are committed; no audit exclusions, severity filters or forced audit fixes are used. Chess.js, Stockfish and the website's chess rules are unchanged.

## Runtime compatibility

The website build, client SDK and test tools require **Node 24.12 or newer**. `npm run build` checks the version first; Cloud Shell instructions select Node 24. Java 25 is required for the emulator suite.

The inactive Functions runtime remains **Node 22**. Scoped overrides under `firebase-admin` select `@firebase/database-compat` 2.1.7 and `@firebase/database-types` 1.0.22 within Admin's declared version ranges, avoiding newly released Node-24-only transitive packages. Their dependency tree still uses the patched WebSocket driver. CI separately loads all callable handlers and checks unauthenticated rejection on Node 22.

## Scoped CLI compatibility overrides

Two CLI helpers, `archiver-utils` 5.0.2 and `exegesis` 4.3.0, still request an affected older glob branch. Each is scoped to glob 14.0.9, the patched version already used by the new CLI. No blanket minimatch override is applied.

`tests/tooling.test.js` resolves glob through the actual consumers and checks their CommonJS synchronous API, file selection and mapping, exclusions, hidden files, and OpenAPI controller discovery and index aliases. Revisit these overrides when those upstream helpers update their own dependencies.

## Verification and publication

```sh
npm ci
npm --prefix functions ci
npm run audit:dependencies
npm test
npm run build
```

CI runs both full audits, regression tests, the production build and Firebase emulator integration checks. Temporary component checks also exercise opening lessons, promotions, game-history ownership and retry behavior with the updated SDK exports.

For this release, publish only the static website with `npm run deploy:public`. The command uses the installed, locked CLI and selects only `hosting:club` in `hwchess-ad447`. It does not enable billing, provision services or deploy the backend. Keep the existing Spark plan and null Firebase client configuration. Installing dependency updates does not activate paid Firebase services.
