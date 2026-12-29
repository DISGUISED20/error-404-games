let cheer=0,animateCrowd=null;
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(45,1,.1,200);
const gl=new THREE.WebGLRenderer({antialias:true,alpha:true});document.body.appendChild(gl.domElement);
let K=1;
function fit(){
  gl.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;
  const k=Math.max(1,1.5/cam.aspect)*K;cam.position.set(0,17*k,27*k);cam.lookAt(0,0,1);cam.updateProjectionMatrix();
}
addEventListener('resize',fit);fit();
scene.add(new THREE.HemisphereLight(0xffe3c4,0x50307a,.9));
const sun=new THREE.DirectionalLight(0xffb066,.7);sun.position.set(-10,14,6);scene.add(sun);
function mesh(geo,color,x,y,z,parent=scene){
  const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({color}));m.position.set(x,y,z);parent.add(m);return m;
}
const box=(w,h,d,c,x,y,z,p)=>mesh(new THREE.BoxGeometry(w,h,d),c,x,y,z,p);
const ball=(r,c,x,y,z,p)=>mesh(new THREE.SphereGeometry(r,20,16),c,x,y,z,p);
box(20,1,34,0x8a5a78,0,-.6,0);box(11,.1,23.8,0x2f80c9,0,-.05,0);
for(const x of[-5.5,-4.1,4.1,5.5])box(.12,.02,23.8,0xffffff,x,.02,0);
for(const z of[-11.9,11.9])box(11,.02,.12,0xffffff,0,.02,z);
for(const z of[-6.4,6.4])box(8.2,.02,.12,0xffffff,0,.02,z);
box(.12,.02,12.8,0xffffff,0,.02,0);
box(12,.8,.08,0x2d174f,0,.45,0);box(12,.12,.12,0xffffff,0,.9,0);
for(const x of[-10,10])box(.4,1.4,34,0xffc9a0,x,.6,0);
for(let i=-9;i<=9;i+=2.6)box(1.8,3+Math.abs(i*7%5),1,0x41246d,i,1,-22);
const court=new THREE.Group();scene.children.filter(o=>o.isMesh).forEach(o=>court.add(o));scene.add(court);
const fuzz=ball(.22,0xe6ff3a,0,-9,0),ring=mesh(new THREE.TorusGeometry(.6,.08,8,32),0xffee33,0,-9,0);ring.rotation.x=Math.PI/2;
const hud=document.createElement('div');hud.id='hud';hud.innerHTML='<b></b><h2></h2>';document.body.appendChild(hud);
const goal=new THREE.Vector3(0,-9,0);
const shade=mesh(new THREE.CircleGeometry(.28,20),0x10243f,0,-9,0);shade.rotation.x=-Math.PI/2;
const trail=Array.from({length:8},(_,i)=>{const m=ball(.19*(1-i/10),0xf4ff9a,0,-9,0);m.material.transparent=true;m.material.opacity=.45*(1-i/8);return m});
mesh(new THREE.TorusGeometry(.222,.018,6,32),0xffffff,0,0,0,fuzz).rotation.y=.6;
const flash=mesh(new THREE.TorusGeometry(.4,.07,8,24),0xffffff,0,-9,0);flash.material.transparent=true;
let way=0,flashAt=-999;
function moveBall(){
  const age=(performance.now()-flashAt)/220;flash.scale.setScalar(1+age*2);flash.material.opacity=Math.max(0,1-age);
  const prev=fuzz.position.clone();
  if(fuzz.position.distanceTo(goal)>5){fuzz.position.copy(goal);trail.forEach(m=>m.position.copy(goal));return}
  fuzz.position.lerp(goal,.55);
  const dir=Math.sign(Math.round((fuzz.position.z-prev.z)*20));
  if(dir){if(way&&dir!==way){flash.position.copy(prev);flashAt=performance.now()}way=dir;fuzz.rotation.x+=dir*.35;}
  for(let i=trail.length-1;i>0;i--)trail[i].position.lerp(trail[i-1].position,.65);
  trail[0].position.copy(prev);
  const squash=fuzz.position.y<.5&&prev.distanceTo(fuzz.position)>.08;
  fuzz.scale.set(squash?1.3:1,squash?.7:1,squash?1.3:1);
  shade.position.set(fuzz.position.x,.04,fuzz.position.z);shade.scale.setScalar(Math.max(.4,1-fuzz.position.y/8));
}
function update(d){
  if(d.k!==K){K=d.k;court.scale.set(K,1,K);fit();}
  goal.set(d.ball[0],d.ball[1]+.22,d.ball[2]);
  ring.position.set(d.land?d.land.x:0,d.land?.06:-9,d.land?d.land.z:0);
  hud.children[0].textContent='Red  '+d.top+'  Blue';hud.children[1].textContent=d.mid;
}
function tag(text){
  const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');
  g.fillStyle='#2d174f';g.fillRect(0,0,256,64);g.fillStyle='#fff';g.font='bold 36px sans-serif';g.textAlign='center';g.fillText(text,128,45);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c)}));sp.scale.set(2.4,.6,1);sp.position.y=3.1;return sp;
}
function robot(p){
  const g=new THREE.Group(),c=p.team==='Red'?0xe8405f:0x2f7de0;
  const face=p.team==='Red'?-1:1,geo=new THREE.SphereGeometry(.72,28,22),v=geo.attributes.position;
  for(let i=0;i<v.count;i++){const y=v.getY(i),w=1-.17*y/.72;v.setXYZ(i,v.getX(i)*w,y*1.3,v.getZ(i)*w)}
  geo.computeVertexNormals();mesh(geo,0xfff1d6,0,1.35,0,g);
  for(const[r,h,y]of[[.54,.08,1.9],[.65,.13,.85]])mesh(new THREE.TorusGeometry(r,h,10,28),c,0,y,0,g).rotation.x=Math.PI/2;
  for(const x of[-.18,.18])ball(.085,0x2d174f,x,1.6,.64*face,g);
  g.legs=[-.3,.3].map(x=>box(.28,.5,.35,0x41246d,x,.25,0,g));
  g.arm=new THREE.Group();g.arm.position.set(.75,1.2,0);g.add(g.arm);
  box(.14,.14,.45,0xfff1d6,0,0,.22*face,g.arm);box(.11,.11,.5,0x2d174f,0,0,.65*face,g.arm);
  const head=new THREE.Group();head.position.z=1.33*face;head.rotation.y=Math.PI/2;g.arm.add(head);
  mesh(new THREE.TorusGeometry(.36,.055,8,28),c,0,0,0,head).scale.x=1.25;
  for(let i=-2;i<=2;i++){
    const o=i*.12;box(.012,.72*Math.sqrt(1-(o/.45)**2),.012,0xffffff,o,0,0,head);
    box(.9*Math.sqrt(1-(o/.36)**2),.012,.012,0xffffff,0,o,0,head);
  }
  g.swoosh=new THREE.Mesh(new THREE.RingGeometry(1.3,2.1,24,1,face<0?0:-2.4,2.4),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));
  g.swoosh.rotation.x=-Math.PI/2;g.swoosh.position.y=1.2;g.add(g.swoosh);
  g.add(tag(p.name));g.position.set(p.x,0,p.z);g.face=face;scene.add(g);return g;
}
const bots=new Map();
s.on('pos',d=>{const list=d.list;update(d);
  const seen=new Set();
  for(const p of list){
    const key=p.n+p.team;seen.add(key);
    if(!bots.has(key))bots.set(key,robot(p));
    const g=bots.get(key);
    (g.goal||(g.goal=new THREE.Vector3())).set(p.x,0,p.z);
    if(p.swing&&p.swing!==g.swing){g.swing=p.swing;g.start=performance.now();}
  }
  for(const[k,g]of bots)if(!seen.has(k)){scene.remove(g);bots.delete(k);}
});
s.on('state',g=>{if(g.phase==='lobby'){for(const r of bots.values())scene.remove(r);bots.clear();}});
(function draw(t){
  requestAnimationFrame(draw);
  const now=performance.now();
  moveBall();
  for(const g of bots.values()){
    let dx=0,dz=0;
    if(g.goal){
      dx=g.goal.x-g.position.x;dz=g.goal.z-g.position.z;
      const a=Math.hypot(dx,dz)>4?1:.35;g.position.x+=dx*a;g.position.z+=dz*a;
    }
    g.moving=Math.hypot(dx,dz)>.04;
    const near=fuzz.position.distanceTo(g.position)<6&&(fuzz.position.z-trail[2].position.z)*g.face<-.02;
    g.ready=(g.ready||0)+((near?1:0)-(g.ready||0))*.15;
    const run=g.moving?Math.sin(t/70):0,k=(now-(g.start??-999))/350,sw=k<1?Math.sin(k*Math.PI):0;
    g.legs.forEach((l,i)=>{l.position.z=(i?-run:run)*.3;l.position.y=.25+Math.max(0,i?run:-run)*.2});
    g.position.y=now<cheer?Math.abs(Math.sin(t/120+g.position.x))*.45:Math.abs(run)*.12;
    g.rotation.z=run*.05-dx*.25;g.rotation.x=dz*.25;g.rotation.y=(sw*.9-g.ready*.45)*g.face;
    g.arm.rotation.y=(k<1?-1.2+3.6*Math.sin(Math.min(1,k*1.3)*Math.PI/2)*(k<.75?1:(1-k)*4):-1.4*g.ready)*g.face;g.swoosh.material.opacity=sw*.55;g.arm.rotation.z=sw*.5*g.face;g.arm.rotation.x=g.moving&&!sw?run*.5:-sw*.6;
  }
  animateCrowd?.(t,now<cheer);
  gl.render(scene,cam);
})(0);
