// The last step of build.sh: takes what the app needs out of build/web, with
// the letters of letters.txt, into scheduler/chat-app/, each compressed, and
// says what is there in files.json. Fails on a file it doesn't know, so that a
// newer Flutter can't add or drop one unseen.
//   node gather.js <Flutter's folder>
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const BUILT = path.join(__dirname, 'build', 'web');
const TO = path.join(__dirname, '..', 'scheduler', 'chat-app');
// What the app asks for before it can draw.
const FIRST = [
  'flutter.js', 'main.dart.js', 'canvaskit/canvaskit.js', 'canvaskit/canvaskit.wasm', 'assets/AssetManifest.bin.json', 'assets/FontManifest.json',
  'assets/fonts/MaterialIcons-Regular.otf', 'assets/fonts/Roboto.ttf',
];
const LATER = ['assets/NOTICES', 'assets/shaders/ink_sparkle.frag', 'assets/shaders/stretch_effect.frag', 'assets/packages/material_ui/shaders/ink_sparkle.frag'];
// Not used: the service worker's, the other kinds of CanvasKit, what is for finding faults, and Flutter's own page.
const LEFT_OUT = [
  /^\.last_build_id$/, /^flutter\.js$/, /^flutter\.js\.map$/, /^flutter_service_worker\.js$/, /^index\.html$/, /^version\.json$/, /^assets\/AssetManifest\.bin$/,
  /\.symbols$/, /^canvaskit\/(chromium|webparagraph)\//, /^canvaskit\/(skwasm|skwasm_heavy|wimp)\.(js|wasm)$/,
];
const TYPES = { js: 'text/javascript', wasm: 'application/wasm', json: 'application/json', otf: 'font/otf', ttf: 'font/ttf', woff2: 'font/woff2', frag: 'application/octet-stream', NOTICES: 'text/plain' };

const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const under = (folder) => fs.readdirSync(folder, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? under(path.join(folder, f.name)) : [path.join(folder, f.name)]));
const all = (pairs) => sha(pairs.map(([name, hash]) => hash + '  ' + name + '\n').join(''));
const byName = ([a], [b]) => (a < b ? -1 : 1);

// flutter.js with this build's settings: all of flutter_bootstrap.js but its last step, which chat-page.js takes.
function starter() {
  const whole = fs.readFileSync(path.join(BUILT, 'flutter_bootstrap.js'), 'utf8');
  const at = whole.lastIndexOf('_flutter.loader.load(');
  if (at < 0 || !whole.includes('_flutter.buildConfig')) throw new Error('flutter_bootstrap.js isn\'t what it was');
  return Buffer.from(whole.slice(0, at).trimEnd() + '\n');
}

function built() {
  const there = under(BUILT).map((p) => path.relative(BUILT, p));
  const known = (name) => name === 'flutter_bootstrap.js' || FIRST.includes(name) || LATER.includes(name) || LEFT_OUT.some((r) => r.test(name));
  const odd = there.filter((name) => !known(name));
  if (odd.length) throw new Error('not known: ' + odd.join(', '));
  return [...FIRST, ...LATER].map((name) => [name, name === 'flutter.js' ? starter() : fs.readFileSync(path.join(BUILT, name))]);
}

// The names the engine can ask for letters by.
function engineNames(flutter) {
  const source = fs.readFileSync(path.join(flutter, 'bin/cache/flutter_web_sdk/lib/_engine/engine/font_fallback_data.dart'), 'utf8');
  const names = [...source.matchAll(/NotoFont\(\s*'[^']*',\s*'([^']*)'/g)].map((m) => m[1]);
  if (names.length < 100) throw new Error('the engine\'s list of letters isn\'t where it was');
  return names;
}

// Those that are kept, from here when they were fetched before.
async function letters(engine) {
  const wanted = fs.readFileSync(path.join(__dirname, 'letters.txt'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
  const gone = wanted.filter(([, name]) => !engine.includes(name)).map(([, name]) => name);
  if (gone.length) throw new Error('the engine no longer asks for: ' + gone.join(', '));
  const got = [];
  for (const [hash, name] of wanted) got.push(['letters/' + name, await letter(hash, name)]);
  return got;
}
async function letter(hash, name) {
  try {
    const here = zlib.gunzipSync(fs.readFileSync(path.join(TO, 'letters', name + '.gz')));
    if (sha(here) === hash) return here;
  } catch (e) { /* not fetched yet */ }
  const r = await fetch('https://fonts.gstatic.com/s/' + name);
  const bytes = Buffer.from(await r.arrayBuffer());
  if (!r.ok || sha(bytes) !== hash) throw new Error(name + ' isn\'t the file it was: ' + r.status + ' ' + sha(bytes));
  return bytes;
}

function sources() {
  const names = ['lib', 'web', 'fonts'].flatMap((d) => under(path.join(__dirname, d))).map((p) => path.relative(__dirname, p))
    .concat('pubspec.yaml', 'pubspec.lock', '.fvmrc', 'build.sh', 'gather.js', 'letters.txt').filter((p) => path.basename(p) !== '.DS_Store').sort();
  return all(names.map((name) => [name, sha(fs.readFileSync(path.join(__dirname, name)))]));
}

async function main() {
  const engine = engineNames(process.argv[2]);
  const kept = [...built(), ...await letters(engine)].sort(byName);
  const files = Object.fromEntries(kept.map(([name, bytes]) => [name, { type: TYPES[name.split(/[./]/).pop()], sha256: sha(bytes) }]));
  const list = {
    version: all(Object.entries(files).map(([name, f]) => [name, f.sha256])).slice(0, 16),
    sources: sources(),
    first: FIRST,
    files,
    // Letters that aren't here: the engine asks again and again for one that is a 404, and once for an empty one.
    empty: engine.map((name) => 'letters/' + name).filter((name) => !files[name]).sort(),
  };
  const fresh = TO + '.new';
  fs.rmSync(fresh, { recursive: true, force: true });
  let size = 0;
  for (const [name, bytes] of kept) {
    const to = path.join(fresh, name + '.gz');
    fs.mkdirSync(path.dirname(to), { recursive: true });
    const packed = zlib.gzipSync(bytes, { level: 9 });
    size += packed.length;
    fs.writeFileSync(to, packed);
  }
  fs.writeFileSync(path.join(fresh, 'files.json'), JSON.stringify(list, null, 1) + '\n');
  fs.rmSync(TO, { recursive: true, force: true });
  fs.renameSync(fresh, TO);
  console.log('scheduler/chat-app: version ' + list.version + ', ' + kept.length + ' files, ' + (size / 1e6).toFixed(1) + ' MB');
}
main().catch((e) => { console.error('FAILED: ' + e.message); process.exit(1); });
