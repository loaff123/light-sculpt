import { displayed } from './recount.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'

const args = process.argv.slice(2)
const url = new URL(args.find((arg) => !arg.startsWith('--')) ?? 'http://127.0.0.1:4183/light-sculpt/')
const source = 'https://github.com/loaff123/light-sculpt'
const live = 'https://loaff123.github.io/light-sculpt/'
const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
const save = args.includes('--save')
if (save) await mkdir('docs', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })

// Use the rendered README as an anonymous visitor would. Keep GitHub's own
// third-party requests separate from the project's zero-external-assets check.
async function checkLinks(context, href) {
  const repo = await context.newPage()
  try {
    for (let i = 1; ; i++) {
      try {
        const response = await repo.goto(href, { waitUntil: 'domcontentloaded', timeout: 30000 })
        assert.equal(response?.status(), 200, 'Source unavailable')
        assert.equal(repo.url(), source)
        const link = repo.locator('article a[href="' + live + '"]').first()
        await link.waitFor({ state: 'attached', timeout: 8000 })
        const demo = await context.request.get(await link.getAttribute('href'), { timeout: 15000 })
        assert.equal(demo.status(), 200, 'README demo link unavailable')
        assert.equal(demo.url(), live)
        assert.match(await demo.text(), /id=["']shape["']/)
        return
      } catch (error) {
        if (i === 3) throw error
        await delay(i * 1500)
      }
    }
  } finally {
    await repo.close()
  }
}

async function run(name, width, height, touch) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    isMobile: touch,
    hasTouch: touch,
    locale: 'en-US',
    reducedMotion: 'no-preference',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = [],
    assets = new Set()
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('requestfailed', (request) => errors.push(request.url() + ' ' + request.failure()?.errorText))
  page.on('response', (response) => {
    const uri = response.url()
    if (!/^https?:/.test(uri)) return
    if (!response.ok() || !uri.startsWith(url.href)) errors.push(response.status() + ' ' + uri)
    assets.add(uri)
  })

  const at = (selector) => page.locator(selector)
  const press = (selector) => (touch ? at(selector).tap() : at(selector).click())
  const value = async (id) => Number(await at(id).inputValue())
  const status = (state) =>
    page.waitForFunction((state) => document.body.dataset.status === state, state, { timeout: 30000 })
  const settle = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        }),
    )
  const pixels = async (selector = '#screen') => {
    await settle()
    const data = await at(selector).evaluate((canvas) => canvas.toDataURL())
    assert.ok(data.startsWith('data:image/png;base64,'), 'Expected a readable canvas at ' + selector)
    return createHash('sha256').update(data).digest('hex').slice(0, 16)
  }
  const layout = async () => {
    const sizes = await page.evaluate(() => [
      innerWidth,
      innerHeight,
      document.documentElement.scrollWidth,
      devicePixelRatio,
    ])
    assert.deepEqual(sizes, [width, height, width, 1], 'Unexpected viewport size or horizontal overflow')
  }
  const language = (lang) => page.waitForFunction((lang) => document.documentElement.lang === lang, lang)

  try {
    const response = await page.goto(url.href, { waitUntil: 'load', timeout: 45000 })
    assert.equal(response?.status(), 200)
    assert.equal(page.url(), url.href)
    await status('ready')
    await language('en')
    await page.evaluate(() => document.fonts.ready)
    await layout()
    const href = await at('#source').evaluate((a) => a.href)
    assert.equal(href, source)
    assert.equal(await value('#step'), 0)
    assert.equal(await value('#wall'), 100)
    const flat = await pixels()
    const originalTarget = await pixels('#target')
    await press('#shape')
    await status('playing')
    await press('#play')
    await status('paused')
    const paused = await value('#step')
    await delay(180)
    assert.equal(await value('#step'), paused, 'Checkpoints advanced during pause')

    await page.evaluate(() => document.activeElement.blur())
    await page.keyboard.press('Space')
    await status('done')
    const last = Number(await at('#step').getAttribute('max'))
    assert.ok(last > 1)
    assert.equal(await value('#step'), last)
    const shaped = await pixels()
    assert.notEqual(shaped, flat)
    assert.equal(await at('#roi').innerText(), displayed)
    assert.equal(await at('#steps').innerText(), '121 / 121')
    assert.equal(await pixels('#target'), originalTarget, 'Replay modified its target')
    if (save) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.mouse.move(0, 0)
      await settle()
      await page.screenshot({ path: 'docs/' + name + '.png' })
    }

    const lit = await pixels('#scene')
    await press('#probe')
    const inspected = await pixels('#scene')
    assert.notEqual(lit, inspected)
    await at('#scene').press('ArrowUp')
    assert.notEqual(inspected, await pixels('#scene'))
    assert.equal(shaped, await pixels(), 'Inspection changed the physical screen')
    await press('[data-view="section"]')
    const section = await pixels('#scene')
    await press('[data-view="mesh"]')
    assert.notEqual(section, await pixels('#scene'))
    await press('[data-view="rays"]')
    await press('#rotate')
    assert.notEqual(shaped, await pixels())
    for (let i = 0; i < 3; i++) await press('#rotate')
    assert.equal(shaped, await pixels(), 'Four rotations failed to restore the projection')
    await at('#step').fill(String(Math.floor(last / 2)))
    const middle = await pixels()
    assert.notEqual(middle, flat)
    assert.notEqual(middle, shaped)
    await at('#step').press('End')
    assert.equal(await pixels(), shaped)
    await at('#wall').press('ArrowRight')
    assert.ok((await value('#wall')) > 100)
    await at('#wall').press('End')
    assert.equal(await value('#wall'), 140)
    const moved = await pixels()
    assert.notEqual(moved, shaped, 'Wall moved but computed irradiance stayed fixed')

    const label = await at('#shape').innerText()
    await press('#lang')
    await language('zh-CN')
    await layout()
    assert.notEqual(await at('#shape').innerText(), label)
    assert.equal(await value('#wall'), 140)
    assert.equal(await value('#step'), last)
    assert.equal(await pixels(), moved)
    assert.equal(await pixels('#target'), originalTarget)
    await press('#lang')
    await language('en')
    await press('#reset')
    assert.equal(await value('#step'), 0)
    assert.equal(await value('#wall'), 100)
    assert.equal(await pixels(), flat)

    await press('#presets button[data-id="orbit"]')
    assert.notEqual(await pixels('#target'), originalTarget)
    await press('#clear')
    assert.equal(await at('#shape').isDisabled(), true)
    const blank = await pixels('#target')
    const pad = at('#target')
    await pad.scrollIntoViewIfNeeded()
    const box = await pad.boundingBox()
    assert.ok(box && box.width > 0 && box.height > 0)
    const x = (u) => box.x + box.width * u
    const y = (v) => box.y + box.height * v
    if (touch) {
      for (const [u, v] of [
        [0.3, 0.35],
        [0.7, 0.35],
        [0.5, 0.65],
      ]) {
        await page.touchscreen.tap(x(u), y(v))
      }
    } else {
      await page.mouse.move(x(0.2), y(0.25))
      await page.mouse.down()
      await page.mouse.move(x(0.5), y(0.75), { steps: 14 })
      await page.mouse.move(x(0.8), y(0.25), { steps: 14 })
      await page.mouse.up()
    }
    const sketch = await pixels('#target')
    assert.notEqual(sketch, blank, 'No drawing appeared')

    // Dispatch cancellation within the same task so even a very fast worker
    // cannot finish between two round trips to the browser.
    const states = await page.evaluate(() => {
      document.querySelector('#shape').click()
      const before = document.body.dataset.status
      document.querySelector('#cancel').click()
      return [before, document.body.dataset.status]
    })
    assert.equal(states[0], 'solving')
    assert.ok(['ready', 'paused'].includes(states[1]), 'Cancel failed: ' + states)
    assert.equal(await pixels('#target'), sketch)
    await press('#shape')
    await status('done')
    const solved = await pixels()
    assert.notEqual(solved, flat)
    assert.notEqual(solved, shaped)
    assert.ok((await value('#step')) > 0)
    await layout()
    await press('#reset')
    assert.equal(await value('#step'), 0)
    assert.equal(await pixels(), flat)
    await press('#presets button[data-id="islands"]')
    await status('ready')
    await at('#step').press('End')
    assert.notEqual(await pixels(), flat)
    assert.equal(await at('#flux').innerText(), '99.99%')
    assert.ok(assets.size > 1, 'Expected subpath assets')
    assert.deepEqual(errors, [])
    if (!local) await checkLinks(context, href)
    console.log(
      JSON.stringify({
        name,
        width,
        height,
        browser: browser.version(),
        url: url.href,
        assets: assets.size,
        links: local ? 'source href only' : 'both public links',
        last,
        flat,
        middle,
        shaped,
        moved,
        solved,
        errors,
      }),
    )
  } catch (error) {
    console.error(
      name,
      errors,
      await at('body')
        .getAttribute('data-status')
        .catch(() => null),
    )
    throw error
  } finally {
    await context.close()
  }
}

try {
  await run('desktop', 1440, 900, false)
  await run('mobile', 390, 844, true)
} finally {
  await browser.close()
}
