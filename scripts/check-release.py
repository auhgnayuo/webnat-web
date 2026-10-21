#!/usr/bin/env python3
"""Read-only coordinated release metadata check. Does not tag, push or publish."""
import argparse, json, pathlib, re, subprocess
root=pathlib.Path(__file__).resolve().parent.parent.parent
parser=argparse.ArgumentParser();parser.add_argument('--tagged',action='store_true');args=parser.parse_args()
version='2.0.0';tag='v'+version
repos=['webnat-web','webnat-electron','webnat-darwin','webnat-ohos','webnat-android']
for repo in repos:
 path=root/repo;docs=path/'library' if repo=='webnat-ohos' else path
 manifest=json.loads((path/'contracts/v1/manifest.json').read_text());assert manifest['release']==version
 changelog=(docs/('changelog.md' if repo=='webnat-ohos' else 'CHANGELOG.md')).read_text()
 assert '## [Unreleased]' in changelog and '## [2.0.0] - 2026-10-21' in changelog
 for name in ['README.md','README_CN.md','RELEASING.md']:assert version in (docs/name).read_text(), (repo,name)
 if args.tagged:
  head=subprocess.check_output(['git','-C',str(path),'rev-parse','HEAD'],text=True).strip()
  target=subprocess.check_output(['git','-C',str(path),'rev-parse',tag+'^{}'],text=True).strip();assert head==target
 print(repo+': 2.0.0 release metadata verified')
for repo in ['webnat-web','webnat-electron']:
 assert json.loads((root/repo/'package.json').read_text())['version']==version
lock=json.loads((root/'webnat-electron/package-lock.json').read_text());assert lock['version']==lock['packages']['']['version']==version
assert json.loads((root/'webnat-electron/package.json').read_text())['private'] is True
assert "'2.0.0'" in (root/'webnat-electron/src/webnat/version.ts').read_text()
assert "'2.0.0'" in (root/'webnat-ohos/library/src/main/ets/version.ets').read_text()
assert json.loads((root/'webnat-ohos/library/oh-package.json5').read_text())['version']==version
assert '"2.0.0"' in (root/'webnat-darwin/Sources/Webnat/Version.swift').read_text()
pod=(root/'webnat-darwin/Webnat.podspec').read_text();assert "s.version          = '2.0.0'" in pod and ':tag => "v#{s.version}"' in pod
assert '"2.0.0"' in (root/'webnat-android/mylibrary/src/main/java/io/github/auhgnayuo/webnat/Version.kt').read_text()
assert '"webnat", "2.0.0"' in (root/'webnat-android/mylibrary/build.gradle.kts').read_text()
for repo in repos:
 for workflow in (root/repo/'.github/workflows').glob('*.yml'):
  text=workflow.read_text();assert 'npm publish' not in text and 'publishAndReleaseToMavenCentral' not in text
subprocess.run(['python3',str(root/'webnat-web/contracts/verify.py'),'--workspace'],check=True)
