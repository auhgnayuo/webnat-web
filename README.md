# Webnat

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

[中文文档](./README_CN.md)

A lightweight WebView-Native bridge library for the Web. Supports multiple communication modes with iOS, macOS, Android, and HarmonyOS.

## Features

- **Multi-platform Support** - iOS, Android, and HarmonyOS
- **iframe Support** - Automatic message forwarding between main frame and iframes
- **Three Communication Modes** - Bidirectional raw messages, broadcast messages, and method calls (RPC)
- **Timeout & Cancellation** - Built-in timeout control and active cancellation mechanism

## Installation

```bash
# npm
npm install webnat

# yarn
yarn add webnat

# pnpm
pnpm add webnat
```

Or add to your `package.json`:

```json
{
  "dependencies": {
    "webnat": "2.1.0"
  }
}
```

## Related Projects

Webnat requires a Native-side implementation:

| Platform | Repository |
|----------|------------|
| iOS / macOS (Swift) | [webnat-darwin](https://github.com/auhgnayuo/webnat-darwin) |
| Android (Kotlin) | [webnat-android](https://github.com/auhgnayuo/webnat-android) |
| HarmonyOS (ArkTS) | [webnat-ohos](https://github.com/auhgnayuo/webnat-ohos) |

## 2.0.1 Data Contract and Migration (unchanged in 2.1.0)

The 2.0.1 release (behavior unchanged in 2.1.0) distinguishes missing values from explicit JSON null. The previously published 2.0.0 contract v1 remains immutable.

Business parameters, results, and notifications accept only null, strings, booleans, finite numbers,
plain string-keyed records, and arrays, recursively. The public `Param` type supports readonly arrays and accepts undefined only inside containers. Top-level undefined omits the field; explicit null is preserved; nested object undefined keys are omitted and array undefined / holes become null.
Handlers may return no result; the remote method resolves to undefined.

NaN / Infinity, Date, Map, Set, class instances, functions, BigInt, cycles,
symbol keys, accessors, and hidden record fields are rejected. There is no toJSON / toString fallback or implicit conversion to null / empty objects. Use plain records instead of Map,
convert custom objects explicitly, and fill nullable array positions with null.

```typescript
import type { Param } from 'webnat';
const param: Param = { nickname: null, items: [1, null, 3] };
```

Separate toJsonValue / fromJsonValue helpers validate and copy outgoing / incoming values.
JavaScript number precision limits still apply; represent exact large integers as protocol strings.

Every transport—JSON text, the iOS / macOS object bridge, and iframe send / receive / relay—uses the same contract.
Only canonical plain protocol dictionaries enter transports, never Message instances.
Invalid outgoing data throws SERIALIZATION_FAILED(-1012), including immediate failure in the originating iframe;
invalid incoming messages are rejected as a whole. Invalid handler results produce serialization-error replies.

### Tests

`npm test` runs positive / negative TypeScript checks and all unit / transport tests. `npm run build` checks ESM,
CommonJS, and declarations. Run the real Electron + Web SDK interop suite (including iframes) from the Electron
repository using `npm run test:interop`.

## Usage

### 1. Initialization

```typescript
import webnat from 'webnat';
```

### 2. Send and Receive Messages

```typescript
// Send raw message
webnat.raw("param");
webnat.raw({ param: "param" });

// Listen for raw messages
webnat.onRaw((param) => {
  console.log('raw:', param);
});

// Broadcast
webnat.broadcast('name', null);
webnat.broadcast('name', 'param');
webnat.broadcast('name', { param: 'param' });

// Listen for broadcasts
webnat.onBroadcast('name', (param) => {
  console.log('broadcast:', param);
});

// Stream broadcasts (async/await)
for await (const param of webnat.listenBroadcast('name')) {
  console.log('broadcast:', param);
}

// Call Native method
const result = await webnat.method(
  {
    method: 'getUserInfo',
    param: { userId: 123 }
  },
  { timeout: 5000 }
);
console.log('User info:', result);

// Register method for Native to call
webnat.onMethod('getUserInfo', async (param, signal, notify) => {
  notify({ progress: 50 });

  const result = await doSomething();
  return result;
});
```

## License

This project is licensed under the MIT License.

## Shared regression contracts

See `contracts/README.md` for versioned golden fixtures and `contracts/CI.md` for test gates and runner setup.

## Release

Manual release instructions and migration notes: `RELEASING.md`. Upgrade the Web SDK to 2.1.0 (Node >=16.14). The native bridges (Darwin / Android / OHOS) stay at 2.0.1 for this release, and the Electron bridge is 2.1.0 (same Node floor, plus support for hosts with `contextIsolation: false`); the wire behavior is unchanged.
