// Stockfish in a web worker, with a plain-JavaScript fallback for old phones.
export class Engine{
  constructor(){this.listener=null;}
  start(file){
    return new Promise((resolve,reject)=>{
      const w=new Worker(file);
      const t=setTimeout(()=>fail(),20000);
      const fail=()=>{clearTimeout(t);w.terminate();reject(new Error('Engine did not start'));};
      w.onerror=fail;
      w.onmessage=e=>{
        const line=String(e.data);
        if(line==='uciok'){
          w.postMessage('setoption name MultiPV value 2');
          w.postMessage('setoption name Hash value 32');
          w.postMessage('isready');
        }else if(line==='readyok'){
          clearTimeout(t);this.w=w;w.onerror=null;
          w.onmessage=ev=>this.listener&&this.listener(String(ev.data));
          resolve();
        }
      };
      w.postMessage('uci');
    });
  }
  async init(){
    if(this.w)return;
    try{await this.start('stockfish-19-lite-single.js');}
    catch(e){await this.start('stockfish-19-asm.js');}
    this.w.postMessage('ucinewgame');
  }
  evaluate(fen,depth,ms){
    return new Promise(resolve=>{
      const lines=[];
      this.listener=line=>{
        const m=line.match(/^info .*?multipv (\d+) .*?score (cp|mate) (-?\d+)( lowerbound| upperbound)?.*? pv (.+)$/);
        if(m&&!m[4])lines[m[1]-1]={score:{[m[2]]:+m[3]},move:m[5].split(' ')[0],pv:m[5].trim().split(' ')};
        if(line.startsWith('bestmove')){
          this.listener=null;
          const bm=line.split(' ')[1];
          if(lines[0])lines[0].move=lines[0].move||bm;
          resolve({lines:lines.length?lines:[{score:{cp:0},move:bm}]});
        }
      };
      this.w.postMessage('position fen '+fen);
      this.w.postMessage(`go depth ${depth} movetime ${ms}`);
    });
  }
  stop(){this.w&&this.w.postMessage('stop');}
}
