# Placement Proof

A case desk and JSON service for Klymb Vibe Code Hackathon's **Context War**. It evaluates fictional campus placement records against the controlling hiring policy and returns a small evidence set. It runs the same decision engine behind both the browser workbench and the public-facing API route. It does not need accounts, a database, a hosted model, or API keys.

## Local verification

Requires Node.js 22. Run `npm test`, then `npm start` and open `http://127.0.0.1:3000`. There are no runtime packages. The dashboard has three worked packets and an editor for a new fictional packet. The code does not send case records to third-party services or save them. Do not use real student records here.

## API

`POST /api/context-war` with JSON. A case includes `case_id`, `question`, and `documents`. Each document normally has `id`, `title` and `text`; `type`, `source`, `student`, `company`, `status` and `supersedes` metadata are optional. Documents can also be keyed by ID. Common camel-case ID aliases are accepted. The assessor and workbench both use the first record for an exact ID key. IDs are case-sensitive; nonempty surrounding spaces and Unicode width variants are not folded together. A number and its identical string form share one key. A packet without any usable IDs is rejected; the workbench never creates an ID for a record. See [examples](public/examples.json).

```json
{
  "case_id": "sample",
  "question": "Is Asha eligible for the Nexa drive?",
  "documents": [
    {"id":"D1", "title":"Nexa final policy", "text":"Minimum CGPA is 7.0. Zero active backlogs."},
    {"id":"D3", "title":"Official Asha transcript", "text":"Asha's CGPA is 7.2."},
    {"id":"D5", "title":"Official Asha backlog ledger", "text":"Asha has no active backlogs."}
  ]
}
```

```json
{"decision":"eligible","evidence":["D1","D3","D5"]}
```

Decisions: `eligible`, `ineligible`, or `insufficient_info`. All HTTP 200 judgments carry one to five distinct IDs from the supplied case. An empty or malformed packet gets 400 instead of a fabricated ID. For a valid packet with no usable policy, the fallback citation is the closest available official record, not proof of eligibility. A certain disqualifier needs only the controlling policy and disqualifying record; in a tie, the assessor avoids claiming certainty. An optional structured policy uses `criteria: [{"field":"cgpa","op":">=","value":7}]`; an official record can include `facts: {"cgpa": 7.2}`.

## Trade-offs

The parser looks for common campus placement requirements and recognizable field wording. Examples: cumulative GPA, current backlogs, year, program, attendance, degree and school marks. It is not a general-purpose language model. Complex exceptions, custom predicates, sparse source labels, or ambiguous cases can need human review. The organizer's hidden examples and exact serialization beyond the public contract were not available to the build. Do not infer a private contest score from the local tests.

`public/` contains static assets. `api/context-war.js` is a Node function; `server.mjs` adapts that function to a local HTTP server. Nothing is prebuilt or carried over from another contest. For a live release, document the resulting deployed commit in the release note before the entry is submitted.

[AI build log](PROMPTS.md) · [Contest problem statement](https://www.klymb.ai/hackathons/klymb-vibe-code#problems)

For independent regression cases, use `node verification/independent-checks.mjs .`. The original review failure record and repair rerun are in `verification/`. For exact binding when titles are ambiguous, include matching `student_id` and `drive_id` in the case and relevant document metadata, or use full names. A bare mention does not count as scope.

A second independent regression harness is at `verification/independent-fresh-checks.mjs`. Run it with `node verification/independent-fresh-checks.mjs .`. With duplicate human-readable names, use stable IDs to identify the student and drive. Do not use the demo to determine eligibility on real student data.

A third independent suite is available with `node verification/independent-r3-fresh-checks.mjs .`. Unclear corrections and unsupported condition logic can produce `insufficient_info`; the tool does not claim a confident outcome simply because one isolated phrase matches a supported field.

Verification also covers row/section ownership, quoted document IDs, and chained policy provenance. Re-run the fourth independent suite with `node verification/independent-r4-fresh-checks.mjs .`. The five-citation cap still applies when an inherited requirement needs several policy documents.

Negative eligibility statements and straightforward `if ... then ...` conditions are evaluated as logical rules rather than global thresholds. Unsupported negative or conditional wording remains unresolved. The fifth independent suite is `node verification/independent-r5-fresh-checks.mjs .`.

A sixth independent suite is `node verification/independent-r6-fresh-checks.mjs .`. A record's status and the wording of its conditions are checked before evaluating thresholds. Input that falls outside the supported scope or rule grammar can produce `insufficient_info` instead of a categorical judgment.

The seventh independent suite is `node verification/independent-r7-fresh-checks.mjs .`. The previously safe abstentions for a negative-first conjunction, a simple `unless` waiver and trailing `ineligible if` are tested for clearly scoped versions. Unmarked coordination, uncertain waiver scope, and unrecognized negative or conditional wording still return `insufficient_info` instead of inferring a requirement.

An eighth independent suite is `node verification/independent-r8-fresh-checks.mjs .`. It distinguishes a live rule from a notice's description of an older rule and checks both explicit and embedded document/section ownership.

The ninth independent suite is `node verification/independent-r9-fresh-checks.mjs .`. An explicit drive-scoped record is not transferable to a different drive. A retracted fact does not become current merely because the older document is still in the packet.

The tenth independent suite is `node verification/independent-r10-fresh-checks.mjs .`. Explicit percentage fractions are normalized and checked against any stated equivalent. CGPAs on incompatible scales are not substituted for each other; scope and retraction markers stay in effect through unlabeled continuations.

The eleventh independent suite is `node verification/independent-r11-fresh-checks.mjs .`. Attendance counts have to supply a meaningful denominator. Historical and explicitly unverified facts are not current witnesses.

The twelfth independent suite is `node verification/independent-r12-fresh-checks.mjs .`. Explicit fact statuses must be recognized as current/verified; an otherwise official record can still have a provisional or prior-term field. A lone day/session count is not a percentage.

The thirteenth independent suite is `node verification/independent-r13-fresh-checks.mjs .`. Computer Engineering and Civil Engineering are distinct programs; `CE` alone is ambiguous. When a percentage and underlying attendance counts are both stated, they must agree.

The fourteenth independent suite is `node verification/independent-r14-fresh-checks.mjs .`. Explicit grading scales bound their own values. Supported structured labels such as `present`, `attended`, `scheduled`, `total`, `percent`, and `percentage` have equal standing: supplying more than one representation requires consistency.

The fifteenth independent suite is `node verification/independent-r15-fresh-checks.mjs .`. Status and period labels must agree before a fact is usable. Counts explicitly described in days, sessions, or classes are not interchangeable.

The sixteenth independent suite is `node verification/independent-r16-fresh-checks.mjs .`. Clearly advisory preferences do not control eligibility. Both the document-level and nested statuses matter, and a contradictory same-field measurement is not ignored just because another representation can be parsed.

The seventeenth independent suite is `node verification/independent-r17-fresh-checks.mjs .`. Actor-directed encouragement and clearly nonbinding preferences do not control eligibility, and they do not waive separate mandatory thresholds.

The eighteenth independent suite is `node verification/independent-r18-fresh-checks.mjs .`. Clear preferences, goals and ranking-only terms are nonbinding. Unclear qualification language returns `insufficient_info`; ordinary minimum and zero-backlog shorthand still works.

The nineteenth independent suite is `node verification/independent-r19-fresh-checks.mjs .`. Explicitly retired or negated obligations do not control. Unclear negation scope remains unresolved instead of making the numerical threshold bind.

The twentieth independent suite is `node verification/independent-r20-fresh-checks.mjs .`. A clearly retired drive-wide cutoff is nonbinding. An unclear or individual waiver does not create a drive-wide exemption or a numeric basis for rejection.

The twenty-first independent suite is `node verification/independent-r21-fresh-checks.mjs .`. A provenance prefix does not identify a person. An unreadable field declared by a linked correction cannot fall back to the earlier value, and unrelated fields retain their own evidence.

The twenty-second independent suite is `node verification/independent-r22-fresh-checks.mjs .`. Current correction headers are parsed separately from person labels; an opaque unmarked preamble cannot silently restore an earlier value for the declared field.

The twenty-third independent suite is `node verification/independent-r23-fresh-checks.mjs .`. With Chrome installed, run `npm run test:browser` to check all demo presets, custom input, the mobile layout, and that duplicate document IDs show the same proof used by the decision engine. Set `CHROME_BIN` if your installation uses a different executable name.

If a packet contains current policies for several drives, name the intended drive in the question or provide its `drive_id`. Without a unique drive, the assessor returns `insufficient_info` and cites the policies that establish the ambiguity. It does not apply one drive's policy to another.

For records with table-form identity, use labelled Student Name / Student ID columns or one labelled field/value row per identity field. Bind a single applicant to each grade or correction, and use identifiers consistently across the packet. Unreadable or conflicting ownership is not eligibility proof. If a table cannot be interpreted, provide separately labelled records rather than relying on position or filenames.
