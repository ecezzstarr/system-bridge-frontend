// Signed-in Stability regression using synthetic API fixtures only.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

async function main() {
  const origin = process.env.WEAVE_PRESENTATION_ORIGIN || 'http://127.0.0.1:3100'
  const browser = await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE
    ? { executablePath: process.env.WEAVE_BROWSER_EXECUTABLE } : {})
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
  let finish
  const held = new Promise(resolve => { finish = resolve })
  try {
    await context.addInitScript(() => {
      localStorage.setItem('ssb_auth_token', 'presentation-fixture')
      localStorage.setItem('ssb_auth_user', JSON.stringify({
        id: '11111111-1111-4111-8111-111111111111', name: 'Stability fixture', role: 'agent',
      }))
    })
    let historyReads = 0
    await context.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname
      if (path === '/api/agility/stock' && ++historyReads === 1) await held
      const fixture = {
        success: true, active: false, items: [], employment: { active: false },
        summary: { outlet_count: 7 }, orders: [], stock: [], placements: [], outlets: [],
      }
      return route.fulfill({ json: fixture }).catch(() => {})
    })
    const page = await context.newPage()
    await page.goto(origin + '/agent/distribution', { waitUntil: 'domcontentloaded' })
    await page.getByText('Checking real stock and outlet records…', { exact: true }).waitFor()
    const retry = page.getByRole('button', { name: 'Retry stock and outlet records' })
    await retry.waitFor({ timeout: 15000 })
    assert.equal(historyReads, 1, 'do not automatically retry the hung read')
    await page.getByText('7', { exact: true }).first().waitFor()
    await retry.tap()
    await retry.waitFor({ state: 'hidden' })
    assert.equal(historyReads, 2, 'user can retry the stock and outlet read')
    console.log('PASS: Stability distribution recovers from a hung stock request and keeps verified outlet records')
  } finally {
    finish()
    await context.close()
    await browser.close()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
