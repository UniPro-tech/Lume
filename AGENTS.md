# AI Agent Guide

Rules for AI agents creating Git commits, pull requests, issues, and editing documentation in this repository.

## 1. Git Attribution

```text
AIL-{number}
Assisted-by: <model-name> by <tool/agent name>
```

### AIL (AI Influence Level v2.0)

`AIL-{number}` ([Daniel Miessler](https://danielmiessler.com/blog/ai-influence-level-ail)) records how much AI did and where the idea came from (not a ticket/issue/branch ID). Read top-down; stop at the first match:

| Level   | Name                                 | Meaning                                                  |
| ------- | ------------------------------------ | -------------------------------------------------------- |
| `AIL-0` | Human Created, No AI Involved        | Nothing AI-based touched the work.                       |
| `AIL-1` | Human Created, Minor AI Assistance   | AI only tidied: proofreading, grammar, cleanup.          |
| `AIL-2` | Human Created, Major AI Augmentation | AI added to human-written work; human still authored it. |
| `AIL-3` | AI Created, Human Full Structure     | AI wrote it inside a structure a human fully laid out.   |
| `AIL-4` | AI Created, Human Basic Idea         | AI wrote it from a basic idea a human brought.           |
| `AIL-5` | AI Created, Human Request            | Human only asked; AI supplied the idea itself.           |
| `AIL-6` | AI Initiated, No Human Involvement   | Nobody asked; AI decided the work should exist.          |

- Self-assess honestly per commit/PR from the actual process; never inflate or deflate.
- Typical mapping: user gives requirement, agent designs/writes → `AIL-4`; user specifies full structure, agent fills in → `AIL-3`; user says "do something about X", agent invents approach → `AIL-5`; no human request → `AIL-6`.
- Formatting, frontmatter, art, and publishing do not move the level. For mixed changes, rate the main substance.
- Do not infer from branch name, issue number, or commit history.
- If genuinely unassessable, omit `AIL-{number}` and keep `Assisted-by:`.

### Git Commits

- Include the inferred `AIL-{number}` in the body and `Assisted-by: <model-name> by <tool/agent name>` as a trailer.
- Never include `Co-Authored-By` trailers or session URLs.
- Preserve existing commit subject and relevant content. Read the final message back before committing to verify compliance.

Example:

```text
feat: implement login functionality

AIL-4
Assisted-by: Particle AI by Claude Code
Signed-off-by: Yuito Akatsuki <yuito@yuito-it.jp>

```

### GPG Signing and Sign-off (Mandatory)

Every commit must be **both GPG-signed and signed off**, even if the repository does not enforce it.

- Sign with `git commit -S` (or `commit.gpgsign=true`) and verify via `git log --show-signature -1`.
- Sign off with `git commit -s` (`Signed-off-by: <name> <email>`, matching author/committer identity / DCO).
- Never use `--no-gpg-sign`, create unsigned commits, or strip existing `Signed-off-by` trailers.
- If signing fails (no/wrong/expired key, passphrase prompt, `gpg failed to sign the data`), **stop and report to the user**. Never fall back to an unsigned or unsigned-off commit.
- Preserve both on rewrites: `--amend -S -s`, `rebase --gpg-sign`, and retain `Signed-off-by` on `cherry-pick`/squash.
- Trailer order: `AIL-{number}`, `Assisted-by: Particle AI by Claude Code`, then `Signed-off-by: ...`.
- Verify before finishing: `git log -1 --format='%G?%n%B'` shows `G` (valid signature) and contains `Signed-off-by:`.

### Pull Requests and Issues

- Include `AIL-{number}` in the description and `Assisted-by: <model-name> by <tool/agent name>` at the end.
- Never include `Co-Authored-By` or Claude Code session URLs.
- Avoid duplicate attribution lines when updating existing PRs/issues.

## 2. Templates Are Mandatory

**Follow existing PR/issue templates.** Do not write free-form descriptions when a template exists.

### Lookup Order (first match wins)

- **PR:** `.github/pull_request_template.md` → `.github/PULL_REQUEST_TEMPLATE.md` → `.github/PULL_REQUEST_TEMPLATE/*.md` (closest match) → root `pull_request_template.md` / `PULL_REQUEST_TEMPLATE.md` → `docs/pull_request_template.md`.
- **Issue:** `.github/ISSUE_TEMPLATE/*.yml` or `*.yaml` (Issue Forms) → `.github/ISSUE_TEMPLATE/*.md` → `.github/ISSUE_TEMPLATE/config.yml` (respect `blank_issues_enabled` and `contact_links`).
- **Fallback (if none exist):** `## Summary`, `## Changes`, `## Testing`.

### Usage Rules

- Read the template first (working tree, or remote via e.g. `gh api repos/{owner}/{repo}/contents/.github/pull_request_template.md` if missing on the branch).
- Preserve all headings, field names, order, checkboxes, and sections; do not delete, rename, or reorder them.
- Fill every required field (`body` elements become Markdown headings in Issue Forms; `validations.required: true` must be non-empty).
- Write `"N/A"` or `"該当なし"` for non-applicable sections unless the template instructs removal.
- Remove HTML comment (`<!-- ... -->`) examples and follow their instructions.
- Keep checkboxes intact; tick only verified true items.
- Choose the matching template type (bug report, feature request, enhancement, etc.); do not invent new types.
- If a PR template has no attribution area, append the attribution block at the very end after a blank line (template structure takes priority).
- Re-read the body after creating/updating to verify all template headings are present.

## 3. Documentation and README Preservation

**Do not rewrite a project's concept, tagline, or identity without explicit permission.** Opening sections of `README.md` (and similar overviews) define summary, concept, tone, and branding and must remain as authored.

- **No unapproved concept rewrites:** Never rewrite, summarize away, flatten, or replace a tagline, mission, concept statement, or opening introduction unless explicitly asked.
- **Minimal edits only:** Make the smallest edit needed for factual changes to descriptions, setup, or instructions, keeping surrounding wording, tone, and structure intact.
- **Append or patch, do not replace:** Add a targeted sentence, note, or subsection for new constraints/details (scale, limitations, feature changes) rather than rewriting existing paragraphs.
- **Ask first:** If existing text seems misleading or outdated, flag it and ask permission before rewriting.

**Example (What NOT to Do)**

Preserve:

> Lume — LIGHT up every TALK.
> Lume(/lumɛ/) はデジタル創作サークルUniProjectのLTイベントのために作られた多機能ライブ配信アプリケーションです。 さまざまなギミックとDiscordのNitro加入に関係しない高画質のライブ配信であなたのLTを照らします。

Do NOT replace with:

> Lume（/lumɛ/）は、デジタル創作サークル UniProject のための小規模な LT イベント配信サービスです。10 人弱で一つの会場を使います。登壇者は画面とマイクを共有し、視聴者はコメントや拍手で参加できます。録画やアーカイブはありません。

Even if factually accurate, put operational details (room size, no recording, etc.) in a section below and keep the opening intact.

## 4. Enforcement

These rules apply to every commit, PR, issue, and documentation edit by the agent. Do not rely on default Claude Code attribution; construct and verify the final text explicitly. Every commit must be GPG-signed and carry `Signed-off-by`; commits failing either check must not be pushed. If `AIL-{number}` cannot be reliably inferred, still include:

```text
Assisted-by: Particle AI by Claude Code

```
