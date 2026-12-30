// Mic Drop real-time party state. Audio stays in each player's browser; only game state is shared.
module.exports=function(io){
 const ns=io.of('/micdrop'),rooms=new Map();
 const clean=s=>String(s||'').trim().slice(0,40);
 function view(r){return {code:r.code,mode:r.mode,players:r.players.map(p=>({id:p.id,name:p.name,online:p.online,score:p.score})),queue:r.queue.map(x=>({...x})),current:r.current,track:r.track,phase:r.phase,votes:r.votes,notice:r.notice};}
 function send(r){ns.to(r.code).emit('state',view(r));}
 ns.on('connection',s=>{let room=null,player=null;
  s.on('screen',(d,ack)=>{let code;do code=String(Math.floor(1000+Math.random()*9000));while(rooms.has(code));room={code,mode:'solo',players:[],queue:[],current:null,track:null,phase:'lobby',votes:{},notice:'Choose a song to start.'};rooms.set(code,room);s.join(code);if(ack)ack({code});send(room);});
  s.on('join',(d,ack)=>{const r=rooms.get(String(d?.code||''));if(!r)return ack?.({error:'Mic Drop room not found. Return to the ERROR 404 lobby.'});const id=clean(d?.id);if(!id)return ack?.({error:'Player ID missing.'});let p=r.players.find(x=>x.id===id);if(!p){p={id,name:clean(d?.name)||'Singer',score:0,online:true};r.players.push(p)}p.online=true;p.sid=s.id;room=r;player=p;s.join(r.code);ack?.({joined:true});send(r);});
  s.on('mode',m=>{if(!room||!player)return;room.mode=m==='battle'?'battle':'solo';room.notice=room.mode==='battle'?'Battle mode: take turns and vote for performances.':'Solo mode: practise and beat your score.';send(room)});
  s.on('track',t=>{if(!room||!player)return;const type=t?.type==='youtube'?'youtube':'upload';room.track={type,title:clean(t?.title)||'Untitled track',url:String(t?.url||'').slice(0,2000),lyrics:String(t?.lyrics||'').slice(0,30000)};room.phase='ready';room.notice='Track selected: '+room.track.title;send(room)});
  s.on('queue',()=>{if(!room||!player||room.queue.some(x=>x.id===player.id)||room.current?.id===player.id)return;room.queue.push({id:player.id,name:player.name});send(room)});
  s.on('start',()=>{if(!room||!player)return;if(!room.queue.length&&room.mode==='solo')room.queue.push({id:player.id,name:player.name});if(!room.queue.length)return;const next=room.queue.shift();room.current=next;room.phase='singing';room.votes={};room.notice=next.name+' is on the mic!';send(room)});
  s.on('finish',d=>{if(!room||!player||room.current?.id!==player.id)return;const score=Math.max(0,Math.min(100,Math.round(Number(d?.score)||0)));player.score=score;room.phase='results';room.notice=player.name+' scored '+score+'/100';send(room)});
  s.on('vote',d=>{if(!room||!player||room.mode!=='battle'||room.phase!=='results'||room.current?.id===player.id)return;room.votes[player.id]=room.current.id;send(room)});
  s.on('next',()=>{if(!room||!player)return;room.current=null;room.phase='ready';room.notice='Next singer, take the mic.';send(room)});
  s.on('disconnect',()=>{if(!room||!player||player.sid!==s.id)return;player.online=false;send(room)});
 });
};
