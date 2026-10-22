# Web SDK 2.0.1 release

- Package: `webnat@2.0.1` on npm. Git tag: **v2.0.1**.
- Upgrade the Web SDK and native implementation together. Read the 2.0.1 section in CHANGELOG.md.
- Releases are manual; no workflow publishes npm packages.

## Before registry publication

The release commit and annotated tag must already be on GitHub. Check that the commit is clean,
version is 2.0.1, all CI jobs are green, and cross-repository contracts are identical.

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
npm view webnat@2.0.1 version
```

Use an npm account with publish access and the required 2FA/token configuration. Do not add automatic
provenance flags to a local terminal publish unless your environment supports them. Package versions are
immutable: never attempt to republish 2.0.1 after a successful publish.

Install: `npm install webnat@2.0.1`.
