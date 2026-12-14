---
name: payload-bug-report
description: Write a ready-to-paste GitHub issue for the Payload team from a reproduction branch of this repo, in the structure of Payload's own "Functionality Bug" issue form, with the branch link, how to run it, the version results and real evidence (test output, documents from the database, CI run). Use when the user says "create a bug report", "write the issue", "draft the GitHub issue" or similar, usually after payload-repro has built the branch.
---

# Write a Payload bug report

Payload has no report format in its reproduction guide, but its GitHub issue form is one: `.github/ISSUE_TEMPLATE/1.bug_report_v3.yml` ("Functionality Bug (v3)"). Its fields are, in order: **Describe the Bug**, **Link to the code that reproduces this issue** (required, must not 404), **Reproduction Steps**, **Which area(s) are affected?**, **Environment Info** (output of `pnpm payload info`, exact versions, never "latest"). Payload uses the steps to write an integration test, so they must be followable as written.

`.claude/skills/payload-bug-report/report-template.md` follows that form section by section, so the user can paste each section into the matching field. Every report from this skill has the same structure; only the content changes.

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

Collect it after the matrix run of step 2: `matrix.mjs` empties each app's `.matrix/` folder, so evidence written there earlier is lost.

Every report has evidence: real output from this machine or CI, copied exactly, never written by hand or "illustrative". Collect what applies, most convincing first:

1. **Database state**: the document before and after the action that shows the bug, read with `locale: 'all'` for localization bugs (also `draft: true` / `false` for draft bugs). Capture it with a throwaway probe test that repeats the bug test's steps and writes the documents to a file, then delete it. Never commit it:

   ```ts
   // apps/<MAIN_APP>/repro/evidence.int.spec.ts   (temporary)
   // @vitest-environment node
   import config from '@payload-config'
   import fs from 'fs'
   import { getPayload } from 'payload'
   import { it } from 'vitest'

   it('evidence', async () => {
     const payload = await getPayload({ config: await config })
     const out: Record<string, unknown> = {}
     // ...same steps as the bug test...
     out.before = await payload.findByID({
       collection: 'posts',
       id,
       locale: 'all',
       draft: true,
       overrideAccess: true,
     })
     // ...the action that shows the bug...
     out.after = await payload.findByID({
       collection: 'posts',
       id,
       locale: 'all',
       draft: true,
       overrideAccess: true,
     })
     fs.writeFileSync('.matrix/evidence.json', JSON.stringify(out, null, 2))
   })
   ```

   ```bash
   node scripts/run.mjs apps/<MAIN_APP> pnpm test:int repro/evidence.int.spec.ts
   rm apps/<MAIN_APP>/repro/evidence.int.spec.ts      # .matrix/ is git-ignored
   ```

   Vitest hides `console.log` here, so write to a file. Trim the JSON to the fields that matter (drop `createdAt`, `updatedAt`, unrelated fields), keep the values exact, and say what was trimmed. Include the request or Local API call that caused the change.

2. **Failing test output**: the assertion message from the matrix (`apps/<app>/.matrix/int.json` or the README's "Failures"), in a `text` block, with the test name.
3. **Error output**: the exact error message or stack trace, when the bug is a crash or a wrong error.
4. **CI run link** (step 2), as independent confirmation.
5. **Screenshots** for admin panel bugs: you cannot attach images. Write `<!-- screenshot: <what it should show> -->` where one belongs and tell the user to drag it in on GitHub.

If no evidence can be captured, say so in the Evidence section and why. Do not leave it out silently.

**This repository is public.** Nothing sensitive goes into a commit: no names or emails (only the dev user `dev@payloadcms.com`), no company, client or team names, no IDs or links from private systems (ticket systems, Linear, Slack, internal hosts), no tokens, secrets or connection strings, no local paths with user names (`/Users/<name>/...` → `apps/<app>/...`), no code or data copied from the user's own project. Reproductions use made-up content (`EN A`, `Page française`). Check `git diff --cached` for this before every commit. Paste `payload info` as it is: Payload asks for that exact output.

Private references that the report needs only where it is posted (e.g. a link to an earlier request in a private ticket system) are added to the posted text only, never to `BUG_REPORT.md`.

### 4. Write the report

Copy `.claude/skills/payload-bug-report/report-template.md` to `BUG_REPORT.md` at the branch root and fill every `{{...}}`. When done, there must be no `{{` left.

- `TITLE`: what goes wrong, in one line, with the feature name. Not "Bug in localization". E.g. `` `publishAllLocales` publishes locales without validating their fields ``. Prefix `[v4]` when the bug only affects 4.x.
- `SUMMARY`: two to four sentences: the setup in words, the action, what goes wrong and why it matters to users. Factual, no speculation about the cause unless you read the source and say so.
- `EXPECTED` / `ACTUAL`: one or two sentences each. `ACTUAL` names concrete values (`_status.fr` is `"published"`, `title.fr` is `""`).
- `EVIDENCE`: step 3, each item with a one-line caption saying what it shows and how it was produced.
- `VERSIONS`, depending on how many versions the branch has:
  - **One version**: `Reproduced on \`payload@<version>\`. Not checked on other versions.`
  - **Several versions**: a one-line verdict first (`Broken in 3.94.2 to 3.96.0, fixed in 4.0.0-beta.14 and 4.0.0-canary.20261213.` or `Broken in every version tested, including the latest v4 canary.`), then the results table from the README (Version / Result; drop the Types column when every row is ✅ ok). Link each version to its app folder on GitHub (`https://github.com/<owner>/<repo>/tree/<branch>/apps/<app>`).
  - Mention version differences from the README in one line each, if they matter to the bug.
- `SETUP`: the config that matters, in a `ts` block: the collection(s) and the relevant `localization` / `experimental` / plugin settings from `repro/repro.config.ts`. Not the whole file, nothing the bug doesn't need. If versions need different config, show the main app's and say what differs.
- `RELATED`: links to related issues, discussions or other branches of this repo, with one line each on how they relate. Remove the placeholder if there are none.
- `REPRO_LINK`: the branch URL, then a line pointing at the main app:

  ```md
  https://github.com/<owner>/<repo>/tree/<branch>

  Start with [`apps/<MAIN_APP>`](https://github.com/<owner>/<repo>/tree/<branch>/apps/<MAIN_APP>): Payload's blank template at that exact version, with the reproduction in `repro/` (same layout as `test/_community`).
  ```

- `STEPS`: numbered steps a person can follow in the admin panel (from the README's manual steps), starting with `pnpm dev` and the URL. Login is automatic (`dev@payloadcms.com` / `test`). For API-only bugs: the Local API or REST calls in order, in a `ts` block. Each step one action; the last step says what you see.
- `CLONE_URL` / `REPO_NAME` / `BRANCH` / `MAIN_APP`: from step 1.
- `RUN_ALL`: one version: remove it. Several versions: `To run every version: \`node scripts/matrix.mjs\` from the repository root (needs nvm; installs each app with its own Node and pnpm).`
- `AREAS`: labels from the form's list, one per line in backticks. Always the `db:` label of the branch's database (`db: mongodb` or `db: sqlite`). Then the area: `area: core` for Local API / REST / hooks / access / validation / versions / localization, `area: ui` for admin panel behaviour, `plugin: <name>` for a plugin, `area: graphql` for GraphQL. `Not sure` only if none fits.
- `PAYLOAD_INFO`: output of `node scripts/run.mjs apps/<MAIN_APP> pnpm payload info`, from `Binaries:` to the end.
- `ENV_NOTE`: one version: remove it. Several: `Also tested: <other versions>, each pinned in its own app folder with the same Node version.` Add the database (`MongoDB in memory via mongodb-memory-server` or `SQLite`).

### 5. Check it

- Every link resolves (`gh api repos/<owner>/<repo>/branches/<branch>` for the branch). Every path in it exists on the branch.
- Follow the "Or run the test" commands in a fresh clone if the branch is new or the setup changed: `git clone --branch <branch> <url> <scratchpad>/check && cd <scratchpad>/check/apps/<MAIN_APP> && nvm use && corepack enable && pnpm i && pnpm test:int`. The bug test must fail with the symptom in the report.
- The rendered markdown is not broken: code fences closed, language tags set (`ts`, `json`, `text`, `bash`).
- Every number and value in the text matches the evidence.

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
