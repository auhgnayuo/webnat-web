import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowserGlobals } from './helpers/install-dom';
import { WebnatImpl } from '../src/webnat/webnat-impl';
import { Message, Invoke, Raw, Reply, Notify } from '../src/webnat/message';
import { WebnatErrorCode } from '../src/webnat/error';
import type { Param } from '../src/webnat/json-value';

type BridgeWindow = Window & {
  __native_webnat__?: { postMessage(text: string): void };
  webkit?: { messageHandlers: { __native_webnat__: { postMessage(value: unknown): void } } };
};
type Internals = {
  isMainframe(): boolean;
  onEvent(event: { data: unknown; source: Window | null }): void;
  sendMessage(message: Message): void;
};
const internals = (impl: WebnatImpl) => impl as unknown as Internals;
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0));
const serializationError = (error: { code?: number }) => error.code === WebnatErrorCode.SERIALIZATION_FAILED;

function jsonBridge() {
  const win = window as BridgeWindow;
  const wire: Record<string, Param>[] = [];
  const sent: Message[] = [];
  win.__native_webnat__ = { postMessage(text) {
    const dictionary = JSON.parse(text);
    const message = Message.from(dictionary);
    assert.ok(message); wire.push(dictionary); sent.push(message);
  } };
  return { win, wire, sent };
}

describe('JSON contracts across Web transports', () => {
  it('rejects invalid values before the JSON bridge can rewrite them', async () => {
    const restore = installBrowserGlobals();
    try {
      const {sent} = jsonBridge(); const impl = new WebnatImpl(); const before = sent.length;
      for (const value of [NaN, Infinity, new Date(), new Map(), new Set(), 10n]) {
        assert.throws(() => impl.raw(value as never), serializationError);
        assert.throws(() => impl.broadcast('e', value as never), serializationError);
        await assert.rejects(impl.method({method: 'm', param: value as never}, {timeout: 100}), serializationError);
      }
      assert.equal(sent.length, before);
      window.dispatchEvent(new Event('pagehide'));
    } finally { restore(); }
  });

  it('uses the same canonical dictionaries and validation on the iOS object bridge', async () => {
    const restore = installBrowserGlobals();
    try {
      const values: unknown[] = []; const win = window as BridgeWindow;
      win.webkit = {messageHandlers: {__native_webnat__: {postMessage(value) {values.push(value)}}}};
      const impl = new WebnatImpl();
      const payload = {null: null, list: [1, null, 3]}; impl.raw(payload);
      const last = values[values.length - 1] as Record<string, unknown>;
      assert.equal(last instanceof Message, false);
      assert.deepEqual(last.raw, {param: payload});
      assert.deepEqual(Object.keys(last).sort(), ['from', 'magic', 'raw', 'to']);
      impl.raw(null); assert.deepEqual((values[values.length - 1] as Record<string, unknown>).raw, {param: null});
      const before = values.length;
      for (const value of [NaN, new Date(), new Map(), {x: new Date()}, 10n]) {
        await assert.rejects(impl.method({method: 'm', param: value as never}, {timeout: 100}), serializationError);
      }
      assert.equal(values.length, before);
      window.dispatchEvent(new Event('pagehide'));
    } finally { restore(); }
  });

  it('rejects non-JSON incoming objects before any business callback or relay', () => {
    const restore = installBrowserGlobals();
    try {
      const {sent} = jsonBridge(); const impl = new WebnatImpl(); const values: (Param | undefined)[] = [];
      impl.onRaw(value => values.push(value));
      for (const value of [new Map(), new Date(), NaN]) {
        impl.receive({magic: Message.MAGIC, from: Message.NATIVE_UUID, to: impl.id, raw: {param: value}});
        internals(impl).onEvent({data: {magic: Message.MAGIC, from: 'frame', to: Message.NATIVE_UUID, raw: {param: value}}, source: window});
      }
      assert.deepEqual(values, []); assert.equal(sent.length, 1);
      impl.receive({magic: Message.MAGIC, from: Message.NATIVE_UUID, to: impl.id, raw: {}});
      impl.receive({magic: Message.MAGIC, from: Message.NATIVE_UUID, to: impl.id, raw: {param: null}});
      assert.deepEqual(values, [undefined, null]);
      window.dispatchEvent(new Event('pagehide'));
    } finally { restore(); }
  });

  it('returns null for no-result handlers and error replies for invalid results on both native bridges', async () => {
    for (const ios of [false, true]) {
      const restore = installBrowserGlobals();
      try {
        const sent: Message[] = []; const win = window as BridgeWindow;
        const record = (value: unknown) => {const parsed = Message.from(value); assert.ok(parsed); sent.push(parsed)};
        if (ios) win.webkit = {messageHandlers: {__native_webnat__: {postMessage: record}}};
        else win.__native_webnat__ = {postMessage: text => record(JSON.parse(text))};
        const impl = new WebnatImpl();
        impl.onMethod('void', async () => {});
        impl.onMethod('bad', async () => new Date() as never);
        impl.receive(new Message(Message.NATIVE_UUID, impl.id, undefined, undefined, undefined, undefined, new Invoke('void-id', 'void')));
        impl.receive(new Message(Message.NATIVE_UUID, impl.id, undefined, undefined, undefined, undefined, new Invoke('bad-id', 'bad')));
        await flush();
        assert.equal(sent.find(m => m.reply?.id === 'void-id')?.reply?.result, undefined);
        const error = sent.find(m => m.reply?.id === 'bad-id')?.reply?.error as {code: number};
        assert.equal(error.code, WebnatErrorCode.SERIALIZATION_FAILED);
        window.dispatchEvent(new Event('pagehide'));
      } finally { restore(); }
    }
  });

  it('keeps explicit null reply errors successful and forwards native JSON notifications', async () => {
    const restore = installBrowserGlobals();
    try {
      const {sent} = jsonBridge(); const impl = new WebnatImpl(); const notes: (Param | undefined)[] = [];
      const promise = impl.method({method: 'm'}, {onNotification: value => notes.push(value), timeout: 100});
      const id = sent[sent.length - 1]!.invoke!.id;
      const payload = {null: null, list: [1, null, 3]};
      impl.receive(new Message(Message.NATIVE_UUID, impl.id, undefined, undefined, undefined, undefined, undefined, undefined, new Notify(id, payload)));
      impl.receive(new Message(Message.NATIVE_UUID, impl.id, undefined, undefined, undefined, undefined, undefined, new Reply(id, payload, null)));
      assert.deepEqual(await promise, payload); assert.deepEqual(notes, [payload]);
      window.dispatchEvent(new Event('pagehide'));
    } finally { restore(); }
  });

  it('validates iframe sends at the source and round-trips JSON data through parent and child', async () => {
    const restore = installBrowserGlobals();
    try {
      const {win, sent} = jsonBridge(); const parent = new WebnatImpl(); const child = new WebnatImpl();
      internals(child).isMainframe = () => false;
      const posted: unknown[] = [];
      win.postMessage = ((input: unknown) => {
        const dictionary = structuredClone(input); posted.push(dictionary);
        queueMicrotask(() => {
          const parsed = Message.from(dictionary); assert.ok(parsed);
          internals(parsed.to === Message.NATIVE_UUID ? parent : child).onEvent({data: dictionary, source: win});
        });
      }) as Window['postMessage'];
      internals(child).sendMessage(Message.open(child.id, {isMainframe: false})); await flush();
      const before = posted.length;
      for (const value of [10n, NaN, new Map(), new Date(), {x: new Date()}]) {
        await assert.rejects(child.method({method: 'm', param: value as never}, {timeout: 100}), serializationError);
      }
      assert.equal(posted.length, before, 'invalid data never reaches the parent');
      const notes: (Param | undefined)[] = [];
      const payload = {null: null, list: [1, null, 3]};
      const promise = child.method({method: 'm', param: payload}, {timeout: 100, onNotification: value => notes.push(value)});
      await flush(); const invoke = sent[sent.length - 1]!.invoke!;
      assert.deepEqual(invoke.param, payload);
      parent.receive(new Message(Message.NATIVE_UUID, child.id, undefined, undefined, undefined, undefined, undefined, undefined, new Notify(invoke.id, payload)));
      parent.receive(new Message(Message.NATIVE_UUID, child.id, undefined, undefined, undefined, undefined, undefined, new Reply(invoke.id, payload, null)));
      assert.deepEqual(await promise, payload); assert.deepEqual(notes, [payload]);
      assert.equal(posted.some(message => message instanceof Message), false);
      window.dispatchEvent(new Event('pagehide')); await flush();
    } finally { restore(); }
  });
});
