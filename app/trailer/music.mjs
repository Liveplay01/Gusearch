// Soundtrack: whole bars of the chosen song, plus synthesised sound design on the same beat grid as the picture.
//   node trailer/music.mjs <song>   -> out/music.wav
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import './timeline.js'

const SR = 48000, BEAT = 60 / 107, BAR = 4 * BEAT, FIRST = .02 // the song's tempo (107 BPM) and first beat, measured once
const TOTAL = globalThis.TIMELINE.reduce((a, b) => a + b, 0), N = Math.round(SR * TOTAL * BEAT)
const L = new Float32Array(N), R = new Float32Array(N)

// ───── the song: [first bar, number of bars] ─────
// quiet intro · first drop · build · last two bars of a drop, then the calm after it for the mark
const CUT = [[4, 20], [28, 4], [22, 5]]
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', process.argv[2], '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 2 ** 29 })
const song = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
const XF = Math.round(.012 * SR), LEAD = Math.round(.008 * SR) // splice just before the beat, so its attack survives
let pos = 0
for (const [bar, bars] of CUT) {
  const from = Math.round((FIRST + bar * BAR) * SR), at = Math.round(pos * SR), len = Math.round(bars * BAR * SR)
  for (let i = -XF; i < len; i++) {
    const o = at + i - LEAD, s = (from + i - LEAD) * 2
    if (o < 0 || o >= N || s < 0 || s >= song.length) continue
    const g = i < 0 ? (i + XF) / XF : i > len - XF ? (len - i) / XF : 1
    L[o] += song[s] * g * .82; R[o] += song[s + 1] * g * .82
  }
  pos += bars * BAR
}

// ───── sound design; every time is in beats ─────
let seed = 3
const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1
function add(beat, dur, fn, pan = 0) {
  const from = Math.round(beat * BEAT * SR), n = Math.round(dur * SR)
  const l = Math.cos((pan + 1) * Math.PI / 4), r = Math.sin((pan + 1) * Math.PI / 4)
  for (let i = 0; i < n; i++) {
    const v = fn(i / SR, i / n), o = from + i
    if (o >= 0 && o < N) { L[o] += v * l; R[o] += v * r }
  }
}
// a band of noise whose centre can move: two one-pole low-passes, their difference
function band(f) {
  let a = 0, b = 0
  return (hz) => { const x = noise(); a += (x - a) * Math.min(1, 6.28 * hz * 1.6 / SR); b += (x - b) * Math.min(1, 6.28 * hz * .55 / SR); return a - b }
}
// mechanical click: a few milliseconds of bright noise and the ring of the metal
function click(beat, gain = .2, hz = 2400, pan = 0) {
  const n = band()
  add(beat, .05, (t) => n(hz * 1.4) * gain * 2.2 * Math.exp(-t * 320) + Math.sin(2 * Math.PI * hz * t) * gain * .35 * Math.exp(-t * 130), pan)
}
// shutter: mirror up, curtain, mirror back
function shutter(beat, gain = .26, pan = 0) {
  click(beat, gain, 2100, pan)
  const n = band()
  add(beat + .02, .09, (t, k) => n(3800) * gain * .7 * Math.sin(Math.PI * k), pan)
  click(beat + .17, gain * .65, 1300, pan)
}
// analog zoom ring: a small motor, its gear teeth, and the hiss of the barrel; `up` = zooming in
function zoom(beat, beats, { gain = .15, up = true } = {}) {
  const n = band()
  let ph = 0, gear = 0
  add(beat, beats * BEAT, (t, k) => {
    const x = up ? k : 1 - k, f = 105 + 190 * x * x * (3 - 2 * x)
    ph += 2 * Math.PI * f / SR
    gear = (gear + (22 + 34 * x) / SR) % 1
    const env = Math.min(1, t / .025) * Math.min(1, (1 - k) * 14)
    const motor = Math.tanh(Math.sin(ph) * 2.2 + .5 * Math.sin(ph * 3.01)) * .45
    const teeth = Math.exp(-gear * 14)
    return (motor * (.55 + .45 * teeth) + n(1500 + 2200 * x) * (.5 + 2.4 * teeth)) * gain * env
  })
  click(beat + beats, gain * .9, 900)
}
// air moving: ends on the beat it is given
function whoosh(beat, beats = 1, gain = .2) {
  const n = band()
  add(beat - beats, beats * BEAT + .16, (t) => {
    const k = t / (beats * BEAT)
    return n(300 + 5200 * Math.min(1, k) ** 2) * gain * 1.8 * (k < 1 ? k ** 3 : Math.exp(-(k - 1) * beats * BEAT * 30))
  })
}
function boom(beat, gain = .34) {
  let ph = 0
  add(beat, 1.3, (t) => { ph += 2 * Math.PI * (34 + 52 * Math.exp(-t * 7)) / SR; return Math.sin(ph) * gain * Math.exp(-t * 3.2) * Math.min(1, t / .004) })
}
const ping = (beat, hz, gain = .09, pan = 0) => add(beat, .7, (t) => (Math.sin(2 * Math.PI * hz * t) + .3 * Math.sin(2 * Math.PI * hz * 2.01 * t)) * gain * Math.exp(-t * 7) * Math.min(1, t / .003), pan)
// film transport: clicks that follow a counting number
const ratchet = (beat, beats, count, gain = .1) => { for (let i = 0; i < count; i++) click(beat + beats * (i / count) ** 1.7, gain, 1700 + (i % 2) * 500) }

const S = globalThis.TIMELINE.reduce((a, len) => [...a, a.at(-1) + len], [0])
for (const cut of S.slice(1, -1)) whoosh(cut, .9, .15)

// mark
ping(.05, 660, .06); zoom(1, 1.4, { gain: .09 }); click(2.8, .12); zoom(5, 1, { gain: .16 })
// the browser arrives
zoom(S[1], 3.4, { up: false }); for (const b of [11, 12, 13]) click(b, .14, 1900); zoom(15, 1, { gain: .2 })
// pages
for (let i = 1; i < 5; i++) shutter(S[2] + i + 1, .2, i % 2 ? .35 : -.35)
// looks
for (let i = 0; i < 4; i++) shutter(S[3] + i * 2, .24)
for (let i = 0; i < 4; i++) click(S[3] + 8 + i * .5, .17, 2000 + i * 250)
// colours and layouts
for (let i = 0; i < 5; i++) shutter(S[4] + i, .19, (i - 2) * .2)
for (let i = 0; i < 4; i++) { click(S[4] + 5 + i, .22, 1100); click(S[4] + 5 + i + .09, .13, 1500) }
// library
zoom(S[5], 2, { gain: .12 }); ratchet(S[5] + 2, 1.5, 8, .07)
// blocker
for (let i = 0; i < 12; i++) click(S[6] + i * .125, .07, 1400 + i * 110, (i % 4 - 1.5) * .4)
whoosh(S[6] + 3, 1.2, .24); boom(S[6] + 3, .38); ping(S[6] + 4, 880, .06)
// Tor: a rising note for every hop
for (const [i, hz] of [523, 659, 784].entries()) ping(S[7] + 1.8 + i, hz, .11, i * .35 - .35)
shutter(S[7] + 5, .14)
// sync
ping(S[8] + 3, 988, .09, .4); ping(S[8] + 3.25, 1318, .07, .4)
// notes: the long analog zoom into the margin note
zoom(S[9] + 1, 2.2, { gain: .2 }); whoosh(S[9] + 4.2, .7, .16)
// PDF and pictures
shutter(S[10], .2, -.4); shutter(S[10] + 2, .2, .4)
// command field: keys, then the split view slides up
for (let i = 0; i < 10; i++) click(S[11] + .25 + i * .2 + (i % 3) * .03, .075, 3000)
whoosh(S[11] + 4.2, .8, .17)
// numbers
boom(S[12], .28); ratchet(S[12], 2, 17, .11); boom(S[12] + 4, .28); ratchet(S[12] + 4, 2, 21, .11)
// the wall, then the mark
boom(S[13], .42); zoom(S[13], 4, { gain: .13, up: false }); shutter(S[13] + 4, .3); ping(S[13] + 4.5, 1046, .06); ping(S[13] + 6, 1568, .045)

const pcm = Buffer.alloc(44 + N * 4)
pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + N * 4, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16)
pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28)
pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(N * 4, 40)
// soft knee above .8, so a hit on top of the song never clips
const soft = (v) => Math.abs(v) < .8 ? v : Math.sign(v) * (.8 + .19 * Math.tanh((Math.abs(v) - .8) / .19))
const fadeFrom = (TOTAL - 7) * BEAT
for (let i = 0; i < N; i++) {
  const t = i / SR, fade = Math.min(1, t / .05) * (t > fadeFrom ? Math.max(0, 1 - (t - fadeFrom) / (N / SR - fadeFrom)) ** 1.5 : 1)
  pcm.writeInt16LE(Math.round(soft(L[i]) * fade * 32000), 44 + i * 4)
  pcm.writeInt16LE(Math.round(soft(R[i]) * fade * 32000), 46 + i * 4)
}
const file = join(dirname(fileURLToPath(import.meta.url)), 'out', 'music.wav')
mkdirSync(dirname(file), { recursive: true })
writeFileSync(file, pcm)
console.log('music', file, (N / SR).toFixed(2) + 's')
