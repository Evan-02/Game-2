const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const test=require("node:test");
const assert=require("node:assert/strict");
const root=path.resolve(__dirname,"..");

class Group{constructor(){this.children=[];this.position={set(){},fromArray(){}};this.scale={fromArray(){}};this.quaternion={fromArray(){}};this.matrix={fromArray(){}};}add(item){this.children.push(item);}}
class Geometry{constructor(){this.attributes={};}setAttribute(name,value){this.attributes[name]=value;}getAttribute(name){return this.attributes[name];}setIndex(value){this.index=value;}computeVertexNormals(){this.normalsGenerated=true;}}
class Mesh{constructor(geometry,material){this.geometry=geometry;this.material=material;this.children=[];this.position={set(){}};this.scale={set(){}};}add(item){this.children.push(item);}}
class Color{setRGB(r,g,b){this.rgb=[r,g,b];return this;}}
class Material{constructor(options){this.options=options;}}
const THREE={Group,BufferGeometry:Geometry,BufferAttribute:class{constructor(array,itemSize,normalized){this.array=array;this.itemSize=itemSize;this.normalized=normalized;}},Mesh,Color,MeshStandardMaterial:Material,DoubleSide:2,FrontSide:0};
const window={};vm.runInNewContext(fs.readFileSync(path.join(root,"src/glb-loader.js"),"utf8"),{window,TextDecoder,Uint8Array,Uint16Array,Uint32Array,Float32Array,DataView,JSON,Error,Boolean,Object});

test("project Blender GLBs load into real Three.js mesh groups",()=>{
  for(const file of ["adventure_island.glb","shopping_village.glb","finance_forest.glb","treasure_open.glb"]){
    const buffer=fs.readFileSync(path.join(root,"assets/models",file));
    const {json,binary}=window.MoneyQuestGLB.readChunks(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
    const scene=window.MoneyQuestGLB.buildScene(json,binary,THREE);
    let meshes=0;scene.children.forEach(node=>meshes+=node.children.length);
    assert.ok(meshes>50,`${file} should contain its detailed low-poly set`);
    assert.ok(scene.children.some(node=>node.name),`${file} should preserve named Blender objects`);
  }
});

test("GLB loader can omit duplicated prototype NPCs while preserving shop assets",()=>{
  const buffer=fs.readFileSync(path.join(root,"assets/models/shopping_village.glb"));
  const {json,binary}=window.MoneyQuestGLB.readChunks(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
  const scene=window.MoneyQuestGLB.buildScene(json,binary,THREE,{excludeNames:["ShopMentor"]});
  assert.ok(scene.children.some(node=>node.name==="Shop_Building"));
  assert.ok(!scene.children.some(node=>node.name.startsWith("ShopMentor")));
});

test("treasure GLBs can load only the chest set for the explorable world",()=>{
  for(const file of ["adventure_island.glb","treasure_open.glb"]){
    const buffer=fs.readFileSync(path.join(root,"assets/models",file));
    const {json,binary}=window.MoneyQuestGLB.readChunks(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
    const scene=window.MoneyQuestGLB.buildScene(json,binary,THREE,{includeNames:["FinalTreasure_"]});
    assert.ok(scene.children.length>=6,`${file} should provide the complete chest set`);
    assert.ok(scene.children.every(node=>node.name.startsWith("FinalTreasure_")),`${file} should omit the miniature island backdrop`);
  }
});

test("Blender character pack preserves parent groups and detailed child meshes",()=>{
  const buffer=fs.readFileSync(path.join(root,"assets/models/money_quest_characters.glb"));
  const {json,binary}=window.MoneyQuestGLB.readChunks(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
  const scene=window.MoneyQuestGLB.buildScene(json,binary,THREE);
  const names=["MQ_MoneyMonster_Player","MQ_NPC_Shopkeeper_Raccoon","MQ_NPC_Banker_Owl","MQ_NPC_ForestGuardian_Sloth","MQ_NPC_Architect_Beaver","MQ_NPC_Treasurekeeper_CrystalDragon","MQ_NPC_MarketFairy"];
  for(const name of names){
    const actor=scene.children.find(node=>node.name===name);
    assert.ok(actor,`${name} root should be available for runtime placement`);
    assert.ok(actor.children.length>=12,`${name} should retain its individual face, outfit and prop meshes`);
  }
  const parts=new Set((json.nodes||[]).map(node=>node.name));
  for(const name of ["MoneyMonster_CoinEmblem","Raccoon_Whisker","Owl_CrestFeather","Owl_GlassesBridge","Sloth_ShoulderLeaf","Beaver_SafetyGoggle","Beaver_TapeMeasure","Dragon_OpalScale","Dragon_TailScale"]){
    assert.ok(parts.has(name),`${name} should remain an independently named, inspectable Blender detail`);
  }
  for(const name of ["MoneyMonster_HeadFuzz","MoneyMonster_BodyFuzz","Raccoon_HeadFur","Owl_BodyFeatherScales","Sloth_BodyFur","Beaver_BodyFur","Dragon_OpalScales"])
    assert.ok(!parts.has(name),`${name} should be absent so character surfaces stay smooth`);
});
