// Crowd, umpire, sunset and sound
const fans=[],hues=[0xffe08a,0x55e0c0,0xff8ab5,0x9d7cff,0xffa04d,0x6fc3ff];
const head=new THREE.SphereGeometry(.3,10,8),torso=new THREE.CylinderGeometry(.22,.36,.6,10);
for(const side of[-1,1])for(let row=0;row<2;row++){
  box(1,.5+row*.7,32,0x6b3b72,side*(8.7+row),(.5+row*.7)/2,0,court);
  for(let z=-14;z<=14;z+=1.6){
    const f=new THREE.Group(),c=hues[fans.length%hues.length],y=.5+row*.7;
    mesh(torso,c,0,.3,0,f);mesh(head,0xf4f1ff,0,.85,0,f);
    f.position.set(side*(8.7+row),y,z+row*.6);f.base=y;court.add(f);fans.push(f);
  }
}
const ump=new THREE.Group();ump.position.set(-7.9,0,0);court.add(ump);
for(const x of[-.4,.4])for(const z of[-.4,.4])box(.1,2,.1,0xffffff,x,1,z,ump);
box(1,.15,1,0xffffff,0,2,0,ump);ball(.4,0x333355,0,2.45,0,ump);ball(.34,0xf4f1ff,0,3.05,0,ump);box(.8,.12,.8,0xe8405f,0,3.4,0,ump);
const sunDisc=new THREE.Mesh(new THREE.CircleGeometry(5,40),new THREE.MeshBasicMaterial({color:0xffc56b}));sunDisc.position.set(14,4,-40);scene.add(sunDisc);
animateCrowd=(t,happy)=>fans.forEach((f,i)=>{f.position.y=f.base+Math.abs(Math.sin(t/(happy?110:600)+i))*(happy?.5:.07)});

let audio=new AudioContext();
const button=document.getElementById('snd');
const label=()=>button.textContent=!audio?'Turn sound on':audio.state==='running'?'Turn sound off':'Sound on: click the page once';
audio.onstatechange=label;label();
for(const type of['pointerdown','keydown'])addEventListener(type,e=>{if(e.target!==button)audio?.resume()});
button.onclick=()=>{
  if(audio&&audio.state!=='running')audio.resume();
  else if(audio){audio.close();audio=null;speechSynthesis?.cancel();}
  else{audio=new AudioContext();audio.onstatechange=label;}
  label();button.blur();
};
function tone(freq,len,type='sine',vol=.25){
  if(!audio)return;
  const o=audio.createOscillator(),g=audio.createGain(),now=audio.currentTime;
  o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(vol,now);g.gain.exponentialRampToValueAtTime(.001,now+len);
  o.connect(g).connect(audio.destination);o.start();o.stop(now+len);
}
function applause(len){
  if(!audio)return;
  const n=audio.sampleRate*len,b=audio.createBuffer(1,n,audio.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/n)*(Math.random()<.3?1:.3);
  const src=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();
  src.buffer=b;f.type='bandpass';f.frequency.value=1200;g.gain.value=.35;src.connect(f).connect(g).connect(audio.destination);src.start();
}
let rally=0,y1=0,y2=0,last='',size=1;
s.on('pos',d=>{
  if(d.k!==size){size=d.k;for(const f of[...fans,ump])f.scale.set(1/size,1,1/size);}
  const r=Number(d.top.match(/Rally (\d+)/)?.[1]||0),y=d.ball[1];
  if(r>rally)tone(320,.09,'triangle',.5);
  if(y1<y2&&y>y1&&y1<.5)tone(150,.08);
  rally=r;y2=y1;y1=y;
  const count=d.mid.match(/\d$/)?.[0],text=d.mid.replace(/ ?\d$/,'');
  if(count&&d.mid!==last)tone(660,.12,'square',.1);
  if(text!==last.replace(/ ?\d$/,'')&&/Point|Game|wins/.test(text)){
    cheer=performance.now()+2000;applause(2);
    if(audio&&window.speechSynthesis)speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }
  last=d.mid;
});
