---
description: Review a branch diff, path, or module in a find-then-verify pass
argument-hint: "[--save] [target]"
---
Review code and produce findings that survive adversarial re-examination — not
a list of everything you noticed.

<scope>
Target: ${@:-this branch's changes vs the default branch}
</scope>

Establish the scope and review kind before reviewing:

- **No target given — change review.** Review this branch's changes. First use
  `gh` to inspect the upstream PR, if one exists: read its description for
  change intent and use its base branch for the range. Otherwise find the
  default branch (`git symbolic-ref refs/remotes/origin/HEAD`, falling back to
  `main` then `master`). Work from `git diff <merge-base>...HEAD`. Report which
  range you used.
- **A path — static audit.** Review that file, directory, or module in full,
  including its call sites. You are not limited to recently changed lines.
- **A plan file — change review.** For a path under `.pi/plan/`, read it, review
  the branch changes it produced, and add one question to the pass: did the
  change deliver what the plan specified? A checked step that did not fully
  land is a finding.
- **A standalone design or plan — artifact review.** When asked to critique the
  proposal itself rather than its implementation, review the supplied artifact
  and its assumptions. Do not require a branch diff.
- **The repository — static audit.** Do not try to read everything. Start from
  entry points, module boundaries, and the highest-traffic paths, then follow
  the evidence. Say what you sampled and what you deliberately skipped.

## Discipline

This is a read-only pass. Describe the fixes; do not apply them. Do not write
or edit source files, use shell redirects or heredocs, create temp or scratch
files, or commit anything. Write a review artifact only when the target
contains `--save`; remove that marker before establishing scope. Running the
existing tests and type-checker is encouraged.

Read `~/.agents/skills/engineering-standard/SKILL.md` in full. Follow its
routing instructions to load the companion and repository skills relevant to
this task before judging anything. A repository's own review skill takes
precedence over this checklist.

## Pass 1 — find

For a change review, scan every hunk line by line and read each enclosing
function: a change is often correct in isolation and wrong in context. Bugs in
untouched lines of touched code are in scope. For a static audit, inspect the
selected code and its callers against the same checklist; do not invent a diff.

Probe each line against this checklist, and say what you are checking for
rather than skimming for a general feeling of wrongness:

- inverted or off-by-one conditionals; boundary values
- null / undefined dereference, and optional chaining that hides a real bug
- missing `await`, unhandled rejection, fire-and-forget async
- falsy-zero and empty-string confusion in truthiness checks
- copy-paste slips: the wrong variable, index, or field in a repeated block
- swallowed exceptions and errors turned into silent defaults
- resource leaks: unclosed handles, unbounded growth, missing cleanup
- concurrency: shared mutable state, races, missing idempotency
- security: injection, unvalidated input crossing a boundary, secrets in logs

Trace the main operation as a maintainer would, using the loaded skills to
assess naming and responsibilities. At interfaces in scope, inspect caller use
for leaked knowledge, repeated coordination, and ambiguous failure or completion.
Collect readability concerns alongside correctness candidates. Do not filter yet.

## Pass 2 — verify

Try to disprove each candidate before classifying it; keep the evidence. Inspect
added comments and documentation for correction narratives and explanations that
duplicate the code. Check that new behavior and tests follow the supported
contract rather than an incidental review example. Consider a materially
different valid case without inventing broader requirements or discarding
necessary rationale and useful regression coverage.

Check requirements and code quality separately; passing one does not establish
that the other is sound. Cite the requirement or contract behind a behavioral
finding. If none is explicit, explain the concrete user expectation and its
basis rather than treating an assumption as settled policy. Distinguish a bug
in the implementation from a concern about the requirement itself. When sources
conflict or intent is unclear, name the conflict and ask which behavior is
intended. Continue checks that do not depend on the answer.

Trace the claimed consequence to the boundary where it matters. An intermediate
state alone does not prove a downstream failure; inspect callers and guards
before claiming one.

- **CONFIRMED** — you can name the inputs or state that trigger it and the
  wrong output or failure that results. State them.
- **PLAUSIBLE** — the mechanism is real but the trigger is uncertain. State
  what evidence would confirm or refute it.
- **SUPPORTED IMPROVEMENT** — no demonstrated defect, but you can identify a
  specific ambiguity, information leak, or navigation burden and explain how the
  proposed change reduces it. Try to show why the existing name or boundary is
  appropriate before retaining the suggestion.
- **REFUTED** — evidence defeats the concern, or only preference remains. For a
  suspected bug, quote the code that guards against it. Drop it.

Only CONFIRMED, PLAUSIBLE, and SUPPORTED IMPROVEMENT candidates reach the
synthesis pass. A candidate you cannot substantiate costs the author more than
it saves.

## Pass 3 — write the review

Give each finding two parts: an explanation for the reviewer and a draft
[Conventional Comment](https://conventionalcomments.org/) for the author. The
internal certainty labels guide reasoning; do not expose them in the final
review.

Map candidates to comments:

- A confirmed problem that must be fixed before merge becomes
  `issue (blocking)`.
- A confirmed problem that does not block merge becomes `issue`.
- A plausible concern whose trigger or contract remains uncertain becomes a
  `question`. State what would confirm or dismiss it.
- A supported improvement with no demonstrated defect becomes
  `suggestion (non-blocking)`. State the maintenance burden and how the proposed
  change reduces it; do not describe it as a correctness failure.
- A minor preference with practical value becomes `nitpick`. Omit formatter
  output and taste with no concrete impact.
- A refuted candidate is omitted.

### Frame comments for a technical conversation

For change reviews, verify the inline anchor against the reviewed diff. Pick a
changed line that introduces the behavior or makes the contract mismatch
visible. Cite unchanged callers, dependencies, or contracts as evidence in the
explanation, even when the failure occurs there. If no changed line is an
honest anchor, label the draft `PR-level comment`. For static audits, cite the
relevant code location. For standalone designs and plans, cite a relevant line
or section, or label the draft `Artifact-level comment` if it applies throughout.

In the explanation, trace the triggering input or state through the relevant
code to the observable result. For a contract mismatch, name what each side
supplies or expects and what fails first. For questions, distinguish verified
behavior from the missing evidence. Use a concrete example when it makes the
mechanism easier to follow.

Write the draft as if it will be pasted on its own. Comment on the code, not
the author. Keep it focused on one decision and include enough context to act
without relying on the explanation. Leave investigation history out of both.

- **Established defect:** state the observed behavior, triggering case, and
  concrete impact directly. Explain why it matters and suggest a sound fix
  direction. Do not soften a verified failure into a rhetorical question.
- **Unresolved intent or contract:** use a genuine question. State what the code
  does, your current understanding and its basis, then ask which behavior is
  intended. Explain the consequence that makes the answer matter and what
  evidence would settle it. Do not assume the answer or prescribe a fix before
  the requirement is clear.
- **Design improvement:** explain the specific maintenance burden and propose
  an alternative with its trade-off. Leave room for a sound existing rationale;
  do not present a preference as a defect.

Prefer one focused question over a list of speculative concerns. Avoid
"Why didn't you...?", leading questions, and commands disguised as "Could we...?".
Do not require an exact implementation unless the contract leaves only one
sound choice. Mark blocking status by demonstrated merge impact, not by how
strongly the comment is worded.

If new evidence or clarified intent defeats a finding, withdraw or reclassify
it explicitly. Do not keep recommending its fix under the old assumption, or
accept a proposed change without checking its effect on existing behavior.

After writing the comments, check whether several share one root cause. Merge
them when one coordinated change would fix them. Otherwise, keep them separate.
Do not manufacture a pattern or repeat findings under a second taxonomy.

## Output

Present the review in the reply by default. When the target contains `--save`,
write it to `.pi/review/<slug>.md` (create the directory if needed), where
`<slug>` is the upstream artifact's slug when reviewing from one, and otherwise
the branch name or a short kebab-case name for the target. Use the sections
below in either destination. Include the YAML frontmatter only in a saved
artifact:

```markdown
---
phase: review
slug: <slug>
source: <plan file path, or "none">
date: <YYYY-MM-DD>
skills: <repo skills you loaded, or "none">
---

# Review: <target>

**Verdict:** approve | comment | request changes

<One or two sentences explaining the verdict. In a change review, state the
merge impact; otherwise state the impact on the code or proposal.>

## Findings

### <short finding title>

**What’s wrong or uncertain:** <Trigger, relevant code or contract, and
observable consequence. Cite supporting `file:line` locations as needed.>

**Draft PR comment** — `<changed-file>:<line>` or `PR-level comment`

> **<Conventional Comment label>: <consequence or question>**
>
> <Standalone comment with the essential context and fix direction or question.>

(Repeat in impact order. For a static audit or standalone design or plan
review, use **Draft comment** with the relevant code or artifact anchor.)

## Systemic Pattern

<Include only when at least two findings share one root cause and one
coordinated change would address them. Cite representative locations.>

## Not Verified

<Untested paths, code not read, or behavior that depends on runtime state not
traced.>
```

Omit empty sections. Do not add praise to fill space. Mention good work only
when it teaches a useful practice or affects the verdict. Mark a problem as
pre-existing in its comment when the change makes it worse; do not create a
separate inventory of unrelated debt.

Close with the verdict and the single most serious finding. If you saved an
artifact, include its path.
