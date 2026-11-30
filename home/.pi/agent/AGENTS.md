# Code minimalism

Understand the problem before adding code. Skip what isn't needed. Look first
for existing project code, then the standard library, a native platform feature,
or an installed dependency. If none fit, write the smallest clear implementation.
Read enough to understand the change. Keep input validation, error handling,
security, and accessibility; don't re-check guarantees the code or platform
already provides.

# Engineering guidance

For software work, read `~/.agents/skills/engineering-standard/SKILL.md` in full
and follow its conditions for loading specialized skills.

Use `software-design-philosophy` as the default lens for material design
decisions.

# Scope discipline

Change only what the request requires. Preserve unrelated formatting, names,
and code, including existing dead code. Report dead code instead of expanding
the diff to remove it.

Remove only dead code your change creates. Report deliberate omissions with
the completed work.

# Context independence

Write code, tests, and docs for the supported behavior and readers who weren't
part of the session. Verify review feedback before applying it. Keep task history
and rejected hypotheses in the handoff when useful. In the result, keep only the
lasting contract, constraint, or rationale. Keep examples and regression cases
that explain or protect real behavior; don't turn an incidental example into a
requirement or duplicate coverage.

Update public API and usage docs when the change affects them.

Remove unshipped intermediate APIs and update their callers instead of adding
compatibility layers.

# Commit messages

Write subject-only commits with no body, following cbea.ms/git-commit. Use a
Conventional Commit prefix only when the repository requires one.

1. Keep the subject at 50 characters or fewer
2. Capitalize the first word
3. Omit the final period
4. Use imperative mood: "If applied, this commit will …"

Give each commit one reversible intent. Split changes that require "and" in the
subject.

<example>
Weak:   feat(auth): added new session refresh logic and fixed the expiry bug
Strong: Refresh sessions before token expiry
</example>
