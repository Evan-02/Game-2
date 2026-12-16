const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");

const source = fs.readFileSync(path.join(__dirname, "../src/world3d.js"), "utf8");

function createWorld() {
  const listeners = {};
  const canvasListeners = {};
  const queuedFrames = [];
  const drawn = { triangles: 0 };
  const gradient = { addColorStop() {} };
  const ctx = {
    setTransform() {}, createLinearGradient: () => gradient, fillRect() {}, beginPath() {},
    moveTo() {}, lineTo() {}, closePath() {}, fill() { drawn.triangles++; }, stroke() {}, arc() {},
    save() {}, restore() {}, translate() {}, ellipse() {}, clearRect() {}, fillText() {}, setLineDash() {}
  };
  const canvas = {
    width: 0, height: 0, getContext: () => ctx,
    getBoundingClientRect: () => ({ width: 800, height: 450, left: 0, top: 0 }),
    addEventListener: (name, fn) => { canvasListeners[name] = fn; },
    removeEventListener: (name) => { delete canvasListeners[name]; }
  };
  const controls=(entries)=>entries.map(dataset=>({dataset,listeners:{},addEventListener(name,fn){this.listeners[name]=fn;},click(){this.listeners.click({currentTarget:this});}}));
  const moveButtons=controls(["up","down","left","right"].map(move=>({move})));
  const cameraButtons=controls(["left","right"].map(camera=>({camera})));
  const zoomButtons=controls([{mapZoom:"out"},{mapZoom:"in"}]);
  const mapLabel={textContent:""},miniMap={width:220,height:150,getContext:()=>ctx};
  const root = { querySelector: (selector) => selector === "#world-canvas" ? canvas : selector==="#world-minimap"?miniMap:selector==="#map-zoom-label"?mapLabel:null, querySelectorAll: (selector) => selector==="[data-move]"?moveButtons:selector==="[data-camera]"?cameraButtons:selector==="[data-map-zoom]"?zoomButtons:[] };
  const state = { keys: { shop: false, forest: false }, buildings: {}, exploration: { collectedCoins: [], visitedAreas: [] } };
  const events = { near: null, interactions: [], coins: [], visits: [], positions: [] };
  const window = {
    devicePixelRatio: 1,
    addEventListener: (name, fn) => { listeners[name] = fn; },
    removeEventListener: (name) => { delete listeners[name]; }
  };
  const sandbox = {
    window, document: {}, console,
    requestAnimationFrame: (fn) => { queuedFrames.push(fn); return queuedFrames.length; },
    cancelAnimationFrame() {}
  };
  vm.runInNewContext(source, sandbox);
  const api = window.MoneyQuestWorld;
  api.start(root, {
    getState: () => state,
    onNear: (value) => { events.near = value; },
    onInteract: (id) => events.interactions.push(id),
    onCoin: (id, amount) => { events.coins.push({ id, amount }); state.exploration.collectedCoins.push(id); },
    onVisit: (area) => events.visits.push(area),
    onPosition: (position) => events.positions.push(position)
  });
  function frame(time) { const next = queuedFrames.shift(); assert.ok(next, "scheduled animation frame"); next(time); }
  return { api, state, events, listeners, canvasListeners, drawn, frame, moveButtons, cameraButtons, zoomButtons, mapLabel };
}

test("3D island scene renders and nearby NPC can be interacted with", () => {
  const world = createWorld();
  world.frame(16);
  assert.ok(world.events.visits.length > 0);
  world.api.setTarget(-7, 1);
  assert.equal(world.events.near.id, "shopkeeper");
  world.api.interact();
  assert.deepEqual(world.events.interactions, ["shopkeeper"]);
  world.api.stop();
});

test("town construction and upgrades add visible geometry to the island", () => {
  const world = createWorld();
  world.frame(16);
  const emptyTown = world.drawn.triangles;
  world.state.buildings = { house:{level:1}, shop:{level:2}, bank:{level:1}, park:{level:2}, vault:{level:1} };
  world.api.rotateCamera(.01);
  assert.ok(world.drawn.triangles > emptyTown, "constructed town buildings and park trees must render in the 3D scene");
  world.api.stop();
});

test("keyboard movement reaches and collects a unique coin", () => {
  const world = createWorld();
  world.frame(16);
  world.listeners.keydown({ key: "w", preventDefault() {} });
  for (let i = 0; i < 21; i++) world.frame(16 + (i + 1) * 50);
  world.listeners.keyup({ key: "w" });
  world.listeners.keydown({ key: "d", preventDefault() {} });
  for (let i = 0; i < 16; i++) world.frame(1066 + (i + 1) * 50);
  world.listeners.keyup({ key: "d" });
  assert.ok(world.events.coins.some((coin) => coin.id === "island-c2" && coin.amount === 10));
  assert.ok(world.events.positions.length > 0);
  world.api.stop();
});

test("camera controls rotate the view and movement follows the rotated camera",()=>{
  const world=createWorld();world.frame(16);
  const start=world.api.getPosition();
  for(let i=0;i<6;i++)world.cameraButtons[1].click();
  assert.ok(world.api.getCameraAngle()>0);
  world.listeners.keydown({key:"w",preventDefault(){}});
  for(let i=0;i<12;i++)world.frame(66+i*50);
  world.listeners.keyup({key:"w"});
  const moved=world.api.getPosition();
  assert.ok(moved.x<start.x-.3,"forward movement turns with the camera instead of staying on the world z-axis");
  assert.ok(Math.abs(moved.z-start.z)<.5,"a quarter turn points mostly along the x-axis");
  const before=world.api.getCameraAngle();
  world.listeners.keydown({key:"q",preventDefault(){}});
  assert.ok(world.api.getCameraAngle()<before);
  world.api.stop();
});

test("mobile movement buttons preserve position when a collision blocks movement",()=>{
  const world=createWorld();world.api.setTarget(-7,2.9);
  const before=world.api.getPosition();
  world.moveButtons[0].click();
  const after=world.api.getPosition();
  assert.ok(Math.hypot(after.x-before.x,after.z-before.z)<.01,"blocked movement must not teleport the player to spawn");
  world.api.stop();
});

test("minimap zoom cycles through three bounded views",()=>{
  const world=createWorld();world.frame(16);
  assert.equal(world.mapLabel.textContent,"全島");assert.equal(world.zoomButtons[0].disabled,true);assert.equal(world.zoomButtons[1].disabled,false);
  world.zoomButtons[1].click();assert.equal(world.mapLabel.textContent,"村莊");
  world.zoomButtons[1].click();assert.equal(world.mapLabel.textContent,"周圍");assert.equal(world.zoomButtons[1].disabled,true);
  world.zoomButtons[1].click();assert.equal(world.mapLabel.textContent,"周圍");
  world.zoomButtons[0].click();assert.equal(world.mapLabel.textContent,"村莊");world.api.stop();
});
