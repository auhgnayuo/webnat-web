# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.1.0] - 2026-12-10

- Lower the minimum supported Node to >=16.14. The build and test toolchain is downgraded to match (tsup 8 → 7.2.0, tsx 4 → 3.13.0, @types/node 16, jsdom 22); `engines` previously declared `>=18`, but loading `dist` on Node 18 threw a ReferenceError because the module entry read `navigator.userAgent` unguarded (there is no global `navigator` before Node 21), so that declaration did not actually hold.
- Fix the module entry: when `typeof navigator === 'undefined'` (non-browser environments) it now returns undefined instead of crashing.
- Protocol contracts (v1 / v2) and the shipped behavior are unchanged. The native webnat implementations (Electron / Darwin / Android / OHOS) stay at 2.0.1 for this release, which publishes the Web SDK only (the native sides need no rebuild).

## [2.0.1] - 2026-10-22

- Preserve JSON null distinctly from absence. Omit object properties whose value is undefined; normalize undefined / holes in arrays to null; omit top-level undefined fields while preserving explicit null. Resolve no-result RPC handlers to undefined. Introduce shared contract v2; leave released contract v1 unchanged.


## [2.0.0] - 2026-10-21

This is a coordinated **major / breaking release** across Web, Electron, Darwin, Android and OHOS. Upgrade both sides of the bridge together; migration and manual publishing instructions are in `RELEASING.md`. Contract fixtures v1 are frozen for this release.

- Removed automatic publishing workflows; package releases are manual. Test CI and contract / interop checks remain enabled.

### Shared contract / regression gates

- Added versioned golden message, rejection and error fixtures shared by all five implementations, digest verification and a cross-repository drift/interop gate.
- Unified error aliases, code 0, signed 32-bit / whole-string parsing and empty/null message behavior. Web errors now inherit Error.
- PR test workflows now execute tests rather than build-only checks. OHOS SDK execution requires an approved isolated self-hosted runner; device tests remain distinct from local tests.

### Changed (Breaking)

- Public Param data uses only JSON-compatible null, strings, booleans, finite numbers, plain records, and arrays. Nested undefined, holes, class instances, Date / Map / Set / BigInt, functions, cycles, symbol keys, accessors, and hidden fields are rejected rather than rewritten. Missing top-level values normalize to null; null fields are omitted only at the top level.
- Extracted standalone toJsonValue / fromJsonValue helpers. Canonical Message dictionaries recursively validate business payloads, and incoming invalid data rejects the whole message.

### Tests

- Added runtime JSON contract matrices, compile-time positive / negative public API checks, and transport / RPC regressions. Added a real Electron + built Web SDK interop suite covering both main frames and iframes.

### Fixed

- Validate before every send, including iOS object bridges and iframe source posting. Invalid iframe values fail immediately with SERIALIZATION_FAILED instead of timing out after parent-frame serialization fails.
- Receive / relay paths validate and normalize data before invoking business callbacks.

## [1.4.0] - 2026-10-13

### Changed

- **A message that cannot be serialized now fails with `SERIALIZATION_FAILED` (-1012).** A BigInt or a circular structure in `param`, or a value the iOS bridge cannot clone (`DataCloneError`), used to surface as a raw `TypeError` / `DOMException`. Now `method` rejects with a `WebnatError` carrying that code, and a handler whose result cannot be serialized is answered with an error reply carrying the same code (it was -1). Same semantics as the native ports, which now fail a send visibly instead of swallowing it.

## [1.2.0] - 2026-07-02

### Changed

- **Version alignment**: bumped to `1.2.0` to keep a single, unified version across all four platforms (web, darwin, android, ohos). There are **no functional changes on the web side** in this release — the new native-side `method` broadcast (calling all frames when no connection is specified, first meaningful response wins) is fully transparent to the web responder and requires no web changes.

## [1.0.4] - 2026-05-12

### Fixed

- **`MethodWebnat.method`**: If `options.signal` is already `aborted`, reject immediately with `WebnatError.cancelled()` instead of hanging until timeout or reply (the `abort` event does not fire again on an already-aborted signal).
- **`WebnatImpl` (mainframe → iframe)**: When forwarding to an iframe fails (`event.source` is null or `postMessage` throws, e.g. iframe removed without `unload`), mainframe now removes the transmit entry and sends `Message.close(iframeId)` to Native on the iframe’s behalf so connections do not leak.

### Changed

- **Lifecycle teardown**: Prefer `pagehide` over `unload` for cleanup (better behavior with back/forward cache; `unload` is deprecated in modern browsers). After sending close messages for all iframe transmits, `transmits` is cleared to drop stale `WindowProxy` references.

## [1.0.3] and earlier

See [git history](https://github.com/auhgnayuo/webnat-web/commits/main) for changes in prior releases.
