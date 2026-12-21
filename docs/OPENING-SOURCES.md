# Opening lessons: research and provenance

The Learn page teaches the London System, English Opening, Bishop’s Opening, Sicilian Defense and Trompowsky Attack through original Headwaters explanations, twenty short example lines and twenty key-position exercises. It is an introduction to plans and observation, not a complete opening repertoire or a claim to provide the objectively best move at every position.

## Foundation selected for this site

**Lichess’s opening-name dataset plus the existing chess.js rules library** is a good fit for this small, browser-based club site. This is a project-specific choice, not a comparison proving that one resource is globally best.

- [Lichess chess-openings repository](https://github.com/lichess-org/chess-openings): primary source for named opening sequences and ECO labels. Its README describes PGN/UCI/position fields, transposition conventions and CC0 dedication. The site already retains the source `a.tsv`–`e.tsv` files in `public/openings/` and builds `book.json` with `scripts/build-openings.mjs`. This data identifies positions; it does not supply the lesson commentary or evaluate move quality.
- [chess.js documentation](https://jhlywa.github.io/chess.js/) and [license](https://github.com/jhlywa/chess.js/blob/master/LICENSE): the existing rules library supplies legal moves, position replay, notation and PGN support. It is a headless rules library, not an opening coach or chess engine. Its license permits redistribution subject to retaining the required notices. The lesson board uses the club’s existing board/piece presentation rather than importing an unrelated board package.

`src/opening-lessons.js` and `src/trompowsky-lessons.js` contain original club curriculum. No proprietary course text, paid lesson, screenshot, diagram or annotation has been copied. Familiar opening moves and names are chess facts; the per-move explanations and questions were written for this site.

## Opening facts checked against primary educational references

| Lesson | Reference | Facts cross-checked |
| --- | --- | --- |
| London | [Chess.com London overview](https://www.chess.com/openings/London-System) | Early Bf4 before e3; c3/e3 support; Black’s central pressure and ...g6 alternatives. |
| English | [Chess.com English overview](https://www.chess.com/openings/English-Opening) | 1.c4; ...e5 and symmetrical structures; flexible central pawns; transpositions; the c4–d3–e4 setup and its d4 weakness. |
| Bishop’s | [Chess.com Bishop’s Opening overview](https://www.chess.com/openings/Bishops-Opening) | Definition 1.e4 e5 2.Bc4; early bishop development; Black’s ...d5 challenge. |
| Sicilian | [Chess.com Sicilian overview](https://www.chess.com/openings/Sicilian-Defense) | 1.e4 c5; d4 control; Open, Alapin and Closed families; semi-open c-file after the central exchange. |
| Trompowsky | [Chess.com Trompowsky overview](https://www.chess.com/openings/Trompowsky-Attack) and the existing CC0 opening data | Definition 1.d4 Nf6 2.Bg5; ...d5, ...g6, ...e6, ...c5 and ...Ne4 reply families; queen recapture after ...e6; bishop/knight exchange tradeoffs. |

These guides are linked for optional reading. Their prose and course material are not bundled. Each Headwaters line is illustrative: opponents are free to deviate. The Bishop’s lesson explicitly depends on 1...e5; it does not prescribe Bc4 against every response to 1.e4. The Sicilian examples teach Black’s decisions rather than promising a forced attack or win.

## Trompowsky scope and the supplied book

The user supplied a photograph of the contents of Richard Palliser’s *Starting Out: The Trompowsky Attack* and [its Internet Archive record](https://archive.org/details/startingouttromp0000pall). The record identifies the 2009 book and marks access as restricted. We used the supplied contents to define coverage and the catalog record to identify the optional reading. We did not access the full book, import its chapters, or copy its annotations, positions, exercises or explanatory prose. This course is original introductory instruction, not the book reproduced online or a claim to cover its full analysis.

| Reply family in the supplied contents | Club lesson coverage |
| --- | --- |
| 2...d5 | Central tension and the bishop-for-knight exchange. |
| 2...g6 and minor replies | Separate fianchetto and 2...d6 examples. |
| 2...e6 | Black’s queen can recapture on f6; structural damage is not automatic. |
| 2...c5 | Answer the central challenge and develop behind a space-gaining d5. |
| 2...Ne4 | Notice the attack on Bg5 and rehearse another bishop response. |
| 2...Ne4 3.Bf4 | A retreat to f4 against Black’s ...d5 setup. |
| 2...Ne4 3.Bf4 c5 | The sharper central challenge, including a checking-queen decision. |

The third-move choices are alternative repertoire branches. They are not seven separate openings or one forced sequence. The course distinguishes an attack from a pin: in the initial Trompowsky position the f6-knight can move legally. It also teaches the cost of giving up a bishop for a knight, the benefit of Black’s bishop pair, development, central pawn breaks and king safety. Different sources use different variation labels, so the training names each concrete move sequence rather than requiring a particular book’s chapter terminology.

## Training patterns studied

We inspected public descriptions of widely used tools rather than copying their courses, visual design or implementation:

- [Lichess’s official Study introduction](https://lichess.org/@/lichess/blog/study-chess-the-lichess-way/V0KrLSkA) describes commented positions, variations, chapters, hidden-move exercises and PGN interchange. Applied here: concise explanations beside a replayable board, separate example branches, and a guess-the-move check.
- [Chess Tempo’s opening trainer](https://chesstempo.com/opening-training/) describes repertoire training and feedback about deviations from a repertoire. Applied here: rehearse one side with scripted opponent replies, and explain the selected lesson move after a mismatch. A repertoire mismatch is not labeled a chess blunder.
- [Chessable/Chess.com’s official review-scheduling explanation](https://support.chess.com/en/articles/10319322-how-does-the-spaced-repetition-scheduling-work) describes longer review intervals after success and shorter intervals after mistakes. It informed the value of returning to material. A completion mark or repeat button alone must not be described as a full adaptive spaced-repetition scheduler.

The instructional sequence is: understand the plan, explore both sides’ moves, rehearse your side, then answer position-specific questions. Completed exercises show that the selected lesson was rehearsed; they do not measure a player’s rating, accuracy or opening mastery.

## Validation and limits

- Every example line is replayed with chess.js 1.4.0 and strict SAN parsing. The original four courses contain twelve lines and 191 annotated plies; Trompowsky adds eight branches and 145 annotated plies, for 336 total.
- All twenty questions resolve to legal positions with the taught side to move; every accepted UCI answer is legal there.
- Lines are short illustrative examples. Their continuations are not represented as forced, exhaustive or engine-ranked.
- Per-move explanations describe concrete squares, development and pawn changes. They are original teaching notes, not imported master-game annotations or computer evaluations.
- The knowledge checks intentionally ask for a stated lesson idea. Another legal move can be reasonable chess even if it is outside that exercise’s answer set.
- The static curriculum and selected lessons can be used locally. A trained coach can expand the branches and refine the repertoire after observing members’ actual games.

## Content contract

`OPENING_LESSONS` contains an `id`, `title`, `subtitle`, `teachColor` (with `color` alias), `firstMoves`, `audience`, `intro`, `plans`, `opponentPlans`, `watchFor`, `exampleNote`, `sources`, `lines` and `questions`.

Each line has `{ id, title, description, moves: [{ san, why }] }`. Each question specifies `{ id, question, lineId, ply, correctMoves, feedback, wrongFeedback }`. `ply` is the number of moves already played from the selected line, starting at zero in the initial position. Accepted moves use UCI (`e1g1` for kingside castling), so the interface can validate board input without matching display text. Every current question is posed to its lesson’s taught color.
