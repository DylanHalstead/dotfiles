# Local guardrails

Adds credential-file and shell checks to the pinned `@aliou/pi-guardrails`
package. [guardrails.json](../guardrails.json) owns the policy, including
credential exceptions for example, sample, and template filenames.

## Path access

Ordinary file operations do not require approval based on their location.
Credential files and key or certificate files, including `.pem` and `.crt`,
remain blocked under the configured policy. This includes `.npmrc`, `.pypirc`,
`.docker/config.json`, `secrets*.json`, and `.env.localstack` files.

## Shell approvals and YOLO

Recognized AWS, GCloud, and kubectl inspection passes. Supported `aws-vault exec`,
`timeout`/`gtimeout`, `mise exec`, `direnv exec`, and `uv run` invocations pass
their inner commands through the same checks. Mutations and unknown cloud
operations ask; recognized credential output, including `aws-vault export`, is
blocked. Unrecognized wrapper syntax involving cloud commands asks for approval.

`/yolo [on|off]`, `Alt+Shift+Y`, or `--yolo` bypass cloud
approval. Credential blocks and Git, Terraform, and publishing safeguards remain
active. The red footer badge shows when YOLO is on; its state follows the active
branch across reload and resume.

## Limits

Tools run on the host without a sandbox. Arbitrary scripts, dynamic commands,
remote effects, and filesystem races are outside these checks.

Recognized file targets are checked through symlinks. Unresolvable targets are
blocked.

Grep withholds protected or ambiguous results, though ripgrep may still open
protected files. Narrow the glob or read an allowed file directly.
