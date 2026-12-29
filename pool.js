const QR=require('qrcode'),R=12,W=1000,H=500,HOLES=[[0,0],[500,-4],[1000,0],[0,500],[500,504],[1000,500]];
module.exports=(io,lanIP,PORT)=>{
  const nsp=io.of('/pool'),rooms={};
  function rack(g){
    const order=[1,9,2,10,8,3,11,4,12,5,13,6,14,7,15];let i=0;
    g.balls=[{n:0,x:250,y:250,vx:0,vy:0}];
    for(let c=0;c<5;c++)for(let j=0;j<=c;j++)g.balls.push({n:order[i++],x:700+c*21,y:250+(j-c/2)*24.5,vx:0,vy:0});
    Object.assign(g,{turn:0,group:[null,null],next:[0,0],spin:0,power:.5,moving:false,winner:null,angle:0,msg:'Break!'});
  }
  const type=n=>n<8?'solids':'stripes';
  const left=(g,t)=>g.balls.filter(b=>b.n&&b.n!==8&&!b.out&&type(b.n)===t).length;
  const team=(g,t)=>g.players.filter(p=>p.team===t);
  const shooter=g=>{const all=team(g,g.turn),on=all.filter(p=>p.online),l=on.length?on:all;return l[g.next[g.turn]%l.length]};
  function launch(g,power){
    const c=g.balls[0],v=200+Math.max(0,Math.min(1,power))*1700;
    c.vx=Math.cos(g.angle)*v;c.vy=Math.sin(g.angle)*v;g.curve=g.spin;g.first=null;g.potted=[];
  }
  // Runs the real physics on a copy, so the guide line matches the shot
  function preview(g){
    const t={balls:g.balls.map(b=>({...b})),angle:g.angle,spin:g.spin},cue=[],obj=[];let after=0,at=null,hitBall;
    launch(t,g.power);
    for(let i=0;i<1400&&after<130;i++){
      step(t,1/240);const c=t.balls[0];
      if(t.first!==null){
        if(!at){at=[c.x,c.y];hitBall=t.balls.find(b=>b.n===t.first)}
        after++;if(i%4===0)obj.push([hitBall.x,hitBall.y]);
      }
      if(i%4===0)cue.push([c.x,c.y]);
      if(c.out||(!c.vx&&!c.vy))break;
    }
    return{cue,obj,at};
  }
  const view=g=>({balls:g.balls.filter(b=>!b.out).map(b=>[b.n,b.x,b.y]),angle:g.angle,power:g.power,spin:g.spin,moving:g.moving,
    guide:g.started&&!g.moving&&!g.winner?preview(g):null,msg:g.msg,winner:g.winner,started:g.started,group:g.group,
    shooter:g.started?shooter(g)?.num:null,players:g.players.map(({num,name,team})=>({num,name,team}))});
  const send=g=>nsp.to(g.code).emit('state',view(g));
  function shoot(g,power){launch(g,power);g.moving=true;g.msg='';}
  function step(g,dt){
    const live=g.balls.filter(b=>!b.out);
    for(const b of live){
      const v=Math.hypot(b.vx,b.vy);
      if(!b.n&&g.first===null&&g.curve&&v>40){const a=g.curve*320*dt/v,vx=b.vx;b.vx-=b.vy*a;b.vy+=vx*a}
      b.x+=b.vx*dt;b.y+=b.vy*dt;
      const s=Math.hypot(b.vx,b.vy),k=s?Math.max(0,s-(130+s*.45)*dt)/s:0;b.vx*=k;b.vy*=k;
      if(HOLES.some(([x,y])=>Math.hypot(b.x-x,b.y-y)<28)){b.out=true;b.vx=b.vy=0;g.potted.push(b.n);continue}
      if(b.x<R||b.x>W-R){b.x=b.x<R?R:W-R;b.vx*=-.85}
      if(b.y<R||b.y>H-R){b.y=b.y<R?R:H-R;b.vy*=-.85}
    }
    for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){
      const a=live[i],b=live[j];if(a.out||b.out)continue;
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(!d||d>=2*R)continue;
      const nx=dx/d,ny=dy/d,push=(2*R-d)/2,u=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
      a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;
      if(u<=0)continue;
      if(!a.n&&g.first===null)g.first=b.n;
      a.vx-=u*.98*nx;a.vy-=u*.98*ny;b.vx+=u*.98*nx;b.vy+=u*.98*ny;
    }
  }
  function finish(g){
    g.moving=false;
    const me=g.turn,mine=g.group[me],cue=g.balls[0],eight=g.potted.includes(8);
    const before=mine?left(g,mine)+g.potted.filter(n=>n&&n!==8&&type(n)===mine).length:7;
    const foul=cue.out||g.first===null||(mine&&(before?g.first===8||type(g.first)!==mine:g.first!==8));
    if(eight){const w=mine&&!before&&!foul?me:1-me;g.winner=team(g,w).map(p=>p.name).join(' & ');g.msg=g.winner+' wins!';return}
    const first=g.potted.find(n=>n);
    if(!mine&&first&&!foul){g.group[me]=type(first);g.group[1-me]=type(first)==='solids'?'stripes':'solids'}
    const again=!foul&&g.potted.some(n=>n&&(!g.group[me]||type(n)===g.group[me]));
    if(cue.out)Object.assign(cue,{out:false,x:250,y:250,vx:0,vy:0});
    if(!again){g.next[me]++;g.turn=1-me}
    g.spin=0;g.power=.5;
    g.msg=(foul?'Foul! ':'')+shooter(g).name+"'s turn";
  }
  function cpu(g){
    const c=g.balls[0],t=g.group[g.turn];let best;
    for(const b of g.balls){
      if(!b.n||b.out||(t?(left(g,t)?b.n===8||type(b.n)!==t:b.n!==8):b.n===8))continue;
      for(const[px,py]of HOLES){
        const d=Math.hypot(px-b.x,py-b.y),gx=b.x-(px-b.x)/d*2*R,gy=b.y-(py-b.y)/d*2*R,e=Math.hypot(gx-c.x,gy-c.y);
        const cut=((gx-c.x)*(px-b.x)+(gy-c.y)*(py-b.y))/(e*d);
        const score=cut*900-d-e*.5;
        if(!best||score>best.score)best={score,gx,gy,d:d+e};
      }
    }
    g.angle=Math.atan2(best.gy-c.y,best.gx-c.x)+(Math.random()-.5)*.012;
    g.spin=0;shoot(g,Math.min(.9,.2+best.d/1400));
  }
  setInterval(()=>{
    for(const g of Object.values(rooms)){
      if(!g.started||g.winner)continue;
      if(g.moving){
        for(let i=0;i<8;i++)step(g,1/240);
        if(g.balls.every(b=>b.out||(!b.vx&&!b.vy)))finish(g);
        send(g);
      }else if(shooter(g).cpu){
        g.wait=(g.wait||0)+1;if(g.wait>45){g.wait=0;cpu(g);send(g)}
      }
    }
  },1000/30);
  nsp.on('connection',s=>{
    let g,me;
    s.on('screen',async ack=>{
      let code;do code=String(Math.floor(1000+Math.random()*9000));while(rooms[code]);
      g=rooms[code]={code,screen:s.id,players:[],started:false};rack(g);s.join(code);
      const base=String(process.env.PUBLIC_URL||`http://${lanIP()}:${PORT}`).replace(/\/$/,'');const url=`${base}/pool-pad.html?room=${code}`;
      ack({url,code,qr:await QR.toDataURL(url,{width:260,margin:1})});send(g);
    });
    s.on('join',(d,ack)=>{
      const r=rooms[d?.code];if(typeof ack!=='function')return;
      if(!r)return ack({error:'Room not found. Scan the QR code again.'});
      let p=r.players.find(x=>x.id===d.id);
      if(!p){
        if(r.players.length>=8)return ack({error:'Room full'});
        if(r.started&&!r.winner)return ack({error:'A game is running. Join when it ends.'});
        p={id:String(d.id),num:r.players.length+1,name:String(d.name||'Player').slice(0,12),team:r.players.length%2};r.players.push(p);
      }
      p.online=true;p.sid=s.id;g=r;me=p;s.join(g.code);ack({seat:p.num});send(g);
    });
    const myTurn=()=>me&&g.started&&!g.moving&&!g.winner&&shooter(g)===me;
    const set=(ev,fn)=>s.on(ev,v=>{if(myTurn()&&Number.isFinite(v)){fn(v);send(g)}});
    set('aim',v=>g.angle+=Math.max(-.3,Math.min(.3,v)));
    set('aimAt',v=>g.angle=v);
    set('spin',v=>g.spin=Math.max(-1,Math.min(1,v)));
    set('power',v=>g.power=Math.max(0,Math.min(1,v)));
    set('shoot',v=>{g.power=Math.max(0,Math.min(1,v));shoot(g,g.power)});
    s.on('start',()=>{
      if(!me||g.players.find(p=>p.online&&!p.cpu)!==me||(g.started&&!g.winner))return;
      if(!team(g,1).length)g.players.push({num:g.players.length+1,name:'CPU',cpu:true,online:true,team:1});
      rack(g);g.started=true;send(g);
    });
    s.on('disconnect',()=>{
      if(!g)return;
      if(g.screen===s.id){nsp.to(g.code).emit('closed');delete rooms[g.code]}
      else if(me&&me.sid===s.id){me.online=false;send(g)}
    });
  });
};
