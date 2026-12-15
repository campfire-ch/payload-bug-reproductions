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
  test('the Versions tab shows "Currently Published" in every published locale', async ({
    page,
  }) => {
    // 1. Create a post in English and save a draft.
    await page.goto(`${serverURL}/admin/collections/posts/create?locale=en`)
    await page.locator('#field-title').fill('en title')
    await page.locator('#action-save-draft').click()
    await expect(page).toHaveURL(/\/collections\/posts\/[0-9a-f]{24}/, { timeout: 30_000 })
    const id = page.url().match(/\/collections\/posts\/([0-9a-f]{24})/)![1]

    // 2. Switch to Deutsch, enter a title, "Publish in Deutsch".
    await page.goto(`${serverURL}/admin/collections/posts/${id}?locale=de`)
    await page.locator('#field-title').fill('de title')
    await publishInLocale(page, 'Deutsch')

    // 3. Switch back to English, "Publish in English".
    await page.goto(`${serverURL}/admin/collections/posts/${id}?locale=en`)
    await expect(page.locator('#field-title')).toHaveValue('en title')
    await publishInLocale(page, 'English')

    // 4. Versions tab, newest row first. The newest version is the one live in both locales
    //    (the versions view picks it as `currentlyPublishedVersion` for en and for de).
    const newestRowPill = page.locator('.row-1 .version-pill-label')
    const currentlyPublished = page
      .locator('.version-pill-label')
      .filter({ hasText: 'Currently Published' })

    await page.goto(`${serverURL}/admin/collections/posts/${id}/versions?locale=en`)
    await expect(newestRowPill).toContainText('Currently Published', { timeout: 30_000 })

    await page.goto(`${serverURL}/admin/collections/posts/${id}/versions?locale=de`)
    await expect(page.locator('.row-1')).toBeVisible({ timeout: 30_000 })
    // Bug (3.x): in Deutsch the newest row reads "Current Draft" + "English" (its `publishedLocale`)
    // and no row is "Currently Published".
    await expect(newestRowPill).toContainText('Currently Published')
    await expect(currentlyPublished).toHaveCount(1)
  })
})

// "Publish in <locale>" is in the menu next to "Publish changes" in Payload 3 and the main button
// in Payload 4 (where the menu holds "Publish all locales"). Waits until the save request is done.
async function publishInLocale(page: Page, label: string) {
  const saved = page.waitForResponse(
    (res) => res.request().method() === 'PATCH' && /\/api\/posts\/[0-9a-f]{24}/.test(res.url()),
  )
  const main = page.locator('#action-save')
  if (new RegExp(`Publish in ${label}`, 'i').test((await main.textContent()) ?? '')) {
    await main.click()
  } else {
    // the chevron right after the main publish button (it has no accessible name in 3.x)
    await main.locator('xpath=following::button[1]').click()
    await page.getByRole('button', { name: new RegExp(`^Publish in ${label}$`, 'i') }).click()
  }
  expect((await saved).ok()).toBe(true)
}
