---
name: payload-bug-report
description: Write a ready-to-paste GitHub issue for the Payload team from a reproduction branch of this repo, in the structure of Payload's own "Functionality Bug" issue form, short enough to read in a minute, with the branch link, how to run it, the version results and evidence as links (failing test, CI run, Payload source lines). Use when the user says "create a bug report", "write the issue", "draft the GitHub issue" or similar, usually after payload-repro has built the branch.
---

# Write a Payload bug report

Payload has no report format in its reproduction guide, but its GitHub issue form is one: `.github/ISSUE_TEMPLATE/1.bug_report_v3.yml` ("Functionality Bug (v3)"). Its fields are, in order: **Describe the Bug**, **Link to the code that reproduces this issue** (required, must not 404), **Reproduction Steps**, **Which area(s) are affected?**, **Environment Info** (output of `pnpm payload info`, exact versions, never "latest"). Payload uses the steps to write an integration test, so they must be followable as written.

`.claude/skills/payload-bug-report/report-template.md` follows that form section by section, so the user can paste each section into the matching field. Every report from this skill has the same structure; only the content changes.

**A person reads it.** Keep it short: about 300 words before "Environment Info", one screen for "Describe the Bug". The reproduction branch holds the detail; the report points at it. Evidence is links (the failing test, the CI run, the Payload source lines) plus at most one short message inline. No stack traces with `node_modules` paths, no database dumps unless the stored data is the bug, no notes about version differences that do not change the bug.

## Steps

### 1. Find the branch and its state

The report is about the current `bug/*` branch. If the user is on `main`, ask which branch (list them with `git branch --list 'bug/*'`).

```bash
git switch <branch>
git status --porcelain                          # must be empty: report on committed work only
git fetch origin && git status -sb               # must not be ahead of origin
git remote get-url origin                        # owner/repo for the links
ls apps/                                         # the versions on this branch
```

The repro link must work for the Payload team. If the branch has unpushed commits or was never pushed, ask the user before pushing. Do not write the report against an unpushed branch.

Read the branch `README.md` (bug, expected, actual, manual steps, results table, version differences), `repro/repro.config.ts`, `repro/collections/*` and the `bug` tests in `repro/int.spec.ts` / `repro/e2e.spec.ts` of the main app.

**Main app**: the `MAIN_APP` named in the README's "Run it" section. Otherwise the newest version that reproduces the bug.

### 2. Get fresh results

Run the matrix again so the report shows the current results, not a stale README:

```bash
node scripts/matrix.mjs --write                 # add --e2e if there is an e2e bug test
```

If any version shows ⚠️ setup error, stop: fix the reproduction first (payload-repro skill). A report must not contain setup errors.

CI run of the pushed commit (link it as evidence when it exists):

```bash
gh run list --branch <branch> --limit 1 --json url,headSha,conclusion
```

Use it only if `headSha` is the branch's current commit (`git rev-parse HEAD`). A red run is expected when the bug reproduces.

### 3. Collect evidence

Collect it after the matrix run of step 2: `matrix.mjs` empties each app's `.matrix/` folder, so anything written there earlier is lost.

Every report has evidence: real output from this machine or CI, copied exactly, never written by hand or "illustrative". Most of it is links, so the report stays short and the reader can check each claim with one click:

1. **The failing test**, as a permalink with line range at the branch's current commit: `https://github.com/<owner>/<repo>/blob/<sha>/apps/<MAIN_APP>/repro/int.spec.ts#L<from>-L<to>` (the `it(...)` block of the bug test). The test name says the expected behaviour; the assertion shows the values.
2. **The CI run** of that commit (step 2), red because the bug test fails.
3. **The message**, inline: the assertion diff or error message from `apps/<app>/.matrix/int.json` (or `e2e.json`), at most 5 lines in a `text` block. Only the message: no stack trace, no `node_modules` paths.
4. **The Payload source lines** that cause it, when you read the source: a link with line range into `payloadcms/payload`, so nobody has to find the file:
   - a released version that reproduces: its tag, `https://github.com/payloadcms/payload/blob/v<version>/packages/<pkg>/src/<path>#L<from>-L<to>` (`gh api repos/payloadcms/payload/git/ref/tags/v<version>` must exist);
   - a canary or beta without a tag: a commit SHA on `main` whose file is the same as the shipped one. Packages ship `dist/` only, but each source map holds the original file: `node -e "const fs=require('fs');process.stdout.write(JSON.parse(fs.readFileSync(process.argv[1],'utf8')).sourcesContent[0])" apps/<app>/node_modules/@payloadcms/<pkg>/dist/<path>.js.map`. Compare it with `gh api 'repos/payloadcms/payload/contents/packages/<pkg>/src/<path>.ts?ref=<sha>' --jq .content | base64 -d`; link only if they are identical. Do the same check for a tag link when in doubt.

   Read the linked lines again before you write them down: the link must land on the code the sentence talks about.

5. **The stored data**, only when the stored data itself is the bug (e.g. wrong values saved per locale) and the assertion message cannot show it. Capture it with a throwaway probe test that repeats the bug test's steps, reads the document with `locale: 'all'` (and `draft: true` / `false` for draft bugs) before and after, and writes it to `.matrix/evidence.json`; then delete the probe, never commit it. Vitest hides `console.log`, so write to a file. In the report: the fields that matter only, at most about 15 lines of JSON, values exact, and say what was trimmed.
6. **Screenshots** for admin panel bugs: you cannot attach images. Write `<!-- screenshot: <what it should show> -->` where one belongs and tell the user to drag it in on GitHub.

If no evidence can be captured, say so and why. Do not leave it out silently.

**This repository is public.** Nothing sensitive goes into a commit: no names or emails (only the dev user `dev@payloadcms.com`), no company, client or team names, no IDs or links from private systems (ticket systems, Linear, Slack, internal hosts), no tokens, secrets or connection strings, no local paths with user names (`/Users/<name>/...` → `apps/<app>/...`), no code or data copied from the user's own project. Reproductions use made-up, generic content (`EN text`, `FR text`; see "Generic names" in the payload-repro skill). If the branch still uses names from the user's domain (a collection, tab or field named after their project, like `insights` or an `SEO` tab), rename them on the branch first (payload-repro skill) and rerun the matrix: readers take every name as a hint. Check `git diff --cached` for this before every commit. Paste `payload info` as it is: Payload asks for that exact output.

Private references that the report needs only where it is posted (e.g. a link to an earlier request in a private ticket system) are added to the posted text only, never to `BUG_REPORT.md`.

### 4. Write the report

Copy `.claude/skills/payload-bug-report/report-template.md` to `BUG_REPORT.md` at the branch root and fill every `{{...}}`. When done, there must be no `{{` left.

- `TITLE`: what goes wrong, in one line, with the feature name. Not "Bug in localization". E.g. `` `publishAllLocales` publishes locales without validating their fields ``. Prefix `[v4]` when the bug only affects 4.x.
- `SUMMARY`: two or three sentences: the setup in words, the action, what goes wrong. Use the reproduction's generic names.
- `EXPECTED` / `ACTUAL`: one sentence each. `ACTUAL` names concrete values (`_status.fr` is `"published"`, `title.fr` is `""`).
- `MESSAGE`: the error or assertion message (evidence item 3) in a `text` block. Remove it when `ACTUAL` already quotes it in full.
- `CAUSE`: `**Cause:**` and one or two sentences, only if you read the source, with the source links (evidence item 4). Remove it otherwise; never guess.
- `VERSIONS`: one line, each version linked to its app folder (`https://github.com/<owner>/<repo>/tree/<branch>/apps/<app>`):
  - one version: `Reproduced on [<version>](...). Not checked on other versions.`
  - several, same result: `Broken in [3.94.2](...), [3.96.0](...) and [4.0.0-canary.20261215](...).`
  - several, different results: `Broken in [3.94.2](...) and [3.96.0](...), fixed in [4.0.0-canary.20261213](...).` Add one sentence on the reason when you know it.
- `EVIDENCE`: the failing test link and the CI run link on one line (`[failing test](...), [CI run](...)`), then the stored data (evidence item 5) if it applies.
- `SETUP`: in a `ts` block, the config that matters: the collection and the relevant `localization` / `experimental` / plugin settings from `repro/repro.config.ts`. Only what the bug needs; leave out fields kept for the sanity tests. If versions need different config, show the main app's and add one line on what differs.
- `RELATED`: `**Related:**` and one line per related issue, discussion or branch, saying how it differs. Remove it if there are none.
- `REPRO_LINK`: the branch URL, then a line pointing at the main app:

  ```md
  https://github.com/<owner>/<repo>/tree/<branch>

  Start with [`apps/<MAIN_APP>`](https://github.com/<owner>/<repo>/tree/<branch>/apps/<MAIN_APP>): Payload's blank template at that exact version, with the reproduction in `repro/`.
  ```

- `STEPS`: numbered steps a person can follow in the admin panel (from the README's manual steps), starting with `pnpm dev` and the URL; login is automatic. For API-only bugs: the Local API or REST calls in order, in a `ts` block. One action per step; the last step says what you see.
- `CLONE_URL` / `REPO_NAME` / `BRANCH` / `MAIN_APP`: from step 1. `TEST_SCRIPT`: `test:int`, or `test:e2e` when the bug test is in `e2e.spec.ts`.
- `AREAS`: labels from the form's list, one per line in backticks. Always the `db:` label of the branch's database (`db: mongodb` or `db: sqlite`). Then the area: `area: core` for Local API / REST / hooks / access / validation / versions / localization, `area: ui` for admin panel behaviour, `plugin: <name>` for a plugin, `area: graphql` for GraphQL. `Not sure` only if none fits.
- `PAYLOAD_INFO`: output of `node scripts/run.mjs apps/<MAIN_APP> pnpm payload info`, from `Binaries:` to the end.
- `ENV_NOTE`: one version: remove it. Several: `Also tested: <other versions>, same Node version, MongoDB in memory.` (or `SQLite`).

### 5. Check it

- Every link resolves (`gh api repos/<owner>/<repo>/branches/<branch>` for the branch). Every path in it exists on the branch.
- Follow the "Or run the test" commands in a fresh clone if the branch is new or the setup changed: `git clone --branch <branch> <url> <scratchpad>/check && cd <scratchpad>/check/apps/<MAIN_APP> && nvm use && corepack enable && pnpm i && pnpm test:int`. The bug test must fail with the symptom in the report.
- The rendered markdown is not broken: code fences closed, language tags set (`ts`, `json`, `text`, `bash`).
- Every number and value in the text matches the evidence, and every source link lands on the lines the text talks about.
- Length: about 300 words before "Environment Info" (`sed '/^## Environment Info/,$d' BUG_REPORT.md | wc -w`). If it is much longer, cut: the branch README and the linked test hold the detail.
- No names from the user's project, in the report or on the branch.

### 6. Hand it over

```bash
npx --yes prettier@3.7.4 --write .            # format first: same Prettier as the editor, .prettierrc.json
git add BUG_REPORT.md README.md && git commit -m "Bug report"
```

Ask before pushing. Then give the user the title and the whole report body (without the HTML comment) in one markdown block, ready to paste, and what still needs them: screenshots to drag in, labels to set, anything you could not verify.

### 7. Ask where to publish it

Always ask the user where the report goes. Never assume, never pick a default, and never post anywhere without their go-ahead for that exact destination. Typical answers:

- **Payload's public GitHub issues**: give them the form link, `https://github.com/payloadcms/payload/issues/new?template=1.bug_report_v3.yml`, and the text section by section for its fields. They open the issue themselves.
- **A comment on an existing issue or thread**: see "When the bug was already reported".
- **A private ticket system they name** (e.g. one built on Payload): follow "Publishing to a system the user names" below.

The destination's address, IDs, team names and links to its records are private: they never go into this repository (skills, scripts, READMEs, `BUG_REPORT.md`), only into the posted text, a scratchpad file or the conversation.

## Publishing to a system the user names

For a web app with a REST API that the user is signed in to in the built-in browser. Everything before the final POST is read-only. There is one live write and no trial and error.

1. **Sign-in**: open the create page the user gives you in the built-in browser. If it shows a login, ask the user to sign in there; never type credentials.
2. **Learn the data shape from what the system already stores**, with GET requests from the page (`fetch(..., { credentials: 'include' })`):
   - the signed-in user (for Payload apps: `GET /api/users/me`);
   - one or more records the user created before (for Payload apps: `GET /api/<collection>/<id>?depth=0`): which fields exist, which values `type`, `priority`, `status` take, and which tenant/team field links them to the user. Read IDs from there at runtime. Never hard-code them in this repository;
   - the rich-text node types and their exact shape in those records. Use only node types already stored there.
   - The create form's hidden inputs and network traffic show which fields the server fills itself (submitter, source): do not send those.
3. **Build the body locally** and check it: `node .claude/skills/payload-bug-report/portal/md-to-lexical.mjs BUG_REPORT.md` (Payload Lexical rich text) gives `{ title, description }` and its hash. Add the other fields from step 2. Add private references (e.g. a link to an earlier request in that system) to a scratchpad copy of the Markdown, never to `BUG_REPORT.md`. Check: no empty text nodes, no node types the system has not stored before.
4. **Show the user** every field and value you will send, with an outline of the description, and wait for an explicit yes for this destination.
5. **Build the same body in the page** with the same code (paste `mdToRequest`, `canonical`, `sha256` from `md-to-lexical.mjs` with the Markdown as a JSON string literal), keep it in `window`, and compare its SHA-256 with the local one. If they differ, stop.
6. **One POST**, after re-checking that no record was created meanwhile (count of the user's records unchanged). Do not retry on failure: report the response to the user.
7. **Verify**: open the new record, check that the description renders (headings, inline code, code lines, links) and that the server-filled fields are right. Give the user the link in the conversation.

## When the bug was already reported

If the user has an issue or discussion already (link or number), write the report as a follow-up comment instead: keep the same sections, but replace the title with `Reproduction across versions:` and drop **Which area(s)** and anything already in the issue. Lead with the link and the version verdict.
