# Verification

## December 20, 2026 update

All 55 unit/domain tests and the production build pass locally. New coverage includes club Swiss pairing for rosters of 2–128, no repeated opponents, half-point draws, byes, corrections, draft format changes, independent tournament state and browser-session storage, promotion choices for both colors, cancelled computer searches, relaxed opponent ordering, and Nahoy's source filtering, rolling expiry, legal choices and compressed model loading. Chess.com profile tests cover safe URL normalization, escaped rendering, optional sharing, and rejection of identity or membership-state injection.

The new profile callable integration scenario checks application, approval, owner edits and removal, approval changes, directory synchronization, unauthorized updates and existing records without a profile. Access-rule checks keep shared links restricted to approved members and administrators. The iPhone deployment command block was checked with `bash -n`; it has not been run in the user's mobile Cloud Shell.

Nahoy's initial public-data import contains 1,456 eligible completed standard-chess games and 49,782 own-side moves from Yoham_123. Its capped position book and full phase statistics are documented in `NAHOY.md`. No Chess.com login was needed.

The cloud browser cannot reach this workspace's local preview port, so the new interactive UI has not received a browser check here. The existing published Play page was inspected and still showed the previous three opponents. Hosting deployment failed with a missing Firebase login; these changes are not yet claimed live. The backend remains disconnected, and no production account roles or tournament records were changed.

The latest Firebase CLI now requires Java 25 for emulators. The verification workflow has been updated accordingly. The new HTTPS callable integration scenario covers a complete Swiss event and concurrent independent tournament revisions; its execution result is recorded in the GitHub Actions run for the update.

## October 25, 2026 verification

This is a tested development build, not a claim of production security certification.

## Completed

The full [GitHub Actions verification run](https://github.com/theeray/hwchess/actions/runs/40248982203) passed for commit `b27fb4e86afbf2041d714db77b0d422bfc7be8d0`: 20 domain tests, 8 access-rule tests, the full HTTPS callable integration test, and the production build.

- 20 domain tests: all roster sizes 2–128, byes, advancement, draws, forfeits, corrections, frozen archives, input validation, membership/role input boundaries, legal chess moves, turns, server clock math, correspondence deadlines, draw offers, checkmate, repetition, and all 3,865 opening lines.
- Firestore emulator access checks: owner/admin reads, private member/contact records, published-only queries, hidden/draft album metadata, verified-email and verified-phone admin requirements, participant-only games, private statistics, and denial of all direct client writes including admin writes.
- Integration test passed against local Auth and Firestore emulators by invoking callable handlers directly with verified emulator ID tokens. It exercised member applications/approval, rejection of non-admin approval, pending-member challenge denial, bracket generation and finalization, stale-revision rejection, album drafts, member challenge acceptance, turn and revision enforcement, resignation, head-to-head statistics, and idempotent practice saves.
- Browser checks: Babe's legal response to e4, opening recognition/narrowing, recording a completed practice result, matching opening suggestions, desktop and phone-width layout. Latest pieces match the supplied rounded Neo reference on the existing red and blue board.
- Production bundling completed successfully.

## Verification scope

The workspace blocked the Functions emulator Unix socket and Storage-to-Firestore requests, so the full suite was run successfully on GitHub's runner. This covered the real HTTPS callable wrapper, email and emulated SMS sign-in, admin-role enforcement, both same-content and changed-content photo overwrite rejection, and published/hidden photo access. The overwrite rule explicitly requires `resource == null`; updates and deletion are denied.

Production Firebase services are not connected or deployed. Real SMS delivery, email delivery, bucket CORS, and final account roles still require acceptance checks in the chosen Firebase project. No real admin roles have been granted yet, and no SMS was sent to a real phone during testing.

## Security design

Client Firestore writes are denied. Validated callables perform all member, tournament, photo metadata and game mutations. Verified phone sign-in now qualifies alongside verified email; supplying a phone field alone never grants access. Admin callables fetch current Auth role/verification state rather than trusting a form or local flag. Membership approval is stored server-side; online games require approved membership. Game turns, legality, revisions and time are checked server-side. Tournament revisions avoid accidental concurrent overwrites, and admin actions are recorded in an audit collection.

Private records are restricted to their owner, game participants, or verified admins as appropriate. Public albums and photos need explicit publication flags; newly uploaded photo metadata starts hidden. Image uploads require verified admin claims, an existing album, approved MIME types and size bounds. Originals cannot be overwritten. Public player display names should be used instead of publishing contact details.

The original release kept practice results unrated. The club-rating update below adds them to an informal website-only pool. Browser engines can be modified by users, so these results must not be treated as trusted tournament rankings. Membership approval is not an age-verification process; operators should obtain appropriate permission for minors' accounts and published photos.

## Opening lessons and weekly hours update — December 21, 2026

- All 61 domain/unit tests passed, including six learning tests that replay all 191 annotated plies and all 12 question answers.
- Production build and JavaScript/Bash syntax checks passed.
- Temporary jsdom component checks passed 16 scenarios: all four lesson cards, twelve complete walkthroughs, correct and alternate legal practice moves, both taught colors, twelve question answers, reply cancellation, keyboard edges/focus, and isolated saved progress. Five bundled-app checks covered routes, lifecycle, the weekly/tournament distinction, and Lucette’s statue link. jsdom is not a project dependency.
- Weekly Sundays are 1–4 pm. The February 28, 2027 tournament remains 1–5 pm, including its calendar end time.
- The cloud browser could not reach the local preview; these component checks do not claim a visual browser test or a live deployment.
- Email sender configuration and actual inbox/junk placement are separate outstanding production checks; source or Hosting validation alone does not prove mail delivery.

## Website ratings update — December 21, 2026

- All 79 unit/domain tests passed locally, including nine rating tests and nine ownership/history/retry tests. The production build passed.
- Rating coverage checks Elo outcomes for both sides and all four bots, zero-sum member changes, provisional status, legacy lifetime totals, standard-start replay, derived checkmate/draw/resignation results, custom-position rejection, post-terminal moves and game-size limits.
- History coverage checks original-account ownership, guest isolation, multiple pending results, retention beyond the display limit, stable-ID retries, in-flight deduplication, account changes and late responses.
- Emulator scenarios were added for concurrent duplicate bot saves, different simultaneous results sharing a rating, repeated member completion, both players’ stored changes, draws, invalid payloads and legacy no-rerating. Rule tests keep rating and per-bot statistics private and reject direct writes by every client, including admins. Their execution is recorded by GitHub Actions for this update.
- These checks do not establish a production deployment, real-account access, anti-cheat verification or email delivery. Firebase configuration remains null and production backend activation is outstanding.

## Trompowsky training update — December 21, 2026

- All 82 unit/domain tests and the production build passed locally. Nine lesson tests replay every authored move, enforce requested Trompowsky family coverage, rehearse both sides of its practice sequence and validate every accepted exercise move.
- Trompowsky adds eight example branches, 145 original annotated plies and eight White-side exercises. Across the five courses there are twenty lines, twenty exercises and 336 annotated plies. Independent review checked the concrete recaptures, bishop attacks, central pawn moves and queen-check responses.
- Ten temporary jsdom checks passed: the fifth overview card; all eight annotated walkthroughs; all eight complete White practice lines and automatic replies; every exercise; legal-alternative retries; mode, branch, reset and cleanup cancellation; isolated progress, restore and clearing; keyboard boundaries, one board tab stop and final-action focus. The temporary harness is not a dependency or a committed artifact. These are component checks, not a visual browser test.
- The user's supplied book contents define the requested reply-family scope. The linked Internet Archive item is access restricted; no full book text, chapter annotations or exercises were accessed or copied.
- This is static training with browser-local completion marks. It needs no paid service, account, billing upgrade or backend deployment. GitHub Actions verifies the committed lockfile and emulator suite separately; a successful Hosting publication is still required before the new course appears live.

## Dependency update — December 21, 2026

- Both full dependency audits, including development packages, report zero known vulnerabilities. The website's original 34 findings and the separate inactive Functions package's 11 findings are resolved. See [dependency maintenance](DEPENDENCIES.md) for pinned versions, compatibility overrides and runtime requirements.
- All 84 unit/domain tests passed locally. This includes actual archive-helper and OpenAPI controller-discovery checks for the scoped glob updates. The installed Firebase CLI reports 16.0.1.
- Twenty-six temporary component/import checks passed against the new dependencies: ten Trompowsky scenarios, eleven computer/history scenarios, and five Firebase module export checks. These exercise all eight lesson branches and exercises; both colors' promotion cancellation and underpromotion; account isolation; save retries; stale replies; and all 25 Firebase APIs used by the application. The component calls use mocks and do not establish real-account or production-backend behavior.
- All eleven backend handlers load and reject unauthenticated calls in a local import smoke check. Every declared Functions dependency engine range supports Node 22; the root dependency tree supports Node 24.12+. CI checks the separate Node 22 runtime and runs the full emulator suite on Node 24 with Java 25.
- The public deployment command builds with the locked CLI and selects only `hosting:club`. The null Firebase client configuration is unchanged. No production backend, email, SMS, account role, billing plan or paid service was activated by this update. Source verification alone does not establish a live Hosting release.
