// Builds the blocker into vendor/brave: Brave's adblock-rust (MPL-2.0) and the engine parsed from the lists.
// Needs Rust with the C++ build tools and takes several minutes. Run `npm run lists` first, then `npm run brave`, then build.
import { execFileSync, execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { buildBrave } from '../src/core/brave.ts'
import { BRAVE_LISTS, looksLikeList } from '../src/core/lists.ts'

const VERSION = '0.13.7'
const out = 'vendor/brave', tmp = 'vendor/brave-tmp'
if (!existsSync('lists/resources.json')) throw new Error('run `npm run lists` first')

// The JavaScript binding leaves out `$csp` rules although the engine has them: added before the crate is compiled.
function addCsp(dir) {
  const patch = (file, after, code) => {
    const path = `${dir}/${file}`, text = readFileSync(path, 'utf8')
    if (!text.includes(after)) throw new Error(`${file}: "${after}" is gone, see scripts/fetch-brave.mjs`)
    writeFileSync(path, text.replace(after, () => code))
  }
  patch('js/src/lib.rs', 'fn engine_serialize(', `fn engine_csp(mut cx: FunctionContext) -> JsResult<JsString> {
    let this = cx.argument::<JsBox<Engine>>(0)?;
    let url: String = cx.argument::<JsString>(1)?.value(&mut cx);
    let source_url: String = cx.argument::<JsString>(2)?.value(&mut cx);
    let request_type: String = cx.argument::<JsString>(3)?.value(&mut cx);
    let request = match adblock::request::Request::new(&url, &source_url, &request_type, "") {
        Ok(r) => r,
        Err(e) => cx.throw_error(e.to_string())?,
    };
    let csp = if let Ok(engine) = this.0.lock() {
        engine.get_csp_directives(&request)
    } else {
        cx.throw_error("Failed to acquire lock on engine")?
    };
    Ok(cx.string(csp.unwrap_or_default()))
}

fn engine_serialize(`)
  patch('js/src/lib.rs', 'm.export_function("Engine_serialize"', 'm.export_function("Engine_csp", engine_csp)?;\n    m.export_function("Engine_serialize"')
  patch('js/index.js', "'serialize',", "'csp', 'serialize',")
}

// The module is kept while its version matches: only the lists are fetched again.
const MARK = `${VERSION}+csp`
const versionFile = `${out}/version`
if (!existsSync(`${out}/index.node`) || !existsSync(versionFile) || readFileSync(versionFile, 'utf8') !== MARK) {
  rmSync(tmp, { recursive: true, force: true })
  mkdirSync(tmp, { recursive: true })
  writeFileSync(`${tmp}/package.json`, '{ "private": true }')
  execSync(`npm install adblock-rs@${VERSION} --ignore-scripts`, { cwd: tmp, stdio: 'inherit' })
  addCsp(`${tmp}/node_modules/adblock-rs`)
  execSync('npm rebuild adblock-rs', { cwd: tmp, stdio: 'inherit' }) // compiles the Rust crate
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  for (const f of ['js/index.js', 'js/index.node', 'LICENSE']) cpSync(`${tmp}/node_modules/adblock-rs/${f}`, `${out}/${f.replace('js/', '')}`)
  writeFileSync(versionFile, MARK)
  rmSync(tmp, { recursive: true, force: true })
}

const texts = readdirSync('lists').filter((f) => f.endsWith('.txt')).sort().map((f) => [f, readFileSync(`lists/${f}`, 'utf8')])
for (const [file, url] of Object.entries(BRAVE_LISTS)) {
  execFileSync('curl', ['-fsSL', '--retry', '4', '--retry-all-errors', '-o', `${out}/${file}`, url], { stdio: 'inherit' })
  const text = readFileSync(`${out}/${file}`, 'utf8')
  if (!looksLikeList(text)) throw new Error(`${file}: this is not a filter list`)
  texts.push([file, text])
}

cpSync('lists/ublock-badware.txt', `${out}/badware.txt`) // the app parses it at start, for whole pages
const lib = createRequire(import.meta.url)(resolve(out, 'index.js'))
const bin = buildBrave(lib, texts)
writeFileSync(`${out}/engine.bin`, bin)
console.log('brave engine', Math.round(bin.length / 1024), 'KB ready in', out)
