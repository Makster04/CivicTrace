# 5. Ethics Record

Called **Plays by the Rules (and Above Board until Nov. 11, 2026)** until Dec. 2, 2026. Its code key is still `aboveboard`.

**Purpose:** whether their own money is tied to the power of their office, whether they follow the disclosure rules, and whether they're in legal trouble. It shows overlap and rule-following, not proof of wrongdoing.

**What it uses:**

- Disclosures: outside pay, board seats, gifts and paid trips, trades and filing dates.
- Lobbying reports, federal contracts and foreign-agent filings.
- Their committees and votes.
- Court, ethics and enforcement cases.

**What the tab shows:** the four parts, every legal case ranked most serious first, and the trade checks.

**Each part in plain words** (the breakdown's rows: shown when a part's name is hovered, or on a phone at the top of its row once it's opened; `PART_MEANING` in `public/six-scores.js`):

- **Outside Income & Conflicts:** Points off for outside pay, board seats or job deals from groups with business before their committees. *Why: Money from those groups can pull their votes away from the public.*
- **Gifts & Travel:** Points off for gifts and paid trips from groups with business before them. *Why: Gifts buy goodwill, which is why the rules limit them.*
- **Trade Conflicts:** Points off for stock trades in industries their committees oversee, near related votes, or in donors' companies. *Why: Those are the trades where inside knowledge could pay off.*
- **Stock Disclosure Dodger:** Points off for filing their stock trade and annual reports late or not at all. *Why: Late reports keep trades hidden until it's too late to ask about them.*
- **Legal Trouble:** Points off for cases against them: findings, open investigations and allegations, with old closed cases counting less. *Why: Lawmakers should follow the laws they write.*

**How it's calculated** (the grade is a percentage to one decimal; each part is a number from 0 to 100 with one decimal and no % sign, and higher is worse):

```text
100% − (0.35 × Outside Income & Conflicts + 0.20 × Gifts & Travel
       + 0.25 × Trade Conflicts + 0.20 × Stock Disclosure Dodger) − Legal Trouble
```

- **Trade Conflicts (0–100):** 0.45 × the share of trades in their committees' sectors + 0.30 × the share within 30 days of a related vote + 0.25 × the share in donors' companies. Needs 5 trades: with none, or fewer, it isn't counted (no trades isn't a clean score; since Nov. 20, 2026).
- **Stock Disclosure Dodger (0–100):** 0.70 × the share of trade reports filed more than 45 days late or never + 0.30 × the share of annual reports filed late.
- **Blind trusts:** trades made inside a qualified blind trust aren't theirs to answer for and aren't counted. Since Dec. 3, 2026 the status is set automatically from the latest annual report for someone with no reviewed status (`npm run review:holdings -- --auto`, monthly on autopilot). A blind trust counts when the report names a qualified blind trust and lists no individual stocks outside it. "No individual stocks" is set when the report was read in full with none listed, no managed account and nothing unplaced, and no stock trade of theirs that year or later. A reviewed status the report disagrees with waits for a person.
- **Legal Trouble:** the points all cases take off, up to 100. Each case = status × kind × age:
  - **Status:** confirmed finding 20, open investigation 15, unresolved allegation 15, closed without a finding (acquitted, dismissed, declined or dropped) 5. Context (a reported tie with no accusation of breaking a rule) is shown, not scored.
  - **Kind:** criminal × 1.5, ethics or civil × 1, technical × 0.5.
  - **Age:** half for a closed case decided over 10 years ago. Open cases and unresolved allegations always count in full.
- **Outside Income & Conflicts and Gifts & Travel (since Nov. 25, 2026):** read from the latest annual reports of sitting members with committee seats (13 so far), counting only organizations reviewed as interested: they lobbied in 2024–2025 on an issue one of the member's committees handles, work in an industry those committees oversee, or hold federal contracts from an agency they oversee. Outside Income & Conflicts = 60 × Hill(income from interested organizations, $50,000) + 20 for each board seat with one, or each income source from one with no amount given (spouse pay is listed only as "over $1,000" or "N/A"), at most 40 together + 40 for an agreement with one. Gifts & Travel = 60 × Hill(value, $10,000) + 10 a gift or trip, at most 40. Everyone else's are not counted yet; a missing part drops out and the others are rescaled.
- **Needs:** a dated, sourced legal review (done Nov. 14, 2026 for every profile but the president's) plus at least two of the four parts (since Nov. 20, 2026: one part alone, or no trades at all, had given 100%).
- **Legal records checked automatically (since Dec. 3, 2026, the owner's call):** for every senator, House member and member-elect without a full profile, `npm run legal:check` (`scripts/legal-check.mjs`, monthly on autopilot) searches the House Ethics Committee's statements and reports, the Office of Congressional Conduct's referrals (every Congress since the 111th), the Senate Ethics Committee's letters and press releases, and the FEC's enforcement cases (Matters Under Review, alternative dispute resolutions, administrative fines) for their name. When none names them, the legal record counts as reviewed with no case ("Reviewed automatically, no case found"; `public/legal-checks.json`, applied by `public/legal-checks.js`), and their note says court records and news coverage weren't searched. Anything found waits for a person (`data/legal-review-queue.json`), and a person's own review always wins. A name counts when the record has their last name with their first name (or a form of it: Nick, Bill) or a title ("Representative Collins"); a different first name is someone else. Since Dec. 4, 2026 (the first full run queued 379 of 571, mostly namesakes): their last name used as someone else's first name doesn't count ("Representative James E. Clyburn" isn't John James), nor does a member named only as part of the investigating subcommittee, and an FEC respondent counts only with their first name or as one of their own campaign committees (by name, from the FEC's committee files for every cycle since 2000, by their candidate IDs), not a committee with no first name ("Smith for Congress") that matched every Smith. A shared initial doesn't match when the first name differs ("Adams, A. Bruce" isn't Alma S. Adams), nor does their last name in another name's given-name place ("Priest, W. Allen"), and a case by committee name alone from before their own first committee appears in the FEC's files is another candidate's. The queue keeps each FEC case's respondent, status and dispositions for review. A search that can't finish leaves everyone waiting for the next run.
- **What's decided without waiting (since Dec. 4, 2026, the owner's call):** an FEC case naming them or their campaign is decided by its recorded outcome, as the full profiles' reviews score them: a conciliation agreement, settlement, Reason to Believe finding or civil penalty is a confirmed technical finding (10 points, 5 after 10 years, like Jon Ossoff's FEC penalty); dismissed, no reason to believe or no action taken is closed without a finding (2.5 points, 1.25 after 10 years, like Andy Barr's dismissed complaint). A case with no outcome listed, or still open, waits. Ethics committee records are read and decided one at a time, and saved in `data/legal-reviews.json` with the records read, so each run counts them and only a new record waits. The first reading (Dec. 4, 2026) covered 180 House and Senate Ethics records naming 55 people: 57 cases, and 2 people whose only record wasn't about them. How they were decided:
  - A committee finding (a reprimand, reproval, letter of admonition, recommended censure or ordered repayment) is a confirmed finding; a late or omitted report or a campaign-finance rule is technical (Rashida Tlaib's ordered repayment, James Justice's admonition for a late annual report), anything else ethics (David Schweikert's reprimand and $50,000 fine).
  - A referral the committee extended and took up under Committee Rule 18(a), or an investigative subcommittee, with no public resolution since, is an open investigation (15 points), however old: "open (including one with no public resolution)". Two referrals are two cases (Ronny Jackson). A review that ended when the member left the House is closed without a finding.
  - A dismissal, "no further action" or insufficient evidence is closed without a finding.
  - A fine under the House's 2021 floor rules (masks, House Resolution 38; security screening, House Resolution 73) that stood is a technical finding; one withdrawn on appeal is closed without a finding. Fines under the same rule count as one case (Andrew Clyde's 35 mask fines are one).
  - A protest arrest or other minor misdemeanor charge, closed with no conviction, is closed without a finding, ethics; a pending indictment is an open criminal case (LaMonica McIver, 22.5 points). When a criminal case ended (Henry Cuellar's pardon) but the ethics investigation of it hasn't, the open investigation is the case.

## THINGS STILL NOT ADDED, UPDATED, OR CALCULATED YET

- **Outside Income & Conflicts (35%) and Gifts & Travel (20%)** cover only the 13 sitting members whose reports are read and reviewed. Since Nov. 28, 2026, the export takes every senator and House member in office whose reports the refresh has read, and each organization on them is decided automatically from its lookup, with no one reviewing (interested when it lobbied on an issue their committees handle or holds contracts from an agency they oversee; it agrees with all 37 decisions reviewed by hand before; whether it works in an industry they oversee isn't weighed automatically). `npm start` runs the export, the lookups and the rebuild once a day. Lobbyist Overlap, Contracts for Donors and Foreign Agent aren't matched yet. A grade also needs the legal-record review, which only the full profiles have.
- **Committee sectors** (which industries each committee oversees, for Trade Conflicts) are a draft that needs review.
- **Senate annual reports' due and filed dates** for the last 3 years, for Stock Disclosure Dodger's annual part.
- **Legal cases:**
  - Every case's tags (kind, year decided, open or closed) still need review.
  - The placeholder weights (criminal × 1.5, technical × 0.5, half after 10 years) need confirming.
  - Who confirms legal leads before they count is still to be decided.
- **The president:**
  - Their Legal Trouble review needs a dated recheck.
  - Their trades need a spot-check against the OGE reports, and a decision on whether to score them.
- **Lobbyists' honorary and event spending for them** (LD-203) is shown on the Big Money Independence tab. Whether it should count toward Gifts & Travel isn't decided.
