// Plain-language reasons, built only from what is on the board and in the engine line.
import {Chess} from './chess.js';
import {VAL} from './analysis.js';

export const NAME={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
const uciMove=(g,u)=>g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
const material=(g,c)=>g.board().flat().reduce((a,p)=>!p||p.type==='k'?a:a+(p.color===c?1:-1)*VAL[p.type],0);
const list=a=>a.length>1?a.slice(0,-1).join(', ')+' and '+a[a.length-1]:a[0];

// Turns engine moves into playable steps, ending on a quiet position where possible.
export function playLine(fen,pv,max=8){
  const g=new Chess(fen), steps=[];
  for(const u of pv){
    let m; try{m=uciMove(g,u);}catch(e){break;}
    steps.push(m);
    if(steps.length>=max&&!m.captured&&!m.san.includes('+'))break;
    if(steps.length>=max+4)break;
  }
  return steps;
}
export function describe(m){
  const who=m.color==='w'?'White':'Black';
  let t=m.san.startsWith('O-O')?`${who} castles`:m.captured?`${who}'s ${NAME[m.piece]} takes the ${NAME[m.captured]} on ${m.to}`:`${who}'s ${NAME[m.piece]} goes to ${m.to}`;
  if(m.promotion)t+=` and becomes a ${NAME[m.promotion]}`;
  if(m.san.endsWith('#'))t+=', checkmate';else if(m.san.endsWith('+'))t+=', check';
  return t+'.';
}
// Net material for colour c after the line (only counted once the captures have settled).
function swing(fen,steps,c){
  if(!steps.length)return 0;
  let n=steps.length;
  // Drop a final capture that can be answered at once: the exchange is not finished.
  while(n>0&&steps[n-1].captured){const g=new Chess(steps[n-1].after);if(!g.moves({verbose:true}).some(r=>r.to===steps[n-1].to))break;n--;}
  if(!n)return 0;
  return material(new Chess(steps[n-1].after),c)-material(new Chess(fen),c);
}
const worth=n=>n>=9?'a queen or more':n>=5?'about a rook':n>=3?'about a minor piece':n===2?'two points of material':'a pawn';

// What the first move of the line does.
function ideas(m){
  const out=[], g=new Chess(m.after), me=m.color, them=me==='w'?'b':'w';
  if(m.san.endsWith('#'))return ['is checkmate'];
  if(m.san.startsWith('O-O'))out.push('gets your king to safety and brings a rook into play');
  if(m.captured)out.push(`takes the ${NAME[m.captured]} on ${m.to}`);
  if(m.promotion)out.push(`promotes to a ${NAME[m.promotion]}`);
  if(m.san.endsWith('+'))out.push('gives check');
  const targets=[];
  for(const p of g.board().flat()){
    if(!p||p.color!==them||p.type==='k'||p.type==='p')continue;
    if(!g.attackers(p.square,me).includes(m.to))continue;
    if(VAL[p.type]>VAL[m.piece]||!g.attackers(p.square,them).length)targets.push(`the ${NAME[p.type]} on ${p.square}`);
  }
  if(targets.length)out.push('attacks '+list(targets));
  const was=new Chess(m.before);
  if(m.piece!=='p'&&m.piece!=='k'&&!m.captured&&was.attackers(m.from,them).length&&!g.attackers(m.to,them).length)
    out.push(`moves your attacked ${NAME[m.piece]} to safety`);
  if(!out.length&&(m.piece==='n'||m.piece==='b')&&m.from[1]===(me==='w'?'1':'8'))out.push(`develops your ${NAME[m.piece]}`);
  if(!out.length&&m.piece==='p'&&'d4 e4 d5 e5'.includes(m.to))out.push('takes space in the center');
  return out;
}
const pawns=sc=>sc.mate!==undefined?'':(sc.cp>0?'+':'')+(sc.cp/100).toFixed(1);

// Why the engine's move is strong. `x` is one analysed move.
export function whyBest(x){
  const steps=playLine(x.before,x.bestLine); if(!steps.length)return '';
  const first=steps[0], out=[], sc=x.bestScore, i=ideas(first);
  out.push(i.length?`${first.san} ${list(i)}.`:`${first.san} is the engine's top choice.`);
  if(x.bestSac){const p=new Chess(first.after).get(x.bestSac);
    if(p)out.push(`It lets your opponent take your ${NAME[p.type]} on ${x.bestSac}, on purpose: a sacrifice.`);}
  const gain=swing(x.before,steps,x.color);
  if(sc.mate>0){if(!first.san.endsWith('#'))out.push(`It forces checkmate in ${sc.mate}.`);}
  else if(gain>0)out.push(`In the line shown you come out ahead by ${worth(gain)}.`);
  else if(sc.cp!==undefined)out.push(`The engine rates your position ${pawns(sc)} after it (plus is good for you).`);
  return out.join(' ');
}
// What is wrong with the move that was played.
export function whyPlayed(x){
  const steps=playLine(x.after,x.replyLine); const out=[], sc=x.replyScore;
  if(x.bestScore.mate>0&&!(sc.mate<=0))out.push(`You had a forced checkmate in ${x.bestScore.mate} and it is gone.`);
  if(sc.mate>0)out.push(`It allows your opponent to checkmate in ${sc.mate}.`);
  else if(steps.length){
    const lost=-swing(x.before,[{after:x.after},...steps].map((s,i)=>i?s:{after:x.after,captured:null}),x.color);
    if(lost>0)out.push(`Your opponent can reply ${steps[0].san}, and you end up down ${worth(lost)}.`);
    else out.push(`Your opponent's best reply is ${steps[0].san}.`);
  }
  if(sc.mate===undefined&&x.bestScore.cp!==undefined)out.push(`Your position goes from ${pawns(x.bestScore)} to ${pawns({cp:-sc.cp})}.`);
  return out.join(' ');
}
