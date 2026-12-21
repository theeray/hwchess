# Opening lessons: research and provenance

The Learn page teaches the London System, English Opening, Bishop’s Opening and Sicilian Defense through original Headwaters explanations, twelve short example lines and twelve key-position exercises. It is an introduction to plans and observation, not a complete opening repertoire or a claim to provide the objectively best move at every position.

## Foundation selected for this site

**Lichess’s opening-name dataset plus the existing chess.js rules library** is a good fit for this small, browser-based club site. This is a project-specific choice, not a comparison proving that one resource is globally best.

- [Lichess chess-openings repository](https://github.com/lichess-org/chess-openings): primary source for named opening sequences and ECO labels. Its README describes PGN/UCI/position fields, transposition conventions and CC0 dedication. The site already retains the source `a.tsv`–`e.tsv` files in `public/openings/` and builds `book.json` with `scripts/build-openings.mjs`. This data identifies positions; it does not supply the lesson commentary or evaluate move quality.
- [chess.js documentation](https://jhlywa.github.io/chess.js/) and [license](https://github.com/jhlywa/chess.js/blob/master/LICENSE): the existing rules library supplies legal moves, position replay, notation and PGN support. It is a headless rules library, not an opening coach or chess engine. Its license permits redistribution subject to retaining the required notices. The lesson board uses the club’s existing board/piece presentation rather than importing an unrelated board package.

`src/opening-lessons.js` is newly authored curriculum. No proprietary course text, paid lesson, screenshot, diagram or annotation has been copied. Familiar opening moves and names are chess facts; the per-move explanations and questions were written for this site.

## Opening facts checked against primary educational references

| Lesson | Reference | Facts cross-checked |
| --- | --- | --- |
| London | [Chess.com London overview](https://www.chess.com/openings/London-System) | Early Bf4 before e3; c3/e3 support; Black’s central pressure and ...g6 alternatives. |
| English | [Chess.com English overview](https://www.chess.com/openings/English-Opening) | 1.c4; ...e5 and symmetrical structures; flexible central pawns; transpositions; the c4–d3–e4 setup and its d4 weakness. |
| Bishop’s | [Chess.com Bishop’s Opening overview](https://www.chess.com/openings/Bishops-Opening) | Definition 1.e4 e5 2.Bc4; early bishop development; Black’s ...d5 challenge. |
| Sicilian | [Chess.com Sicilian overview](https://www.chess.com/openings/Sicilian-Defense) | 1.e4 c5; d4 control; Open, Alapin and Closed families; semi-open c-file after the central exchange. |

These guides are linked for optional reading. Their prose and course material are not bundled. Each Headwaters line is illustrative: opponents are free to deviate. The Bishop’s lesson explicitly depends on 1...e5; it does not prescribe Bc4 against every response to 1.e4. The Sicilian examples teach Black’s decisions rather than promising a forced attack or win.

## Training patterns studied

We inspected public descriptions of widely used tools rather than copying their courses, visual design or implementation:

- [Lichess’s official Study introduction](https://lichess.org/@/lichess/blog/study-chess-the-lichess-way/V0KrLSkA) describes commented positions, variations, chapters, hidden-move exercises and PGN interchange. Applied here: concise explanations beside a replayable board, separate example branches, and a guess-the-move check.
- [Chess Tempo’s opening trainer](https://chesstempo.com/opening-training/) describes repertoire training and feedback about deviations from a repertoire. Applied here: rehearse one side with scripted opponent replies, and explain the selected lesson move after a mismatch. A repertoire mismatch is not labeled a chess blunder.
- [Chessable/Chess.com’s official review-scheduling explanation](https://support.chess.com/en/articles/10319322-how-does-the-spaced-repetition-scheduling-work) describes longer review intervals after success and shorter intervals after mistakes. It informed the value of returning to material. A completion mark or repeat button alone must not be described as a full adaptive spaced-repetition scheduler.

The instructional sequence is: understand the plan, explore both sides’ moves, rehearse your side, then answer position-specific questions. Completed exercises show that the selected lesson was rehearsed; they do not measure a player’s rating, accuracy or opening mastery.

## Validation and limits

- All twelve lines replay legally using installed chess.js 1.4.0 with strict SAN parsing: 191 annotated plies total.
- All twelve questions resolve to legal positions with the taught side to move; every accepted UCI answer is legal there.
- Lines are short examples, fourteen to seventeen plies. Their continuations are not represented as forced, exhaustive or engine-ranked.
- Per-move explanations describe concrete squares, development and pawn changes. They are original teaching notes, not imported master-game annotations or computer evaluations.
- The knowledge checks intentionally ask for a stated lesson idea. Another legal move can be reasonable chess even if it is outside that exercise’s answer set.
- The static curriculum and selected lessons can be used locally. A trained coach can expand the branches and refine the repertoire after observing members’ actual games.

## Content contract

`OPENING_LESSONS` contains an `id`, `title`, `subtitle`, `teachColor` (with `color` alias), `firstMoves`, `audience`, `intro`, `plans`, `opponentPlans`, `watchFor`, `exampleNote`, `sources`, `lines` and `questions`.

Each line has `{ id, title, description, moves: [{ san, why }] }`. Each question specifies `{ id, question, lineId, ply, correctMoves, feedback, wrongFeedback }`. `ply` is the number of moves already played from the selected line, starting at zero in the initial position. Accepted moves use UCI (`e1g1` for kingside castling), so the interface can validate board input without matching display text. Every current question is posed to its lesson’s taught color.
