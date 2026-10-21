#!/usr/bin/env python3
"""Publish the authoritative contract to adjacent checkouts. Never silently overwrite a different version."""
import hashlib, json, pathlib, shutil, subprocess
root=pathlib.Path(__file__).resolve().parent.parent
source=root/'contracts/v1'; data=(source/'golden.json').read_bytes()
old=json.loads((source/'manifest.json').read_text())
digest=hashlib.sha256(data).hexdigest()
if old.get('release') and old['sha256']!=digest:
    raise SystemExit('Released contract v1 is immutable; introduce a new contract version')
manifest={'version':1,'source':'webnat-web/contracts/v1/golden.json','sha256':digest}
if old.get('release'): manifest['release']=old['release']
(source/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
for name in ['webnat-electron','webnat-darwin','webnat-ohos','webnat-android']:
    repo=root.parent/name
    if not (repo/'.git').exists(): raise SystemExit('Missing checkout: '+str(repo))
    target=repo/'contracts/v1'; target.mkdir(parents=True,exist_ok=True)
    for name in ['golden.json','manifest.json']: shutil.copy2(source/name,target/name)
    shutil.copy2(root/'contracts/verify.py',repo/'contracts/verify.py')
generated=root.parent/'webnat-ohos/library/src/test/contract-fixtures.ets'
generated.write_text('// Generated from contracts/v1/golden.json; do not edit.\nexport const contractJson: string = '+json.dumps(data.decode(),ensure_ascii=False)+';\n')
subprocess.run(['python3',str(root/'contracts/verify.py'),'--workspace'],check=True)
