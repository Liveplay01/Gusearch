// The window's place and size: a first start gets 90 % of the work area, a saved place comes back, and a place off every screen is pulled back in.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { launch } from './harness.mjs'

// Win32 does the measuring: the DevTools protocol cannot read the size of an Electron window. The harness would move the window
// to the second monitor; the geometry is checked where it is, so the test turns that off.
process.env.GUS_TEST_DISPLAY = 'off'

const ps = (script) => execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim()
const ps32 = `Add-Type 'using System; using System.Runtime.InteropServices; public struct RC { public int L, T, R, B; } public class WR { [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RC r); [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RC r, int n); }'`

function windowRect(pid) {
  const [l, t, r, b] = ps(`${ps32}; $h = (Get-Process -Id ${pid}).MainWindowHandle; $q = New-Object RC; [WR]::DwmGetWindowAttribute($h, 9, [ref]$q, 16) | Out-Null; "$($q.L),$($q.T),$($q.R),$($q.B)"`).split(',').map(Number)
  return { x: l, y: t, width: r - l, height: b - t }
}

// Work areas of all monitors, in the same units as the window rectangle. The window may sit on any of them.
function workAreas() {
  return ps('Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Screen]::AllScreens | ForEach-Object { "$($_.WorkingArea.X),$($_.WorkingArea.Y),$($_.WorkingArea.Width),$($_.WorkingArea.Height)" }').split(/\r?\n/).map((l) => { const [x, y, width, height] = l.split(",").map(Number); return { x, y, width, height } })
}
const primaryWorkArea = () => workAreas().find((a) => a.x === 0 && a.y === 0) ?? workAreas()[0]

// Units differ by display scaling; a few pixels of frame and rounding are allowed.
const near = (a, b, tol = 12) => Math.abs(a - b) <= tol

async function start(port, session) {
  return launch({ port, files: session === undefined ? {} : { 'session.json': JSON.stringify(session) } })
}

test('first start: the window is 90 % of the work area, inside it', async () => {
  const h = await start(9411)
  try {
    const wa = primaryWorkArea()
    const r = windowRect(h.pid)
    const want = { width: Math.min(1760, Math.max(1280, Math.round(wa.width * 0.9))), height: Math.min(1100, Math.max(800, Math.round(wa.height * 0.9))) }
    assert.ok(near(r.width, want.width, 16) && near(r.height, want.height, 16), `size ${r.width}x${r.height}, expected about ${want.width}x${want.height}`)
    assert.ok(r.x >= wa.x && r.y >= wa.y && r.x + r.width <= wa.x + wa.width + 12 && r.y + r.height <= wa.y + wa.height + 12, `window ${JSON.stringify(r)} leaves work area ${JSON.stringify(wa)}`)
  } finally { await h.close() }
})

test('saved place and size come back', async () => {
  const want = { x: 300, y: 200, width: 1000, height: 700 }
  const h = await start(9412, { tabs: [], bounds: want })
  try {
    const r = windowRect(h.pid)
    assert.ok(near(r.x, want.x) && near(r.y, want.y) && near(r.width, want.width) && near(r.height, want.height), `window ${JSON.stringify(r)}, saved ${JSON.stringify(want)}`)
  } finally { await h.close() }
})

test('saved place off every screen is pulled back into the work area', async () => {
  const h = await start(9413, { tabs: [], bounds: { x: 50000, y: 50000, width: 1000, height: 700 } })
  try {
    const r = windowRect(h.pid)
    const on = workAreas().some((wa) => r.x >= wa.x - 12 && r.y >= wa.y - 12 && r.x + r.width <= wa.x + wa.width + 12 && r.y + r.height <= wa.y + wa.height + 12)
    assert.ok(on, `window ${JSON.stringify(r)} still off every screen ${JSON.stringify(workAreas())}`)
  } finally { await h.close() }
})
