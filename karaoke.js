const QR=require('qrcode');
module.exports=(io,lanIP,PORT)=>{
  const ns=io.of('/karaoke'),rooms={};
  ns.on('connection',s=>{
    let g,name;
    s.on('screen',async ack=>{
      let code;do code=String(Math.floor(1000+Math.random()*9000));while(rooms[code]);
      g=rooms[code]={screen:s.id,code,state:null};s.join(code);
      const base=String(process.env.PUBLIC_URL||`http://${lanIP()}:${PORT}`).replace(/\/$/,'');
      ack({code,qr:await QR.toDataURL(`${base}/karaoke-pad.html?room=${code}`,{width:240,margin:1})});
    });
    s.on('state',v=>{if(g&&g.screen===s.id){g.state=v;s.to(g.code).emit('state',v)}});
    s.on('join',(d,ack)=>{
      if(typeof ack!=='function')return;
      const r=rooms[d?.code];if(!r)return ack({error:'Room not found. Scan the QR code again.'});
      g=r;name=String(d.name||'Player').slice(0,14);s.join(g.code);ack({ok:true});if(g.state)s.emit('state',g.state);
    });
    s.on('do',d=>{if(g&&name&&['add','play','skip','cheer','finish'].includes(d?.a))ns.to(g.screen).emit('do',{a:d.a,song:Number(d.song)||0,name})});
    s.on('mic',v=>{if(g&&name&&g.screen)ns.to(g.screen).emit('mic',{name,level:Math.max(0,Math.min(100,Number(v)||0))})});
    s.on('disconnect',()=>{if(g&&g.screen===s.id){ns.to(g.code).emit('closed');delete rooms[g.code]}});
  });
};
