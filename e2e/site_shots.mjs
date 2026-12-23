// Takes pictures of the public website for a visual check: node e2e/site_shots.mjs <outDir>
import { chromium } from 'playwright-core'
const BASE = process.env.BASE || 'http://127.0.0.1:5173'
const out = process.argv[2] || 'e2e/shots'
const browser = await chromium.launch({ channel: 'msedge' })
const problems = []
for (const [name, vp] of [['desk', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  page.on('console', (m) => m.type() === 'error' && problems.push(`${name}: ${m.text()}`))
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`))
  for (const path of ['/', '/about', '/contact', '/auth']) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
    await page.locator(path === '/auth' ? 'form' : '.site').first().waitFor({ timeout: 30000 })
    await page.waitForTimeout(700)
    // scroll through the page the way a visitor would, so lazy pictures load
    const total = await page.evaluate(() => document.documentElement.scrollHeight)
    for (let y = 0; y < total; y += 700) {
      await page.evaluate((y) => window.scrollTo(0, y), y)
      await page.waitForTimeout(120)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(400)
    const broken = await page.evaluate(() => [...document.images].filter((i) => i.offsetParent !== null && (!i.complete || i.naturalWidth === 0)).map((i) => i.src))
    if (broken.length) problems.push(`${name} ${path}: pictures not loaded: ${broken.join(', ')}`)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    if (wide > 1) problems.push(`${name} ${path}: page is ${wide}px wider than the screen`)
    await page.screenshot({ path: `${out}/${name}_${path === '/' ? 'home' : path.slice(1)}.png`, fullPage: true })
  }
  await ctx.close()
}
await browser.close()
console.log(problems.length ? problems.join('\n') : 'no problems')
