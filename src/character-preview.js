/* Small independent WebGL preview used by the character creation screen. */
(function () {
  "use strict";
  let THREE, renderer, scene, camera, avatar, bodyMaterial, overallMaterial, hat, canvasHost, frame = 0, raf = 0, generation = 0, resizeObserver, pointer = null, rotationY = 0, tiltX = 0;
  let options = { color: "#f4bd45", look: "explorer" };
  const material = (color, roughness = .82) => new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });
  function part(geometry, color, position, scale = [1, 1, 1], parent = avatar) {
    const mesh = new THREE.Mesh(geometry, material(color)); mesh.position.set(...position); mesh.scale.set(...scale); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function buildAvatar() {
    if (window.MoneyQuestCharacterModels?.createPlayer) {
      avatar = window.MoneyQuestCharacterModels.createPlayer(THREE, options);
      return avatar;
    }
    avatar = new THREE.Group(); bodyMaterial = material(options.color); overallMaterial = material(options.look === "farmer" ? 0x739c68 : 0x568bb2);
    const body = new THREE.Mesh(new THREE.SphereGeometry(.65, 24, 18), bodyMaterial); body.position.y = 1.04; body.scale.set(.91, 1.05, .83); body.castShadow = true; avatar.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(.48, 20, 14), overallMaterial); belly.position.set(0,.61,.18); belly.scale.set(1,.66,.77); belly.castShadow = true; avatar.add(belly);
    // Coin shaped ears, with recessed coin centers.
    for (const x of [-.55,.55]) { const ear = part(new THREE.CylinderGeometry(.23,.25,.11,18),0xffc943,[x,1.64,0],[1,1,1]); ear.rotation.z=Math.PI/2; const stamp=part(new THREE.CylinderGeometry(.12,.12,.025,14),0xffe79a,[x,1.64,.07]); stamp.rotation.z=Math.PI/2; }
    for (const x of [-.25,.25]) { part(new THREE.SphereGeometry(.12,14,10),0xff9e91,[x,1.07,.66],[1,.7,.34]); part(new THREE.SphereGeometry(.115,16,12),0xfff8e9,[x,1.36,.67],[.8,1,.55]); part(new THREE.SphereGeometry(.061,12,9),0x473c33,[x,1.36,.73],[.85,1,.5]); }
    part(new THREE.SphereGeometry(.105,14,10),0xf3a36f,[0,1.16,.69],[.85,.55,.38]);
    const smile = part(new THREE.TorusGeometry(.12,.018,6,18,Math.PI),0x895846,[0,1.01,.69],[1,.65,.5]); smile.rotation.z=Math.PI;
    // Coin slot on the crown and a small backpack visible from the three-quarter view.
    part(new THREE.BoxGeometry(.25,.045,.08),0x704d33,[0,1.72,-.05]);
    part(new THREE.BoxGeometry(.47,.5,.3),0x9a6846,[0,.79,-.49]);
    part(new THREE.BoxGeometry(.32,.2,.035),0xc4915e,[0,.78,-.66]);
    for (const x of [-.23,.23]) { const strap=part(new THREE.BoxGeometry(.12,.5,.08),overallMaterial.color,[x,.93,.48]); strap.material=overallMaterial; part(new THREE.SphereGeometry(.055,10,8),0xffd25d,[x,.8,.55]); }
    // Soft, short limbs keep the mascot readable in the rotating preview.
    for (const x of [-.57,.57]) { const arm=part(new THREE.CapsuleGeometry(.14,.38,4,10),options.color,[x,.72,.06]); arm.rotation.z=x<0?-.18:.18; }
    for (const x of [-.23,.23]) { part(new THREE.CapsuleGeometry(.13,.3,4,10),0x537a9b,[x,.2,.04]); part(new THREE.SphereGeometry(.16,12,9),0x76533d,[x,.07,.17],[1,.55,1.1]); }
    hat = new THREE.Group(); avatar.add(hat);
    if (options.look === "explorer") { part(new THREE.CylinderGeometry(.42,.42,.1,16),0x78a9b8,[0,1.64,0],[1,1,1],hat); part(new THREE.ConeGeometry(.3,.28,10),0x92c2cf,[0,1.81,0],[1,1,1],hat); }
    if (options.look === "farmer") { part(new THREE.CylinderGeometry(.52,.52,.1,18),0xd9ae54,[0,1.61,0],[1,1,1],hat); part(new THREE.CylinderGeometry(.31,.34,.23,14),0xf0cf78,[0,1.75,0],[1,1,1],hat); }
    return avatar;
  }
  async function mount(host, nextOptions = {}) {
    stop(); const token=++generation; options={...options,...nextOptions}; canvasHost=host;
    try {
      THREE=await import("./vendor/three/three.module.js");
      if(token!==generation||!host?.isConnected)return;
      scene=new THREE.Scene(); scene.background=new THREE.Color(0xfff8e7);
      camera=new THREE.PerspectiveCamera(27,1,.1,30); camera.position.set(0,2.08,6.3); camera.lookAt(0,1.02,0);
      renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"low-power"}); renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5)); renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFShadowMap; host.replaceChildren(renderer.domElement);
      scene.add(new THREE.HemisphereLight(0xf5ffff,0x88715d,2.2)); const sun=new THREE.DirectionalLight(0xffedc2,2.6); sun.position.set(-3,7,5); sun.castShadow=true; sun.shadow.mapSize.set(512,512); scene.add(sun);
      const floor=new THREE.Mesh(new THREE.CircleGeometry(3,40),material(0xe4efda)); floor.rotation.x=-Math.PI/2; floor.position.y=-.055; floor.receiveShadow=true; scene.add(floor);
      const podium=new THREE.Mesh(new THREE.CylinderGeometry(1.12,1.2,.18,32),material(0xffe6ae)); podium.position.y=.02; podium.castShadow=true; podium.receiveShadow=true; scene.add(podium);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(1.13,.035,8,40),material(0xf0bd52)); ring.rotation.x=Math.PI/2; ring.position.y=.12; scene.add(ring);
      avatar=window.MoneyQuestCharacterModels.createPlayer(THREE,options);
      scene.add(avatar);
      const resize=()=>{if(!renderer||!canvasHost)return;const rect=canvasHost.getBoundingClientRect();const w=Math.max(1,rect.width),h=Math.max(1,rect.height);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);};
      resize(); resizeObserver=new ResizeObserver(resize); resizeObserver.observe(host);
      renderer.domElement.addEventListener("pointerdown",event=>{pointer={x:event.clientX,y:event.clientY};renderer.domElement.setPointerCapture(event.pointerId);});
      renderer.domElement.addEventListener("pointermove",event=>{if(!pointer)return;rotationY+=(event.clientX-pointer.x)*.012;tiltX=Math.max(-.18,Math.min(.18,tiltX+(event.clientY-pointer.y)*.003));pointer={x:event.clientX,y:event.clientY};});
      renderer.domElement.addEventListener("pointerup",()=>{pointer=null;});renderer.domElement.addEventListener("pointercancel",()=>{pointer=null;});
      const draw=()=>{if(token!==generation||!renderer)return;frame+=.012;avatar.rotation.y=rotationY+Math.sin(frame*.45)*.12;avatar.rotation.x=tiltX;avatar.position.y=.045+Math.sin(frame)*.035;renderer.render(scene,camera);raf=requestAnimationFrame(draw);}; raf=requestAnimationFrame(draw);
    } catch (error) { if(token===generation)host.textContent="3D 預覽暫時無法載入，仍可繼續建立角色。"; console.warn("Character preview unavailable",error?.message||error); }
  }
  function update(nextOptions = {}) {
    options={...options,...nextOptions}; if(bodyMaterial)bodyMaterial.color.set(options.color);
    if(overallMaterial)overallMaterial.color.set(options.look==="farmer"?0x739c68:0x568bb2);
    if(avatar&&canvasHost?.isConnected){const host=canvasHost;mount(host,options);}
  }
  function stop() {
    generation++; if(raf)cancelAnimationFrame(raf); raf=0; resizeObserver?.disconnect(); resizeObserver=null;
    if(renderer){renderer.dispose();renderer.domElement.remove();} renderer=null; scene=null; camera=null; avatar=null; bodyMaterial=null; overallMaterial=null; hat=null; canvasHost=null;pointer=null;rotationY=0;tiltX=0;
  }
  window.MoneyQuestCharacterPreview={mount,update,stop};
})();
