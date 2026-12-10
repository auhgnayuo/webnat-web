#!/usr/bin/env python3
"""Read-only coordinated release metadata check. Does not tag, push or publish."""
import argparse, json, pathlib, subprocess
root=pathlib.Path(__file__).resolve().parent.parent.parent
parser=argparse.ArgumentParser();parser.add_argument('--tagged',action='store_true');args=parser.parse_args()
# 2.1.0 是 Web-only 发布：contract 版本仍为 2.0.1（contracts/v2 内容未变），
# webnat-web npm 包版本为 2.1.0；原生四端保持 2.0.1。
web_version='2.1.0';native_version='2.0.1';contract_release=native_version
repos=['webnat-web','webnat-electron','webnat-darwin','webnat-ohos','webnat-android']
version={r:(web_version if r=='webnat-web' else native_version) for r in repos}
for repo in repos:
 path=root/repo;docs=path/'library' if repo=='webnat-ohos' else path
 manifest=json.loads((path/'contracts/v2/manifest.json').read_text());assert manifest['release']==contract_release
 changelog=(docs/('changelog.md' if repo=='webnat-ohos' else 'CHANGELOG.md')).read_text()
 assert '## [Unreleased]' in changelog, (repo,'[Unreleased]')
 assert '## [%s]' % version[repo] in changelog, (repo, version[repo])
 # 历史条目需保留（非遗漏核对）：2.1.0 之前最近的协调发布是 2.0.1
 assert '## [2.0.1] - 2026-10-22' in changelog, (repo,'2.0.1 entry')
 for name in ['README.md','README_CN.md','RELEASING.md']:assert version[repo] in (docs/name).read_text(), (repo,name)
 if args.tagged:
  tag='v'+version[repo]
  head=subprocess.check_output(['git','-C',str(path),'rev-parse','HEAD'],text=True).strip()
  target=subprocess.check_output(['git','-C',str(path),'rev-parse',tag+'^{}'],text=True).strip();assert head==target
 print(repo+': package '+version[repo]+' release metadata verified (contracts '+contract_release+')')
for repo in ['webnat-web','webnat-electron']:
 assert json.loads((root/repo/'package.json').read_text())['version']==version[repo]
lock=json.loads((root/'webnat-electron/package-lock.json').read_text());assert lock['version']==lock['packages']['']['version']==native_version
assert json.loads((root/'webnat-electron/package.json').read_text())['private'] is True
assert "'2.0.1'" in (root/'webnat-electron/src/webnat/version.ts').read_text()
assert "'2.0.1'" in (root/'webnat-ohos/library/src/main/ets/version.ets').read_text()
assert json.loads((root/'webnat-ohos/library/oh-package.json5').read_text())['version']==native_version
assert '"2.0.1"' in (root/'webnat-darwin/Sources/Webnat/Version.swift').read_text()
pod=(root/'webnat-darwin/Webnat.podspec').read_text();assert "s.version          = '2.0.1'" in pod and ':tag => "v#{s.version}"' in pod
assert '"2.0.1"' in (root/'webnat-android/mylibrary/src/main/java/io/github/auhgnayuo/webnat/Version.kt').read_text()
assert '"webnat", "2.0.1"' in (root/'webnat-android/mylibrary/build.gradle.kts').read_text()
for repo in repos:
 for workflow in (root/repo/'.github/workflows').glob('*.yml'):
  text=workflow.read_text();assert 'npm publish' not in text and 'publishAndReleaseToMavenCentral' not in text
subprocess.run(['python3',str(root/'webnat-web/contracts/verify.py'),'--workspace'],check=True)