// A stand-in for what draws on the TV, mpv and Chromium. Not a test itself.
//   node tv_stand_in.js draw <seconds>
// Two threads, each with 9 ms of work due 60 times a second. Prints how many
// pictures were due, and how many were missed, as the one before them wasn't
// done. The work is 9 ms of the processor's time, not so many sums, since a
// computer can itself be slower while more of it is busy: that is no program's
// doing, and a test that saw it would fail now and then.
//   node tv_stand_in.js busy
// One thread that wants a processor all the time, until it is stopped.
'use strict';
const fs = require('fs');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const EVERY = 1000 / 60; // ms
const WORK = 9; // ms
const now = () => performance.now();
// The processor's time this thread has had, in ms.
const had = () => Number(fs.readFileSync('/proc/thread-self/schedstat', 'utf8').split(' ')[0]) / 1e6;
function sums(rounds) {
  let sum = 0;
  for (let i = 0; i < rounds; i++) sum += Math.sqrt(i);
  return sum;
}

if (!isMainThread) {
  const from = now();
  const due = Math.round(workerData * 1000 / EVERY);
  let missed = 0;
  const draw = (picture) => {
    const before = had();
    while (had() - before < WORK) sums(2e4);
    // The next one is for the next 1/60 s: those that are over by now were missed.
    const next = Math.max(picture + 1, Math.floor((now() - from) / EVERY));
    missed += Math.min(next, due) - Math.min(picture + 1, due);
    if (next >= due) return parentPort.postMessage({ due, missed });
    return setTimeout(draw, Math.max(0, from + next * EVERY - now()), next);
  };
  draw(0);
} else if (process.argv[2] === 'busy') {
  for (;;) sums(1e6);
} else {
  const all = { due: 0, missed: 0 };
  let left = 2;
  for (let i = 0; i < 2; i++) {
    new Worker(__filename, { workerData: Number(process.argv[3]) }).on('message', (m) => {
      for (const k of Object.keys(all)) all[k] += m[k];
      if (!--left) console.log(JSON.stringify(all));
    });
  }
}
