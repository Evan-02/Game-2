/* Small dependency-free perspective renderer for the Money Quest island. */
(function () {
  "use strict";
  const WORLD = { width: 30, depth: 30 };
  const COLORS = {
    grass: "#78bc65", grass2: "#8dcf72", soil: "#a9794e", water: "#5daec7",
    road: "#ead39a", wood: "#9b6843", roof: "#ef9a77", roof2: "#f3ca57",
    wall: "#f5e7bf", blue: "#75bddd", leaf: "#36835a", leaf2: "#66aa68",
    gold: "#ffca45", gold2: "#ffe28a", ink: "#39544b", pink: "#ec9a9e"
  };
  const npcs = [
    { id: "shopkeeper", name: "商店老闆", role: "購物任務", x: -7, z: 1, color: "#ef9b73", area: "shop" },
    { id: "banker", name: "銀行職員", role: "儲蓄小教室", x: 6, z: -4, color: "#78afcf", area: "forest" },
    { id: "guardian", name: "森林守護者", role: "森林挑戰", x: 1, z: -10, color: "#75b76a", area: "forest" },
    { id: "architect", name: "小鎮建築師", role: "建設小鎮", x: 8, z: 6, color: "#d798c2", area: "town" },
    { id: "treasurekeeper", name: "寶藏守護者", role: "城堡大門", x: 0, z: -14, color: "#e8c24e", area: "castle" }
  ];
  const coins = [
    { id: "island-c1", x: -3, z: 7 }, { id: "island-c2", x: 3, z: 5 },
    { id: "island-c3", x: -10, z: -1 }, { id: "island-c4", x: 10, z: -2 },
    { id: "island-c5", x: -5, z: -9 }, { id: "island-c6", x: 7, z: 10 }
  ];
  let canvas, ctx, miniMapCanvas, miniMapCtx, container, callbacks, raf = 0, last = 0, navTarget = null;
  let player = { x: 0, z: 10 }, keys = new Set(), near = null;
  let yaw = 0, faceDirection = 0, mapZoom = 0, ambienceKey = "";

  const v = (x, y, z) => ({ x, y, z });
  const add = (a, b) => v(a.x + b.x, a.y + b.y, a.z + b.z);
  const sub = (a, b) => v(a.x - b.x, a.y - b.y, a.z - b.z);
  const mul = (a, n) => v(a.x * n, a.y * n, a.z * n);
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const cross = (a, b) => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return mul(a, 1 / l); };

  function cube(faces, x, y, z, w, h, d, color, top = color) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    const p = [v(x0,y0,z0),v(x1,y0,z0),v(x1,y1,z0),v(x0,y1,z0),v(x0,y0,z1),v(x1,y0,z1),v(x1,y1,z1),v(x0,y1,z1)];
    [[0,1,2,3,color],[5,4,7,6,color],[4,0,3,7,color],[1,5,6,2,color],[3,2,6,7,top],[4,5,1,0,color]].forEach(([a,b,c,d0,col]) => quad(faces,p[a],p[b],p[c],p[d0],col));
  }
  function tri(faces, a, b, c, color) { faces.push({ a, b, c, color }); }
  function quad(faces, a, b, c, d, color) { tri(faces,a,b,c,color); tri(faces,a,c,d,color); }
  function octa(faces, x, y, z, r, h, colors) {
    const ring = Array.from({ length: 6 }, (_, i) => v(x + Math.cos(i * Math.PI / 3) * r, y + h * .48, z + Math.sin(i * Math.PI / 3) * r));
    const bottom = v(x, y, z), top = v(x, y + h, z);
    ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; tri(faces,bottom,q,p,colors[(i + 1) % colors.length]); tri(faces,top,p,q,colors[i % colors.length]); });
  }
  function tree(faces, x, z, size = 1) {
    cube(faces,x,.08,z,.35*size,1.45*size,.35*size,COLORS.wood,"#b77f4e");
    octa(faces,x,1.05*size,z,.95*size,1.7*size,[COLORS.leaf,COLORS.leaf2,"#4c995f"]);
  }
  function building(faces, x, z, color, roof, label, level = 1) {
    const scale=1+Math.max(0,level-1)*.16;
    cube(faces,x,.08,z,2.6*scale,1.65*scale,2.2*scale,color,"#fff4d5");
    const eaveY=1.73*scale, ridgeY=2.75*scale, x0=x-1.48*scale,x1=x+1.48*scale,z0=z-1.25*scale,z1=z+1.25*scale;
    const ridge=v(x,eaveY+ridgeY*.45,z);
    quad(faces,v(x0,eaveY,z0),ridge,v(x,eaveY,z1),v(x0,eaveY,z1),roof);
    quad(faces,ridge,v(x1,eaveY,z0),v(x1,eaveY,z1),v(x,eaveY,z1),roof);
    quad(faces,v(x0,eaveY,z0),v(x1,eaveY,z0),ridge,ridge,roof);
    cube(faces,x,.1,z+1.12*scale,.55*scale,1.1*scale,.12,COLORS.wood);
    if(label) cube(faces,x,1.25*scale,z-1.17*scale,1.2*scale,.27,.08,COLORS.gold,"#ffe48d");
  }
  function constructionSite(faces,x,z,color="#bba982"){
    cube(faces,x,.05,z,2.4,.12,2.1,"#c49a6c","#f2dfae");
    cube(faces,x,.13,z,1.7,.12,1.35,color,"#e4c681");
    cube(faces,x,.35,z-1.12,.11,.58,.11,COLORS.wood);
    cube(faces,x,.65,z-1.12,.68,.3,.1,COLORS.gold,"#ffe08a");
  }
  function character(faces, npc) {
    cube(faces,npc.x,.12,npc.z,.72,.96,.58,npc.color,"#ffe2ad");
    octa(faces,npc.x,.98,npc.z,.35,.55,["#f3c49e","#eab28b"]);
    cube(faces,npc.x,.03,npc.z+.05,.62,.16,.66,"#5d86a6");
  }
  function playerCharacter(faces, state) {
    const x=player.x,z=player.z,look=state.player?.look||"explorer",mood=state.kingdom?.lastMood||"happy";
    const base=state.player?.color||"#f4bd45",body=mood==="worried"?"#e88975":mood==="calm"?"#82c9b8":mood==="excited"?"#ffd74f":base;
    const outfit=state.kingdom?.equipped||{};
    // A round, backpack-wearing low-poly mascot stays visible in the Canvas fallback too.
    octa(faces,x,.12,z,.61,1.12,[body,"#ffdf78",body]);
    const local=(lx,ly,lz)=>{const c=Math.cos(faceDirection),s=Math.sin(faceDirection);return v(x+lx*c+lz*s,ly,z-lx*s+lz*c);};
    const eye=(lx)=>{const p=local(lx,.86,-.48),q=local(lx+.07,.86,-.48),r=local(lx+.035,.94,-.48);tri(faces,p,q,r,"#493b32");};
    eye(-.2);eye(.13);
    const mouthA=local(-.08,.68,-.5),mouthB=local(.08,.68,-.5),mouthC=local(0,.64,-.5);tri(faces,mouthA,mouthB,mouthC,"#9c5c48");
    cube(faces,x,.22,z+.48,.56,.52,.22,outfit.bag?"#548765":"#986342","#c38d5d");
    const hat=outfit.hat||look==="explorer"||look==="farmer";
    if(hat){cube(faces,x,1.06,z,.78,.13,.68,look==="farmer"&&!outfit.hat?"#d8ad4d":"#6e9fb4");octa(faces,x,1.14,z,.34,.34,look==="farmer"&&!outfit.hat?["#d8ad4d","#f0d47a"]:["#6e9fb4","#8cc4d1"]);}
    if(outfit.top||look==="explorer"||look==="farmer")cube(faces,x,.52,z-.02,.72,.18,.7,outfit.top==="raincoat"?"#e99d48":look==="farmer"?"#78a967":"#e18b79");
    cube(faces,x-.25,.02,z,.2,.22,.28,"#72523f");cube(faces,x+.25,.02,z,.2,.22,.28,"#72523f");
  }
  function coinMesh(faces, coin) {
    const x=coin.x,z=coin.z,y=.75,r=.35;
    const p1=v(x-r,y,z),p2=v(x,y+r,z),p3=v(x+r,y,z),p4=v(x,y-r,z);
    quad(faces,p1,p2,p3,p4,COLORS.gold2);
    quad(faces,v(x-r,y,z+.06),v(x,y+r,z+.06),v(x,y-r,z+.06),v(x+r,y,z+.06),COLORS.gold);
  }
  function sceneFaces(state) {
    const faces=[];
    // Floating island slab and top surface.
    quad(faces,v(-15,-.08,-15),v(15,-.08,-15),v(15,-.08,15),v(-15,-.08,15),COLORS.water);
    quad(faces,v(-14,0,-14),v(14,0,-14),v(14,0,14),v(-14,0,14),COLORS.grass);
    // Main path ribbon.
    quad(faces,v(-1,.025,-14),v(1,.025,-14),v(1,.025,14),v(-1,.025,14),COLORS.road);
    quad(faces,v(-12,.03,-3),v(12,.03,-3),v(12,.03,-1),v(-12,.03,-1),COLORS.road);
    cube(faces,-10,.06,7,5,.12,3.4,"#a8804f","#c49a6c");
    for(let row=0;row<4;row++){const rz=5.85+row*.77;cube(faces,-10,.15,rz,4.55,.06,.42,"#76563b");for(let col=0;col<5;col++){const px=-11.75+col*.86;octa(faces,px,.2,rz,.22,.5,["#4b9c56","#69ad56","#3e884b"]);cube(faces,px,.43,rz+.08,.2,.2,.2,["#f28a49","#e5bf4e","#8fbd58"][(row+col)%3]);}}
    building(faces,-7,1,COLORS.wall,COLORS.roof,true); // shopping village
    building(faces,6,-4,"#8bc6b2",COLORS.roof2,true); // savings bank
    const houseLevel=state.buildings?.house?.level||0;
    if(houseLevel) building(faces,8,6,"#f4ddb3","#dc725a",true,houseLevel); else constructionSite(faces,8,6);
    const shopLevel=state.buildings?.shop?.level||0;
    if(shopLevel) building(faces,11,3,"#f1dcaa",COLORS.roof,true,shopLevel);
    const bankLevel=state.buildings?.bank?.level||0;
    if(bankLevel) building(faces,11,-1,"#a4d2c1",COLORS.roof2,true,bankLevel);
    const parkLevel=state.buildings?.park?.level||0;
    if(parkLevel){tree(faces,5,8,1.12+parkLevel*.1);tree(faces,3,7,.9+parkLevel*.1);cube(faces,4,.1,8,.85,.24,.3,COLORS.wood,"#c69562");}
    const vaultLevel=state.buildings?.vault?.level||0;
    if(vaultLevel) building(faces,6,-9,"#aaa4c4","#8b70bd",true,vaultLevel);
    // Castle remains visually locked until both keys have been earned.
    building(faces,0,-14,state.keys?.shop&&state.keys?.forest?"#f5e1b0":"#b7b7a8","#a76fc0",true);
    cube(faces,0,.1,-12.3,3.1,1.25,.24,state.keys?.shop&&state.keys?.forest?"#78b46c":"#756d75");
    [[-12,-10],[-12,6],[12,10],[12,-9],[-9,10],[9,-12],[3,12],[-3,-5]].forEach(([x,z],i)=>tree(faces,x,z,i%3===0?1.15:.88));
    npcs.forEach((npc)=>character(faces,npc));
    coins.forEach((coin)=>{ if(!state.exploration?.collectedCoins?.includes(coin.id)) coinMesh(faces,coin); });
    playerCharacter(faces,state);
    return faces;
  }

  function camera() {
    const target=v(player.x,.8,player.z);
    const eye=add(target,v(Math.sin(yaw)*6,4.2,Math.cos(yaw)*6));
    const forward=norm(sub(target,eye));
    const right=norm(cross(forward,v(0,1,0)));
    const up=norm(cross(right,forward));
    return {eye,forward,right,up};
  }
  function projection(point, cam, width, height) {
    const rel=sub(point,cam.eye), depth=dot(rel,cam.forward);
    if(depth<=.12) return null;
    const focal=height*.92;
    return {x:width/2+dot(rel,cam.right)*focal/depth,y:height*.53-dot(rel,cam.up)*focal/depth,depth};
  }
  function draw() {
    if(!ctx||!canvas) return;
    const dpr=Math.min(window.devicePixelRatio||1,1.5), rect=canvas.getBoundingClientRect();
    const w=Math.max(1,Math.floor(rect.width*dpr)),h=Math.max(1,Math.floor(rect.height*dpr));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const width=rect.width,height=rect.height;
    const phase=Math.floor(Date.now()/20000)%3,rain=Math.floor(Date.now()/70000)%2===1,key=`${phase}:${rain}`;if(key!==ambienceKey){ambienceKey=key;const chip=container?.querySelector("#world-time-weather"),frame=container?.querySelector(".world-frame"),label=["白天","黃昏","夜晚"][phase];if(chip)chip.textContent=`${["☀️","🌇","🌙"][phase]} ${label} · ${rain?"🌧️ 小雨":"晴朗"}`;frame?.classList.toggle("raining",rain);}const palettes=[["#aee5ed","#e5f4d8","#88c678"],["#f2c38f","#f8e0b2","#90bd7b"],["#9aacc7","#d6d8cd","#7eae80"]][phase];const sky=ctx.createLinearGradient(0,0,0,height);palettes.forEach((color,i)=>sky.addColorStop([0,.62,1][i],color));
    ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
    const state=callbacks.getState(),cam=camera(),faces=sceneFaces(state);
    const projected=[];
    for(const f of faces){const a=projection(f.a,cam,width,height),b=projection(f.b,cam,width,height),c=projection(f.c,cam,width,height);if(a&&b&&c)projected.push({a,b,c,color:f.color,depth:(a.depth+b.depth+c.depth)/3});}
    projected.sort((a,b)=>b.depth-a.depth);
    projected.forEach((f)=>{ctx.beginPath();ctx.moveTo(f.a.x,f.a.y);ctx.lineTo(f.b.x,f.b.y);ctx.lineTo(f.c.x,f.c.y);ctx.closePath();ctx.fillStyle=f.color;ctx.fill();ctx.strokeStyle="rgba(43,83,61,.13)";ctx.lineWidth=.7;ctx.stroke();});
    drawPlayer(ctx,width/2,height*.62,state);
    const focus=nearby(state);
    near=focus;
    if(focus){callbacks.onNear?.(focus);}
    ctx.fillStyle="rgba(255,255,255,.7)";ctx.beginPath();ctx.arc(width/2,height*.62,5,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="rgba(255,255,255,.75)";ctx.lineWidth=2;ctx.beginPath();ctx.arc(width/2,height*.62,13,0,Math.PI*2);ctx.stroke();
    drawMiniMap(state);
  }
  function drawPlayer(c,x,y,state){
    const mood=state.kingdom?.lastMood||"happy",fill=mood==="worried"?"#e88975":mood==="calm"?"#82c9b8":mood==="excited"?"#ffd74f":state.player?.color||"#f4bd45",look=state.player?.look||"explorer";
    c.save();c.translate(x,y+5);c.fillStyle="#244e3c55";c.beginPath();c.ellipse(0,30,21,7,0,0,Math.PI*2);c.fill();
    c.fillStyle="#986342";c.fillRect(12,2,12,23);c.fillStyle="#c38d5d";c.fillRect(10,1,14,6);
    c.fillStyle="#72523f";c.fillRect(-13,22,10,12);c.fillRect(4,22,10,12);
    c.fillStyle=fill;c.beginPath();c.ellipse(0,4,19,24,0,0,Math.PI*2);c.fill();c.lineWidth=2;c.strokeStyle="#9c752b";c.stroke();
    c.fillStyle="#efc75a";[-11,11].forEach(dx=>{c.beginPath();c.moveTo(dx-5,-14);c.lineTo(dx,-27);c.lineTo(dx+6,-14);c.closePath();c.fill();});
    c.fillStyle="#493b32";[-7,7].forEach(dx=>{c.beginPath();c.ellipse(dx,-1,2.2,3,0,0,Math.PI*2);c.fill();});
    c.strokeStyle="#9c5c48";c.lineWidth=2;c.beginPath();c.arc(0,6,5,.15,Math.PI-.15);c.stroke();
    if(look==="explorer"){c.fillStyle="#6e9fb4";c.fillRect(-15,-17,30,5);c.fillRect(-7,-24,14,8);}else if(look==="farmer"){c.fillStyle="#d8ad4d";c.fillRect(-18,-19,36,5);c.fillRect(-7,-25,14,7);}
    c.restore();
  }
  function mapPoint(x,z,w,h){const range=[14,8,4.5][mapZoom]||14;return {x:(x-player.x+range)/(range*2)*w,y:(z-player.z+range)/(range*2)*h};}
  function dotMap(x,z,color,r=4){const w=miniMapCanvas.width,h=miniMapCanvas.height,p=mapPoint(x,z,w,h);miniMapCtx.fillStyle=color;miniMapCtx.beginPath();miniMapCtx.arc(p.x,p.y,r,0,Math.PI*2);miniMapCtx.fill();}
  function drawMiniMap(state){
    if(!miniMapCtx||!miniMapCanvas)return;
    const w=miniMapCanvas.width,h=miniMapCanvas.height;
    miniMapCtx.clearRect(0,0,w,h);miniMapCtx.fillStyle="#dcefcf";miniMapCtx.fillRect(0,0,w,h);
    miniMapCtx.strokeStyle="#f2d99f";miniMapCtx.lineWidth=7;
    let a=mapPoint(0,-14,w,h),b=mapPoint(0,14,w,h);miniMapCtx.beginPath();miniMapCtx.moveTo(a.x,a.y);miniMapCtx.lineTo(b.x,b.y);miniMapCtx.stroke();
    a=mapPoint(-12,-2,w,h);b=mapPoint(12,-2,w,h);miniMapCtx.beginPath();miniMapCtx.moveTo(a.x,a.y);miniMapCtx.lineTo(b.x,b.y);miniMapCtx.stroke();
    if(!state.keys?.shop){const lock=mapPoint(1,-11,w,h);miniMapCtx.fillStyle="rgba(76,73,84,.28)";miniMapCtx.fillRect(lock.x-15,lock.y-12,47,27);miniMapCtx.fillStyle="#fff";miniMapCtx.font="12px sans-serif";miniMapCtx.fillText("🔒",lock.x,lock.y+4);}
    if(!state.keys?.shop||!state.keys?.forest){const gate=mapPoint(0,-14,w,h);miniMapCtx.fillStyle="rgba(80,74,87,.34)";miniMapCtx.fillRect(gate.x-10,gate.y-10,20,20);}
    npcs.forEach(n=>dotMap(n.x,n.z,n.area==="forest"&&!state.keys?.shop?"#99a0a0":"#de7f78",3.5));
    coins.forEach(c=>{if(!state.exploration?.collectedCoins?.includes(c.id))dotMap(c.x,c.z,"#e7b83b",2.5);});
    Object.entries(state.buildings||{}).forEach(([id,data])=>{if((data?.level||0)>0){const points={house:[8,6],shop:[11,3],bank:[11,-1],park:[4,8],vault:[6,-9]};if(points[id])dotMap(points[id][0],points[id][1],"#8d68ac",4);}});
    if(navTarget){const from=mapPoint(player.x,player.z,w,h),to=mapPoint(navTarget.x,navTarget.z,w,h);miniMapCtx.setLineDash([3,3]);miniMapCtx.strokeStyle="#4587b5";miniMapCtx.lineWidth=2;miniMapCtx.beginPath();miniMapCtx.moveTo(from.x,from.y);miniMapCtx.lineTo(to.x,to.y);miniMapCtx.stroke();miniMapCtx.setLineDash([]);miniMapCtx.fillStyle="#397dab";miniMapCtx.beginPath();miniMapCtx.arc(to.x,to.y,4,0,Math.PI*2);miniMapCtx.fill();}
    dotMap(player.x,player.z,"#2879ba",5);
  }
  function nearby(state) {
    const list=[...npcs.map(n=>({...n,type:"npc"})),...coins.filter(c=>!state.exploration?.collectedCoins?.includes(c.id)).map(c=>({...c,type:"coin",name:"金幣",role:"靠近即可收集"}))];
    return list.map(item=>({...item,distance:Math.hypot(item.x-player.x,item.z-player.z)})).filter(x=>x.distance<2.35).sort((a,b)=>a.distance-b.distance)[0]||null;
  }
  function collides(x,z){
    const state=callbacks?.getState?.()||{};
    const buildings=[[-7,1,1.9],[6,-4,1.9],[0,-14,2.2]];
    if(state.buildings?.house?.level)buildings.push([8,6,2]);
    if(state.buildings?.shop?.level)buildings.push([11,3,2]);
    if(state.buildings?.bank?.level)buildings.push([11,-1,2]);
    if(state.buildings?.vault?.level)buildings.push([6,-9,2]);
    if(buildings.some(([bx,bz,r])=>Math.hypot(x-bx,z-bz)<r))return true;
    return npcs.some(n=>Math.hypot(x-n.x,z-n.z)<.65);
  }
  function step(time){
    if(!container)return;
    const dt=Math.min((time-last)/1000||0,.05);last=time;
    const spd=4.2*dt;
    const forward=(keys.has("ArrowUp")||keys.has("w")?1:0)-(keys.has("ArrowDown")||keys.has("s")?1:0);
    const strafe=(keys.has("ArrowRight")||keys.has("d")?1:0)-(keys.has("ArrowLeft")||keys.has("a")?1:0);
    const fx=-Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=-Math.sin(yaw);
    let dx=(fx*forward+rx*strafe)*spd,dz=(fz*forward+rz*strafe)*spd;
    let len=Math.hypot(dx,dz);
    if(len>0)navTarget=null;
    else if(navTarget){const vx=navTarget.x-player.x,vz=navTarget.z-player.z,distance=Math.hypot(vx,vz);if(distance<=2.08)navTarget=null;else{dx=vx/distance*2.8*dt;dz=vz/distance*2.8*dt;len=Math.hypot(dx,dz);}}
    if(len>spd&&spd>0){dx=dx/len*spd;dz=dz/len*spd;}
    const nx=Math.max(-13.1,Math.min(13.1,player.x+dx)),nz=Math.max(-13.1,Math.min(13.1,player.z+dz));
    if(!collides(nx,player.z))player.x=nx;
    if(!collides(player.x,nz))player.z=nz;
    if(len>0){faceDirection=Math.atan2(dx,-dz);callbacks.onPosition?.({x:player.x,z:player.z});}
    updateAreas(); autoCollect(); draw(); raf=requestAnimationFrame(step);
  }
  function updateAreas(){
    const area=Math.hypot(player.x+7,player.z-1)<5?"shop":Math.hypot(player.x-6,player.z+4)<5?"forest":Math.hypot(player.x-8,player.z-6)<5?"town":Math.hypot(player.x,player.z+14)<5?"castle":"island";
    callbacks.onVisit?.(area);
  }
  function autoCollect(){
    const state=callbacks.getState();
    coins.forEach(c=>{if(!state.exploration?.collectedCoins?.includes(c.id)&&Math.hypot(c.x-player.x,c.z-player.z)<.8)callbacks.onCoin?.(c.id,10);});
  }
  function keyDown(e){
    if(e.target&&(["INPUT","TEXTAREA"].includes(e.target.tagName)||e.target.isContentEditable))return;
    const k=e.key.length===1?e.key.toLowerCase():e.key;
    if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(k))e.preventDefault();
    if(k==="q"){rotateCamera(-.28);return;}
    if(k==="r"){rotateCamera(.28);return;}
    if(k==="e"||k==="Enter"){if(near)interact();return;}
    keys.add(k);
  }
  function keyUp(e){keys.delete(e.key.length===1?e.key.toLowerCase():e.key);}
  function pointer(e){
    const r=canvas.getBoundingClientRect(),state=callbacks.getState(),cam=camera();
    const hit=[...npcs.map(n=>({...n,type:"npc"})),...coins.filter(c=>!state.exploration?.collectedCoins?.includes(c.id)).map(c=>({...c,type:"coin",name:"金幣"}))]
      .map(i=>({...i,p:projection(v(i.x,1.1,i.z),cam,r.width,r.height)})).filter(i=>i.p)
      .sort((a,b)=>Math.hypot(e.clientX-r.left-a.p.x,e.clientY-r.top-a.p.y)-Math.hypot(e.clientX-r.left-b.p.x,e.clientY-r.top-b.p.y))[0];
    if(hit&&Math.hypot(hit.x-player.x,hit.z-player.z)<4){if(hit.type==="npc")callbacks.onInteract?.(hit.id);else callbacks.onCoin?.(hit.id,10);}
  }
  function interact(){if(!near)return; if(near.type==="npc")callbacks.onInteract?.(near.id);else callbacks.onCoin?.(near.id,10);}
  function moveButton(e){const dir=e.currentTarget.dataset.move,forward=dir==="up"?1:dir==="down"?-1:0,strafe=dir==="right"?1:dir==="left"?-1:0,fx=-Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=-Math.sin(yaw),length=Math.hypot(forward,strafe)||1,old={...player},dx=(fx*forward+rx*strafe)/length*.8,dz=(fz*forward+rz*strafe)/length*.8;player.x=Math.max(-13.1,Math.min(13.1,player.x+dx));player.z=Math.max(-13.1,Math.min(13.1,player.z+dz));if(collides(player.x,player.z))player=old;else{faceDirection=Math.atan2(dx,-dz);callbacks.onPosition?.({x:player.x,z:player.z});}navTarget=null;updateAreas();autoCollect();draw();}
  function rotateCamera(delta){yaw=(yaw+delta)%(Math.PI*2);draw();return yaw;}
  function rotateButton(e){rotateCamera(e.currentTarget.dataset.camera==="right"?.28:-.28);}
  function onResize(){draw();}

  function start(root, options){
    stop();container=root;callbacks=options;canvas=root.querySelector("#world-canvas");ctx=canvas.getContext("2d");miniMapCanvas=root.querySelector("#world-minimap");miniMapCtx=miniMapCanvas?.getContext("2d")||null;
    const saved=callbacks.getState().exploration?.position;if(saved&&Number.isFinite(saved.x)&&Number.isFinite(saved.z)){player={x:saved.x,z:saved.z};}
    root.querySelectorAll("[data-move]").forEach(b=>b.addEventListener("click",moveButton));
    root.querySelectorAll("[data-camera]").forEach(b=>b.addEventListener("click",rotateButton));
    const updateZoom=()=>{root.querySelectorAll("[data-map-zoom]").forEach(b=>{b.disabled=(b.dataset.mapZoom==="out"&&mapZoom===0)||(b.dataset.mapZoom==="in"&&mapZoom===2);});const label=root.querySelector("#map-zoom-label");if(label)label.textContent=["全島","村莊","周圍"][mapZoom];};root.querySelectorAll("[data-map-zoom]").forEach(b=>b.addEventListener("click",()=>{mapZoom=Math.max(0,Math.min(2,mapZoom+(b.dataset.mapZoom==="in"?1:-1)));drawMiniMap(callbacks.getState());updateZoom();}));updateZoom();
    canvas.addEventListener("click",pointer);window.addEventListener("keydown",keyDown);window.addEventListener("keyup",keyUp);window.addEventListener("resize",onResize);
    last=0;raf=requestAnimationFrame(step);
  }
  function stop(){if(container&&callbacks?.onPosition)callbacks.onPosition({x:player.x,z:player.z});if(raf)cancelAnimationFrame(raf);raf=0;if(canvas)canvas.removeEventListener("click",pointer);window.removeEventListener("keydown",keyDown);window.removeEventListener("keyup",keyUp);window.removeEventListener("resize",onResize);container=null;canvas=null;ctx=null;miniMapCanvas=null;miniMapCtx=null;keys.clear();navTarget=null;}
  function setTarget(x,z){player.x=Math.max(-13,Math.min(13,x));player.z=Math.max(-13,Math.min(13,z));draw();}
  function navigateTo(id){const npc=npcs.find(n=>n.id===id);if(!npc)return false;navTarget={x:npc.x,z:npc.z,id};return true;}
  function getNearby(){return near;}
  function getPosition(){return {...player};}
  function getCameraAngle(){return yaw;}
  window.MoneyQuestWorld={start,stop,interact,setTarget,navigateTo,getNearby,getPosition,getCameraAngle,rotateCamera,npcs};
})();
