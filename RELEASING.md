# Web SDK 2.1.0 release

- Npm package: `webnat@2.1.0`. Git tag: **v2.1.0**.
- Web-only release: lowers minimum Node to **>=16.14** and fixes module entry (`navigator.userAgent` no longer read unguarded in non-browser environments; returns undefined instead of crashing).
- Behavior and protocol contracts are unchanged. The Darwin / Android / OHOS webnat implementations remain at **2.0.1**; the Electron implementation is released separately as **2.1.0** (same Node floor, see its own CHANGELOG). Read the 2.1.0 section of CHANGELOG.md.
- Releases are manual; no workflow publishes npm packages.

## Before registry publication

The release commit and annotated tag must already be on GitHub. Check that the commit is clean,
version is 2.1.0, all CI jobs are green, and cross-repository contracts are identical.

```bash
npm ci
npm test
npm run build
npm pack --dry-run
# In the adjacent Electron checkout: npm run test:interop
```

## Publish (maintainer executes this)

```bash
npm login
npm whoami
npm publish --access public
npm view webnat@2.1.0 version
```

Use an npm account with publish access and the required 2FA/token configuration. Do not add automatic
provenance flags to a local terminal publish unless your environment supports them. Package versions are
immutable: never attempt to republish 2.1.0 after a successful publish.

Install: `npm install webnat@2.1.0`.

---

## Historical: Web SDK 2.0.1 release (2026-10-22)

- Package: `webnat@2.0.1` on npm. Git tag: **v2.0.1**.
- Read the 2.0.1 section in CHANGELOG.md. Contract v2 was introduced there and is carried unchanged into 2.1.0.