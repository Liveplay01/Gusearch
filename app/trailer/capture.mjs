// Takes every shot the trailer needs from the real app. `node trailer/capture.mjs [group…]` retakes only those groups.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { start, until, wait, shotsDir } from './lib.mjs'
import { paper, art } from './assets.mjs'

const only = process.argv.slice(2)
const want = (name) => !only.length || only.includes(name)

const SITES = ['https://www.apple.com/', 'https://stripe.com/en-us', 'https://linear.app/', 'https://www.raycast.com/', 'https://vercel.com/home']
const g = await start({ set: { shortcut_hints: 'false', language: '"en"' }, pages: { '/paper': paper, '/art': art } })
const { ui, inv } = g
const set = (s, k, v) => inv('config:set', s, k, v)
const pages = []
// no hovered link anywhere: each tab has its own pointer
const calm = async () => { for (const p of pages) { await p.mouse.move(8, 400).catch(() => {}); await p.evaluate(() => { const h = document.documentElement.__gusStatus; if (h) h.style.display = 'none' }).catch(() => {}) } await ui.mouse.move(700, 500); await ui.evaluate(() => document.activeElement?.blur()) }
const shot = async (name, win, settle) => { await calm(); await g.snap(name, win, settle) }
const esc = async () => { await g.press('Escape'); await wait(400) }
const activate = async (i) => {
  const id = await ui.evaluate((i) => Number(document.querySelectorAll('.tab:not([data-closing])')[i]?.dataset.id), i)
  await inv('tab:activate', id)
  await wait(900)
}
async function group(name, fn) {
  if (!want(name)) return
  try { await fn() } catch (e) { console.log('FAILED', name, e.message.split('\n')[0]) }
}
const noBars = (p) => p.addStyleTag({ content: '::-webkit-scrollbar{display:none!important}' }).catch(() => {})

// "you are visiting from Germany" banners do not belong in an English film
const noLocaleBanner = (p) => p.evaluate(() => {
  document.querySelector('#ac-localeswitcher')?.remove()
  const hit = /W.hle ein anderes Land|Sie befinden sich auf der Seite/
  for (const el of [...document.querySelectorAll('body *')].reverse()) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && hit.test(n.textContent))) continue
    let box = el
    while (box.parentElement && box.parentElement !== document.body && box.parentElement.getBoundingClientRect().height < 220) box = box.parentElement
    box.remove()
  }
})

try {
  await inv('space:rename', 's1', 'Everyday')
  for (const [i, url] of SITES.entries()) {
    const p = await g.open(url, { newTab: i > 0 })
    await noBars(p)
    await p.getByRole('button', { name: /alle ablehnen|reject all|^deny|^decline/i }).first().click({ timeout: 1500 }).catch(() => {})
    // Apple's own close button also gives back the space the banner reserved
    await p.locator('#ac-localeswitcher button').last().click({ timeout: 1500 }).catch(() => {})
    await wait(600)
    await noLocaleBanner(p)
    pages.push(p)
  }

  await group('sites', async () => {
    for (const [i, name] of ['apple', 'stripe', 'linear', 'raycast', 'vercel'].entries()) {
      await activate(i)
      await noBars(pages[i])
      await shot(name, undefined, 1500)
    }
  })

  await group('cmd', async () => {
    await activate(0)
    for (const [name, text] of [['cmd-calc', '=24*38'], ['cmd-tabs', '?'], ['cmd-cmds', '>']]) {
      await g.press('Ctrl+L')
      await until(async () => (await g.screen()) === 'command', 'command bar')
      await ui.fill('#cmd-input', text)
      await g.snap(name, undefined, 900)
      await esc()
    }
  })

  await group('accent', async () => {
    await activate(2)
    await set('appearance', 'sidebar_tint', 'bold')
    for (const a of ['orange', 'blue', 'green', 'violet', 'rose']) {
      await set('appearance', 'accent', a)
      await shot('acc-' + a, undefined, 900)
    }
    await set('appearance', 'sidebar_tint', 'off')
    await set('appearance', 'accent', 'orange')
  })

  await group('layout', async () => {
    await activate(1)
    for (const l of ['right', 'top', 'compact', 'left']) {
      await set('appearance', 'layout', l)
      await shot('lay-' + l, undefined, 1400)
    }
    await set('appearance', 'theme', 'light')
    await activate(0)
    await shot('light', undefined, 1400)
    await set('appearance', 'theme', 'dark')
  })

  // Light and dark, solid and see-through, on the same page.
  await group('modes', async () => {
    await activate(0)
    for (const theme of ['dark', 'light']) {
      await set('appearance', 'theme', theme)
      for (const style of ['solid', 'aero']) {
        await set('appearance', 'style', style)
        await shot(`mode-${theme}-${style}`, undefined, 1600)
      }
    }
    await set('appearance', 'style', 'solid')
    await set('appearance', 'theme', 'dark')
  })

  await group('split', async () => {
    await activate(2)
    await inv('cmd:run', 'split')
    await shot('split', undefined, 2000)
    await inv('cmd:run', 'split')
    await wait(600)
  })

  await group('siteinfo', async () => {
    const p = await g.open('https://www.theverge.com/', { settle: 9000 })
    await noBars(p)
    await ui.click('#btn-site-info')
    await g.snap('siteinfo', undefined, 1200)
    await ui.click('#si-close')
    await g.press('Ctrl+W')
    await wait(600)
  })

  await group('note', async () => {
    await activate(0)
    const p = pages[0]
    const text = await p.evaluate(() => {
      const el = [...document.querySelectorAll('h1,h2,h3,p')].find((e) => { const r = e.getBoundingClientRect(); return e.textContent.trim().length > 14 && r.height > 30 && r.width > 200 && r.top > 100 && r.bottom < innerHeight })
      if (!el) return ''
      const r = document.createRange()
      r.selectNodeContents(el)
      getSelection().removeAllRanges()
      getSelection().addRange(r)
      return el.textContent.trim()
    })
    if (!text) throw new Error('no passage to mark')
    const at = await p.evaluate(() => { const r = getSelection().getRangeAt(0).getClientRects()[0]; return { x: Math.round(r.x + 30), y: Math.round(r.y + r.height / 2) } })
    await inv('test:highlight', text)
    await wait(2500) // the toast goes, the mark is painted
    void at
    await inv('cmd:run', 'notes') // the notebook beside the page
    await until(() => ui.evaluate(() => !document.getElementById('notes-drawer').hidden), 'note drawer')
    await wait(1200)
    await ui.locator('#notes-drawer textarea, #notes-drawer [contenteditable="true"]').first().click()
    await ui.keyboard.type('Gift idea for the holidays. Order by Friday.', { delay: 5 })
    await g.snap('note-side', undefined, 1200)
    await ui.click('#notes-close').catch(() => {})
    await wait(600)
  })

  await group('notepage', async () => {
    await inv('notes:new')
    await until(() => ui.evaluate(() => document.activeElement?.id === 'sheet-area'), 'sheet')
    const k = ui.keyboard
    const line = async (t) => { await k.type(t, { delay: 2 }); await k.press('Enter') }
    await line('# Trip to Japan')
    await line('Ten days in April, for the cherry blossoms.')
    await line('## Route')
    await line('- Tokyo, four nights')
    await line('Kyoto, three nights')
    await line('Osaka, two nights')
    await line('')
    await line('## Before we go')
    await line('[] Book flights')
    await line('Order rail pass')
    await k.type('Check passport')
    await k.press('Control+Enter')
    await shot('note-page', undefined, 1200)
    await g.press('Ctrl+W')
    await wait(600)
  })

  await group('pdf', async () => {
    const p = await g.open(`http://${g.origin}/paper`, { settle: 2000 })
    const v = (await g.views())[0].views.find((v) => v.url.endsWith('/paper'))
    const b64 = await g.main.eval(`process.mainModule.require('electron').webContents.fromId(${v.id}).printToPDF({ printBackground: true, preferCSSPageSize: true }).then(b => b.toString('base64'))`)
    const file = join(shotsDir, 'magazine.pdf')
    writeFileSync(file, Buffer.from(b64, 'base64'))
    await inv('nav:go', pathToFileURL(file).href, false)
    const pdf = await until(() => g.page('magazine.pdf'), 'pdf tab', 15000)
    await pdf.waitForSelector('#gus-pdf canvas', { timeout: 15000 })
    await noBars(pdf)
    await shot('pdf', undefined, 2500)
    await g.press('Ctrl+W')
    await wait(600)
    void p
  })

  await group('image', async () => {
    await g.open(`http://${g.origin}/art`, { settle: 1500 })
    const data = await g.page('/art').evaluate(() => window.png)
    const file = join(shotsDir, 'mountains.png')
    writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'))
    await inv('nav:go', pathToFileURL(file).href, false)
    const img = await until(() => g.page('mountains.png'), 'image tab', 15000)
    await img.waitForSelector('#gus-img', { timeout: 15000 })
    await shot('image', undefined, 2500)
    await g.press('Ctrl+W')
    await wait(600)
  })

  await group('start', async () => {
    for (let i = 0; i < 5; i++) { await activate(i); await ui.click('#btn-star').catch(() => {}); await wait(400); await esc() }
    await set('start', 'background', 'dusk')
    await set('start', 'clock', true)
    await inv('test:blank-tab')
    await shot('start', undefined, 2000)
    await g.press('Ctrl+W')
    await wait(600)
  })

  await group('settings', async () => {
    await activate(0)
    await inv('screen:set', 'settings')
    await wait(800)
    const go = (name) => ui.locator('.s-nav button, .s-nav a').filter({ hasText: name }).first().click()
    await go('Aussehen')
    await shot('set-look', undefined, 1200)
    await go('Sync')
    await ui.fill('#sync-url', 'https://sync.mein-server.de')
    await ui.locator('#s-sync').scrollIntoViewIfNeeded()
    await shot('set-sync', undefined, 1200)
    await inv('screen:set', 'browse')
    await wait(800)
  })

  await group('library', async () => {
    await activate(0)
    await inv('screen:set', 'layout')
    await until(() => g.page('/ui/lib.html'), 'library window')
    await wait(2000)
    await shot('layout', undefined, 800)
    await g.snap('lib', '/ui/lib.html', 500)
    await inv('screen:set', 'browse')
    await wait(800)
  })

  // Last: everything after this goes through Tor.
  await group('vpn', async () => {
    await activate(0)
    await set('privacy', 'vpn', true)
    await until(() => ui.evaluate(() => document.getElementById('btn-vpn')?.dataset.state === 'on'), 'tor connected', 120000)
    await shot('vpn', undefined, 9000)
    await set('privacy', 'vpn', false)
  })
} finally {
  await g.stop()
}
