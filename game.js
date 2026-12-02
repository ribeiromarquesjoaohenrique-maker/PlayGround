import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x171217);
scene.fog = new THREE.FogExp2(0x171217, 0.024);
const camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, 0.1, 150);
camera.position.set(0, 1.7, 8);
scene.add(camera);
const hemi = new THREE.HemisphereLight(0xffc7b2, 0x221b2c, 1.6); scene.add(hemi);
const keyLight = new THREE.DirectionalLight(0xffd5bd, 2.4); keyLight.position.set(-5, 12, 8); keyLight.castShadow = true; keyLight.shadow.mapSize.set(1024,1024); scene.add(keyLight);
const redLight = new THREE.PointLight(0xe83e42, 30, 30); redLight.position.set(0,5,-12); scene.add(redLight);

const chapters = [
 {name:'I · THE ASHEN PSALM', short:'THE ASHEN PSALM', title:'THE ASHEN GATE', hue:0xb85242, floor:0x302320, sky:0x241619, enemies:['CINDER','HOUND','ACOLYTE'], bosses:['THE WARDEN','THE BELLSAINT','MOTHER OF ASH','THE RED DEACON']},
 {name:'II · THE DROWNED CHOIR', short:'THE DROWNED CHOIR', title:'THE FLOOD CHAMBER', hue:0x46a9aa, floor:0x1d3035, sky:0x101f2a, enemies:['DROWNED','EEL','SIREN'], bosses:['THE TIDAL KING','VESPER','THE GUTTER SAINT','CHOIR ZERO']},
 {name:'III · IRON EDEN', short:'IRON EDEN', title:'THE GARDEN OF TEETH', hue:0xb7a057, floor:0x373321, sky:0x272519, enemies:['THORN','GRAFT','GOLIATH'], bosses:['THE HARVESTER','SAINT HELIX','THE ROOT-MIND','EDEN-NULL']},
 {name:'IV · THE PALE ENGINE', short:'THE PALE ENGINE', title:'THE COLD FORGE', hue:0x8e9dc0, floor:0x272b36, sky:0x171c2a, enemies:['WISP','LANCER','MOURNER'], bosses:['THE PALE JUDGE','SERAPH-9','THE CROWNLESS','THE ENGINE']},
 {name:'V · NOCTURNE', short:'NOCTURNE', title:'THE LAST SIGNAL', hue:0xdb514e, floor:0x332127, sky:0x160e18, enemies:['ECHO','KNIGHT','NULL'], bosses:['THE FIRST MACHINE','THE LAST ANGEL','UNIT 00','THE CHOIR']}
];
const layers = ['THE THRESHOLD','THE CATACOMBS','THE PROCESSION','THE DEEP'];
const stageNames = [
 ['THE ASHEN GATE','BONE ORCHARD','A HOUSE OF CINDERS','RED RAIN','THE BELLSAINT'],
 ['BLACKWATER','THE SUNKEN MILE','SALT IN THE WOUND','DROWNED SIGNAL','VESPER, UNBOUND'],
 ['GARDEN OF TEETH','THE FALLOW','ROOTS OF MERCY','THE HARVEST ROAD','EDEN-NULL'],
 ['COLD START','PALE CIRCUIT','A THOUSAND WINDOWS','THE LAST FURNACE','SERAPH-9'],
 ['NOCTURNE','THE BORROWED SUN','MEMORY LEAK','A QUIET PLACE','THE LAST SIGNAL']
];
const layerSuffix = ['Threshold','Catacombs','Procession','Deep'];
const state = { running:false, paused:false, dead:false, chapter:0, layer:0, stage:0, health:100, kills:0, style:0, startedAt:0, elapsed:0, weapon:0, ammo:6, dash:0, velocity:new THREE.Vector3(), yaw:0, pitch:0, audio:null, sound:true, enemies:[], projectiles:[], effects:[], arena:[], keys:{}, mobileMove:{}, lastShot:0, toastTimer:0, pointerLocked:false };
const weaponData = [
 {name:'SERVICE REVOLVER',ammo:6,damage:46,rate:310,color:0xffe6bd},
 {name:'KICKBACK SHOTGUN',ammo:4,damage:22,rate:650,color:0xffab77},
 {name:'RAIL DRIVER',ammo:3,damage:125,rate:1000,color:0x71eeff}
];
const arenaGroup = new THREE.Group(); scene.add(arenaGroup);
const enemyGroup = new THREE.Group(); scene.add(enemyGroup);
const effectGroup = new THREE.Group(); scene.add(effectGroup);
const raycaster = new THREE.Raycaster();
const clock = new THREE.Clock();

function resize(){ renderer.setSize(innerWidth,innerHeight); camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize',resize);
function stageIndex(){return state.chapter*20+state.layer*5+state.stage;}
function stageTitle(){ if(state.stage===4) return chapters[state.chapter].bosses[state.layer]; return state.stage===0&&state.layer===0?chapters[state.chapter].title:stageNames[state.chapter][state.stage]+' · '+layerSuffix[state.layer]; }
function setScreen(id){ for(const s of document.querySelectorAll('.screen')) s.classList.add('hidden'); if(id) $(id).classList.remove('hidden'); }
function toast(text,ms=1900){const el=$('toast');el.textContent=text;el.style.opacity=1;state.toastTimer=ms/1000;}
function makeMat(color,roughness=.8,metalness=.1,emissive=0){return new THREE.MeshStandardMaterial({color,roughness,metalness,emissive,emissiveIntensity:emissive?1.1:0});}
function box(parent,x,y,z,sx,sy,sz,mat,cast=true){const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat);m.position.set(x,y,z);m.castShadow=cast;m.receiveShadow=true;parent.add(m);return m;}
function cylinder(parent,x,y,z,r1,r2,h,mat,segments=8){const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,segments),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function clearGroup(group){while(group.children.length){const o=group.children.pop(); if(o.geometry)o.geometry.dispose(); if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}}}
function seeded(n){let x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);}

function buildArena(){
 clearGroup(arenaGroup); const c=chapters[state.chapter]; const floorMat=makeMat(c.floor,.92,.05), wallMat=makeMat(new THREE.Color(c.floor).multiplyScalar(1.3),.82,.15), trimMat=makeMat(c.hue,.45,.5,c.hue), dark=makeMat(0x111117,.7,.25);
 scene.background=new THREE.Color(c.sky);scene.fog.color.setHex(c.sky); redLight.color.setHex(c.hue); camera.position.set(0,1.7,10); state.yaw=0;state.pitch=0;
 box(arenaGroup,0,-.55,0,48,1,48,floorMat,false);
 // stepped perimeter, giant arch, pulsing beacons and chapter-colored monoliths
 for(let side of [-1,1]){
  box(arenaGroup,side*23,5,0,2,11,48,wallMat);
  for(let i=0;i<9;i++){let z=-19+i*4.8;box(arenaGroup,side*21.85,4.2,z,.24,7.8,.22,trimMat,false);}
 }
 box(arenaGroup,0,5,-23,48,11,2,wallMat);box(arenaGroup,0,5,23,48,11,2,wallMat);
 // rear shrine is the visual anchor
 box(arenaGroup,0,3,-20,12,6,1.1,dark);box(arenaGroup,0,6.2,-19.35,7,.28,.3,trimMat,false);
 for(let x of [-4.3,4.3]){box(arenaGroup,x,3,-19.3,.25,5.3,.3,trimMat,false);}
 cylinder(arenaGroup,0,3.8,-19.15,1.25,.25,2.4,makeMat(c.hue,.25,.6,c.hue),8);
 // cover, broken pillars, and raised side platforms. The center remains open for combat.
 for(let i=0;i<8;i++){
  let a=seeded(stageIndex()*23+i+1)*Math.PI*2;let r=7+seeded(i+4)*7;let x=Math.cos(a)*r,z=Math.sin(a)*r;
  if(Math.abs(x)<4&&z>2)continue;
  let h=2+seeded(i+9)*3.2;const pillar=box(arenaGroup,x,h/2-.15,z,1.2+seeded(i+3),h,1.2+seeded(i+7),wallMat);pillar.rotation.y=seeded(i+1)*.4;
  if(i%2===0)box(arenaGroup,x,h+.15,z,1.65,.18,1.65,trimMat,false);
 }
 for(let side of [-1,1]){
  box(arenaGroup,side*13,.45,-2,7,.9,6,wallMat);box(arenaGroup,side*13,.96,-2,7,.12,6,trimMat,false);
  cylinder(arenaGroup,side*15,2,-13,.5,.75,4,trimMat,6);
 }
 // hanging shards and distant light wells
 for(let i=0;i<7;i++){const x=(i-3)*6;const h=4+seeded(i+state.layer)*3;let shard=cylinder(arenaGroup,x,9-h/2,-15-seeded(i+4)*4,.16,.75,h,trimMat,5);shard.rotation.z=(seeded(i+5)-.5)*.4;}
 for(let i=0;i<14;i++){let side=i%2?1:-1,z=-20+seeded(i+31)*37,y=2+seeded(i+12)*5;let orb=new THREE.PointLight(c.hue,6+seeded(i+23)*7,8);orb.position.set(side*(20-seeded(i+2)*2),y,z);arenaGroup.add(orb);}
 // entrance sigil on the ground
 const ring=new THREE.Mesh(new THREE.TorusGeometry(3,.045,4,48),trimMat);ring.rotation.x=Math.PI/2;ring.position.set(0,.02,8);arenaGroup.add(ring);
 camera.lookAt(0,1,-1);
}

function createEnemy(kind,index,boss=false){
 const c=chapters[state.chapter];const root=new THREE.Group();const angle=(index*2.399+state.stage)*1.0;const radius=boss?12:9+seeded(index*3+state.stage)*7;
 root.position.set(Math.cos(angle)*radius,0,-6+Math.sin(angle)*radius);root.userData.enemy={kind,boss,hp:boss?460:kind==='GOLIATH'||kind==='KNIGHT'?145:80,maxHp:boss?460:kind==='GOLIATH'||kind==='KNIGHT'?145:80,attack:1.2+seeded(index+15)*.8,phase:seeded(index+4)*6.28,alive:true};
 const e=root.userData.enemy;let color=boss?c.hue:kind==='HOUND'||kind==='EEL'?0x9d473b:kind==='WISP'||kind==='SIREN'?0x55c7c2:kind==='GOLIATH'||kind==='KNIGHT'?0xb29b69:0x9b5151;
 const flesh=makeMat(color,.55,.25,boss?color:0);const dark=makeMat(0x181519,.82,.1);const glow=makeMat(boss?0xffded0:0xff9b78,.25,.3,0xff3d35);
 const scale=boss?1.55:kind==='GOLIATH'||kind==='KNIGHT'?1.28:1;
 // A silhouette built from chunky, readable shapes with a bright eye-line.
 box(root,0,1.15*scale,0,.82*scale,1.25*scale,.52*scale,flesh);
 const head=kind==='HOUND'||kind==='EEL'?new THREE.Mesh(new THREE.IcosahedronGeometry(.42*scale,0),flesh):new THREE.Mesh(new THREE.SphereGeometry(.35*scale,8,6),flesh);head.position.set(0,2*scale,-.03);head.castShadow=true;root.add(head);
 box(root,0,2.01*scale,.31*scale,.45*scale,.07*scale,.08*scale,glow,false);
 for(let s of [-1,1]){
  const arm=box(root,s*.58*scale,1.35*scale,0,.22*scale,.9*scale,.24*scale,dark);arm.rotation.z=s*.16;
  const leg=box(root,s*.23*scale,.37*scale,0,.28*scale,.75*scale,.3*scale,flesh);leg.rotation.z=s*.04;
  if(boss){let horn=cylinder(root,s*.48*scale,2.42*scale,-.05,.07*scale,.25*scale,.65*scale,glow,5);horn.rotation.z=-s*.6;}
 }
 if(kind==='WISP'||kind==='SIREN'||boss){const halo=new THREE.Mesh(new THREE.TorusGeometry(.68*scale,.05*scale,5,16),glow);halo.position.y=2.2*scale;halo.rotation.x=Math.PI/2;root.add(halo);}
 if(kind==='HOUND'||kind==='EEL'){
  for(let j=0;j<3;j++){let spike=cylinder(root,0,.65+j*.25,.45,.04,.22,.52,dark,5);spike.rotation.x=-.8;}
 }
 root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.userData.enemyRoot=root;}});
 enemyGroup.add(root);state.enemies.push(root);return root;
}
function spawnStage(){
 clearGroup(enemyGroup);state.enemies=[];state.projectiles=[];state.kills=0;state.health=Math.min(100,state.health+15);state.startedAt=performance.now();
 const count=6+state.layer+Math.floor(state.chapter/2);for(let i=0;i<count;i++){const types=chapters[state.chapter].enemies;createEnemy(types[i%types.length],i,false);}
 const boss=state.stage===4;if(boss)createEnemy(chapters[state.chapter].bosses[state.layer],count,true);
 $('chapter-name').textContent=chapters[state.chapter].name;$('stage-name').textContent=stageTitle();$('stage-counter').textContent=`STAGE ${String(stageIndex()+1).padStart(2,'0')} / 125`;
 $('objective-text').textContent=boss?'DEFEAT THE CHOIR ENFORCER':'ELIMINATE ALL HOSTILES';$('boss-bar').classList.toggle('hidden',!boss);
 if(boss){$('boss-title').textContent=chapters[state.chapter].bosses[state.layer];$('boss-fill').style.width='100%';}
 $('health-fill').style.width=state.health+'%';$('health-value').textContent=Math.ceil(state.health);setScreen('game-hud');
 toast(boss?chapters[state.chapter].bosses[state.layer]+' APPROACHES':stageTitle(),2200);
}

function setWeapon(id){state.weapon=(id+3)%3;state.ammo=weaponData[state.weapon].ammo;$('weapon-name').textContent=weaponData[state.weapon].name;updateAmmo();}
function updateAmmo(){$('ammo-value').innerHTML=String(state.ammo).padStart(2,'0')+' <i>/ ∞</i>';}
function muzzleEffect(){
 const color=weaponData[state.weapon].color;const flash=new THREE.PointLight(color,10,5);flash.position.copy(camera.position).add(new THREE.Vector3(0,-.12,-.7).applyQuaternion(camera.quaternion));scene.add(flash);state.effects.push({object:flash,time:.07,max:.07});
}
function shoot(){
 if(!state.running||state.paused||state.dead)return;const now=performance.now();const w=weaponData[state.weapon];if(now-state.lastShot<w.rate)return;state.lastShot=now;
 if(state.ammo<=0){playTone(110,.055,'square',.025);toast('RELOAD // R',600);return;}
 state.ammo--;updateAmmo();muzzleEffect();playTone(state.weapon===2?95:state.weapon===1?150:230,.07,state.weapon===2?'sawtooth':'square',.07);
 raycaster.setFromCamera(new THREE.Vector2(0,0),camera);raycaster.far=state.weapon===2?100:60;
 const targets=[];for(const e of state.enemies)if(e.userData.enemy.alive)e.traverse(o=>{if(o.isMesh)targets.push(o);});
 const hits=raycaster.intersectObjects(targets,false);const hit=hits[0];
 const pellets=state.weapon===1?5:1;
 if(hit){const root=hit.object.userData.enemyRoot;const enemy=root?.userData.enemy;if(enemy&&enemy.alive){
   enemy.hp-=w.damage*(state.weapon===1?1.0:1);state.style+=state.weapon===2?3:state.weapon===1?1.2:1;state.health=Math.min(100,state.health+(enemy.boss?1:2.5));$('health-fill').style.width=state.health+'%';$('health-value').textContent=Math.ceil(state.health);
   $('hitmarker').style.opacity=1;setTimeout(()=>$('hitmarker').style.opacity=0,90);playTone(520,.035,'triangle',.04);
   if(enemy.hp<=0){enemy.alive=false;state.kills++;state.style+=enemy.boss?8:2;const burst=new THREE.PointLight(chapters[state.chapter].hue,18,8);burst.position.copy(root.position).add(new THREE.Vector3(0,1,0));scene.add(burst);state.effects.push({object:burst,time:.3,max:.3});enemyGroup.remove(root);updateStyle();}
   else if(enemy.boss)$('boss-fill').style.width=Math.max(0,enemy.hp/enemy.maxHp*100)+'%';
 }}
 // tracer line adds a crisp impact cue; shotgun fires a wider spread of damage in the center.
 if(state.weapon===1&&hits.length>1){for(const h of hits.slice(1,Math.min(4,hits.length))){const en=h.object.userData.enemyRoot?.userData.enemy;if(en&&en.alive){en.hp-=w.damage*.55;state.style+=.4;if(en.hp<=0){en.alive=false;state.kills++;enemyGroup.remove(h.object.userData.enemyRoot);}}}}
 updateStyle();if(state.ammo===0)toast('EMPTY // PRESS R',650);
}
function updateStyle(){const score=state.style;let rank='D',label='DETERMINED';if(score>10){rank='C';label='CAPABLE'}if(score>25){rank='B';label='BRUTAL'}if(score>50){rank='A';label='ANNIHILATOR'}if(score>90){rank='S';label='TRANSCENDENT'}$('style-rank').textContent=rank;$('style-label').textContent=label;}

// A self-contained, original industrial pulse soundtrack: no external audio assets.
function startAudio(){if(!state.sound)return;try{if(!state.audio){const ctx=new AudioContext();const master=ctx.createGain();master.gain.value=.18;master.connect(ctx.destination);const bass=ctx.createOscillator(),bassGain=ctx.createGain();bass.type='sawtooth';bass.frequency.value=55;bassGain.gain.value=.08;bass.connect(bassGain);bassGain.connect(master);bass.start();const pad=ctx.createOscillator(),padGain=ctx.createGain();pad.type='triangle';pad.frequency.value=110;padGain.gain.value=.018;pad.connect(padGain);padGain.connect(master);pad.start();state.audio={ctx,master,bass,pad,bassGain,padGain,step:0,next:ctx.currentTime};musicTick();}else state.audio.ctx.resume();}catch(e){console.warn('Audio unavailable',e);}}
function musicTick(){const a=state.audio;if(!a)return;const ctx=a.ctx;const scale=[0,3,5,7,10,12,10,7,5,3];const root=[55,49,65,58,46][state.chapter];while(a.next<ctx.currentTime+.2){const n=scale[a.step%scale.length];a.bass.frequency.setTargetAtTime(root*Math.pow(2,n/12),a.next,.025);a.pad.frequency.setTargetAtTime(root*2*Math.pow(2,(n+7)/12),a.next,.06);const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='square';osc.frequency.value=a.step%4===0?root*4:root*2;gain.gain.setValueAtTime(.0001,a.next);gain.gain.linearRampToValueAtTime(.055,a.next+.006);gain.gain.exponentialRampToValueAtTime(.0001,a.next+.12);osc.connect(gain);gain.connect(a.master);osc.start(a.next);osc.stop(a.next+.13);if(a.step%4===0){const kick=ctx.createOscillator(),kg=ctx.createGain();kick.type='sine';kick.frequency.setValueAtTime(115,a.next);kick.frequency.exponentialRampToValueAtTime(38,a.next+.11);kg.gain.setValueAtTime(.16,a.next);kg.gain.exponentialRampToValueAtTime(.0001,a.next+.14);kick.connect(kg);kg.connect(a.master);kick.start(a.next);kick.stop(a.next+.15);}a.step++;a.next+=.16;}requestAnimationFrame(musicTick);}
function playTone(freq,duration,type='square',volume=.04){if(!state.sound||!state.audio)return;const c=state.audio.ctx,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(volume,c.currentTime);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+duration);o.connect(g);g.connect(state.audio.master);o.start();o.stop(c.currentTime+duration);}

function enemyAttack(root,enemy){
 const d=root.position.distanceTo(camera.position);if(d>17)return;
 const from=root.position.clone().add(new THREE.Vector3(0,1.3,0));const to=camera.position.clone();to.y-=.2;const dir=to.sub(from).normalize();
 const orb=new THREE.Mesh(new THREE.IcosahedronGeometry(.17,1),makeMat(0xff493d,.2,.3,0xff3028));orb.position.copy(from);enemyGroup.add(orb);
 state.projectiles.push({mesh:orb,dir,speed:13+state.chapter*1.1,damage:7+state.chapter*1.3});playTone(90,.06,'sawtooth',.015);
}
function damagePlayer(amount){state.health=Math.max(0,state.health-amount);$('health-fill').style.width=state.health+'%';$('health-value').textContent=Math.ceil(state.health);$('game-shell').style.setProperty('--hurt',Math.random());playTone(65,.1,'sawtooth',.055);if(state.health<=0)die();}
function die(){state.dead=true;state.running=false;document.exitPointerLock?.();setScreen('gameover-screen');}
function updateEnemies(dt){
 for(const root of [...state.enemies]){const e=root.userData.enemy;if(!e?.alive)continue;const toPlayer=camera.position.clone().sub(root.position);const distance=toPlayer.length();const dir=toPlayer.normalize();root.rotation.y=Math.atan2(dir.x,dir.z);e.phase+=dt*3.1;root.position.y=Math.sin(e.phase)*.1;
  if(distance>3.1){const speed=e.boss?1.5:e.kind==='HOUND'||e.kind==='EEL'?4.4:2.6;root.position.addScaledVector(dir,dt*speed);}
  e.attack-=dt;if(e.attack<=0&&distance<17){enemyAttack(root,e);e.attack=e.boss ? .8 : 1.55+Math.random()*.55;}
 }
 for(let i=state.projectiles.length-1;i>=0;i--){const p=state.projectiles[i];p.mesh.position.addScaledVector(p.dir,p.speed*dt);if(p.mesh.position.distanceTo(camera.position)<.72){damagePlayer(p.damage);enemyGroup.remove(p.mesh);state.projectiles.splice(i,1);continue;}if(p.mesh.position.length()>60){enemyGroup.remove(p.mesh);state.projectiles.splice(i,1);}}
}
function updatePlayer(dt){
 if(!state.running||state.paused||state.dead)return;
 const forward=new THREE.Vector3(-Math.sin(state.yaw),0,-Math.cos(state.yaw));const right=new THREE.Vector3(Math.cos(state.yaw),0,-Math.sin(state.yaw));let move=new THREE.Vector3();
 if(state.keys.KeyW||state.keys.ArrowUp||state.mobileMove.forward)move.add(forward);if(state.keys.KeyS||state.keys.ArrowDown||state.mobileMove.back)move.sub(forward);if(state.keys.KeyD||state.keys.ArrowRight||state.mobileMove.right)move.add(right);if(state.keys.KeyA||state.keys.ArrowLeft||state.mobileMove.left)move.sub(right);
 if(move.lengthSq())move.normalize();const speed=(state.keys.ShiftLeft||state.keys.ShiftRight?14:7.3);camera.position.addScaledVector(move,speed*dt);
 camera.position.x=THREE.MathUtils.clamp(camera.position.x,-19.5,19.5);camera.position.z=THREE.MathUtils.clamp(camera.position.z,-20,20);
 state.dash=Math.max(0,state.dash-dt);if(state.keys.Space&&state.dash===0){camera.position.addScaledVector(forward,3.8);state.dash=.32;state.style+=.15;}
 camera.position.y=1.7+Math.sin(performance.now()*.012)*(move.lengthSq()?0.035:0.012);camera.rotation.order='YXZ';camera.rotation.y=state.yaw;camera.rotation.x=state.pitch;
 if(move.lengthSq())state.style+=dt*.04;
 updateEnemies(dt);state.elapsed+=dt;
 if(state.toastTimer>0){state.toastTimer-=dt;if(state.toastTimer<=0)$('toast').style.opacity=0;}
 for(let i=state.effects.length-1;i>=0;i--){const fx=state.effects[i];fx.time-=dt;fx.object.intensity*=.82;if(fx.time<=0){scene.remove(fx.object);state.effects.splice(i,1);}}
 if(state.enemies.every(e=>!e.userData.enemy?.alive)){completeStage();}
}
function completeStage(){
 if(!state.running)return;state.running=false;document.exitPointerLock?.();const title=stageTitle();const final=stageIndex()===124;$('clear-title').textContent=title;$('clear-flavor').textContent=final?'The Choir falls silent. Something answers from the dark.':state.stage===4?'The Choir has fallen. The signal still calls from below.':'The signal grows louder below.';
 const sec=Math.floor((performance.now()-state.startedAt)/1000);$('clear-time').textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');$('clear-kills').textContent=String(state.kills).padStart(2,'0');$('clear-rank').textContent=$('style-rank').textContent;
 $('next-button').querySelector('span').textContent=final?'HEAR THE ANSWER':'DESCEND DEEPER';setScreen('clear-screen');
 const progress=stageIndex()+1;try{localStorage.setItem('nocturneProgress',String(Math.max(Number(localStorage.getItem('nocturneProgress')||0),progress)));}catch{}
}
function advance(){if(stageIndex()===124){setScreen('ending-screen');return;}state.stage++;if(state.stage>=5){state.stage=0;state.layer++;if(state.layer>=4){state.layer=0;state.chapter++;}}
 buildArena();setWeapon(0);state.running=true;state.paused=false;startAudio();spawnStage();requestPointerLock();}
function beginRun(){state.chapter=0;state.layer=0;state.stage=0;state.health=100;state.style=0;state.dead=false;state.paused=false;buildArena();setWeapon(0);state.running=true;startAudio();spawnStage();if(innerWidth>700)requestPointerLock();}
function requestPointerLock(){try{canvas.requestPointerLock?.();}catch{}}
function pause(){if(!state.running||state.dead)return;state.paused=true;state.running=false;setScreen('pause-screen');}
function resume(){state.paused=false;state.running=true;setScreen('game-hud');if(innerWidth>700)requestPointerLock();}

$('start-button').addEventListener('click',beginRun);$('briefing-start').addEventListener('click',()=>{setScreen('menu-screen');beginRun();});$('briefing-button').addEventListener('click',()=>setScreen('briefing-screen'));$('close-briefing').addEventListener('click',()=>setScreen('menu-screen'));
$('next-button').addEventListener('click',advance);$('ending-replay').addEventListener('click',beginRun);$('ending-menu').addEventListener('click',()=>setScreen('menu-screen'));$('resume-button').addEventListener('click',resume);$('menu-button').addEventListener('click',()=>{state.running=false;state.paused=false;document.exitPointerLock?.();setScreen('menu-screen');});$('clear-menu').addEventListener('click',()=>setScreen('menu-screen'));$('retry-button').addEventListener('click',beginRun);$('death-menu').addEventListener('click',()=>setScreen('menu-screen'));
$('sound-toggle').addEventListener('click',()=>{state.sound=!state.sound;$('sound-toggle').innerHTML=state.sound?'♫ <span>SOUND ON</span>':'♫ <span>SOUND OFF</span>';if(state.sound){if(state.audio)state.audio.master.gain.setTargetAtTime(.18,state.audio.ctx.currentTime,.1);startAudio();}else if(state.audio)state.audio.master.gain.setTargetAtTime(0,state.audio.ctx.currentTime,.1);});
canvas.addEventListener('click',()=>{if(state.running&&!state.pointerLocked)requestPointerLock();else if(state.running)shoot();});
document.addEventListener('pointerlockchange',()=>{state.pointerLocked=document.pointerLockElement===canvas;if(state.running&&!state.pointerLocked&&innerWidth>700)pause();});
document.addEventListener('mousemove',e=>{if(!state.pointerLocked||!state.running)return;state.yaw-=e.movementX*.0022;state.pitch=Math.max(-1.35,Math.min(1.35,state.pitch-e.movementY*.0022));});
document.addEventListener('mousedown',e=>{if(e.button===0&&state.running&&state.pointerLocked)shoot();});
document.addEventListener('keydown',e=>{state.keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Escape'&&state.running){document.exitPointerLock?.();pause();}if(e.code==='Digit1')setWeapon(0);if(e.code==='Digit2')setWeapon(1);if(e.code==='Digit3')setWeapon(2);if(e.code==='KeyR'){state.ammo=weaponData[state.weapon].ammo;updateAmmo();playTone(340,.05,'triangle',.03);}if(e.code==='KeyF'&&state.running){state.keys.Space=true;setTimeout(()=>state.keys.Space=false,120);}});
document.addEventListener('keyup',e=>state.keys[e.code]=false);
// Touch controls: left-side movement pad and right-side drag-to-look / fire buttons.
for(const btn of document.querySelectorAll('[data-move]')){const key=btn.dataset.move;const down=e=>{e.preventDefault();state.mobileMove[key]=true;};const up=e=>{e.preventDefault();state.mobileMove[key]=false;};btn.addEventListener('pointerdown',down);btn.addEventListener('pointerup',up);btn.addEventListener('pointerleave',up);btn.addEventListener('pointercancel',up);}
$('mobile-fire').addEventListener('pointerdown',e=>{e.preventDefault();shoot();});$('mobile-dash').addEventListener('pointerdown',e=>{e.preventDefault();state.keys.Space=true;setTimeout(()=>state.keys.Space=false,120);});$('mobile-jump').addEventListener('pointerdown',e=>{e.preventDefault();camera.position.y+=.5;setTimeout(()=>camera.position.y-=.5,180);});
let touchX=0,touchY=0;const look=$('touch-look');look.addEventListener('pointerdown',e=>{touchX=e.clientX;touchY=e.clientY;look.setPointerCapture(e.pointerId);});look.addEventListener('pointermove',e=>{if(!e.buttons)return;state.yaw-=(e.clientX-touchX)*.006;state.pitch=Math.max(-1.35,Math.min(1.35,state.pitch-(e.clientY-touchY)*.006));touchX=e.clientX;touchY=e.clientY;});
if('ontouchstart'in window)$('mobile-controls').classList.remove('hidden');

function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.045);updatePlayer(dt);renderer.render(scene,camera);}
// Start at title screen with a quiet, authored diorama behind the title.
buildArena();spawnStage();state.running=false;setScreen('menu-screen');
// Add a subtle camera drift for the title scene.
function titleDrift(){if(!state.running&&!state.paused){camera.position.x=Math.sin(performance.now()*.0002)*.35;camera.position.y=1.7+Math.sin(performance.now()*.0004)*.08;camera.rotation.y=Math.sin(performance.now()*.00016)*.035;}requestAnimationFrame(titleDrift);}
titleDrift();animate();
