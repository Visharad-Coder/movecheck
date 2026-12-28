// Move rating logic. Scores from the engine are from the side to move.
import {Chess} from './chess.js';

export const VAL={p:1,n:3,b:3,r:5,q:9,k:100};
export const CLASSES={
  brilliant:{label:'Brilliant',sym:'!!',color:'#14b8a6',text:'a brilliant sacrifice'},
  great:{label:'Great',sym:'!',color:'#3b82f6',text:'a great move, clearly the only strong one'},
  best:{label:'Best',sym:'★',color:'#22a55a',text:'the best move'},
  excellent:{label:'Excellent',sym:'✓',color:'#65a30d',text:'excellent'},
  good:{label:'Good',sym:'○',color:'#64748b',text:'a good move'},
  book:{label:'Book',sym:'B',color:'#a1744a',text:'a book (opening theory) move'},
  forced:{label:'Forced',sym:'□',color:'#94a3b8',text:'the only legal move'},
  inaccuracy:{label:'Inaccuracy',sym:'?!',color:'#d9a406',text:'an inaccuracy'},
  miss:{label:'Miss',sym:'✕',color:'#e05299',text:'a missed chance'},
  mistake:{label:'Mistake',sym:'?',color:'#ea7317',text:'a mistake'},
  blunder:{label:'Blunder',sym:'??',color:'#dc2626',text:'a blunder'}
};

export const epd=f=>f.split(' ').slice(0,4).join(' ');

export function parseGame(input){
  const fenTag=input.match(/\[FEN\s+"([^"]+)"\]/i);
  const tag=n=>(input.match(new RegExp('\\['+n+'\\s+"([^"]*)"\\]','i'))||[])[1];
  let s=input.replace(/^\s*\[.*\]\s*$/gm,' ').replace(/\{[^}]*\}/g,' ').replace(/;.*$/gm,' ');
  let prev; do{prev=s;s=s.replace(/\([^()]*\)/g,' ');}while(s!==prev);
  s=s.replace(/\$\d+/g,' ').replace(/(1-0|0-1|1\/2-1\/2)(?=\s|$)/g,' ').replace(/\d+\s*\.(\s*\.\.)?/g,' ')
     .replace(/0-0-0/g,'O-O-O').replace(/0-0/g,'O-O').replace(/…|\.\.\./g,' ').replace(/,/g,' ');
  const game=fenTag?new Chess(fenTag[1]):new Chess(), moves=[];
  for(let tok of s.split(/\s+/)){
    tok=tok.replace(/[!?]+$/,'').replace(/^\*$/,'');
    if(!tok||tok==='e.p.')continue;
    let m=null;
    for(const t of [tok, /^[nrqk]/.test(tok)?tok[0].toUpperCase()+tok.slice(1):tok]){
      try{m=game.move(t,{strict:false});break;}catch(e){}
    }
    if(!m){
      const n=game.fen().split(' ');
      throw new Error(`Cannot read "${tok}" at move ${n[5]} (${n[1]==='w'?'White':'Black'}). Check that move and try again.`);
    }
    moves.push(m);
  }
  if(!moves.length)throw new Error('No moves found. Paste a PGN or type moves like: e4 e5 Nf3 Nc6');
  return {moves,white:tag('White')||'White',black:tag('Black')||'Black'};
}

// Win chance (0-100) for the side the score belongs to.
export function winPct(sc){
  if(sc.mate!==undefined)return sc.mate>0?100:0;
  return 100/(1+Math.exp(-0.00368208*Math.max(-1500,Math.min(1500,sc.cp))));
}
export const moveAccuracy=loss=>Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*loss)-3.1669));

// Material the side to move can win by capturing on a square.
function exchange(game,sq){
  const caps=game.moves({verbose:true}).filter(m=>m.to===sq&&m.captured);
  if(!caps.length)return 0;
  caps.sort((a,b)=>VAL[a.piece]-VAL[b.piece]);
  const m=caps[0];
  game.move(m);
  const v=VAL[m.captured]-exchange(game,sq);
  game.undo();
  return Math.max(0,v);
}
// Pieces (not pawns or king) of the player who just moved that can be won.
function hanging(fen){
  const g=new Chess(fen), them=g.turn(), out={};
  for(const row of g.board())for(const p of row){
    if(!p||p.color===them||p.type==='p'||p.type==='k')continue;
    const v=exchange(g,p.square);
    if(v>0)out[p.square]=v;
  }
  return out;
}

/* positions[i] = {lines:[{score,move}]} for the position before move i (and one after the last move). */
export function classify(moves,positions,book){
  const out=[]; let inBook=true, opening='';
  const offered={w:{},b:{}};
  for(let i=0;i<moves.length;i++){
    const m=moves[i], before=positions[i], after=positions[i+1];
    const best=before.lines[0], second=before.lines[1];
    const uci=m.from+m.to+(m.promotion||'');
    const isBest=uci===best.move;
    const winBest=winPct(best.score);
    const winAfter=isBest?winBest:100-winPct(after.lines[0].score);
    const g=new Chess(m.before), legal=g.moves().length;
    let loss=Math.max(0,winBest-winAfter);
    if(new Chess(m.after).isCheckmate()){loss=0;}
    const hang=hanging(m.after);
    const gained=m.captured?VAL[m.captured]:0;
    const sacSquare=(Object.entries(hang).find(([sq,v])=>v-gained>=2&&(sq===m.to||!offered[m.color][sq]))||[])[0];
    const sacrifice=!!sacSquare;
    offered[m.color]=hang;

    if(inBook){const k=epd(m.after); if(k in book){if(book[k])opening=book[k];}else inBook=false;}

    let cls;
    const prev=out[i-1];
    const secondWin=second?winPct(second.score):null;
    if(inBook)cls='book';
    else if(legal===1)cls='forced';
    else if(sacrifice&&loss<=2&&winAfter>=45&&(secondWin===null||secondWin<97))cls='brilliant';
    else{
      const recapture=m.captured&&i>0&&moves[i-1].captured&&moves[i-1].to===m.to;
      const freeCapture=m.captured&&exchange(g,m.to)>0;
      if(isBest&&second&&winBest-secondWin>=15&&!recapture&&!freeCapture)cls='great';
      else if(isBest||new Chess(m.after).isCheckmate())cls='best';
      else if(prev&&prev.loss>10&&loss>=10&&winBest>=60&&winAfter>=35)cls='miss';
      else if(loss<=2)cls='excellent';
      else if(loss<=5)cls='good';
      else if(loss<=10)cls='inaccuracy';
      else if(loss<=20)cls='mistake';
      else cls='blunder';
    }
    const lossUsed=(cls==='book'||cls==='forced')?0:loss;
    // evaluation after the move, from White's point of view
    const sc=after.lines[0].score, sign=m.color==='w'?-1:1;
    const evalW=sc.mate!==undefined
      ?{mate:sc.mate*sign, win:(sc.mate>0)===(sign>0)?100:0}
      :{cp:sc.cp*sign, win:winPct({cp:sc.cp*sign})};
    out.push({san:m.san,from:m.from,to:m.to,color:m.color,before:m.before,after:m.after,cls,loss,
      accuracy:moveAccuracy(lossUsed),sacSquare:cls==='brilliant'?sacSquare:null,
      bestLine:best.pv||(best.move?[best.move]:[]),replyLine:after.lines[0].pv||[],bestScore:best.score,replyScore:after.lines[0].score,
      bestSac:!inBook&&legal>1&&!!best.move&&winBest>=45&&(secondWin===null||secondWin<97)?isSacrifice(m.before,best.move):null,best:best.move,bestSan:sanOf(m.before,best.move),eval:evalW});
  }
  return {moves:out,opening};
}

function isSacrifice(fen,uci){
  const g=new Chess(fen);
  const m=g.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
  const old=new Chess(fen); let had={};
  if(!old.isCheck()){const p=fen.split(' ');p[1]=p[1]==='w'?'b':'w';p[3]='-';try{had=hanging(p.join(' '));}catch(e){}}
  const hit=Object.entries(hanging(g.fen())).find(([sq,v])=>v-(m.captured?VAL[m.captured]:0)>=2&&(sq===m.to||!had[sq]));
  return hit?hit[0]:null;
}

export function sanOf(fen,uci){
  try{return new Chess(fen).move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]}).san;}catch(e){return uci;}
}

export function gameAccuracy(list){
  if(!list.length)return null;
  const mean=list.reduce((a,m)=>a+m.accuracy,0)/list.length;
  const harm=list.length/list.reduce((a,m)=>a+1/Math.max(1,m.accuracy),0);
  return (mean+harm)/2;
}
