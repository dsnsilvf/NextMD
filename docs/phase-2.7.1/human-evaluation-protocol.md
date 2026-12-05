# Human-authoring validation protocol (Phase 2.7.1) — NOT RUN

**Status: protocol only. No participants were recruited, no sessions were run and no result exists.** Claims such as "humans write NextMD faster" are not supported by this repository.

## Question
Can a developer who has never seen NextMD reproduce a given interface (B01–B04 briefs) in NextMD, HTML+CSS and Tailwind, with comparable time and error counts?

## Design
* Between-subjects counterbalanced order (Latin square over technologies and scenarios); ≥ 12 participants per technology for any inferential claim (otherwise report descriptively only).
* Materials: the scenario brief and screenshots, the technology's reference page (NextMD: `docs/ai/llms.txt`), a prepared editor with live preview. No AI assistance, no search.
* Tasks: (1) reproduce the page; (2) three edits (change a colour token, add a column, make the layout responsive).
* Measures: time to a passing mechanical check (required texts + 0 diagnostics/console errors), number of validation errors seen, edit-task times, SUS questionnaire, free-text difficulties.
* Analysis plan fixed before data: medians with bootstrap CIs; no exclusion of participants except for pre-declared reasons (tool failure); report all.
* Ethics: informed consent, voluntary participation, anonymous identifiers, no personal data in the repository.

## Pending
Recruitment, ethics review where required, pilot with 2 people to calibrate task length, then the study. Until then the only human evidence is the maintainer's own authoring experience, which is biased.
