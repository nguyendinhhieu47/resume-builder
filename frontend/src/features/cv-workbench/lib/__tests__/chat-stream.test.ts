import assert from 'node:assert/strict';
import test from 'node:test';
import { noticeForStatus, readChatEvents } from '../chat-stream.ts';

function streamOf(...chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(chunk));
      controller.close();
    },
  });
}

test('events are read whole, also when a chunk ends inside one or inside a letter', async () => {
  const bytes = new TextEncoder().encode(
    'data: {"type":"delta","delta":"Kỹ sư"}\n\n: ping\n\ndata: not json\n\ndata: {"type":"done"}\n\n',
  );
  const cut = bytes.indexOf(0xe1) + 1; // Inside "ỹ".
  const events = [];
  for await (const event of readChatEvents(streamOf(bytes.slice(0, cut), bytes.slice(cut)))) events.push(event);
  assert.deepEqual(events, [{ type: 'delta', delta: 'Kỹ sư' }, { type: 'done' }]);
});

test('a last event without its empty line is still read', async () => {
  const events = [];
  const bytes = new TextEncoder().encode('data: {"type":"done"}');
  for await (const event of readChatEvents(streamOf(bytes))) events.push(event);
  assert.deepEqual(events, [{ type: 'done' }]);
});

test('whoever stops reading early closes the connection', async () => {
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('data: {"type":"error"}\n\n'));
    },
    cancel() {
      cancelled = true;
    },
  });
  for await (const event of readChatEvents(stream)) {
    if (event.type === 'error') break;
  }
  assert.equal(cancelled, true);
  assert.equal(stream.locked, false);
});

test('a refused request becomes a reason', () => {
  assert.equal(noticeForStatus(401), 'session');
  assert.equal(noticeForStatus(403), 'session');
  assert.equal(noticeForStatus(429), 'busy');
  assert.equal(noticeForStatus(500), 'failed');
});
