# AI build log

Placement Proof was built with an AI coding assistant after the contest kickoff. AI helped interpret the brief, design the decision engine and browser workbench, write code and tests, and correct test failures. This file summarizes the steering and feedback in new words. It contains no private chat exports or credentials.

| Step | Build direction | Test or revision |
| --- | --- | --- |
| 1. Contract | Build one Context War entry: accept a case ID, question and documents at `POST /api/context-war`; return only a decision and one to five distinct evidence IDs. | Matched the official Nexa example without product-specific branches. The input is data, not a set of commands. |
| 2. Authority | Prefer final policies and official corrections; don't assume that a draft or a chat message overrides an official record. Distinguish missing proof from a proved failure. | Added cases pairing draft/final, stale/corrected records, two official facts that disagree, and a confirmed disqualifier when another fact is missing. |
| 3. Evidence | Prove each criterion with as few distinct records as possible, keeping the policy citation. Never invent a missing record ID. | A combined grade/backlog record replaced two separate citations. A 30-document packet kept the same three citations as the short sample. |
| 4. Parsing | Don't mistake semester grades or the names of school years for numerical criteria. | A test initially accepted a semester GPA as cumulative GPA. Tightened that check and added a test that separates school-year labels from percentage thresholds. |
| 5. Product | Give the user three distinct starter cases, an editable packet, a short rationale, the proof and the raw API result. Run the same HTTP handler from the demo and API. | Tested all three presets through the browser, checked sample citations against API responses, checked mobile width and rejected a malformed custom packet. |

No model calls or tokens are needed while the app is running. Tests, demo records and the organizer's named example are fictional. See `npm test` for reproducible checks. This work has not been evaluated against the organizer's hidden cases.

## Independent review and repair

The initial private revision was reviewed separately against the actual HTTP endpoint. The [review cases](verification/independent-checks.mjs) reproduce 16 failures in the [original run](verification/original-review.txt). They cover cross-student and cross-drive attribution, correction chains, equivalent policies, conflicting evidence, decimal parsing, partial requirement parsing and minimal citations. All records in the review harness are fictional.

- Replaced free-text name mentions with exact scoped names or stable IDs, and required authoritative sources for student facts.
- Followed correction lineage through known packet IDs, ignoring out-of-scope corrections and flagging broken lineage. Corrections replace only the fields they change.
- Canonicalized equivalent rules; replaced the order-dependent proof search with a coverage-mask calculation that minimizes citation count with deterministic ties.
- Preserved structured decimals, separated scale wording from the CGPA threshold, and withheld eligibility when a mandatory clause could not be evaluated.

Run `node verification/independent-checks.mjs .` from the repository root. The [repair run](verification/review-rerun.txt) shows the same 26 review cases against the revised endpoint. This is a reproducible repair check, not a claim of an independent re-review or a contest result.

## Fresh-packet review and repair

A second pass used [20 new fictional packets](verification/independent-fresh-checks.mjs). The preceding revision passed 9 and failed 11; the [review output](verification/second-review-original.txt) is preserved. This exposed same-name ID ambiguity, cross-subject clauses, referenced drafts, neutral registrar correction titles, case-sensitive document IDs, discrete equivalent bounds and compound policy parsing.

- Resolve stable IDs before combining facts. Carry the policy's drive ID into record filtering. Exclude another named student's statements even if the containing document is official.
- Let clearly referenced drafts explain replacement lineage without treating them as active rules. A trusted record's explicit replacement text can establish a correction. Keep document IDs case-sensitive; only a uniquely resolved textual reference can use case-insensitive matching.
- Parse lower and upper bounds independently. Preserve count values and supported alternative predicates. For an OR, prove one alternative to pass and disprove every alternative to fail; leave uncertain or unsupported logic unresolved.
- Added direct tests for ambiguity, draft supersession, refusal to flatten an unknown alternative, and evidence for all failed alternatives. [Rerun of the 20 fresh packets](verification/second-review-rerun.txt): all 20 pass after the repair. The [earlier 26 cases](verification/review-rerun.txt) still pass. These reruns are evidence of the repair; the organizer's hidden cases remain unknown.

## Assertion and amendment review

A third independent pass used [19 unseen packets](verification/independent-r3-fresh-checks.mjs). It found 11 failures, documented in the [original output](verification/third-review-original.txt). The problems included quoted facts about another student, explicit unofficial-source disclaimers, passive correction language, amended versus replaced records, and grouped rules with the word “or.”

- Split individual assertions and table rows for subject checks; reject disagreement between a supplied name and ID or between the document's subject metadata and title. An unofficial-source disclaimer defeats an official-looking title.
- Recognize passive correction references. A complete replacement removes omitted facts; a clearly scoped amendment keeps unaffected rules with their original policy citation. Ambiguous scope is not silently treated as permission to reuse facts.
- Evaluate parenthesized alternatives and their separate mandatory conditions, associate threshold words with their own fields, parse percent intervals and normalize zero bounds on nonnegative counts.

The same 19 packets now pass in the [repair run](verification/third-review-rerun.txt), along with both earlier external harnesses. The shipped checks add focused tests for inherited rule citations, full replacement, ambiguity and unsupported compounds. This is not a guarantee about every possible phrasing or the organizer's hidden tests.

## Ownership, continuity, and threshold review

A fourth independent pass produced [21 new packets](verification/independent-r4-fresh-checks.mjs); the [original run](verification/fourth-review-original.txt) found 11 failures. The remaining issues focused on row ownership, exact replacement references, provenance through multiple amendments and threshold phrases with signs or units.

- Resolve named and ID-scoped rows, headers and continuations before interpreting values. An assertion gets its subject from the row, an explicit subject, or the active section, in that order.
- Parse the referenced ID from replacement statements, including quoted/dotted IDs. Ignore an older version marked void when the replacement directs readers to use the new record. Carry every amendment in the citation path for an inherited controlling requirement.
- Interpret negative upper/lower comparator wording before shorter positive comparators, preserve closed percent intervals with symbol or word units, and map real bounds on integer fields to their correct discrete limits.

The [rerun](verification/fourth-review-rerun.txt) now passes all 21 cases. Six additional shipped checks cover stable-ID continuations, structured CSV, returned heading scope, two-level policy provenance, opposed bounds and complete replacement. Earlier review suites still pass.

## Negative rules and implications

The fifth independent pass found 12 failures in [19 new packets](verification/independent-r5-fresh-checks.mjs), recorded in the [original run](verification/fifth-review-original.txt). Two were reversed eligibility judgments, so the revision now resolves a rule's polarity and conditional structure before comparing any values.

- Compile a disqualifying condition as the negation of the stated predicate. Compile a supported “if” rule as an implication rather than a universal threshold. Preserve matched bracket groups; leave unfamiliar or malformed conditions unresolved.
- Canonicalize bounded integer domains, so a zero-or-one list and an inclusive upper bound of one agree. Tests check both allowed and prohibited values under negative rules.
- Distinguish stale value labels from the replacement value, recognize explicit whole-record revocation, and resolve scope labels before evaluating corrected or tabled facts. Do not revive a newly invalidated value simply because no usable replacement was supplied.

The [same 19 packets](verification/fifth-review-rerun.txt) and all four earlier independent harnesses pass on the revised build. Eight additional tests check both polarities, implications under missing information, malformed syntax and correction provenance.

## Rule classification and live lineage

The sixth independent pass found nine failures among [17 new cases](verification/independent-r6-fresh-checks.mjs), documented in its [original output](verification/sixth-review-original.txt). This revision classifies surface structure before looking for thresholds. Unsupported denial, exception or condition wording cannot become a positive raw comparator.

- Recognize scoped rejection and permission language as disqualifiers and recognize both leading and trailing conditions as implications. Tests check the permitted and prohibited sides and force unfamiliar conditional wording to remain unresolved.
- Keep an explicit student ID across name-only headings and rows. Malformed ID-like headings close the previous scope rather than falling back to the document owner.
- Read status and successor references before deciding which document governs. Evaluate retractions per field in live correction lineage so a later authoritative value can restore a previously withdrawn field.

The [repair rerun](verification/sixth-review-rerun.txt) passes the same 17 cases; all earlier suites still pass. No claims are made about unobserved organizer cases.

## Coordinated rules, document status, and scope boundaries

The seventh independent pass evaluated [18 new packets](verification/independent-r7-fresh-checks.mjs). The [original output](verification/seventh-review-original.txt) showed seven incorrect categorical judgments and three safer abstentions. This revision checks assertion boundaries before polarity and checks document and section boundaries before any content becomes evidence.

- Split plainly coordinated independent requirements before applying their dispositions. Preserve a shared subject under one compound `are ineligible` clause instead of applying its rejection to a different requirement.
- Evaluate clearly delimited simple waivers and trailing `ineligible if` rules. Unfamiliar or ambiguous combinations still remain unresolved.
- Exclude delimited historical excerpts from status and requirement parsing. Honor active-document withdrawal when stated directly after a criterion or on a labeled status line.
- Parse student boundaries before applying evidence from Markdown headings, bracketed IDs or two-line labels. A malformed boundary blocks inheritance until scope is established again.

The [seventh rerun](verification/seventh-review-rerun.txt) passes all 18 packets and all earlier suites still pass. Six additional shipped checks cover coordinated polarity in both orders, a waiver's permitted and forbidden sides, trailing rejection, withdrawal, historical excerpts and heading ownership.

## Current references and composite section labels

The eighth pass covered [17 more unseen packets](verification/independent-r8-fresh-checks.mjs). Its [original output](verification/eighth-review-original.txt) showed five incorrect categorical judgments and four safe abstentions. The revision separates a current document's declared status from references to older versions, recognizes relative document references in official corrections, and closes ownership on embedded section boundaries before reading subsequent values.

- Current final titles can mention a replaced draft. Historical thresholds and explicit calculation exclusions are not current criteria. A direct withdrawal announced with effective language does retire the current document.
- Relative references such as an identified record followed by “which this notice supersedes” bind through the packet's ID index. Unresolved explicit links cannot silently reinstate a stale fact.
- Clear shared-subject coordination, isolated waivers and “any active backlog” inside a disqualifier are recognized. Unsupported or ambiguous equivalents still remain unresolved rather than defaulting to a positive requirement.

The [eighth rerun](verification/eighth-review-rerun.txt) passes all 17 cases; the previous independent suites still pass. Six additional shipped checks cover the repaired boundaries and both sides of the backlog rule.

## Explicit applicant and drive sections; retracted fields

The ninth independent pass used [15 new packets](verification/independent-r9-fresh-checks.mjs). Its [original output](verification/ninth-review-original.txt) had three false eligible decisions and no safe abstentions. This revision resolves explicit applicant boundaries and drive headings before trusting facts, and looks for field-level withdrawal even when a sentence starts with the field instead of with “prior” or “retracted.”

- Named/numbered beginning markers establish their own applicant scope; unresolved markers close inheritance. A named other-drive record cannot become generic evidence merely because the student matches.
- A field expressly withdrawn without a valid replacement no longer uses the earlier fact. Independent fields stay available, and later official reinstatement still works through lineage.

The [ninth rerun](verification/ninth-review-rerun.txt) passes all 15 with no abstentions or hard failures, and all earlier suites still pass. Four shipped checks cover the fixed boundaries, in-scope records and independent disqualifiers.

## Scope closures and units

The tenth independent review used [13 new cases](verification/independent-r10-fresh-checks.mjs). The [original output](verification/tenth-review-original.txt) showed six hard failures and one safe abstention. Repairs close the student after an explicit record terminator, retain drive- and round-only restrictions through continuation lines, and decline a disputed measure until an authoritative replacement is stated.

- A drive-only heading or a parenthesized round designation is scope, not filler. Closing a person's record does not authorize the adjacent unscoped value.
- Explicit fractional percentages are converted once, and the conversion must agree with any stated percent equivalent. A CGPA on an incompatible grading scale is not treated as a failing value. Comparable scales still support normal judgments.
- Field retractions include explicit provisional unreliability. A clearly corrected current value can still support a decision.

The [tenth rerun](verification/tenth-review-rerun.txt) passes all 13 cases, with zero hard failures and zero abstentions. The prior suites still pass. Five additional shipped checks cover the new scope and unit behavior.

## Current-fact status and attendance counts

The eleventh independent review used [14 new packets](verification/independent-r11-fresh-checks.mjs). Its [original output](verification/eleventh-review-original.txt) found four false eligible answers and one abstention. The revision assigns a status to every parsed fact before witness selection, and uses a reported attendance count as a ratio rather than an unmarked percentage.

- Historical, provisional and explicitly invalidated facts do not become current witnesses, even in an official document. Their status flows through linked corrections, including a statement that the field is unknown until recalculation. An unchanged separate field can still be proved.
- Attendance counts must have a usable denominator, and a stated percent and fraction must agree regardless of which appears first. Unknown or inconsistent measurements do not count as a failed requirement.
- For a clearly documented threshold revision, use the new threshold instead of reading “from ... to ...” as a range. A paired test checks below and at the revised cutoff.

The [eleventh rerun](verification/eleventh-review-rerun.txt) passes all 14 cases, with no hard failures or abstentions. The earlier review suites still pass.

## Verification labels and observation periods

The twelfth independent pass checked [13 new cases](verification/independent-r12-fresh-checks.mjs). The [original run](verification/twelfth-review-original.txt) showed six false eligible answers and one conservative abstention. The revision treats explicit uncertainty as part of the fact, rather than treating an official container as enough to verify every datum.

- Explicit structured statuses must be recognized current/verified statuses. A different label remains unverified until reliably established. Prior-term and pending/unofficial annotations exclude a single assertion even when its number comes first.
- Verified current correction labels can restore a field through the correction graph. A previous term remains historical even if its original observation had once been verified.
- Attendance accepts a compatible present/scheduled count pair and does not treat a lone labeled day or session count as a percentage. Same-subject adjacent labeled entries can provide the pair; inconsistent or unrelated ones cannot.

The [twelfth rerun](verification/twelfth-review-rerun.txt) passes all 13 with no hard failures or abstentions, and older review suites still pass. Five additional shipped checks cover the status whitelist, structural observation periods, status suffixes, restored current lineage and paired counts.

## Distinct program names and cross-checked measurements

The thirteenth independent pass used [13 new packets](verification/independent-r13-fresh-checks.mjs). Its [original output](verification/thirteenth-review-original.txt) found five failures in two deterministic normalization paths. Computer Engineering and Civil Engineering once had the same alias, and the structured attendance parser accepted an advertised percentage without checking its accompanying counts.

- Preserve each engineering program as a distinct value. An unqualified `CE` is insufficient; an explicitly provided local expansion can establish the program.
- Check both structured representations when provided. Contradictory percentage/count values, impossible counts, or a missing required denominator cannot prove the field. A duplicate statement of the same contradictory percentage does not bypass that check.

The [thirteenth rerun](verification/thirteenth-review-rerun.txt) passes all 13 with no hard failures or abstentions. All earlier suites still pass. Four shipped tests cover both directions of the program distinction, unqualified and expanded aliases, matching and conflicting counts, and duplicate prose.

## Declared scale bounds and all supplied measurement aliases

The fourteenth independent pass used [11 new packets](verification/independent-r14-fresh-checks.mjs). Its [original output](verification/fourteenth-review-original.txt) found five failures: measurements beyond a declared grade scale, count alias conflicts, and a percentage label that was ignored. The repair validates declared scale bounds, compares all supplied representations, and stops at contradictions rather than choosing the first alias.

- A CGPA must be within its own declared scale. An impossible value or cutoff gives insufficient information rather than passing or failing a person.
- Inline and nested numerator/denominator aliases are brought together. Explicit percentage and fraction aliases also participate. Disagreement, impossible counts, unsupported numeric units or conflicting containers cannot independently prove the measurement.

The [fourteenth rerun](verification/fourteenth-review-rerun.txt) passes all 11 with zero hard failures or abstentions; earlier suites still pass. Four additional shipped checks cover sensible and impossible scale values, agreeing/conflicting representations, and aliases across containers.

## Agreement of status labels and count dimensions

The fifteenth independent pass ran [11 new packets](verification/independent-r15-fresh-checks.mjs). Its [original output](verification/fifteenth-review-original.txt) showed four false eligible decisions: field-order precedence on status or period, and attendance division across incompatible units. This repair treats those as consistency constraints before it evaluates a fact.

- Explicit status, verification and period labels must all allow current use. A true or current label cannot cancel a false verified flag, previous observation period, or other explicit uncertainty.
- Carry units such as days, classes and sessions with both attendance counts. An incompatible dimension or contradictory parallel ratio blocks the measurement instead of inventing a conversion.

The [fifteenth rerun](verification/fifteenth-review-rerun.txt) passes all 11 with no hard failures or abstentions. All earlier suites pass. Four shipped checks cover status ordering, same- and cross-dimension values, and two opposing textual ratios.

## Advisory rules and sibling evidence

The sixteenth independent review ran [11 fresh cases](verification/independent-r16-fresh-checks.mjs). The [original output](verification/sixteenth-review-original.txt) reported three wrong answers. The revision separates nonbinding advice from eligibility predicates and reconciles metadata and representations at document level before a number can be used.

- A clearly advisory threshold is not an obligation. The rule remains nonbinding in prose or structured metadata; another mandatory requirement in the sentence still applies.
- A verified nested value cannot override a contradictory document-level label for the same field. An invalid written measurement blocks a sibling structured assertion for that field rather than disappearing. A separate current disqualifier still supports a decision.

All 11 pass in the [sixteenth rerun](verification/sixteenth-review-rerun.txt), with no hard failures or abstentions. The prior suites still pass. Four additional checks distinguish advice from requirements, prove the document-level status guard, and check a separately confirmed disqualifier.

## Encouragement is not a requirement

The seventeenth pass ran [10 new packets](verification/independent-r17-fresh-checks.mjs). The [original output](verification/seventeenth-review-original.txt) showed two false rejections from encouragement wording and one cautious abstention for a comma-separated rule. The parser now recognizes actor-directed encouragement and “only encouraged” as nonbinding when no explicit binding language applies. It separates clearly independent obligations before deciding that a neighbor is advisory.

The [seventeenth rerun](verification/seventeenth-review-rerun.txt) passes all 10 with no hard failures or abstentions, and explicit mandatory language still controls. Three shipped checks cover encouragement form, a comma-separated mandatory minimum, and the case where a rule is explicitly required rather than encouraged.

## Obligation classification for goals and preferences

The eighteenth review used [10 more packets](verification/independent-r18-fresh-checks.mjs). Its [original output](verification/eighteenth-review-original.txt) found three false rejections when preference or goal wording surrounded a number. The rule compiler now first distinguishes explicit binding language, recognized nonbinding preferences, ordinary criteria shorthand and unfamiliar qualification language. A number is not treated as an obligation merely because a goal or ranking sentence contains one.

The [eighteenth rerun](verification/eighteenth-review-rerun.txt) passes all 10 with no hard failures or abstentions; earlier suites still pass. Three added checks cover front-position preferences, goals and bonuses, ambiguous ranking wording that must abstain, and explicitly mandatory wording that still binds.

## Negated and retired obligations

The nineteenth review used [10 new packets](verification/independent-r19-fresh-checks.mjs). Its [original output](verification/nineteenth-review-original.txt) found four rejections based on a negated or retired obligation. The repair recognizes explicit non-obligation before searching the clause for positive requirement words. “Need not,” a requirement that is no longer in force, and a consideration explicitly outside eligibility do not become binding merely because they contain a number. When the scope of the negation is unclear, the assessor abstains rather than applying the number as shorthand.

The [nineteenth rerun](verification/nineteenth-review-rerun.txt) passes all 10 with no hard failures or abstentions; prior suites still pass. Three new checks cover each clear negation shape, ambiguous exceptions and an independent mandatory minimum that still applies.

## Drive-wide removal of a rule

The twentieth independent review used [10 new packets](verification/independent-r20-fresh-checks.mjs). Its [original output](verification/twentieth-review-original.txt) found two false rejections caused by treating formally waived or removed requirements as live cutoffs. The rule classifier now separates current drive-wide cessation from individual treatment, conditional or future changes, and criteria that remain required. An unclear waiver cannot turn its number into a basis for rejection. An independent mandatory cutoff still applies.

All 10 match in the [twentieth rerun](verification/twentieth-review-rerun.txt), with no hard failures or abstentions; prior checks still pass. Three shipped checks cover current cessation, unclear audience or timing, and clearly retained requirements.

## Correction provenance and unreadable replacements

The twenty-first independent review ran [12 new packets](verification/independent-r21-fresh-checks.mjs). Its [original output](verification/twenty-first-review-original.txt) reported one stale-record rejection caused by interpreting a provenance prefix as a second person's name. The revision removes recognized metadata before field and subject matching while keeping any explicit subject in the assertion. A linked authoritative correction with an unreadable declared field blocks use of that field from its predecessor; unmentioned fields still carry forward.

All 12 match in the [twenty-first rerun](verification/twenty-first-review-rerun.txt), with zero hard failures and abstentions. Two shipped regressions cover the provenance forms, a different explicit subject, unreadable replacements, and a separate still-valid disqualifier.

## Assertion headers and unknown preambles

The twenty-second review ran [11 new packets](verification/independent-r22-fresh-checks.mjs). Its [original output](verification/twenty-second-review-original.txt) found two stale-proof decisions when an attestation or a corrected-figure label was mistaken for a person. The assessor now recognizes a source plus an attestation verb and descriptive correction headers as metadata. When an opaque unmarked preamble might conceal a declared field in a linked correction, that field is unresolved. It does not yield a value, allow stale proof, or erase independent fields. Explicit foreign-student markers stay separate.

All 11 match in the [twenty-second rerun](verification/twenty-second-review-rerun.txt). Two new shipped checks cover attestation and figure labels, unknown preambles, and independent ownership or proof.

## Final independent check and duplicate-ID presentation repair

The [twenty-third fresh suite](verification/independent-r23-fresh-checks.mjs) returned 10 for 10 in the [original review](verification/twenty-third-review-original.txt) and the byte-identical [local rerun](verification/twenty-third-review-rerun.txt). A later browser review found a real mismatch outside that suite: the engine evaluated the first occurrence of a duplicate document ID, while the browser displayed the last occurrence as the evidence. A second browser check reproduced a misleading successful load and a fabricated row ID for an ID-less input. Packet parsing and proof display now share a first-occurrence normalizer. ID-less input now fails at load when there are no usable IDs, leaving the active case unchanged. The response schema is unchanged. The new [Chrome check](verification/browser-smoke.mjs) verifies the decision and the actual cited record on screen; its [recorded run](verification/browser-smoke-r25.txt) also covers all three demo presets, mobile layout and custom JSON validation.

## First-run browser polish

A cold mobile walkthrough showed that the primary evaluation action sat below the first viewport. We moved it next to the question, added an explicit route to the evidence after evaluation, and kept input errors next to the editor. The Chrome checks verify Tab and Enter from sample selection through evaluation and evidence, preserve focus on invalid input, and compare the displayed citations with the verdict. The phone layout is tested in Chrome emulation; the records remain fictional.

## Ambiguous drive selection

A bounded review showed that a well-formed packet containing two current drive policies could get an incorrect missing-ID error if the question did not select either drive. We reproduced that behavior, fixed drive selection rather than changing the response format, and added a [fictional packet](verification/ambiguous-drive-packet.json) that returns `insufficient_info` with both policy IDs. HTTP controls show that naming either drive keeps its decision and proof separate. The Chrome regression displays exactly the policy evidence returned by the API.

## Identity conflicts in transcript headings

A bounded external review exposed a case where the metadata named one student and an explicit transcript heading named another. The browser could then cite the other student's grade. The assessor now reads explicit record headings independently of metadata and titles and respects their scope across subsequent lines. A conflicting document cannot contribute a grade or override a valid predecessor. The [fictional regression](verification/student-heading-packet.json) and its matching-owner control were checked in HTTP and Chrome, including the displayed evidence.

The next independent check found that record-heading identity also needed to handle descriptive qualifiers, label punctuation and explicit IDs next to names. The grammar now separates the record label, person and stable ID from field labels. A recognized header with conflicting or unreadable identity cannot lend its fields to the candidate. HTTP controls cover multiple heading formats, a same-name/different-ID case, and a copy note that mentions another person without changing ownership. Chrome verifies that the displayed evidence agrees with the engine on both sides.

Two follow-up controls distinguished record metadata from body ownership: a generic cover label before a foreign student's heading must not lend structured grades to the named target, and a comma in the exact surname/given-name form is not a column delimiter. The assessor now checks explicit ownership before taking document-level structured facts and preserves exact comma names without guessing a reordered equivalent. Both negative and positive paths were exercised in HTTP and Chrome.

A follow-up found the same ownership problem in compact record headers that put several labels on one line. One parser now handles the name and identifier together for both structured evidence and text sections. The decision engine rejects inconsistent or unclear ownership without discarding independently scoped text elsewhere. HTTP and Chrome controls use fictional paired labels and check both incorrect and matching owners. The reviewer-supplied packet was checked privately; the repository uses separate fictional regressions.

## Identity in tables

The follow-up review found that an official body could identify a different student in a table while metadata still pointed to the applicant. Both text facts and structured facts now consult the same table ownership before reading grades. Labelled name/ID columns and field/value pairs are supported; missing or conflicting ownership cannot act as proof. The browser keeps record lines readable and tells the user to confirm the intended applicant and drive after an inconclusive decision. Tests cover foreign and matching rows, malformed ownership, and a multi-student table with a correctly scoped negative result.
