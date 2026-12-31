// A real website and pages server in a temporary folder, for the tests of
// things that use the box over HTTP (agents.test.js, espresso.test.js,
// mcp.test.js, page-copy.test.js, pages.test.js, small_picture.test.js). Not a test itself.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const config = require('../config.js');
const { startWebsite } = require('../website.js');

// Runs `use(box)`, then stops the servers and clears the folder. `extra` can
// replace any of the website's options (snapshot, now, log, readTail,
// startSync, geocode, powerReading, writeText...), and gives `files` to start
// with ({ path in the video folder: text }). `box`:
// { home, root (the video folder), site (the website's address), again(options), pagesAt (http://127.0.0.1:<port>/), page(name, files) -> { address },
//   file(path) -> its bytes or null, files(page) -> its paths, put(page, path, body) }
async function withBox(use, extra = {}) {
  const { files: starting = {}, ...replaced } = extra;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-hosted-'));
  const root = path.join(home, 'video-scheduler');
  const pagesRoot = path.join(root, 'pages');
  fs.mkdirSync(path.join(root, 'photos'), { recursive: true });
  for (const [file, text] of Object.entries(starting)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  const local = JSON.parse(JSON.stringify(config));
  local.box.pagesPort = 0; // any free port
  local.pages.keepFreeBytes = 0; // however full this computer is
  const options = Object.assign({
    config: local, videoRoot: root, now: () => new Date(2026, 11, 21, 18, 0), log: () => {},
    readText: (p) => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } },
    writeText: (p, t) => fs.writeFileSync(p, t), removeFile: (p) => fs.rmSync(p, { force: true }),
    listFolder: (p) => { try { return fs.readdirSync(p); } catch (e) { return null; } },
    readTail: () => null, readAddress: () => '10.0.0.25', hostname: 'tvbox', pagesRoot,
  }, replaced);
  let server = startWebsite(options, 0);
  const ready = (s) => new Promise((r) => (s.listening ? r() : s.once('listening', r)));
  try {
    await ready(server);
    await ready(server.pagesServer);
    const site = 'http://127.0.0.1:' + server.address().port;
    const pagesAt = 'http://127.0.0.1:' + server.pagesServer.address().port + '/';
    const box = {
      home,
      root,
      site,
      // The website stops and starts, as setup does, with `more` changed. Its address is a new one.
      again: async (more) => {
        server.closeAllConnections();
        for (const s of [server, server.pagesServer]) await new Promise((r) => { s.close(r); if (s.closeAllConnections) s.closeAllConnections(); });
        server = startWebsite(Object.assign(options, more), 0);
        await ready(server);
        await ready(server.pagesServer);
        box.site = 'http://127.0.0.1:' + server.address().port;
      },
      pagesAt,
      put: async (page, file, body) => {
        const r = await fetch(pagesAt + page + '/' + file, { method: 'PUT', body });
        if (!r.ok) throw new Error('the test could not save ' + file + ': ' + r.status);
      },
      page: async (name, files = {}) => {
        await fetch(site + '/api/pages', { method: 'POST', body: JSON.stringify({ name }) });
        for (const [file, body] of Object.entries(files)) await box.put(name, file, body);
        return { address: pagesAt + name + '/' };
      },
      file: (p) => { try { return fs.readFileSync(path.join(pagesRoot, p)); } catch (e) { return null; } },
      files: async (page) => (await (await fetch(pagesAt + page + '/.files')).json()).map((f) => f.path),
    };
    await use(box);
  } finally {
    server.close();
    server.pagesServer.close();
    fs.rmSync(home, { recursive: true, force: true });
  }
}

module.exports = { withBox };
