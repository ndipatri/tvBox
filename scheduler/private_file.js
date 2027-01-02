// Files of the box that only its own user can read, each a JSON object:
// the chat's setup, what it spent, and its suggestions.
'use strict';
const fs = require('fs');
const { isPlain } = require('./chat-port.js');

// Written whole or not at all.
function writePrivate(file, value) {
  const part = file + '.part';
  fs.rmSync(part, { force: true });
  fs.writeFileSync(part, JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(part, file);
}
// Its value, null when there is no file, or undefined when it can't be read.
function readPrivate(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return e.code === 'ENOENT' ? null : undefined; }
  try { const v = JSON.parse(text); return isPlain(v) ? v : undefined; } catch (e) { return undefined; }
}

module.exports = { readPrivate, writePrivate };
