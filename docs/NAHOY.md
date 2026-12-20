# Nahoy: a bot inspired by Yohan's games

Nahoy uses the public Chess.com account **Yoham_123** supplied by the club. It is an independent Headwaters Chess Club feature, not affiliated with or endorsed by Chess.com.

The build reads Chess.com's documented public monthly archives, in sequence. It needs no password or account login. Only finished standard-chess games whose individual `end_time` falls within the rolling 12 calendar months ending at build time are eligible. Variants, unfinished games, nonstandard starting positions, other accounts, duplicate game records, and unparseable games are excluded. The model retains only Yohan's own moves; the opponent's choices are not counted as his behavior.

## What the bot learns

For positions in its book, Nahoy samples the legal moves Yohan actually chose, with their observed frequencies. The exact-position book is capped at 8,000 frequent positions, with coverage reserved across the opening, middlegame, and endgame; its metadata reports retained coverage. Phase-specific preferences use **all accepted games and own-side moves**, including positions outside that book. For an unseen position, a limited Stockfish candidate pool supplies legal chess calculation, and those learned preferences bias the selection. These include captures, checks, castling, piece types, pawn advances, and central-square moves, measured against the legal alternatives in his recorded positions.

This is a style-inspired statistical opponent, not a neural model or a replica of Yohan's judgment. A finite game archive cannot establish how he would calculate every unfamiliar tactic or endgame. Outside observed positions, the engine supplies calculation; the bot does not claim to reproduce his exact strength, tactical errors, or decisions.

## Refresh the public model

After `npm ci`, run from the repository:

```sh
node scripts/build-nahoy.mjs Yoham_123
```

The script writes `public/bots/nahoy.json` only after all selected archive requests succeed and at least one eligible game is parsed. It stops on unavailable data, permission failures, or persistent rate limiting, retaining the existing profile. It publishes no private profile fields, messages, opponent names, game chat, or raw PGN files. The JSON uses a gzip/base64 envelope to keep downloads small; the browser's native `DecompressionStream` reads it. Its decoded data contains game-end times, Yohan's color, his own retained position/move observations, and per-game feature counts so expired samples can be removed correctly. Legal-alternative feature averages are rounded to three decimals for compact storage.

At play time the browser applies the rolling cutoff again to **individual games**. Expired games no longer influence exact-position choices or learned style statistics, even if the static file has not been rebuilt. If no eligible games remain, Nahoy is unavailable rather than silently using older games or presenting a generic engine as trained. The profile date and eligible-game count identify the available sample; rebuild periodically to incorporate newer games. A refresh notice appears in model status after 30 days.

The builder uses standard Node `fetch`. Environments that require a configured outbound proxy should enable their supported Node proxy setting (for Node 24, `NODE_USE_ENV_PROXY=1`) and use the environment's trusted certificate bundle. Do not disable TLS certificate verification.

## Sources

- [Chess.com Published-Data API](https://www.chess.com/news/view/published-data-api): public game archives, completed-game data, timestamps, and serial-request guidance.
- [What is the PubAPI and how do I use it?](https://support.chess.com/en/articles/9650547-what-is-the-pubapi-and-how-do-i-use-it): read-only public data and independent-product guidance.
