// Keyboard player for the big screen. It joins the room like a phone does.
(()=>{
const pool=location.pathname.includes('pool'),held={};
let k=null,charge=0;
const bar=document.createElement('div');
bar.style.cssText='position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:5;text-align:center;text-shadow:0 1px 3px #000;font-size:15px';
const button=document.createElement('button'),help=document.createElement('div');
button.textContent='Play with keyboard / mouse';bar.append(help,button);document.body.appendChild(bar);
button.onclick=()=>{
  const code=document.getElementById('code').textContent;button.blur();
  if(k||!code)return;
  k=io(pool?'/pool':'/');
  k.emit('join',{code,id:'kb'+code,name:'Keyboard'},r=>{
    if(r.error){help.textContent=r.error;k.disconnect();k=null;return}
    button.hidden=true;
    k.on('state',g=>{if(g.balls){cue=g.balls.find(b=>b[0]===0);if(!g.moving)spin=g.spin}});
    help.textContent=pool?'Mouse aims; hold the left button, release to shoot; wheel curves. Keys: Left/Right aim, Q/E curve, Space shoot, Enter start.'
      :'Mouse: drag left button to hit, hold right button to move. Arrows or WASD move. Hold Space, release to hit (hold longer = harder). Enter start, R ready, M mode, N size, T team, Esc lobby.';
  });
};
const down=(...c)=>c.some(x=>held[x])?1:0;
const dirX=()=>down('ArrowRight','KeyD')-down('ArrowLeft','KeyA'),dirY=()=>down('ArrowDown','KeyS')-down('ArrowUp','KeyW');
let team='Red';
addEventListener('keydown',e=>{
  if(!k)return;
  if(e.code==='Space'||e.code.startsWith('Arrow')||e.code==='Enter')e.preventDefault();
  held[e.code]=true;
  if(e.repeat)return;
  if(e.code==='Space')charge=performance.now();
  if(e.code==='Enter'){k.emit('start');if(!pool)k.emit('again')}
  if(pool)return;
  if(e.code==='KeyR')k.emit('ready');
  if(e.code==='KeyM')k.emit('mode');
  if(e.code==='KeyN')k.emit('size');
  if(e.code==='KeyT'){team=team==='Red'?'Blue':'Red';k.emit('team',team)}
  if(e.code==='Escape')k.emit('lobby');
});
addEventListener('keyup',e=>{
  held[e.code]=false;
  if(!k)return;
  if(e.code==='Space'&&charge){
    const power=pool?Math.min(1,.1+(performance.now()-charge)/1200):Math.min(1,.25+(performance.now()-charge)/700);charge=0;
    if(pool)k.emit('shoot',power);else k.emit('hit',{x:dirX()*.65,power});
  }
  if(!pool&&!dirX()&&!dirY())k.emit('move',{x:0,y:0});
});
let spin=0,cue=null,press=null,walk=null;
const curve=d=>{spin=Math.max(-1,Math.min(1,spin+d));k.emit('spin',spin)};
addEventListener('keydown',e=>{if(k&&pool&&(e.code==='KeyQ'||e.code==='KeyE'))curve(e.code==='KeyQ'?-.1:.1)});
addEventListener('wheel',e=>{if(k&&pool)curve(Math.sign(e.deltaY)*.1)});
const onUI=e=>e.target.closest?.('button,a,input');
addEventListener('contextmenu',e=>{if(k)e.preventDefault()});
addEventListener('mousedown',e=>{
  if(!k||onUI(e))return;e.preventDefault();
  if(e.button===2&&!pool)walk={x:e.clientX,y:e.clientY};
  if(e.button===0){press={x:e.clientX,y:e.clientY,t:performance.now()};if(pool)charge=press.t}
});
addEventListener('mousemove',e=>{
  if(!k)return;
  if(walk){const l=Math.max(60,Math.hypot(e.clientX-walk.x,e.clientY-walk.y));k.emit('move',{x:(e.clientX-walk.x)/l,y:(e.clientY-walk.y)/l})}
  if(pool&&cue&&!press){
    const c=document.getElementById('c').getBoundingClientRect(),s=1080/c.width;
    k.emit('aimAt',Math.atan2((e.clientY-c.top)*s-40-cue[2],(e.clientX-c.left)*s-40-cue[1]));
  }
});
addEventListener('mouseup',e=>{
  if(!k)return;
  if(e.button===2){walk=null;if(!pool)k.emit('move',{x:0,y:0})}
  if(e.button!==0||!press)return;
  const dt=performance.now()-press.t,dx=e.clientX-press.x,dy=e.clientY-press.y,len=Math.hypot(dx,dy);
  if(pool){k.emit('shoot',Math.min(1,.1+dt/1200));charge=0}
  else k.emit('hit',len<20?{x:0,power:.4}:{x:dx/len,power:Math.max(0,Math.min(1,(len/Math.max(30,dt)/innerWidth*1000-.2)/1.5))});
  press=null;
});
setInterval(()=>{if(k&&pool&&charge)k.emit('power',Math.min(1,.1+(performance.now()-charge)/1200))},60);
addEventListener('blur',()=>{for(const c in held)held[c]=false;charge=0;if(k&&!pool)k.emit('move',{x:0,y:0})});
setInterval(()=>{
  if(!k)return;
  if(pool){if(dirX())k.emit('aim',dirX()*(down('ShiftLeft','ShiftRight')?.004:.03))}
  else if(dirX()||dirY())k.emit('move',{x:dirX(),y:dirY()});
},50);
})();
