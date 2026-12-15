<!--
Bug report for Payload's GitHub issue form "Functionality Bug (v3)"
(https://github.com/payloadcms/payload/issues/new?template=1.bug_report_v3.yml).
Each "##" section below is one field of that form, in the same order: paste each one into its field.
Template of the payload-bug-report skill. Remove this comment before pasting.
-->

**Title:** {{TITLE}}

## Describe the Bug

{{SUMMARY}}

**Expected:** {{EXPECTED}}

**Actual:** {{ACTUAL}}

{{MESSAGE}}

{{CAUSE}}

**Versions:** {{VERSIONS}}

**Evidence:** {{EVIDENCE}}

{{SETUP}}

{{RELATED}}

## Link to the code that reproduces this issue

{{REPRO_LINK}}

## Reproduction Steps

{{STEPS}}

Or run the test, which fails while the bug is present:

```bash
git clone {{CLONE_URL}} && cd {{REPO_NAME}}
git switch {{BRANCH}}
cd apps/{{MAIN_APP}}
nvm use && corepack enable && pnpm install
pnpm {{TEST_SCRIPT}}
```

## Which area(s) are affected?

{{AREAS}}

## Environment Info

```text
{{PAYLOAD_INFO}}
```

{{ENV_NOTE}}
