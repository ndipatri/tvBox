// Starts a program that ends with this one, however this one ends: the
// service's login session (tvbox.service) puts what it starts outside what
// systemd stops with the service. Only Linux has setpriv; elsewhere (the
// tests on a Mac) the program is started as it is.
// https://man7.org/linux/man-pages/man1/setpriv.1.html
'use strict';
const { spawn } = require('child_process');

function startTied(command, args, options) {
  if (process.platform !== 'linux') return spawn(command, args, options);
  return spawn('setpriv', ['--pdeathsig', 'KILL', command, ...args], options);
}

module.exports = { startTied };
