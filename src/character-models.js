/* Shared, lightweight low-poly character meshes for the creator and exploration world. */
(function () {
  "use strict";
  const mat=(T,color,roughness=.84)=>new T.MeshStandardMaterial({color,roughness,flatShading:true});
  function mesh(T,parent,geometry,color,pos,scale=[1,1,1],name="") { const m=new T.Mesh(geometry,mat(T,color));m.position.set(...pos);m.scale.set(...scale);m.castShadow=true;m.receiveShadow=true;if(name)m.name=name;parent.add(m);return m; }
  function sphere(T,parent,color,pos,scale,name=""){return mesh(T,parent,new T.SphereGeometry(1,16,12),color,pos,scale,name);}
  function box(T,parent,color,pos,size,name=""){return mesh(T,parent,new T.BoxGeometry(...size),color,pos,[1,1,1],name);}
  function cone(T,parent,color,pos,radius,height,rotation=[0,0,0],segments=7){const m=mesh(T,parent,new T.ConeGeometry(radius,height,segments),color,pos);m.rotation.set(...rotation);return m;}
  function capsule(T,parent,color,pos,radius,length,rotation=[0,0,0]){const m=mesh(T,parent,new T.CapsuleGeometry(radius,length,4,8),color,pos);m.rotation.set(...rotation);return m;}
  function createPlayer(T,options={}){
    const color=options.color||"#f4bd45",look=options.look||"explorer",equipped=options.equipped||{};
    const rig=new T.Group();rig.name="MoneyMonster_Rig";
    const body=sphere(T,rig,color,[0,.91,0],[.63,.78,.52],"mascot-body");rig.userData.body=body;
    sphere(T,rig,color,[0,1.39,.01],[.61,.56,.53],"mascot-head");
    // Coin ears and the visible slot are the mascot's defining silhouette.
    for(const x of [-.55,.55]){const ear=mesh(T,rig,new T.CylinderGeometry(.21,.23,.1,16),0xffc943,[x,1.61,.04],[1,1,1],"coin-ear");ear.rotation.x=Math.PI/2;sphere(T,rig,0xffe79a,[x,1.61,.105],[.105,.105,.035]);}
    for(const x of [-1,1]){const ear=sphere(T,rig,color,[x*.72,1.48,.02],[.28,.15,.12],"floppy-ear");ear.rotation.z=x*.16;sphere(T,rig,0xeaa17a,[x*.76,1.48,.118],[.16,.075,.025],"inner-ear");}
    for(const x of [-.31,.31])cone(T,rig,0xb88152,[x,1.82,.015],.105,.28,[0,0,x<0?.2:-.2],8);
    const slotFrame=box(T,rig,0xdcae3c,[0,1.88,.025],[.32,.075,.12],"coin-slot-rim");slotFrame.rotation.z=-.1;
    for(const x of [-.165,.165])sphere(T,rig,0xffdf83,[x,1.88,.065],[.035,.045,.035],"coin-slot-rivet");
    const slot=box(T,rig,0x65472e,[0,1.89,.09],[.21,.026,.035],"coin-slot");slot.rotation.z=-.1;
    const eyeWhites=[],pupils=[],brows=[];
    for(const x of [-.235,.235]){
      const white=sphere(T,rig,0xfff8e8,[x,1.43,.49],[.13,.16,.075],"eye-white");white.material.roughness=.24;
      const pupil=sphere(T,rig,0x48382f,[x,1.43,.55],[.067,.09,.04],"eye-pupil");pupil.material.roughness=.2;
      sphere(T,rig,0xffffff,[x-.022,1.472,.586],[.023,.03,.014],"eye-sparkle");
      const brow=box(T,rig,0x8b603f,[x,1.62,.51],[.18,.035,.028],"eyebrow");brow.rotation.z=x<0?.12:-.12;brows.push(brow);eyeWhites.push(white);pupils.push(pupil);
    }
    const nose=sphere(T,rig,0xf4a374,[0,1.22,.5],[.12,.08,.065],"nose");nose.material.roughness=.32;
    for(const x of [-.045,.045])sphere(T,rig,0x9a674e,[x,1.225,.557],[.014,.011,.009],"nose-freckle");
    const smile=mesh(T,rig,new T.TorusGeometry(.105,.016,6,18,Math.PI),0x895846,[0,1.12,.5],[1,.64,.52],"smile");smile.rotation.z=Math.PI;
    const worriedMouth=mesh(T,rig,new T.TorusGeometry(.075,.014,6,16,Math.PI),0x895846,[0,1.08,.51],[1,.65,.48],"worried-mouth");worriedMouth.visible=false;
    // Blue dungarees, stitched bib, brass buttons and a roomy explorer pack.
    const overall=equipped.top==="raincoat"?0xe99d48:(look==="farmer"?0x709865:0x568bb2);
    sphere(T,rig,overall,[0,.64,.35],[.44,.39,.23],"overall-bib");
    for(const x of [-.28,.28]){const strap=box(T,rig,overall,[x,.96,.34],[.13,.52,.12],"overall-strap");strap.rotation.z=x<0?-.08:.08;sphere(T,rig,0xffd45f,[x,.8,.43],[.047,.047,.035],"overall-button");}
    box(T,rig,look==="farmer"?0x607f53:0x47799d,[0,.58,.56],[.28,.2,.045],"overall-pocket");
    box(T,rig,0x82a9b8,[0,.56,.592],[.22,.025,.016],"pocket-stitch");
    for(const x of [-.29,.29])sphere(T,rig,0xffedaa,[x,.8,.471],[.018,.018,.012],"brass-rivet");
    if(equipped.top==="raincoat"){
      sphere(T,rig,0xf2a653,[0,.62,.48],[.48,.47,.13],"raincoat-front");
      const collar=mesh(T,rig,new T.TorusGeometry(.34,.075,7,18),0xffd27a,[0,1.02,.29],[1,.72,.72],"raincoat-collar");collar.rotation.x=Math.PI/2;
      sphere(T,rig,0xe99d48,[0,1.3,-.35],[.43,.28,.19],"raincoat-hood");
      for(const x of [-.12,0,.12])sphere(T,rig,0xffe3a1,[x,.66,.616],[.025,.025,.02],"raincoat-button");
    }else if(equipped.top==="scarf"){
      const scarf=mesh(T,rig,new T.TorusGeometry(.39,.075,7,20),0xed947f,[0,1.04,0],[1,1,1],"rainbow-scarf");scarf.rotation.x=Math.PI/2;
      const tail=box(T,rig,0xf1c85b,[.25,.91,.38],[.13,.34,.09],"scarf-tail");tail.rotation.z=-.25;
      box(T,rig,0x88c99b,[.25,.91,.435],[.09,.09,.018],"scarf-stripe");
    }
    const arms=[],legs=[];
    for(const x of [-1,1]){const pivot=new T.Group();pivot.position.set(x*.53,1.0,.03);rig.add(pivot);capsule(T,pivot,color,[x*.07,-.17,.02],.14,.34,[0,0,x*.18]);arms.push(pivot);}
    for(const x of [-1,1]){const pivot=new T.Group();pivot.position.set(x*.23,.31,.03);rig.add(pivot);capsule(T,pivot,0x557b9d,[0,-.12,0],.13,.25);sphere(T,pivot,0x79563e,[0,-.28,.12],[.17,.1,.24],"little-shoe");sphere(T,pivot,0x513c31,[0,-.34,.13],[.17,.045,.22],"shoe-sole");sphere(T,pivot,0xa77b58,[0,-.245,.31],[.09,.035,.025],"shoe-toe-highlight");legs.push(pivot);}
    const leafPack=equipped.bag==="leaf-pack",goldPack=equipped.bag==="gold-pack";
    const pack=box(T,rig,goldPack?0xd9a72e:equipped.bag?0x548765:0x986342,[0,.82,-.48],[.5,.55,.31],"adventure-backpack");
    box(T,rig,goldPack?0xf4d36d:leafPack?0x83b26f:(equipped.bag?0x83b26f:0xc38d5d),[0,.81,-.65],[.31,.23,.045],"backpack-pocket");
    const coinEmblem=mesh(T,rig,new T.CylinderGeometry(.145,.145,.055,18),0xf1bd42,[0,.91,-.694],[1,1,1],"piggy-bank-coin-emblem");coinEmblem.rotation.x=-Math.PI/2;
    const emblemStamp=box(T,rig,0xffe897,[0,.91,-.729],[.025,.1,.018],"coin-emblem-stamp");
    const packHandle=mesh(T,rig,new T.TorusGeometry(.105,.025,6,14,Math.PI),goldPack?0x9b6e18:leafPack?0x587c49:0x70452d,[0,1.12,-.57],[1,.8,1],"backpack-handle");packHandle.rotation.x=Math.PI;
    box(T,rig,goldPack?0xc38a18:leafPack?0x638c52:0x805538,[0,1.015,-.686],[.4,.16,.045],"backpack-flap");
    box(T,rig,0xffe28a,[0,.995,-.72],[.11,.085,.025],"backpack-buckle");
    for(const x of [-.23,.23]){box(T,rig,goldPack?0xb98219:leafPack?0x6d9859:0x875737,[x,.7,-.57],[.13,.2,.19],"backpack-side-pocket");sphere(T,rig,0xffe28a,[x,.68,-.675],[.018,.018,.012],"backpack-rivet");}
    if(goldPack){const star=sphere(T,rig,0xffe68a,[0,.82,-.731],[.11,.12,.035],"wealth-guardian-emblem");star.rotation.z=Math.PI/4;}
    if(leafPack){for(const x of [-.18,0,.18]){const leaf=sphere(T,rig,x===0?0x9bc66d:0x73a95f,[x,.83,-.686],[.11,.2,.035],"leaf-pack-leaf");leaf.rotation.z=x*.7;}box(T,rig,0xd8bd73,[0,.82,-.72],[.025,.23,.018],"leaf-pack-vein");}
    for(const x of [-.2,.2])box(T,rig,0xc38d5d,[x,.86,-.3],[.065,.43,.055],"backpack-strap");
    const tail=new T.Group();tail.name="money-monster-tail";tail.position.set(.14,.38,-.38);rig.add(tail);
    capsule(T,tail,0xe5ad3e,[0,-.08,-.16],.09,.2,[Math.PI/2,0,0]);
    capsule(T,tail,0xf2c85a,[.06,-.05,-.34],.105,.22,[Math.PI/2,0,-.3]);
    sphere(T,tail,0xffd76a,[.13,-.015,-.49],[.13,.12,.15],"tail-coin-tip");
    if(equipped.hat||look==="explorer"||look==="farmer"){
      const hat=new T.Group();hat.name="outfit-hat";rig.add(hat);const farmer=look==="farmer";
      const cap=equipped.hat==="cap";
      mesh(T,hat,new T.CylinderGeometry(farmer?.51:.42,farmer?.51:.42,.1,16),farmer?0xd9ae54:(cap?0xe2ad48:0x78a9b8),[0,1.79,0]);
      if(farmer)mesh(T,hat,new T.CylinderGeometry(.31,.34,.24,14),0xf0cf78,[0,1.91,0]);
      else {cone(T,hat,cap?0xe9bd5b:0x92c2cf,[0,1.92,0],.3,.28,[0,0,0],10);if(cap)mesh(T,hat,new T.SphereGeometry(1,12,8),0x936c46,[0,1.86,.38],[.31,.08,.24]);}
    }
    if(look==="farmer"){const scarf=mesh(T,rig,new T.TorusGeometry(.39,.07,6,18),0x8eb879,[0,1.04,0]);scarf.rotation.x=Math.PI/2;}
    rig.userData.arms=arms;rig.userData.legs=legs;rig.userData.tail=tail;rig.userData.animate=(walking,stride=0,time=0)=>{arms.forEach((arm,i)=>arm.rotation.z=walking?stride*(i===0?-.38:.38):Math.sin(time*.002+i)*.025);legs.forEach((leg,i)=>leg.rotation.x=walking?stride*(i===0?.38:-.38):0);tail.rotation.y=Math.sin(time*.004)*.18;tail.rotation.x=Math.sin(time*.003)*.08;rig.position.y=walking?Math.abs(stride)*.035:Math.sin(time*.002)*.018;};
    rig.userData.setMood=mood=>{const moodColor=mood==="worried"?0xe88975:mood==="calm"?0x82c9b8:mood==="excited"?0xffd74f:color;body.material.color.set(moodColor);const worried=mood==="worried";smile.visible=!worried;worriedMouth.visible=worried;brows.forEach((b,i)=>{b.rotation.z=worried?(i===0?.28:-.28):mood==="excited"?(i===0?-.12:.12):(i===0?.12:-.12);});eyeWhites.forEach((eye,i)=>eye.scale.y=worried?.13:.16);pupils.forEach(pupil=>pupil.scale.y=worried?.07:.09);};
    return rig;
  }
  function createNpc(T,role,color=0x9b9a9b){
    const rig=new T.Group();rig.name=`NPC_${role}`;
    const bodyColor=typeof color==="number"?color:0xf4bd45;
    const torso=sphere(T,rig,bodyColor,[0,.83,0],[.47,.62,.4],"npc-body");
    const head=sphere(T,rig,bodyColor,[0,1.47,.06],[.43,.4,.38],"npc-head");
    const face=(c,x,y,z,sx,sy,sz)=>sphere(T,rig,c,[x,y,z],[sx,sy,sz]);
    const eyes=(spacing=.16,y=1.52,z=.39)=>{for(const x of [-spacing,spacing]){face(0xfff6df,x,y,z,.14,.15,.07);face(0x40362f,x,y,z+.055,.064,.09,.035);}};
    if(role==="shopkeeper"){
      // Raccoon mask, ears, apron and a striped curled tail.
      torso.material.color.set(0x777b78);head.material.color.set(0xaaa9a4);
      for(const x of [-.29,.29]){cone(T,rig,0x5a5e5a,[x,1.82,.02],.15,.34,[0,0,x<0?.22:-.22],6);face(0xe9d7bf,x,1.45,.39,.17,.12,.07);}
      face(0x4a4a47,0,1.51,.39,.34,.15,.09);eyes(.17,1.51,.46);face(0xe7d5bd,0,1.29,.43,.2,.13,.1);face(0x413a35,0,1.33,.52,.07,.05,.035);
      const apron=box(T,rig,0xa77d58,[0,.7,.34],[.46,.42,.13],"raccoon-apron");box(T,rig,0xd6b98f,[0,.7,.416],[.25,.13,.025]);
      const apronPocket=box(T,rig,0x8b654b,[0,.54,.423],[.24,.16,.035],"shopkeeper-pocket");
      box(T,rig,0xd8bf92,[-.12,.78,.43],[.035,.16,.025],"shopkeeper-receipt");
      sphere(T,rig,0xe7b74a,[.14,.61,.46],[.09,.11,.07],"coin-pouch");
      const crate=box(T,rig,0x9b6843,[-.67,.22,.12],[.42,.3,.38],"produce-crate");
      for(let i=0;i<4;i++){const fruit=sphere(T,rig,[0xee914a,0xd95f4d,0x83b86d,0xe7c851][i],[-.8+(i%2)*.22,.43,.02+Math.floor(i/2)*.18],[.11,.11,.1],"market-produce");}
      for(const y of [.15,.31])box(T,rig,0xbd8b52,[-.67,y,.32],[.46,.035,.035],"produce-crate-plank");
      const tail=new T.Group();tail.position.set(.35,.43,-.3);rig.add(tail);capsule(T,tail,0x4a4c4a,[.2,.07,-.02],.17,.35,[0,0,-.9]);for(let i=0;i<3;i++){const band=sphere(T,tail,i%2?0xd8d5ca:0x4a4c4a,[.37+i*.09,.19+i*.09,-.02],[.17,.13,.13],"ringed-raccoon-tail");band.rotation.z=-.45;}rig.userData.tail=tail;
    }else if(role==="banker"){
      torso.material.color.set(0x966d49);head.material.color.set(0x8d6545);face(0xf4e5c8,0,1.51,.35,.4,.36,.14);eyes(.18,1.56,.48);
      for(const x of [-.18,.18]){const lens=mesh(T,rig,new T.TorusGeometry(.15,.035,6,14),0xd5a449,[x,1.56,.51],undefined,"owl-glasses");sphere(T,rig,0xffffff,[x-.035,1.61,.525],[.025,.025,.015],"glasses-glint");}
      cone(T,rig,0xe8b354,[0,1.36,.52],.1,.22,[Math.PI/2,0,0],5);
      for(const x of [-.35,.35]){sphere(T,rig,0x78543a,[x,.89,.03],[.19,.39,.14],"owl-wing");for(let i=0;i<3;i++)sphere(T,rig,[0x9a7654,0xb48a60,0x78543a][i],[x,.78-i*.12,.15],[.12,.09,.09],"wing-feather");}
      sphere(T,rig,0xeee0c0,[0,.79,.3],[.31,.38,.16],"owl-chest");
      const vest=sphere(T,rig,0x684b39,[0,.79,.415],[.29,.34,.07],"banker-vest");
      for(const y of [.65,.82,.99])sphere(T,rig,0xe3bb69,[0,y,.482],[.035,.035,.02],"vest-button");
      for(const x of [-.12,.12])cone(T,rig,0xc28b4e,[x,1.2,.52],.09,.14,[Math.PI/2,0,0],4);
      cone(T,rig,0x684b39,[0,1.91,.01],.38,.32,[0,0,0],8);box(T,rig,0xf1d9a2,[0,1.82,.025],[.68,.09,.08]);
      sphere(T,rig,0xec9d9a,[-.55,.49,.25],[.22,.2,.22],"banker-piggy-bank");sphere(T,rig,0xf2b2a7,[-.55,.5,.46],[.14,.12,.08],"piggy-snout");
      sphere(T,rig,0xec9d9a,[-.69,.7,.25],[.08,.12,.06],"piggy-ear");sphere(T,rig,0xec9d9a,[-.41,.7,.25],[.08,.12,.06],"piggy-ear");
      box(T,rig,0x75483e,[-.55,.7,.25],[.14,.025,.04],"piggy-coin-slot");
      box(T,rig,0x805c3d,[.55,.66,.18],[.27,.36,.08],"bank-ledger");box(T,rig,0xe9d6a9,[.55,.66,.228],[.2,.27,.02],"ledger-page");
    }else if(role==="guardian"){
      torso.material.color.set(0x8ba475);head.material.color.set(0xb9bc84);face(0x776a4b,0,1.58,.36,.39,.15,.1);eyes(.19,1.6,.44);
      face(0xd9cc99,0,1.37,.4,.24,.16,.08);face(0x755c3f,0,1.42,.47,.065,.045,.035);
      for(const x of [-.3,-.1,.1,.3]){const leaf=mesh(T,rig,new T.ConeGeometry(.14,.34,5),[0x5d9e61,0x81ad66][Math.abs(Math.round(x*10))%2],[x,1.94-Math.abs(x)*.3,.02]);leaf.rotation.z=x*.75;}
      sphere(T,rig,0x567b4c,[0,.82,-.33],[.49,.56,.16],"sloth-leaf-cloak");
      for(let row=0;row<3;row++)for(let col=-2;col<=2;col++){const leaf=cone(T,rig,(row+col)%2?0x5b9b56:0x78ae60,[col*.17,.95-row*.2,-.47],.11,.28,[.1,0,col*.08],5);}
      const vine=mesh(T,rig,new T.TorusGeometry(.39,.035,5,18),0x477c49,[0,1.11,.12],[1,.62,1],"sloth-vine-collar");vine.rotation.x=Math.PI/2;
      sphere(T,rig,0xe2bd57,[0,1.06,.45],[.08,.12,.035],"sloth-leaf-pendant");
      capsule(T,rig,0x765539,[.48,.57,-.04],.075,.75,[0,0,-.12]);
      for(let i=0;i<3;i++)sphere(T,rig,0x6ba458,[.48,.93+i*.1,-.04],[.11,.11,.11],"staff-leaf");
    }else if(role==="architect"){
      torso.material.color.set(0xa97854);head.material.color.set(0xb9825c);eyes(.18,1.52,.4);
      face(0xf6e8d1,-.09,1.3,.43,.08,.17,.065);face(0xf6e8d1,.09,1.3,.43,.08,.17,.065);
      const brim=mesh(T,rig,new T.CylinderGeometry(.43,.43,.12,10),0xf2bc42,[0,1.84,.02]);const cap=mesh(T,rig,new T.CylinderGeometry(.29,.33,.25,8),0xe7b93c,[0,1.99,.02]);
      sphere(T,rig,0x79553b,[0,.67,.34],[.47,.37,.16],"builder-tool-belt");
      box(T,rig,0xb98b52,[-.2,.66,.47],[.13,.2,.06],"tool-pouch");box(T,rig,0xb98b52,[.16,.66,.47],[.13,.2,.06],"tool-pouch");
      box(T,rig,0x7c8790,[-.2,.78,.49],[.035,.22,.035],"builder-screwdriver");box(T,rig,0xd4604b,[.16,.77,.49],[.045,.18,.045],"builder-pencil");
      box(T,rig,0xf3d892,[.28,.83,.26],[.12,.22,.08],"blueprint-roll");
      const hammer=new T.Group();hammer.name="builder-hammer";hammer.position.set(.49,.94,.12);rig.add(hammer);capsule(T,hammer,0x95633e,[0,-.16,0],.045,.28);box(T,hammer,0x8e9699,[0,.04,0],[.26,.1,.11]);
      sphere(T,rig,0x8a5d42,[0,.34,-.39],[.45,.22,.12],"beaver-tail");
      for(let i=-2;i<=2;i++){const groove=box(T,rig,0x704833,[i*.13,.35,-.505],[.018,.19,.012],"beaver-tail-groove");groove.rotation.z=i*.1;}
    }else if(role==="treasurekeeper"){
      torso.material.color.set(0x72d3d4);head.material.color.set(0x9ae4df);eyes(.16,1.52,.4);
      for(const x of [-.26,.26])cone(T,rig,x<0?0x8ff0ea:0x73cfe0,[x,1.95,.02],.14,.43,[0,0,x<0?.24:-.24],5);
      for(const x of [-.48,.48]){const wing=cone(T,rig,x<0?0x72cfd5:0x9ae9df,[x,1.07,-.04],.36,.63,[0,0,x<0?.9:-.9],4);}
      for(const x of [-.22,.22])sphere(T,rig,0x87dce1,[x,1.73,-.1],[.12,.1,.12],"dragon-crystal-spine");
      for(let i=0;i<4;i++)cone(T,rig,[0x81e0dd,0x83cfe1,0xa38fe2][i%3],[0,1.28-i*.22,-.34],.1,.22,[.45,0,0],5);
      sphere(T,rig,0xd6f1d9,[0,.79,.37],[.3,.45,.1],"dragon-belly");
      for(let i=0;i<4;i++)box(T,rig,i%2?0xb0e9d8:0xc2eedc,[0,.52+i*.15,.465],[.34-i*.035,.018,.018],"belly-scale");
      const tail=new T.Group();tail.name="dragon-tail";tail.position.set(0,.42,-.35);rig.add(tail);capsule(T,tail,0x6cc9d0,[0,0,-.17],.15,.35,[Math.PI/2,0,0]);capsule(T,tail,0x7ed9d6,[.06,.05,-.39],.11,.26,[Math.PI/2,0,-.25]);cone(T,tail,0x8ee5dd,[.1,.11,-.58],.13,.28,[Math.PI/2,0,0],5);rig.userData.tail=tail;
      const key=new T.Group();key.name="dragon-treasure-key";key.position.set(.49,.61,.35);key.rotation.z=-.25;rig.add(key);
      const keyRing=mesh(T,key,new T.TorusGeometry(.105,.025,6,16),0xffd65b,[0,.14,0],[1,1,1],"dragon-key-ring");
      box(T,key,0xffd65b,[0,-.04,0],[.045,.28,.045],"dragon-key-shaft");box(T,key,0xffd65b,[.045,-.12,0],[.09,.04,.045],"dragon-key-tooth");
    }else if(role==="marketfairy"){
      torso.material.color.set(0x8bd6bc);head.material.color.set(0xb3ebd0);eyes(.14,1.52,.39);
      for(const x of [-.43,.43]){const wing=mesh(T,rig,new T.SphereGeometry(1,12,8),x<0?0xc0edd6:0xe5f4ce,[x,1.18,-.02],[.22,.39,.08]);wing.rotation.z=x<0?.55:-.55;}
      for(let i=0;i<5;i++){const a=i*Math.PI*2/5;face([0xf2a6a0,0xf6d871,0xb7d99d][i%3],Math.cos(a)*.2,1.91+Math.sin(a)*.08,.04,.09,.12,.07);}
    }
    const arms=[];for(const x of [-1,1]){const pivot=new T.Group();pivot.position.set(x*.4,.86,0);rig.add(pivot);capsule(T,pivot,bodyColor,[x*.08,-.14,.02],.11,.3,[0,0,x*.16]);arms.push(pivot);}
    for(const x of [-.23,.23]){capsule(T,rig,0x705541,[x,.19,.04],.1,.22);sphere(T,rig,0x5e483b,[x,.055,.1],[.15,.08,.2]);}
    rig.userData.arms=arms;rig.userData.animate=(walking,stride=0,time=0)=>{arms.forEach((arm,i)=>arm.rotation.z=walking?stride*(i===0?-.3:.3):Math.sin(time*.001+i)*.035);rig.position.y=walking?Math.abs(stride)*.025:Math.sin(time*.001+role.length)*.018;if(rig.userData.tail)rig.userData.tail.rotation.y=Math.sin(time*.002)*.13;};
    return rig;
  }
  window.MoneyQuestCharacterModels={createPlayer,createNpc};
})();
