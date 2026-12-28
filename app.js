import {Chess} from './chess.js';
import {snap,moved} from './extras.js';
import BOOK from './book.js';
import {parseGame,classify,gameAccuracy,CLASSES} from './analysis.js';
import {Engine} from './engine.js';
import {playLine,describe,whyBest,whyPlayed} from './explain.js';

const $=id=>document.getElementById(id);
const store={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
const engine=new Engine();
let screen='home', run=0, result=null, names={}, ply=0, flipped=false, busy=Promise.resolve();

const SAMPLE=`[White "Paul Morphy"]
[Black "Duke and Count"]
1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

function show(s){
  screen=s;stopSim();
  for(const id of ['home','input','progress','result'])$(id).hidden=id!==s;
  $('back').hidden=s==='home';$('flip').hidden=true;document.querySelector('h1').textContent='Move Check';
  window.scrollTo(0,0);
}
// Called by the Android back button. Returns false when the app should close.
window.goBack=()=>{
  if(screen==='result'&&!$('review').hidden){if(sim||quiz||ex)go(ply);else showReport();return true;}
  if(!$('promo').hidden){$('promo').hidden=true;return true;}
  if(screen==='home')return false;
  if(screen==='progress')cancel();
  show('home');return true;
};
$('back').onclick=()=>window.goBack();

/* ---------- board ---------- */
function drawBoard(el,fen,{flip=false,last,badge,arrow,sel,dots=[],tap}={}){
  const g=new Chess(fen), files='abcdefgh';
  const before=snap(el);
  el.innerHTML='';
  const pos=sq=>{let x=files.indexOf(sq[0]),y=8-+sq[1];return flip?[7-x,7-y]:[x,y];};
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    const f=flip?7-x:x, r=flip?y+1:8-y, sq=files[f]+r;
    const d=document.createElement('div');
    d.className='sq '+((x+y)%2?'d':'l');d.dataset.sq=sq;
    if(last&&(last[0]===sq||last[1]===sq))d.classList.add('hl');
    if(sel===sq)d.classList.add('sel');
    if(dots.includes(sq))d.classList.add('dot');
    if(x===0)d.insertAdjacentHTML('beforeend',`<span class="co">${r}</span>`);
    if(y===7)d.insertAdjacentHTML('beforeend',`<span class="co f">${files[f]}</span>`);
    const p=g.get(sq);
    if(p)d.insertAdjacentHTML('beforeend',`<div class="pc ${p.color}${p.type.toUpperCase()}"></div>`);
    if(badge&&badge.sq===sq){const c=CLASSES[badge.cls];d.insertAdjacentHTML('beforeend',`<span class="badge" style="background:${c.color}">${c.sym}</span>`);}
    if(tap)d.onclick=()=>tap(sq);
    el.appendChild(d);
  }
  if(arrow){
    const [a,b]=[arrow.slice(0,2),arrow.slice(2,4)].map(s=>pos(s).map(v=>v+.5));
    el.insertAdjacentHTML('beforeend',`<svg viewBox="0 0 8 8"><defs><marker id="h" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="2.6" markerHeight="2.6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#15803d"/></marker></defs><line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#15803d" stroke-width=".18" opacity=".8" marker-end="url(#h)"/></svg>`);
  }
  moved(el,before,g);
}

/* ---------- enter moves on the board ---------- */
let entry=new Chess(), selected=null, inFlip=false;
function drawEntry(){
  const h=entry.history({verbose:true}), lm=h[h.length-1];
  const dots=selected?entry.moves({square:selected,verbose:true}).map(m=>m.to):[];
  drawBoard($('inBoard'),entry.fen(),{flip:inFlip,sel:selected,dots,last:lm&&[lm.from,lm.to],tap});
  $('inStatus').textContent=entry.isCheckmate()?'Checkmate':entry.isDraw()?'Draw':(entry.turn()==='w'?'White':'Black')+' to move';
  $('inMoves').textContent=entry.history().map((m,i)=>(i%2?'':(i/2+1)+'. ')+m).join(' ');
}
function tap(sq){
  if(selected){
    const c=entry.moves({square:selected,verbose:true}).filter(m=>m.to===sq);
    if(c.length){
      const from=selected;selected=null;
      if(c[0].promotion)return promote(from,sq);
      entry.move({from,to:sq});return drawEntry();
    }
  }
  const p=entry.get(sq);
  selected=p&&p.color===entry.turn()?sq:null;
  drawEntry();
}
function pickPromotion(color,choose){
  const box=$('promo').firstChild;box.innerHTML='';
  for(const t of 'qrbn'){
    const b=document.createElement('button');
    b.innerHTML=`<div class="pc ${color}${t.toUpperCase()}"></div>`;
    b.onclick=()=>{$('promo').hidden=true;choose(t);};
    box.appendChild(b);
  }
  $('promo').hidden=false;
}
const promote=(from,to)=>pickPromotion(entry.turn(),t=>{entry.move({from,to,promotion:t});drawEntry();});
$('enter').onclick=()=>{
  entry=new Chess();selected=null;
  if($('pgn').value.trim()){
    try{for(const m of parseGame($('pgn').value).moves){
      if(!entry.history().length&&m.before!==entry.fen())entry=new Chess(m.before);
      entry.move(m.san);
    }}catch(e){$('err').textContent=e.message;return;}
  }
  $('err').textContent='';show('input');drawEntry();
};
$('undo').onclick=()=>{entry.undo();selected=null;drawEntry();};
$('inFlip').onclick=()=>{inFlip=!inFlip;drawEntry();};
$('done').onclick=()=>{$('pgn').value=entry.history().length?entry.pgn():'';store.set('pgn',$('pgn').value);show('home');};

/* ---------- home ---------- */
$('pgn').value=store.get('pgn')||'';
$('pgn').oninput=()=>{store.set('pgn',$('pgn').value);$('err').textContent='';};
$('sample').onclick=()=>{$('pgn').value=SAMPLE;$('pgn').oninput();};
$('clear').onclick=()=>{$('pgn').value='';$('pgn').oninput();};
$('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  if(f.size>200000){$('err').textContent='That file is too large. Use a file with one game.';return;}
  const text=await f.text();
  const games=text.split(/(?=\[Event )/).filter(s=>s.trim());
  $('pgn').value=(games[0]||'').trim();$('pgn').oninput();
  if(games.length>1)$('err').textContent=`The file has ${games.length} games. Loaded the first one.`;
  e.target.value='';
};

/* ---------- analysis ---------- */
function cancel(){run++;engine.stop();}
$('cancel').onclick=()=>window.goBack();
$('go').onclick=async()=>{
  let game;
  try{game=parseGame($('pgn').value);}catch(e){$('err').textContent=e.message;return;}
  $('err').textContent='';
  const me=++run, [depth,ms]=$('depth').value.split(',').map(Number);
  show('progress');$('bar').value=0;$('pText').textContent='Starting engine…';
  await busy; if(me!==run)return;
  let done; busy=new Promise(r=>done=r);
  try{
    await engine.init();
    const fens=[game.moves[0].before,...game.moves.map(m=>m.after)], positions=[];
    for(let i=0;i<fens.length;i++){
      if(me!==run)return;
      $('pText').textContent=`Analyzing move ${Math.min(i+1,game.moves.length)} of ${game.moves.length}…`;
      $('bar').value=i/fens.length;
      const g=new Chess(fens[i]);
      if(g.isGameOver())positions.push({lines:[{score:g.isCheckmate()?{mate:-0}:{cp:0},move:''}]});
      else positions.push(await engine.evaluate(fens[i],depth,ms));
    }
    if(me!==run)return;
    result=classify(game.moves,positions,BOOK);
    game.positions=positions;game.strength=[depth,Math.min(ms,2500)];
    names=game;ply=0;showResult();
  }catch(e){
    if(me===run){show('home');$('err').textContent='Analysis failed: '+e.message;}
  }finally{done();}
};

/* ---------- results ---------- */
const fmtEval=e=>e.mate!==undefined?(e.mate===0?(e.win===100?'1-0':'0-1'):(e.mate>0?'+':'-')+'M'+Math.abs(e.mate)):(e.cp>0?'+':'')+(e.cp/100).toFixed(2);
const tag=k=>`<span class="tag" style="background:${CLASSES[k].color}">${CLASSES[k].sym}</span>`;

function showResult(){
  const ms=result.moves, by=c=>ms.filter(m=>m.color===c);
  $('wName').textContent=names.white;$('bName').textContent=names.black;
  for(const [id,c] of [['wAcc','w'],['bAcc','b']]){const a=gameAccuracy(by(c));$(id).textContent=a===null?'–':a.toFixed(1);}
  $('opening').textContent=result.opening?'Opening: '+result.opening:'';
  $('counts').innerHTML=Object.keys(CLASSES).map(k=>{const n=c=>`<td style="color:${CLASSES[k].color}">${by(c).filter(m=>m.cls===k).length}</td>`;
    return `<tr>${n('w')}<td>${tag(k)}${CLASSES[k].label}</td>${n('b')}</tr>`;}).join('');
  const list=$('list');list.innerHTML='';
  const startNo=+ms[0].before.split(' ')[5], blackFirst=ms[0].color==='b';
  ms.forEach((m,i)=>{
    if(m.color==='w'||i===0)list.insertAdjacentHTML('beforeend',`<span class="no">${startNo+Math.floor((i+(blackFirst?1:0))/2)}.${m.color==='b'?'..':''}</span>`);
    const b=document.createElement('button');
    if(i===0&&blackFirst)b.style.gridColumn=3;
    b.innerHTML=`${tag(m.cls)}<span></span>`;
    b.children[1].textContent=m.san;b.dataset.ply=i+1;
    b.onclick=()=>go(i+1);
    list.appendChild(b);
  });
  show('result');ply=0;showReport();
}
function showReport(){
  stopSim();quiz=null;ex=null;
  $('review').hidden=true;$('report').hidden=false;$('flip').hidden=true;
  document.querySelector('h1').textContent='Move Review';
  window.scrollTo(0,0);drawGraph();
}
function showReview(n){
  $('report').hidden=true;$('review').hidden=false;$('flip').hidden=false;
  window.scrollTo(0,0);go(n);
}
$('startReview').onclick=()=>showReview(0);
$('toReport').onclick=showReport;

// Player name strips with the pieces each side has captured.
function bars(fen){
  const count={};for(const ch of fen.split(' ')[0])count[ch]=(count[ch]||0)+1;
  const start={p:8,n:2,b:2,r:2,q:1}, val={p:1,n:3,b:3,r:5,q:9};
  let lead=0;for(const t in val)lead+=val[t]*((count[t.toUpperCase()]||0)-(count[t]||0));
  for(const [el,c] of [[$('botBar'),flipped?'b':'w'],[$('topBar'),flipped?'w':'b']]){
    const o=c==='w'?'b':'w';let got='';
    for(const t in start){
      const have=count[c==='w'?t:t.toUpperCase()]||0;
      got+=`<span class="pc ${o}${t.toUpperCase()}"></span>`.repeat(Math.max(0,start[t]-have));
    }
    const up=c==='w'?lead:-lead;
    el.innerHTML=`<span class="av ${c}"></span><span></span><span class="got">${got}${up>0?`<b>+${up}</b>`:''}</span>`;
    el.children[1].textContent=c==='w'?names.white:names.black;
  }
}

/* ---------- try your own moves ---------- */
let ex=null;
// Engine calls are queued, so only one position is searched at a time.
function evalPosition(fen){
  const job=busy.then(async()=>{
    const g=new Chess(fen);
    if(g.isGameOver())return {lines:[{score:g.isCheckmate()?{mate:-0}:{cp:0},move:''}]};
    await engine.init();
    return engine.evaluate(fen,...names.strength);
  });
  busy=job.catch(()=>{});
  return job;
}
const exFen=()=>ex.moves.length?ex.moves[ex.moves.length-1].after:ex.start;
function startExplore(base){
  stopSim();quiz=null;
  const start=base<names.moves.length?names.moves[base].before:names.moves[base-1].after;
  ex={base,start,moves:[],evals:[],sel:null,thinking:false,hint:false,error:''};
  drawExplore();
}
// A tap on the review board: the side that just moved tries something else, the side to move continues.
function tapReview(sq){
  const m=result.moves[ply-1], now=m?m.after:result.moves[0].before;
  const p=new Chess(now).get(sq);if(!p)return;
  startExplore(m&&p.color===m.color?ply-1:ply);
  tapExplore(sq);
}
function tapExplore(sq){
  if(ex.thinking)return;
  const g=new Chess(exFen()), from=ex.sel;
  if(from){
    const c=g.moves({square:from,verbose:true}).filter(m=>m.to===sq);
    if(c.length){
      ex.sel=null;
      if(c[0].promotion){const me=ex;return pickPromotion(g.turn(),t=>{if(ex===me)playExplore({from,to:sq,promotion:t});});}
      return playExplore({from,to:sq});
    }
  }
  const p=g.get(sq);ex.sel=p&&p.color===g.turn()?sq:null;drawExplore();
}
async function playExplore(move){
  const g=new Chess(exFen()), m=g.move(move), me=ex;
  me.moves.push(m);me.sel=null;me.thinking=true;me.hint=false;me.error='';
  drawExplore(m);
  try{
    const r=await evalPosition(m.after);
    if(ex!==me||me.moves[me.moves.length-1]!==m)return;
    me.evals.push(r);me.thinking=false;
  }catch(e){
    if(ex!==me)return;
    me.moves.pop();me.thinking=false;me.error='The engine could not analyze that move. Try again.';
  }
  drawExplore();
}
function undoExplore(){
  if(!ex.moves.length)return go(ply);
  ex.moves.pop();ex.evals.length=ex.moves.length;ex.thinking=false;ex.sel=null;drawExplore();
}
function engineMove(){
  if(ex.thinking)return;
  const best=(ex.moves.length?ex.evals[ex.evals.length-1]:names.positions[ex.base]).lines[0].move;
  if(best)playExplore({from:best.slice(0,2),to:best.slice(2,4),promotion:best[4]});
}
function drawExplore(animate){
  const fen=exFen(), g=new Chess(fen), last=ex.moves[ex.moves.length-1];
  // Rate the whole line (game up to here plus your moves) with the same rules as the review.
  const moves=[...names.moves.slice(0,ex.base),...ex.moves];
  const positions=[...names.positions.slice(0,ex.base+1),...ex.evals];
  const rated=ex.thinking||!moves.length?null:classify(moves,positions,BOOK).moves[moves.length-1];
  const now=ex.thinking?null:positions[positions.length-1].lines[0];
  const x=ex.moves.length?rated:null;
  const dots=ex.sel?g.moves({square:ex.sel,verbose:true}).map(m=>m.to):[];
  drawBoard($('board'),fen,{flip:flipped,sel:ex.sel,dots,last:last&&[last.from,last.to],
    badge:x&&{sq:x.to,cls:x.cls},arrow:(x||ex.hint)&&now&&now.move?now.move:null,tap:tapExplore});
  if(animate)slide($('board'),animate);
  $('board').parentNode.classList.toggle('flipped',flipped);
  bars(fen);
  $('showPlayed').hidden=$('tryMoves').hidden=true;
  $('retry').disabled=true;$('showBest').disabled=ex.thinking||g.isGameOver();
  $('prev').disabled=false;$('next').disabled=ex.thinking||g.isGameOver();
  for(const b of $('list').querySelectorAll('button'))b.classList.remove('on');
  if(rated){
    const e=rated.eval;
    $('evalFill').style.height=e.win+'%';
    $('evalNum').textContent=e.mate!==undefined?(e.mate?'M'+Math.abs(e.mate):'#'):Math.abs(e.cp/100).toFixed(1);
  }
  const c=$('comment'), side=g.turn()==='w'?'White':'Black';
  c.innerHTML='<div class="head"></div><div class="note"></div><div class="why"></div><div class="row why"><button id="exEngine">Play engine move</button><button id="exit">Back to game</button></div>';
  const [head,note,why]=c.children;
  if(x){
    head.innerHTML=`${tag(x.cls)}<span><b></b> is ${CLASSES[x.cls].text}.</span><span class="evalchip"></span>`;
    head.querySelector('b').textContent=x.san;
    head.querySelector('.evalchip').textContent=fmtEval(x.eval);
    const differs=x.best&&x.best!==last.from+last.to+(last.promotion||'');
    const worse=differs&&!['book','forced','brilliant','great','best'].includes(x.cls);
    const reply=now.move?playLine(fen,[now.move],1)[0]:null;
    note.textContent=g.isCheckmate()?'Checkmate.':g.isDraw()?'Draw.':reply?`${side}'s best reply: ${reply.san} (green arrow)`:'';
    why.textContent=worse?`${whyPlayed(x)} Better was ${x.bestSan}. ${whyBest(x)}`:x.cls==='book'?'This is known opening theory.':x.cls==='forced'?'It was the only legal move.':whyBest({...x,bestLine:[last.from+last.to+(last.promotion||''),...x.replyLine],bestSac:x.sacSquare});
  }else if(ex.thinking){
    head.textContent=`Analyzing ${last.san}…`;
  }else{
    head.textContent='Try your own moves';
    note.textContent=g.isGameOver()?'The game is over in this position.':`${side} to move. Tap a piece, then a square. Every move gets rated.`;
    if(ex.hint&&now.move)why.textContent=`The engine would play ${playLine(fen,[now.move],1)[0].san} (green arrow).`;
  }
  if(ex.error)note.textContent=ex.error;
  if(ex.moves.length)c.insertAdjacentHTML('afterbegin',`<div class="note">Your line: ${ex.moves.map(m=>m.san).join(' ')}</div>`);
  $('exEngine').disabled=ex.thinking||g.isGameOver();
  $('exEngine').onclick=engineMove;
  $('exit').onclick=()=>go(ply);
  $('coach').scrollTop=0;
}

/* ---------- retry: find the better move yourself ---------- */
let quiz=null;
const promoOf=m=>m.promotion||'';
function startRetry(){
  stopSim();ex=null;$('tryMoves').hidden=true;
  quiz={x:result.moves[ply-1],sel:null,msg:'',hint:false,solved:null};
  drawRetry();
}
function drawRetry(){
  const {x,sel,msg,hint,solved}=quiz, g=new Chess(solved?solved.after:x.before);
  const dots=sel?g.moves({square:sel,verbose:true}).map(m=>m.to):[];
  drawBoard($('board'),g.fen(),{flip:flipped,sel:sel||(hint&&!solved?x.best.slice(0,2):null),dots,
    last:solved&&[solved.from,solved.to],badge:solved&&{sq:solved.to,cls:x.bestSac?'brilliant':'best'},tap:solved?null:tapRetry});
  bars(g.fen());
  $('showPlayed').hidden=true;
  $('comment').innerHTML='<b></b><div></div><div class="row why"><button id="hint">Hint</button><button id="giveUp">Show answer</button><button id="quit">Back to game</button></div>';
  const c=$('comment');
  c.children[0].textContent=solved?`Correct! ${solved.san}`:`Find a better move than ${x.san}`;
  c.children[1].textContent=solved?whyBest(x):msg||`${x.color==='w'?'White':'Black'} to move. Tap a piece, then a square.`;
  $('hint').hidden=$('giveUp').hidden=!!solved;
  $('hint').onclick=()=>{quiz.hint=true;drawRetry();};
  $('giveUp').onclick=()=>startSim('best');
  $('quit').onclick=()=>go(ply);
}
function tapRetry(sq){
  const {x,sel}=quiz, g=new Chess(x.before);
  if(sel){
    const c=g.moves({square:sel,verbose:true}).filter(m=>m.to===sq);
    if(c.length){
      const m=c.find(v=>promoOf(v)===(x.best[4]||''))||c[0];
      quiz.sel=null;g.move(m);
      if(m.from+m.to+promoOf(m)===x.best||g.isCheckmate())quiz.solved=m;
      else quiz.msg=`${m.san} is not the best move. Try again.`;
      return drawRetry();
    }
  }
  const p=g.get(sq);quiz.sel=p&&p.color===g.turn()?sq:null;drawRetry();
}

let sim=null, timer=null;
function stopSim(){clearInterval(timer);timer=null;sim=null;}

function slide(el,m){
  const pc=el.querySelector(`[data-sq="${m.to}"] .pc`);if(!pc)return;
  const dir=flipped?-1:1, files='abcdefgh';
  pc.style.setProperty('--dx',(files.indexOf(m.from[0])-files.indexOf(m.to[0]))*100*dir+'%');
  pc.style.setProperty('--dy',(m.to[1]-m.from[1])*100*dir+'%');
  pc.classList.add('slide');
}
function startSim(kind){
  stopSim();quiz=null;ex=null;$('showPlayed').hidden=$('tryMoves').hidden=true;
  const x=result.moves[ply-1], best=kind==='best';
  const fen=best?x.before:x.after, steps=playLine(fen,best?x.bestLine:x.replyLine);
  if(!steps.length)return;
  sim={best,x,fen,steps,n:0};
  drawSim(false);resume();
  $('coach').scrollTop=0;
}
function resume(){clearInterval(timer);timer=setInterval(()=>{if(sim.n<sim.steps.length){sim.n++;drawSim(true);}else{clearInterval(timer);timer=null;drawSim(false);}},1500);}
function stepSim(n){clearInterval(timer);timer=null;sim.n=Math.max(0,Math.min(sim.steps.length,n));drawSim(true);}
function drawSim(animate){
  $('prev').disabled=!sim.n;$('next').disabled=sim.n===sim.steps.length;
  const {steps,n,best,x}=sim, m=steps[n-1];
  const sq=m?m:null;
  drawBoard($('board'),m?m.after:sim.fen,{flip:flipped,last:sq&&[m.from,m.to],arrow:!m?steps[0].from+steps[0].to:null});
  if(m&&animate)slide($('board'),m);
  bars(m?m.after:sim.fen);
  const title=best?`Best line instead of ${x.san}`:`After ${x.san}`;
  $('comment').innerHTML='<b></b><div></div><div class="note why"></div><div class="row why"><button id="simPlay"></button><button id="simExit">Back to game</button></div>';
  const c=$('comment');
  c.children[0].textContent=`${title} · step ${n} of ${steps.length}`;
  c.children[1].textContent=m?`${m.san}: ${describe(m)}`:'Watch the arrow. Use ◀ ▶ to go at your own pace.';
  c.children[2].textContent=best?whyBest(x):whyPlayed(x);
  $('simPlay').textContent=timer?'Pause':'Play';
  if(animate===false&&!timer&&n===0)$('simPlay').textContent='Pause';
  $('simPlay').onclick=()=>{if(timer){clearInterval(timer);timer=null;}else{if(sim.n>=sim.steps.length)sim.n=0;resume();}drawSim(false);};
  $('simExit').onclick=()=>go(ply);
}
function go(n){
  stopSim();quiz=null;ex=null;$('tryMoves').hidden=false;
  const ms=result.moves;
  ply=Math.max(0,Math.min(ms.length,n));
  const m=ms[ply-1];
  const differs=m&&m.best&&m.best!==m.from+m.to+(m.san.includes('=')?m.san.split('=')[1][0].toLowerCase():'');
  const bad=differs&&!['book','forced','brilliant','great','best'].includes(m.cls);
  $('showBest').disabled=!m||!m.bestLine.length;
  $('retry').disabled=!differs||m.cls==='book';
  $('showPlayed').hidden=!m||!m.replyLine.length;
  $('prev').disabled=!ply;$('next').disabled=ply===ms.length;
  bars(m?m.after:ms[0].before);
  $('evalNum').textContent=!m?'0.0':m.eval.mate!==undefined?(m.eval.mate?'M'+Math.abs(m.eval.mate):'#'):Math.abs(m.eval.cp/100).toFixed(1);
  drawBoard($('board'),m?m.after:ms[0].before,{flip:flipped,last:m&&[m.from,m.to],badge:m&&{sq:m.to,cls:m.cls},arrow:bad?m.best:null,tap:tapReview});
  $('board').parentNode.classList.toggle('flipped',flipped);
  $('evalFill').style.height=(m?m.eval.win:50)+'%';
  if(m){
    const no=m.before.split(' ')[5]+(m.color==='w'?'. ':'... ');
    $('comment').innerHTML=`<div class="head">${tag(m.cls)}<span><b></b> is ${CLASSES[m.cls].text}.</span><span class="evalchip"></span></div><div class="note"></div>`;
    $('comment').querySelector('b').textContent=no+m.san;
    $('comment').querySelector('.evalchip').textContent=fmtEval(m.eval);
    $('comment').querySelector('.note').textContent=`Accuracy ${m.accuracy.toFixed(0)}`+(bad?` · ${m.bestSac?'Brilliant chance':'Best'} was ${m.bestSan} (green arrow)`:'');
    const why=bad?`${whyPlayed(m)} Instead: ${whyBest(m)}`:m.cls==='book'?'This is known opening theory.':m.cls==='forced'?'You had no other legal move.':whyBest({...m,bestLine:differs?[m.from+m.to,...m.replyLine]:m.bestLine,bestSac:m.sacSquare});
    $('comment').insertAdjacentHTML('beforeend','<div class="why"></div>');
    $('comment').lastChild.textContent=why;
  }else $('comment').textContent="Let's review your game. Tap Next to go move by move, or move any piece to try your own ideas.";
  for(const b of $('list').querySelectorAll('button'))b.classList.toggle('on',+b.dataset.ply===ply);
  const on=$('list').querySelector('.on');
  $('list').scrollLeft=on?on.offsetLeft-$('list').clientWidth/2:0;
  $('coach').scrollTop=0;
}
function drawGraph(){
  const c=$('graph'), W=c.width=c.clientWidth*2, H=c.height=180, x=c.getContext('2d'), ms=result.moves;
  const px=i=>i/ms.length*W, py=w=>H-w/100*H;
  x.beginPath();x.moveTo(0,H);x.lineTo(0,H/2);
  ms.forEach((m,i)=>x.lineTo(px(i+1),py(m.eval.win)));
  x.lineTo(W,H);x.fillStyle='#e8edf3';x.fill();
  x.fillStyle='#888';x.fillRect(0,H/2,W,1);
  ms.forEach((m,i)=>{if(['brilliant','great','miss','mistake','blunder'].includes(m.cls)){
    x.beginPath();x.arc(Math.min(W-7,px(i+1)),Math.max(7,Math.min(H-7,py(m.eval.win))),7,0,7);x.fillStyle=CLASSES[m.cls].color;x.fill();}});
  c.onclick=e=>showReview(Math.round(e.offsetX/c.clientWidth*ms.length));
}
$('prev').onclick=()=>ex?undoExplore():sim?stepSim(sim.n-1):go(ply-1);
$('next').onclick=()=>ex?engineMove():sim?stepSim(sim.n+1):go(ply+1);
$('tryMoves').onclick=()=>startExplore(ply);
$('retry').onclick=startRetry;
$('flip').onclick=()=>{flipped=!flipped;if(ex){drawExplore();}else if(quiz){$('board').parentNode.classList.toggle('flipped',flipped);drawRetry();}else go(ply);};
$('showBest').onclick=()=>{if(ex){ex.hint=true;drawExplore();}else startSim('best');};$('showPlayed').onclick=()=>startSim('played');

/* ---------- chess.com games ---------- */
// Chess.com's public data API can be called straight from the browser.
async function cc(path){
  let r; try{const url='https://api.chess.com/pub/'+path;
    // Ask for a fresh copy every time, not one saved by the browser or a server on the way.
    r=await fetch(url+'?t='+Date.now(),{cache:'no-store'});
    if(!r.ok&&r.status!==429)r=await fetch(url,{cache:'no-store'});}catch(e){throw new Error('No connection. Check your internet and try again.');}
  if(r.status===404)throw new Error('No Chess.com player with that username.');
  if(r.status===429)throw new Error('Chess.com is busy. Wait a minute and try again.');
  if(!r.ok)throw new Error(r.status===503?'No connection. Check your internet and try again.':'Chess.com could not send the games. Try again later.');
  return r.json();
}
let months=[], queue=[], loadId=0, player='';
function addGame(g){
  const mine=g.white.username.toLowerCase()===player?'white':'black', other=g[mine==='white'?'black':'white'];
  const res=g[mine].result==='win'?'Won':other.result==='win'?'Lost':'Draw';
  const b=document.createElement('button');
  b.innerHTML='<span></span><small></small>';
  b.children[0].textContent=`${res} vs ${other.username} (${other.rating})`;
  b.children[1].textContent=`${mine==='white'?'White':'Black'} · ${g.time_class} · ${new Date(g.end_time*1000).toLocaleDateString()}`;
  b.onclick=()=>{$('pgn').value=g.pgn;$('pgn').oninput();flipped=mine==='black';$('go').click();};
  $('games').appendChild(b);
}
async function nextPage(){
  const me=loadId;$('more').disabled=true;$('ccErr').textContent='Loading games…';
  try{
    let failed=null;
    while(queue.length<15&&months.length){
      const url=months.pop();
      try{
        const data=await cc(url.split('/pub/')[1]);
        if(me!==loadId)return;
        queue.push(...data.games.filter(g=>g.rules==='chess'&&g.pgn).reverse());
      }catch(e){failed=e;months.push(url);break;}
    }
    if(me!==loadId)return;
    if(!queue.length&&failed)throw failed;
    queue.splice(0,15).forEach(addGame);
    $('ccErr').textContent=$('games').children.length?'Tap a game to analyze it. A game you just played may not be listed yet: paste its PGN to analyze it now.':'No finished games found for this player.';
    $('more').hidden=!queue.length&&!months.length;
  }catch(e){if(me===loadId)$('ccErr').textContent=e.message;}
  finally{$('more').disabled=false;}
}
$('user').value=store.get('user')||'';
$('load').onclick=async()=>{
  const name=$('user').value.trim().toLowerCase(), me=++loadId;
  $('games').innerHTML='';$('more').hidden=true;
  if(!/^[a-z0-9_-]{2,30}$/.test(name)){$('ccErr').textContent='Enter your Chess.com username (letters, numbers, _ or -).';return;}
  store.set('user',name);player=name;months=[];queue=[];$('ccErr').textContent='Loading games…';
  try{
    const a=await cc(`player/${name}/games/archives`);
    if(me!==loadId)return;
    months=a.archives;await nextPage();
  }catch(e){if(me===loadId)$('ccErr').textContent=e.message;}
};
$('more').onclick=nextPage;

// The browser's back button works like the in-app one.
history.pushState(null,'');
addEventListener('popstate',()=>{if(window.goBack())history.pushState(null,'');else history.back();});
