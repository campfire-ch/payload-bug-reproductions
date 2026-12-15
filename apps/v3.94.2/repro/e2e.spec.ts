// Admin panel tests (Playwright). Same role as test/_community/e2e.spec.ts.
// The dev user is auto-logged-in (admin.autoLogin), like in Payload's own test suite.
//
// Same convention as int.spec.ts: `sanity` must pass everywhere, everything else asserts correct behaviour.
import { expect, test } from '@playwright/test'

const serverURL = `http://localhost:${process.env.PORT || 3000}`

test.describe('sanity', () => {
  test('list view shows the seeded post', async ({ page }) => {
    await page.goto(`${serverURL}/admin/collections/posts`)
    await expect(page.locator('.row-1 .cell-title')).toHaveText('example post', { timeout: 60_000 })
  })
})

test.describe('bug', () => {
  // Replace with the reproduction.
  test.skip('describe the expected behaviour here', async () => {})
})
