// utils/sign-events.js
// 署名ページへのSSEイベント配信

const EventEmitter = require('events');
const emitter = new EventEmitter();

const clients = new Set();

function sseHandler(req, res) {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.flushHeaders();
  res.write('data: connected\n\n');
  clients.add(res);
  req.on('close', () => clients.delete(res));
}

function notify() {
  for (const res of clients) {
    res.write('data: update\n\n');
  }
}

emitter.on('sign-refresh', notify);

module.exports = { sseHandler, emitter };
