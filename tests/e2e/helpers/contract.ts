import type { Page } from 'playwright-core'

/** Opens the contract from an event page: its own button, or under "…" until the show is confirmed */
export async function openContract(page: Page): Promise<void> {
  const more = page.getByRole('button', { name: 'Weitere Aktionen' })
  await more.waitFor()
  const button = page.getByRole('button', { name: 'Vertrag', exact: true })
  if (await button.isVisible()) return button.click()
  await more.click()
  await page.getByRole('menuitem', { name: 'Vertrag', exact: true }).click()
}
