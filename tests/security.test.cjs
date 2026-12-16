const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=(file)=>fs.readFileSync(path.join(root,file),'utf8');

test('runtime has a restrictive same-origin CSP and no analytics or network exfiltration code',()=>{
  const html=read('index.html');
  assert.match(html,/Content-Security-Policy/);
  assert.match(html,/script-src 'self'/);
  assert.match(html,/style-src 'self'/);
  assert.doesNotMatch(html,/unsafe-inline/);
  assert.match(html,/object-src 'none'/);
  assert.match(html,/referrer" content="no-referrer/);
  const runtime=['src/game.js','src/storage.js','src/npc-system.js','src/town-system.js','src/minigames.js','src/meta-systems.js','src/world3d.js','src/three-world.js','src/character-models.js','src/character-preview.js'].map(read).join('\n');
  assert.doesNotMatch(runtime,/\b(fetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|gtag\s*\(|fbq\s*\()/i);
});

test('Pages workflow pins actions, limits token permissions, tests first and publishes only runtime files',()=>{
  const workflow=read('.github/workflows/pages.yml');
  assert.match(workflow,/contents:\s*read/);
  assert.match(workflow,/pages:\s*write/);
  assert.match(workflow,/id-token:\s*write/);
  assert.match(workflow,/persist-credentials:\s*false/);
  assert.match(workflow,/node --test tests\/\*\.test\.cjs/);
  assert.match(workflow,/path: _site/);
  assert.doesNotMatch(workflow,/cp -R assets\/models|cp -R assets\/blender|cp -R tests/);
  assert.match(workflow,/assets\/models\/shopping_village\.glb/);
  assert.match(workflow,/assets\/models\/finance_forest\.glb/);
  assert.match(workflow,/assets\/models\/adventure_island\.glb/);
  assert.match(workflow,/assets\/models\/treasure_open\.glb/);
  assert.match(workflow,/assets\/models\/money_quest_characters\.glb/);
  assert.doesNotMatch(workflow,/\.blend1?\b/);
  const uses=[...workflow.matchAll(/uses:\s*[^@\s]+@([0-9a-f]{40})\s+#\s+v\d+/g)];
  assert.equal(uses.length,4);
});

test('rendered PNGs no longer contain EXIF or text metadata chunks',()=>{
  for(const file of ['island_map.png','shopping_village.png','finance_forest.png','treasure_open.png']){
    const data=fs.readFileSync(path.join(root,'assets/renders',file));
    assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    let offset=8;
    while(offset+12<=data.length){
      const size=data.readUInt32BE(offset),type=data.toString('ascii',offset+4,offset+8);
      assert.ok(!['eXIf','tEXt','zTXt','iTXt'].includes(type),`${file} still has ${type}`);
      offset+=size+12;
      if(type==='IEND')break;
    }
    assert.equal(offset,data.length);
  }
});

test('repository ignore rules omit Blender autosaves and common credential artifacts',()=>{
  const ignore=read('.gitignore');
  for(const pattern of ['.env.*','*.pem','*.p12','*.pfx','*.blend1','*.blend2','_site/'])assert.ok(ignore.includes(pattern));
  assert.match(read('assets/blender/build_assets.py'),/strip_png_metadata/);
});
