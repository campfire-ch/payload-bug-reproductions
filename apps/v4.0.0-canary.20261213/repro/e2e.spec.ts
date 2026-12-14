// Admin panel tests (Playwright). Same role as test/_community/e2e.spec.ts.
// The dev user is auto-logged-in (admin.autoLogin), like in Payload's own test suite.
//
// Same convention as int.spec.ts: `sanity` must pass everywhere, everything else asserts correct behaviour.
import { expect, type Page, test } from '@playwright/test'

const serverURL = `http://localhost:${process.env.PORT || 3000}`

test.describe('sanity', () => {
  test('list view shows the seeded post', async ({ page }) => {
    await page.goto(`${serverURL}/admin/collections/posts`)
    await expect(page.locator('.row-1 .cell-title')).toHaveText('example post', { timeout: 60_000 })
  })
})

test.describe('bug', () => {
  // The steps from the report: create, Save Draft, "Publish in en", reload, no further edits.
  for (const slug of ['posts', 'localized-status-posts']) {
    test(`${slug}: after "Publish in en" and a reload the document shows as published`, async ({
      page,
    }) => {
      await page.goto(`${serverURL}/admin/collections/${slug}/create?locale=en`)
      await page.locator('#field-title').fill('Hello')
      await page.locator('#action-save-draft').click()
      await expect(page).toHaveURL(new RegExp(`/collections/${slug}/[0-9a-f]{24}`), {
        timeout: 30_000,
      })
      await expect(page.locator('.status__value')).toHaveText('Draft')

      await publishInEn(page)
      await expect(page.locator('.status__value')).toHaveText('Published')

      await page.reload()
      await expect(page.locator('#field-title')).toHaveValue('Hello')
      // Bug: "Changed" and an enabled publish button, from a leftover snapshot version.
      await expect(page.locator('.status__value')).toHaveText('Published')
      await expect(page.locator('#action-save')).toBeDisabled()
    })
  }
})

// "Publish in en" is in the menu next to "Publish changes" in Payload 3 and the main button
// in Payload 4 (where the menu holds "Publish all locales").
async function publishInEn(page: Page) {
  const main = page.locator('#action-save')
  if (/Publish in en/i.test((await main.textContent()) ?? '')) {
    await main.click()
  } else {
    // the chevron right after the main publish button (it has no accessible name in 3.x)
    await main.locator('xpath=following::button[1]').click()
    await page.getByRole('button', { name: /^Publish in en$/i }).click()
  }
}
