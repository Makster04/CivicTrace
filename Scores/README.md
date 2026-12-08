# How the six scores work

Five are grades, shown as a percentage to one decimal and a letter with a plus or minus (A+ is 97.0% and up, A 93.0%, A− 90.0%, B+ 87.0%, B 83.0%, B− 80.0%, C+ 77.0%, C 73.0%, C− 70.0%, D+ 67.0%, D 63.0%, D− 60.0%, F below 60.0%); the letter comes from the one-decimal percentage. Ideology is a position, not a grade. Missing data never counts as zero: a score without enough evidence shows "Not graded".

The parts inside two grades that aren't shares of anything are numbers from 0 to 100 with one decimal and no % sign: Ethics Record' Trade Conflicts, Stock Disclosure Dodger and Legal Trouble (the points its cases take off), and Working Families First's Corporation Compromised with its two parts. Every other part is a percentage.

1. [Ideology](01_IDEOLOGY.md) (a position, not a grade)
2. [Trustworthy](02_TRUSTWORTHY.md) (called Keeps Their Word until Dec. 2, 2026)
3. [Effectiveness](03_EFFECTIVENESS.md) (called Shows Up until November 29, 2026)
4. [Big Money Independence](04_BIG_MONEY_INDEPENDENCE.md)
5. [Ethics Record](05_ETHICS_RECORD.md)
6. [Working Families First](06_WORKING_FAMILIES_FIRST.md)

**On the home page's cards** they're in two groups: **Dark Money Affiliated Scores** (Big Money Independence, Ethics Record and Working Families First) and **Other Scores** (Ideology, Trustworthy and Effectiveness). The card's third group, **Wealth** (net worth, stocks owned and stock trades this cycle), comes from their own disclosures and isn't a score.

The calculations are in `public/six-scores.js`; Lobbied Bills' name matching is in `public/lobbied.js`.

## Governors (since Dec. 8, 2026)

The Governors page (`#governors`, and `#governors-md` for one governor) shows all 50 governors. It's built by `scripts/build-governors.mjs` (npm run governors, weekly on autopilot after `npm run pulse:governors -- --top3`) into `public/governors.json`, and drawn by `public/governors.js`.

- **A governor casts no votes.** Their record is the bills they sign or veto, read by hand into `data/governor-actions.json` from the legislature's bill pages and LegiScan.
- **Rule G1** (approved by the owner, Dec. 8, 2026): a signature counts 1 toward the bill's side; a veto counts 1.5 toward the other side, since it stops a bill the legislature passed; a bill let become law unsigned counts 0; a pocket veto counts as a veto. Line-item vetoes aren't counted yet. A bill passed in House and Senate versions counts once.
- **Working Families First** uses G1 with the Congress formula and minimum (see [its doc](06_WORKING_FAMILIES_FIRST.md#governors)). It's the only score a governor can be graded on so far: Wes Moore (Maryland) has a B, Kim Reynolds (Iowa) is provisional.
- **Top 3 issues** come from their press releases in America's Political Pulse (see [Trustworthy](02_TRUSTWORTHY.md#governors-top-3)). Shown only, not a grade.
- **Every other score shows "Waiting"** with what it's waiting for: Ideology until their signatures and vetoes on tagged bills give stances on 15 questions across 5 categories; Trustworthy until promises and fact-checks are collected; Big Money Independence and Ethics Record until the state's campaign finance and ethics records are read. Effectiveness shows "No rule yet": a governor formula needs the owner's approval first.
