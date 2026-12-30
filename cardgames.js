const QR=require('qrcode');
module.exports=(io,lanIP,PORT)=>{
  const colors=['red','yellow','green','blue'];
  const makeDeck=()=>{const d=[];let id=0;for(const c of colors){d.push({id:id++,color:c,value:'0'});for(let n=1;n<=9;n++)for(let k=0;k<2;k++)d.push({id:id++,color:c,value:String(n)});for(const v of ['skip','reverse','+2'])for(let k=0;k<2;k++)d.push({id:id++,color:c,value:v});}for(let k=0;k<4;k++){d.push({id:id++,color:'wild',value:'wild'},{id:id++,color:'wild',value:'+4'});}return shuffle(d)};
  const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  const cardName=c=>c.color==='wild'?(c.value==='wild'?'Wild':'Wild +4'):`${c.color} ${c.value}`;
  const cardView=c=>({id:c.id,color:c.color,value:c.value,label:cardName(c)});
  function uno(){
    const ns=io.of('/uno'),rooms={};
    const send=g=>{if(!g||!Array.isArray(g.players))return;const discard=Array.isArray(g.discard)?g.discard:[];const top=discard[discard.length-1];ns.to(g.code).emit('state',{code:g.code,started:!!g.started,finished:!!g.finished,winner:g.winner,players:g.players.map((p,i)=>({name:p.name,online:!!p.online,cpu:!!p.cpu,count:Array.isArray(p.hand)?p.hand.length:0,turn:i===g.turn})),top:top?cardView(top):null,color:g.color,turn:g.players[g.turn]?.name,direction:g.direction,msg:g.msg,drawCount:Array.isArray(g.deck)?g.deck.length:0});for(const p of g.players)if(p.sid)ns.to(p.sid).emit('hand',{cards:(p.hand||[]).map(cardView),yourTurn:!!g.started&&!g.finished&&g.players[g.turn]===p,finished:!!g.finished});};
    const refill=g=>{if(g.deck.length)return;const top=g.discard.pop();g.deck=shuffle(g.discard);g.discard=[top]};
    const draw=(g,p,n=1)=>{for(let i=0;i<n;i++){refill(g);if(g.deck.length)p.hand.push(g.deck.pop())}};
    const next=(g,n=1)=>{g.turn=(g.turn+g.direction*n+g.players.length*2)%g.players.length};
    const playable=(g,c)=>c.color==='wild'||c.color===g.color||c.value===g.discard.at(-1).value;
    function start(g){g.deck=makeDeck();g.discard=[];g.players.forEach(p=>{p.hand=[];for(let i=0;i<7;i++)draw(g,p)});let c;do{c=g.deck.pop()}while(c.color==='wild');g.discard.push(c);g.color=c.color;g.turn=0;g.direction=1;g.started=true;g.finished=false;g.winner=null;g.msg='Game started. Match the color or number.';send(g);cpuTurn(g)}
    function cpuTurn(g){if(!g||!g.started||g.finished||!g.players[g.turn]?.cpu)return;clearTimeout(g.cpuTimer);g.cpuTimer=setTimeout(()=>{if(!g.started||g.finished||!g.players[g.turn]?.cpu)return;const p=g.players[g.turn],choice=p.hand.find(c=>playable(g,c));if(choice){const colors=['red','yellow','green','blue'];const counts=Object.fromEntries(colors.map(c=>[c,p.hand.filter(x=>x.color===c).length]));const color=choice.color==='wild'?colors.sort((a,b)=>counts[b]-counts[a])[0]:choice.color;applyPlay(g,p,choice,color)}else{draw(g,p);g.msg=p.name+' drew a card.';next(g);send(g);cpuTurn(g)}},850)}
    function applyPlay(g,p,c,color){const i=p.hand.findIndex(x=>x.id===c.id);if(i<0)return;p.hand.splice(i,1);if(c.color==='wild'&&colors.includes(color))g.color=color;else if(c.color!=='wild')g.color=c.color;g.discard.push(c);g.msg=p.name+' played '+cardName(c)+(c.color==='wild'?' — '+g.color:'');if(!p.hand.length){g.finished=true;g.winner=p.name;g.msg=p.name+' wins!';return send(g)}if(c.value==='skip'){next(g,2);g.msg+=' · next player skipped'}else if(c.value==='reverse'){g.direction*=-1;if(g.players.length===2)next(g,2);else next(g);g.msg+=' · direction reversed'}else if(c.value==='+2'){next(g);draw(g,g.players[g.turn],2);next(g);g.msg+=' · draw 2'}else if(c.value==='+4'){next(g);draw(g,g.players[g.turn],4);next(g);g.msg+=' · draw 4'}else next(g);send(g);cpuTurn(g)}
    ns.on('connection',s=>{let g,me;
      s.on('screen',async ack=>{let code;do code=String(1000+Math.floor(Math.random()*9000));while(rooms[code]);g=rooms[code]={code,screen:s.id,players:[],started:false,finished:false};s.join(code);const url=`${(process.env.PUBLIC_URL||`http://${lanIP()}:${PORT}`).replace(/\/$/,'')}/uno-pad.html?room=${code}`;ack({code,url,qr:await QR.toDataURL(url,{width:280,margin:1})});send(g)});
      s.on('join',(d,ack)=>{if(typeof ack!=='function')return;const r=rooms[d?.code];if(!r)return ack({error:'Room not found. Scan the QR code again.'});let p=r.players.find(x=>x.id===String(d.id));if(!p){if(r.started&&!r.finished)return ack({error:'Game already running.'});if(r.players.length>=8)return ack({error:'Room is full (8 players).'});p={id:String(d.id),name:String(d.name||'Player').trim().slice(0,14)||'Player',hand:[]};r.players.push(p)}p.online=true;p.sid=s.id;g=r;me=p;s.join(g.code);ack({seat:r.players.indexOf(p)+1});send(g)});
      s.on('start',()=>{if(!me||me!==g.players.find(p=>!p.cpu)||g.started&&!g.finished)return;const humans=g.players.filter(p=>!p.cpu);if(humans.length===1&&!g.players.some(p=>p.cpu))g.players.push({id:'cpu-uno',name:'CPU Dealer',cpu:true,online:true,hand:[]});if(g.players.length<2)return;start(g)});
      s.on('play',d=>{if(!g||!me||!g.started||g.finished||g.players[g.turn]!==me)return;const c=me.hand.find(x=>x.id===d?.id);if(!c||!playable(g,c))return;applyPlay(g,me,c,d?.color)});
      s.on('draw',()=>{if(!g||!me||!g.started||g.finished||g.players[g.turn]!==me)return;draw(g,me);g.msg=me.name+' drew a card';next(g);send(g);cpuTurn(g)});
      s.on('disconnect',()=>{if(!g)return;if(g.screen===s.id){ns.to(g.code).emit('closed');delete rooms[g.code];return}if(me&&me.sid===s.id&&me.online){me.online=false;me.sid=null;send(g)}});
    });
  }
  function blackjack(){
    const ns=io.of('/blackjack'),rooms={};let serial=1;
    const suits=['♠','♥','♦','♣'],values=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
    const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
    const fresh=()=>shuffle(suits.flatMap(suit=>values.map(value=>({id:serial++,suit,value}))));
    const score=hand=>{let total=0,aces=0;for(const c of hand){if(c.value==='A'){total+=11;aces++}else total+=['K','Q','J'].includes(c.value)?10:Number(c.value)}while(total>21&&aces){total-=10;aces--}return total};
    const natural=hand=>hand.length===2&&score(hand)===21;
    const viewCard=c=>({id:c.id,suit:c.suit,value:c.value,label:c.value+c.suit,red:c.suit==='♥'||c.suit==='♦'});
    const dealer=g=>g.players[g.dealerIndex]||null;
    const activePlayers=g=>g.players.filter((p,i)=>i!==g.dealerIndex&&p.bet>0);
    const totalExposure=g=>g.players.reduce((n,p,i)=>n+(i===g.dealerIndex?0:Math.ceil((p.bet||0)*1.5)),0);
    function send(g){
      if(!g)return;
      const d=dealer(g),reveal=g.phase==='settled';
      ns.to(g.code).emit('state',{
        code:g.code,phase:g.phase,started:g.phase==='playing'||g.phase==='dealer'||g.phase==='settled',finished:reveal,round:g.roundNo+1,
        dealerIndex:g.dealerIndex,nextDealerIndex:g.phase==='settled'&&g.players.length?(g.dealerIndex+1)%g.players.length:g.dealerIndex,dealerName:d?.name||'Waiting for dealer',nextDealerName:g.players[g.phase==='settled'&&g.players.length?(g.dealerIndex+1)%g.players.length:g.dealerIndex]?.name||'Waiting for dealer',dealerPoints:d?.points||0,
        dealer:(g.dealerHand||[]).map((c,i)=>reveal||i===0?viewCard(c):{hidden:true}),dealerScore:reveal?score(g.dealerHand||[]):null,
        players:g.players.map((p,i)=>({id:p.id,name:p.name,online:!!p.online,cpu:!!p.cpu,points:p.points,bet:p.bet||0,cardCount:(p.hand||[]).length,turn:g.phase==='playing'&&i===g.turn,isDealer:i===g.dealerIndex,ready:!!p.ready,done:!!p.done,result:p.result||'',score:reveal?score(p.hand||[]):null})),
        turn:g.players[g.turn]?.name||'',msg:g.msg,minBet:10,exposure:totalExposure(g),dealerAvailable:d?.points||0
      });
      for(const p of g.players)if(p.sid)ns.to(p.sid).emit('hand',{
        yourTurn:g.phase==='playing'&&g.players[g.turn]===p,finished:reveal,phase:g.phase,isDealer:g.players[g.phase==='settled'&&g.players.length?(g.dealerIndex+1)%g.players.length:g.dealerIndex]===p,
        points:p.points,bet:p.bet||0,cards:(p.hand||[]).map(viewCard),score:score(p.hand||[]),result:p.result||'',dealerName:g.phase==='settled'?(g.players[g.players.length?(g.dealerIndex+1)%g.players.length:g.dealerIndex]?.name||'Waiting for dealer'):(d?.name||'Waiting for dealer'),round:g.roundNo+1,
        canStart:(g.phase==='waiting'||g.phase==='settled')&&(g.players.length>=2&&(g.players[g.phase==='settled'&&g.players.length?(g.dealerIndex+1)%g.players.length:g.dealerIndex]===p||g.players[g.phase==='settled'&&g.players.length?(g.dealerIndex+1)%g.players.length:g.dealerIndex]?.cpu)||g.players.filter(x=>!x.cpu).length===1&&!g.players.some(x=>x.cpu)),
        canDeal:g.phase==='betting'&&g.players[g.dealerIndex]===p&&g.players.every((x,i)=>i===g.dealerIndex||x.points<=0||x.ready),
        canBet:g.phase==='betting'&&g.players[g.dealerIndex]!==p&&p.points>0
      });
    }
    function beginBetting(g){
      if(g.phase==='settled'&&g.players.length)g.dealerIndex=(g.dealerIndex+1)%g.players.length;
      if(g.players.length<2){g.msg='At least two players are needed.';return send(g)}
      const d=dealer(g);if(d?.cpu&&d.points<1000)d.points=100000;if(!d||d.points<=0){g.msg='The dealer needs points. Top up before opening the table.';return send(g)}
      g.phase='betting';g.turn=-1;g.dealerHand=[];
      for(let i=0;i<g.players.length;i++){const p=g.players[i];p.bet=0;p.ready=i===g.dealerIndex||p.points<=0;p.hand=[];p.done=false;p.result='';}
      cpuBet(g);g.msg=d.name+' is dealing. Everyone else, place your bets or sit out.';send(g)
    }
    function nextPlayer(g){
      let i=g.turn+1;
      while(i<g.players.length&&(i===g.dealerIndex||!g.players[i].bet||g.players[i].done))i++;
      if(i<g.players.length){g.turn=i;g.msg=g.players[i].name+' — your turn';send(g);cpuAct(g)}else settle(g);
    }
    function settle(g){
      g.phase='dealer';
      while(score(g.dealerHand)<17&&g.deck.length)g.dealerHand.push(g.deck.pop());
      const ds=score(g.dealerHand),dn=natural(g.dealerHand),d=dealer(g);let dealerChange=0;
      for(let i=0;i<g.players.length;i++){
        if(i===g.dealerIndex)continue;const p=g.players[i];if(!p.bet)continue;
        const ps=score(p.hand),pn=natural(p.hand);let profit=0,returned=0;
        if(ps>21){p.result='BUST · lost '+p.bet+' pts';dealerChange+=p.bet;}
        else if(pn&&dn){returned=p.bet;p.result='PUSH · bet returned';}
        else if(dn){p.result='DEALER BLACKJACK · lost '+p.bet+' pts';dealerChange+=p.bet;}
        else if(pn){profit=Math.floor(p.bet*1.5);returned=p.bet+profit;p.result='BLACKJACK · +'+profit+' pts';dealerChange-=profit;}
        else if(ds>21||ps>ds){profit=p.bet;returned=p.bet+profit;p.result=(ds>21?'DEALER BUST · ':'WIN · +')+(ds>21?'+'+profit+' pts':profit+' pts');dealerChange-=profit;}
        else if(ps===ds){returned=p.bet;p.result='PUSH · bet returned';}
        else{dealerChange+=p.bet;p.result='DEALER WINS · lost '+p.bet+' pts';}
        p.points+=returned;
      }
      d.points=Math.max(0,d.points+dealerChange);g.phase='settled';g.turn=-1;g.msg='Round '+(g.roundNo+1)+' complete. '+d.name+' was the dealer.';g.roundNo++;send(g);
    }
    function deal(g){
      const d=dealer(g);if(g.phase!=='betting'||!d||g.players.some((p,i)=>i!==g.dealerIndex&&p.points>0&&!p.ready))return;
      if(!g.players.some((p,i)=>i!==g.dealerIndex&&p.bet>0)){g.msg='At least one player must place a bet.';return send(g)}
      g.deck=fresh();g.dealerHand=[g.deck.pop(),g.deck.pop()];g.phase='playing';
      for(let i=0;i<g.players.length;i++){
        const p=g.players[i];if(i===g.dealerIndex||!p.bet)continue;
        p.hand=[g.deck.pop(),g.deck.pop()];p.done=natural(p.hand);p.result=p.done?'Blackjack':'';
      }
      g.turn=-1;g.msg='Cards are dealt. Good luck.';if(natural(g.dealerHand)){g.players.forEach((p,i)=>{if(i!==g.dealerIndex&&p.bet)p.done=true});settle(g)}else nextPlayer(g);
    }
    function cpuAct(g){if(!g||g.phase!=='playing')return;const p=g.players[g.turn];if(!p?.cpu)return;clearTimeout(g.cpuTimer);g.cpuTimer=setTimeout(()=>{if(g.phase!=='playing'||g.players[g.turn]!==p)return;const total=score(p.hand);if(total<17&&g.deck.length){p.hand.push(g.deck.pop());g.msg=p.name+' hits.';if(score(p.hand)>=21){p.done=true;p.result=score(p.hand)>21?'BUST':'Stand';nextPlayer(g)}else{send(g);cpuAct(g)}}else{p.done=true;p.result='Stand';g.msg=p.name+' stands.';nextPlayer(g)}},700)}
    function cpuBet(g){const p=g.players.find((x,i)=>i!==g.dealerIndex&&x.cpu);if(!p)return;if(p.points<1000)p.points=100000;p.bet=Math.min(p.points,Math.max(10,Math.min(100,Math.floor(p.points/10)*10)));p.points-=p.bet;p.ready=true;}
    ns.on('connection',s=>{let g,me;
      s.on('screen',async ack=>{let code;do code=String(1000+Math.floor(Math.random()*9000));while(rooms[code]);g=rooms[code]={code,screen:s.id,players:[],phase:'waiting',roundNo:0,dealerIndex:0,deck:[],dealerHand:[],turn:-1,msg:'Waiting for players to join.'};s.join(code);const url=`${(process.env.PUBLIC_URL||`http://${lanIP()}:${PORT}`).replace(/\/$/,'')}/blackjack-pad.html?room=${code}`;if(typeof ack==='function')ack({code,url,qr:await QR.toDataURL(url,{width:280,margin:1})});send(g)});
      s.on('join',(d,ack)=>{
        if(typeof ack!=='function')return;const r=rooms[d?.code];if(!r)return ack({error:'Room not found. Scan the lobby QR again.'});
        const id=String(d?.id||'').slice(0,80);if(!id)return ack({error:'Player ID missing.'});let p=r.players.find(x=>x.id===id);
        if(!p){if(!['waiting','settled'].includes(r.phase))return ack({error:'A round is in progress. Join after this round.'});if(r.players.some(x=>x.cpu)){r.players=r.players.filter(x=>!x.cpu);r.dealerIndex=0;}if(r.players.length>=5)return ack({error:'Table is full (5 players).'});const points=Math.floor(Number(d?.points));if(!Number.isFinite(points)||points<100||points>1000000)return ack({error:'Choose a starting stack from 100 to 1,000,000 points.'});p={id,name:String(d?.name||'Player').trim().slice(0,14)||'Player',points,bet:0,hand:[],result:'',ready:false,done:false};r.players.push(p);if(r.players.length===1)r.dealerIndex=0;}
        p.online=true;p.sid=s.id;g=r;me=p;s.join(r.code);ack({seat:r.players.indexOf(p)+1,points:p.points});send(g);
      });
      s.on('start',()=>{if(!g||!me||!['waiting','settled'].includes(g.phase))return;if(g.players.filter(p=>!p.cpu).length===1&&!g.players.some(p=>p.cpu)){g.players.push({id:'cpu-blackjack',name:'CPU Dealer',cpu:true,online:true,points:100000,bet:0,hand:[],result:'',ready:false,done:false});g.dealerIndex=1;}const expected=g.phase==='settled'&&g.players.length?(g.dealerIndex+1)%g.players.length:g.dealerIndex;if(g.players[expected]!==me&&!g.players[expected]?.cpu)return;beginBetting(g)});
      s.on('bet',(d,ack)=>{
        const fail=m=>{if(typeof ack==='function')ack({error:m})};if(!g||!me||g.phase!=='betting'||dealer(g)===me)return fail('You cannot bet in the dealer seat.');
        const amount=Math.floor(Number(d?.amount));if(!Number.isFinite(amount)||amount<10)return fail('Minimum bet is 10 points.');
        const old=me.bet||0;me.points+=old;const dealerPlayer=dealer(g);const total=totalExposure(g)-Math.ceil(old*1.5)+Math.ceil(amount*1.5);
        if(amount>me.points){me.points-=old;return fail('Your stack is too small for that bet.');}
        if(total>dealerPlayer.points){me.points-=old;return fail('Dealer stack cannot cover this table exposure. Lower the bet or ask the dealer to top up.');}
        me.points-=amount;me.bet=amount;me.ready=true;g.msg=me.name+' wagered '+amount+' points.';send(g);if(dealer(g)?.cpu)setTimeout(()=>deal(g),350);if(typeof ack==='function')ack({ok:true,points:me.points});
      });
      s.on('sitout',()=>{if(!g||!me||g.phase!=='betting'||dealer(g)===me)return;me.bet=0;me.ready=true;g.msg=me.name+' is sitting out this round.';send(g);if(dealer(g)?.cpu)setTimeout(()=>deal(g),350)});
      s.on('deal',()=>{if(!g||!me||dealer(g)!==me)return;deal(g)});
      s.on('hit',()=>{if(!g||!me||g.phase!=='playing'||g.players[g.turn]!==me||me.done)return;me.hand.push(g.deck.pop());g.msg=me.name+' hits.';if(score(me.hand)>=21){me.done=true;if(score(me.hand)>21)me.result='BUST';nextPlayer(g)}else send(g)});
      s.on('stand',()=>{if(!g||!me||g.phase!=='playing'||g.players[g.turn]!==me||me.done)return;me.done=true;me.result='Stand';g.msg=me.name+' stands.';nextPlayer(g)});
      s.on('topup',(d,ack)=>{const amount=Math.floor(Number(d?.amount));if(!g||!me)return;if(!Number.isFinite(amount)||amount<100||amount>1000000){if(typeof ack==='function')ack({error:'Top up must be between 100 and 1,000,000 points.'});return}me.points+=amount;g.msg=me.name+' added '+amount+' points to their stack.';send(g);if(typeof ack==='function')ack({ok:true,points:me.points})});
      s.on('disconnect',()=>{if(!g)return;if(g.screen===s.id){ns.to(g.code).emit('closed');delete rooms[g.code];return}if(me&&me.sid===s.id){me.online=false;me.sid=null;if(g.phase==='playing'&&g.players[g.turn]===me){me.done=true;me.result='Disconnected · stood';g.msg=me.name+' disconnected and stood.';nextPlayer(g)}else send(g)}});
    });
  }
  uno();blackjack();
};
