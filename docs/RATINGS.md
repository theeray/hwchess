# Headwaters club ratings

Approved members have one private rating for games played on this website. Completed member games and computer games both count. It is independent of US Chess, FIDE and Chess.com; nothing is submitted to those services. Guest browser practice stays unrated and lasts only for the browser session.

## Calculation

New members start at **1,000**. Elo uses a fixed **K = 32**, a 400-point expected-score scale and scores of 1 for a win, ½ for a draw and 0 for a loss. The first ten rated games are marked provisional. For a member game, both ratings are calculated from the two pre-result ratings in the same transaction. For a computer game, only the member's rating changes against a fixed reference:

| Opponent | Club reference rating |
| --- | ---: |
| Babe | 600 |
| Lucette | 900 |
| Paul | 1,200 |
| Nahoy | 1,760 |

These are website calibration choices, not measured playing-strength estimates. Keep them ordered with the bot difficulty settings. A reference change applies to future games only; each saved result retains the reference and calculation version that produced its rating change.

Nahoy's reference increased from 1,300 to 1,760 with the December 21, 2026 off-script strength update. This matches the new engine target for future website results; it does not certify an official rating or change any previously saved result.

Only completed games count. Member games use server-validated moves, clocks, checkmate/draw detection and resignations. Computer-game outcomes are recomputed from their legal move history or resignation; a client-supplied result or rating is never accepted. Resetting or abandoning an active board does not award a result or change a rating. Opening lessons and tournament bracket results do not affect this pool.

## Game records and statistics

The dashboard shows the current club rating, rated-game count, combined win/loss/draw totals, separate computer/member totals, and head-to-head records. Game histories include the outcome, moves, opening where identified, completion date, color and saved rating change. The full cloud record is retained; the interface loads up to the latest 100 games of each kind. Lifetime counters are not limited to that display window.

- `memberStats/{uid}` stores the current rating and lifetime counters.
- `memberStats/{uid}/opponents/{opponentId}` stores member head-to-head totals.
- `memberStats/{uid}/bots/{botId}` stores computer head-to-head totals from this feature's launch.
- `games/{gameId}` stores member play and the participants' individual rating changes.
- `members/{uid}/practice/{gameId}` stores completed computer play and its rating change.

All rating and result writes run through approved-member callable functions. Firestore rules deny direct client writes, including writes by administrators. Personal ratings and records are visible to their owner and authorized administrators; member-game participants can also read that game's recorded changes. No public leaderboard is added.

The game record and affected statistics are written atomically. An already-saved computer-game ID returns its original stored result and rating change without counting again. Member-game completion uses its existing revision and completed-state guards. Concurrent results read the same player statistics within their transactions so a retry uses the current rating. Existing historical games remain in history with their old unrated status; they are not silently replayed into the rating pool. Combined lifetime totals include historical member/computer counters, while `ratedGames` counts only rating-aware results.

## Browser ownership and retries

A computer game started by an approved signed-in member is bound to that account's UID. Guest games and games started under a different account cannot be uploaded through the normal interface. Completed unsynced games retain their stable ID and original owner in a browser-session queue; returning to the board or dashboard retries that owner's pending results. A failed sync is shown as pending rather than reported as saved. Switching accounts never uploads another player's queue. Closing the browser session before a failed save is retried can lose that unsynced local record.

## Scope and activation

Computer engines run in the browser. Standard-start and terminal-state checks reject illegal histories, custom starting positions and invented result fields, but cannot prove the chosen bot produced every opponent move. This informal progress rating is not an anti-cheat-certified competition ranking.

The rating backend is implemented separately from Hosting. With `window.HEADWATERS_FIREBASE = null`, the site cannot create accounts or save cloud ratings. Activation requires configured Authentication, approved memberships, Firestore rules/indexes and the matching Functions deployment. The current project is on Spark; Cloud Functions deployment requires the account owner's Blaze billing setup. Use [the deployment guide](DEPLOYMENT.md) and complete the production acceptance checks before describing ratings as live.
