const express=require('express'),http=require('http'),os=require('os'),QR=require('qrcode');
const app=express(),srv=http.createServer(app),io=require('socket.io')(srv),PORT=Number(process.env.PORT)||3000,rooms={};
const publicBase=()=>String(process.env.PUBLIC_URL||`http://${lanIP()}:${PORT}`).replace(/\/$/,'');
function lanIP(){
  if(process.env.HOST_IP)return process.env.HOST_IP;
  const a=[];
  for(const [n,l] of Object.entries(os.networkInterfaces()))for(const i of l)
    if(i.family==='IPv4'&&!i.internal){
      let s=/virtual|vethernet|vmware|vbox|wsl|vpn|tailscale/i.test(n)?-10:0;
      if(/wi-?fi|wlan/i.test(n))s+=5;
      if(i.address.startsWith('192.168.'))s+=2;
      a.push([s,i.address]);
    }
  return a.sort((x,y)=>y[0]-x[0])[0]?.[1]||'localhost';
}
app.use((q,r,n)=>{if(q.path==='/controller.html')console.log('Phone reached the server from',q.ip);n()});
app.get('/',(q,r)=>r.redirect('/hub.html'));
app.get('/healthz',(q,r)=>r.status(200).json({ok:true,app:'ERROR 404'}));
app.use(express.static(__dirname+'/public'));
require('./pool')(io,lanIP,PORT);
require('./cardgames')(io,lanIP,PORT);
// Shared party lobby used by the Game of Throws hub.
(()=>{
  const ns=io.of('/hub'),lobbies={};
  const send=g=>ns.to(g.code).emit('state',{code:g.code,players:g.players.map(p=>({id:p.id,name:p.name,online:p.online})),selectedGame:g.selectedGame||null,activeGame:g.activeGame||null,launchRequest:g.launchRequest||null});
  ns.on('connection',s=>{let lobby,player;
    s.on('screen',async ack=>{
      let code;do code=String(Math.floor(1000+Math.random()*9000));while(lobbies[code]);
      lobby=lobbies[code]={code,screen:s.id,players:[],selectedGame:null,activeGame:null};s.join(code);
      const url=`${publicBase()}/hub-pad.html?room=${code}`;
      if(typeof ack==='function')ack({code,url,qr:await QR.toDataURL(url,{width:320,margin:1})});send(lobby);
    });
    s.on('game:request',d=>{const target=lobby&&player&&player.online?lobby:(lobby&&lobby.screen===s.id?lobby:null);const allowed=['tennis','pool','uno','blackjack'];if(!target||!allowed.includes(d?.game))return;target.activeGame=null;target.selectedGame=null;target.launchRequest={game:d.game,nonce:Date.now()};send(target)});
    s.on('game:select',d=>{const target=lobbies[String(d?.lobbyCode||'')];const allowed=['tennis','pool','uno','blackjack'];if(!target||!allowed.includes(d?.game)||!/^[0-9]{4}$/.test(String(d?.code||'')))return;target.selectedGame={game:d.game,code:String(d.code)};target.activeGame=target.selectedGame;target.launchRequest=null;send(target)});
    s.on('game:start',d=>{const target=lobbies[String(d?.lobbyCode||'')];if(!target||!target.selectedGame)return;target.activeGame=target.selectedGame;send(target)});
    s.on('game:back',d=>{const target=lobbies[String(d?.lobbyCode||'')];if(!target)return;target.activeGame=null;target.selectedGame=null;send(target)});
    s.on('join',(d,ack)=>{
      if(typeof ack!=='function')return;const g=lobbies[String(d?.code||'')];
      if(!g)return ack({error:'Lobby not found. Scan the lobby QR again.'});
      const id=String(d?.id||'').slice(0,80);if(!id)return ack({error:'Please reconnect and try again.'});
      let p=g.players.find(x=>x.id===id);if(!p){if(g.players.length>=32)return ack({error:'Lobby is full (32 players).'});p={id,name:String(d?.name||'Player').trim().slice(0,16)||'Player'};g.players.push(p)}
      p.online=true;p.sid=s.id;lobby=g;player=p;s.join(g.code);ack({joined:true});send(g);
    });
    s.on('disconnect',()=>{if(!lobby)return;if(lobby.screen===s.id){ns.to(lobby.code).emit('closed');delete lobbies[lobby.code];return}if(player&&player.sid===s.id){player.online=false;send(lobby)}});
  });
})();
const count=(r,t)=>r.players.filter(p=>p.team===t).length;
const other=t=>t==='Red'?'Blue':'Red',side=t=>t==='Red'?1:-1,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rnd=a=>(Math.random()*2-1)*a;
const host=r=>r.players.find(p=>p.online);
const allReady=r=>r.players.every(p=>p===host(r)||!p.online||p.ready);
const everyone=r=>[...r.players,...(r.cpus||[])];
function send(r){
  io.to(r.code).emit('state',{phase:r.phase,bot:r.bot,hostN:host(r)?.n,over:r.over,mode:r.mode||'friends',size:r.size||1,allReady:allReady(r),
    players:r.players.map(({n,name,team,online,ready})=>({n,name,team,online,ready}))});
}
function place(r){
  const seat={Red:0,Blue:0};
  for(const p of everyone(r)){const d=side(p.team),i=seat[p.team]++;Object.assign(p,{slot:i,want:0,x:[-2,2,-4,4][i]*d*r.k,z:(i<2?10:6)*d*r.k,jx:0,jy:0});}
}
function newPoint(r,wait){
  place(r);
  const t=r.serveNo%2?'Blue':'Red',list=everyone(r).filter(p=>p.team===t);
  r.server=list[Math.floor(r.serveNo/2)%list.length];
  r.ball={x:0,y:1.2,z:0,vx:0,vy:0,vz:0};r.land=null;r.rally=0;r.stage='count';r.until=Date.now()+wait;
}
function match(r){
  r.k=[1,1,1,1.3,1.6][r.size||1];
  r.pts={Red:0,Blue:0};r.games={Red:0,Blue:0};r.gameNo=0;r.serveNo=0;r.over=null;r.note='';newPoint(r,3000);
}
function point(r,t,why){
  const o=other(t);r.pts[t]++;r.serveNo++;r.note=why+' Point '+t;
  if(r.pts[t]>=4&&r.pts[t]-r.pts[o]>=2){r.games[t]++;r.gameNo++;r.pts={Red:0,Blue:0};r.note='Game '+t;}
  if(r.games[t]>=3){r.over=t;r.stage='over';r.land=null;r.note=t+' team wins the match!';return send(r);}
  newPoint(r,2500);
}
function score(r){
  const a=r.pts.Red,b=r.pts.Blue,n=['0','15','30','40'];
  if(a>=3&&b>=3)return a===b?'Deuce':'Advantage '+(a>b?'Red':'Blue');
  return n[a]+' - '+n[b];
}
function shoot(r,p,tx,tz,T){
  const b=r.ball;
  for(;;T+=.1){
    b.vx=(tx-b.x)/T;b.vz=(tz-b.z)/T;b.vy=(4.9*T*T-b.y)/T;
    const t=-b.z/b.vz;
    if(t<0||t>T||b.y+b.vy*t-4.9*t*t>1.2||T>3)break;
  }
  r.land={x:tx,z:tz};r.last=p.team;r.bounces=0;r.stage='rally';r.rally++;r.note='';
  (r.cpus||[]).forEach(c=>c.miss=Math.random()<.04);
}
function hit(r,p){
  const now=Date.now();if(now-(p.swing||0)<350)return;p.swing=now;
  if(r.stage==='serve'&&p===r.server){const d=side(p.team);const a=p.cpu?null:p.aim;return shoot(r,p,a?a.x*3.5*r.k:rnd(3*r.k),-d*6*r.k,a?1.6-.5*a.power:1.3);}
  p.want=now+300;contact(r,p);
}
function contact(r,p){
  const d=side(p.team),k=r.k,b=r.ball;
  if(r.stage!=='rally'||r.last===p.team||b.z*d<0||b.y>3||Math.hypot(b.x-p.x,b.z-p.z)>2.2)return;
  p.want=0;
  const dz=(b.z-p.z)*d,timing=p.cpu?(Math.random()<.75?'Perfect':'Late'):dz<-.8?'Early':dz>.8?'Late':'Perfect';
  const good=timing==='Perfect';let aim=p.aim||{x:0,power:.4};
  if(p.cpu){
    const foe=everyone(r).find(q=>q.team!==p.team);
    aim={x:(foe&&foe.x>0?-1:1)*(.35+Math.random()*.3),power:.55+Math.random()*.35};
  }
  const tx=aim.x*6*k+rnd(good?.2:1.5),depth=clamp(.35+.6*aim.power+rnd(good?.02:.15),.3,1.08);
  shoot(r,p,tx,-d*11.9*k*depth,(1.65-.65*aim.power)*(good?1:1.15));
  r.note=p.name+': '+timing;
  if(p.sid)io.to(p.sid).emit('feedback',timing);
}
function step(r,p,speed){
  const d=side(p.team),k=r.k;
  p.x=clamp(p.x+(p.jx||0)*speed*k/30,-7.5*k,7.5*k);
  p.z=clamp(p.z+(p.jy||0)*speed*k/30,d>0?.8:-15*k,d>0?15*k:-.8);
}
function tick(r){
  const now=Date.now(),b=r.ball,k=r.k,s=r.server;
  if(r.stage==='count'&&now>r.until){r.stage='serve';r.until=now+(s.cpu||!s.online?1000:8000);}
  if(r.stage==='serve'){
    b.x=s.x+.7;b.z=s.z;b.y=1.3;
    if(now>r.until){s.swing=0;hit(r,s);}
  }
  const coming=c=>r.stage==='rally'&&r.last!==c.team;
  const dist=c=>Math.hypot(r.land.x-c.x,r.land.z-c.z);
  const chaser=(r.cpus||[]).filter(coming).sort((x,y)=>dist(x)-dist(y))[0];
  (r.cpus||[]).forEach((c,i)=>{
    const mine=c===chaser&&!r.players.some(p=>p.online&&p.team===c.team&&dist(p)<dist(c)),home=[-2,2,-4,4][c.slot]*side(c.team)*k;
    const tx=mine?r.land.x:home,tz=mine?r.land.z+side(c.team)*1.2:side(c.team)*(c.slot<2?9:6)*k;
    const dx=tx-c.x,dz=tz-c.z,l=Math.max(.5,Math.hypot(dx,dz));c.jx=dx/l;c.jy=dz/l;
    if(coming(c)&&!c.miss&&Math.hypot(b.x-c.x,b.z-c.z)<1.8)hit(r,c);
  });
  const all=everyone(r);all.forEach(p=>step(r,p,p.cpu?9:7));
  for(const a of all)for(const q of all){
    if(a===q||a.team!==q.team)continue;
    const dx=a.x-q.x||.01,dz=a.z-q.z,l=Math.hypot(dx,dz);
    if(l<1.5){const push=(1.5-l)/2/l;a.x+=dx*push;a.z+=dz*push;q.x-=dx*push;q.z-=dz*push;}
  }
  all.forEach(p=>{if(p.want>now)contact(r,p)});
  if(r.stage==='rally'){
    const dt=1/30;b.vy-=9.8*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
    if(b.y<=0){
      b.y=0;r.bounces++;
      if(r.bounces===1&&(Math.abs(b.x)>5.55*k||Math.abs(b.z)>11.95*k))point(r,other(r.last),'Out!');
      else if(r.bounces===2)point(r,r.last,'');
      else{b.vy*=-.75;b.vx*=.75;b.vz*=.75;}
    }
  }
}
io.on('connection',s=>{
  let room,me;
  s.on('screen',async ack=>{
    let code;do code=String(Math.floor(1000+Math.random()*9000));while(rooms[code]);
    room=rooms[code]={code,screen:s.id,phase:'lobby',players:[],bot:false,next:1};s.join(code);
    const url=`${publicBase()}/controller.html?room=${code}`;
    ack({code,url,qr:await QR.toDataURL(url,{width:320,margin:1})});send(room);
  });
  s.on('join',(d,ack)=>{
    if(typeof ack!=='function')return;
    const r=rooms[d?.code];
    if(!r)return ack({error:'Room not found. Scan the QR code on the big screen again.'});
    let p=r.players.find(x=>x.id===d.id);
    if(!p){
      if(r.players.length>=8)return ack({error:'Room full'});
      if(r.phase!=='lobby')return ack({error:'The match has started. Wait for the lobby.'});
      if(r.mode==='cpu'&&count(r,'Red')>=4)return ack({error:'Vs CPU holds 4 players. Ask the host to switch to Friends.'});
      const t=r.mode==='cpu'||count(r,'Red')<=count(r,'Blue')?'Red':'Blue';
      p={id:String(d.id),n:r.next++,name:String(d.name||'').trim().slice(0,12)||'Player',team:t};
      r.players.push(p);r.size=Math.max(r.size||1,count(r,t));
    }
    clearTimeout(p.timer);p.online=true;p.sid=s.id;room=r;me=p;s.join(r.code);ack({n:p.n});send(r);
  });

  s.on('team',t=>{
    if(!me||room.phase!=='lobby'||room.mode==='cpu'||!['Red','Blue'].includes(t)||count(room,t)>=4)return;
    me.team=t;room.size=Math.max(room.size||1,count(room,t));me.ready=false;room.bot=false;send(room);
  });
  const isHost=()=>me&&host(room)===me;
  s.on('mode',()=>{
    if(!isHost()||room.phase!=='lobby')return;
    if(room.mode!=='cpu'){if(room.players.length>4)return;room.mode='cpu';room.players.forEach(p=>p.team='Red');}
    else{room.mode='friends';room.players.forEach((p,i)=>p.team=i%2?'Blue':'Red');}
    room.size=Math.max(room.size||1,count(room,'Red'),count(room,'Blue'));room.players.forEach(p=>p.ready=false);room.bot=false;send(room);
  });
  s.on('size',()=>{
    if(!isHost()||room.phase!=='lobby')return;
    const min=Math.max(1,count(room,'Red'),count(room,'Blue')),cur=room.size||1;
    room.size=cur>=4?min:Math.max(min,cur+1);send(room);
  });
  s.on('ready',()=>{if(me&&room.phase==='lobby'){me.ready=!me.ready;send(room);}});
  s.on('start',()=>{
    if(!isHost()||room.phase!=='lobby'||!allReady(room))return;
    room.size=Math.max(room.size||1,count(room,'Red'),count(room,'Blue'));
    room.cpus=[];
    for(const team of ['Red','Blue'])for(let i=count(room,team);i<room.size;i++){
      const num=room.cpus.length+1;room.cpus.push({n:-num,name:'CPU '+num,cpu:true,online:true,team});
    }
    room.bot=room.cpus.length>0;room.phase='play';
    match(room);send(room);
  });
  s.on('again',()=>{if(isHost()&&room.over){match(room);send(room);}});
  s.on('lobby',()=>{if(isHost()){room.phase='lobby';room.bot=false;room.over=null;room.players.forEach(p=>p.ready=false);send(room);}});
  s.on('move',d=>{
    if(!me||room.phase!=='play')return;
    const x=Number(d?.x)||0,y=Number(d?.y)||0,l=Math.max(1,Math.hypot(x,y));me.jx=x/l;me.jy=y/l;
  });
  s.on('hit',d=>{
    if(!me||room.phase!=='play')return;
    me.aim={x:Math.max(-1,Math.min(1,Number(d?.x)||0)),power:Math.max(0,Math.min(1,Number(d?.power)||0))};
    hit(room,me);
  });
  s.on('disconnect',()=>{
    if(!room)return;
    if(room.screen===s.id){io.to(room.code).emit('closed');delete rooms[room.code];return;}
    if(!me||me.sid!==s.id)return;
    const r=room,p=me;p.online=false;p.jx=p.jy=0;send(r);
    const drop=()=>{
      if(r.phase!=='lobby'){p.timer=setTimeout(drop,60000);return;}
      r.players=r.players.filter(x=>x!==p);send(r);
    };
    p.timer=setTimeout(drop,60000);
  });
});
setInterval(()=>{
  for(const r of Object.values(rooms)){
    if(r.phase!=='play')continue;
    tick(r);
    const b=r.ball,t=Math.ceil((r.until-Date.now())/1000);
    const mp=['Red','Blue'].some(x=>r.games[x]===2&&r.pts[x]>=3&&r.pts[x]>r.pts[other(x)]);
    io.to(r.screen).volatile.emit('pos',{k:r.k,ball:[b.x,b.y,b.z],land:r.stage==='rally'&&!r.bounces?r.land:null,
      top:`Games ${r.games.Red} - ${r.games.Blue} | ${score(r)} | Rally ${r.rally}`+(mp&&!r.over?' | Match point':''),
      mid:r.stage==='count'?(r.note?r.note+' ':'')+t:r.stage==='serve'?r.server.name+' to serve: press HIT':r.note,
      list:everyone(r).map(({n,name,team,x,z,swing})=>({n,name,team,x,z,swing}))});
  }
},1000/30);
srv.on('error',e=>{console.error(e.code==='EADDRINUSE'?`Port ${PORT} is busy. Close the other game window and try again.`:e);process.exit(1);});
srv.listen(PORT,'0.0.0.0',()=>{
  console.log(`ERROR 404 running.\nBig screen: ${publicBase()}\nPhone lobby: ${publicBase()}/hub-pad.html`);
  if(process.argv.includes('--open')&&process.platform==='win32')require('child_process').exec(`start "" http://localhost:${PORT}/hub.html`);
});
