// Drag-to-move, sounds, smooth movement, coach, board colours and laptop helpers.
const $=id=>document.getElementById(id);
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const set=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
let dragged=false, muted=get('muted')==='1', audio;

function tone(freq,at=0,len=.07,type='triangle',vol=.25){
  if(muted)return;
  try{
    audio=audio||new AudioContext();audio.resume();
    const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+at;
    o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq/2,t+len);
    g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+len);
    o.connect(g).connect(audio.destination);o.start(t);o.stop(t+len);
  }catch(e){}
}

export const snap=el=>[...el.querySelectorAll('.sq > .pc')].map(p=>({k:p.className.replace(' slide',''),sq:p.parentNode.dataset.sq,r:p.getBoundingClientRect()}));

export function moved(el,old,game){
  if(!old.length)return;
  const now=snap(el),same=(a,b)=>a.k===b.k&&a.sq===b.sq;
  const gone=old.filter(a=>!now.some(b=>same(a,b))),came=now.filter(b=>!old.some(a=>same(a,b)));
  if(!came.length||came.length>2)return; // nothing moved, or jumped to another position
  if(!dragged)for(const b of came){
    const a=gone.find(x=>x.k===b.k);if(!a)continue;
    el.querySelector(`[data-sq="${b.sq}"] > .pc`).animate(
      [{transform:`translate(${a.r.x-b.r.x}px,${a.r.y-b.r.y}px)`,zIndex:4},{transform:'none',zIndex:4}],
      {duration:220,easing:'ease-in-out'});
  }
  if(came.length===2){tone(320);tone(320,.1);}
  else if(now.length<old.length){tone(520,0,.09,'square',.18);tone(190,.02,.1);}
  else tone(320);
  if(game.inCheck())tone(880,.12,.15,'sine');
}

// Dragging is the same as clicking the start square and then the end square.
for(const board of [$('board'),$('inBoard')]){
  board.addEventListener('pointerdown',e=>{
    const sq=e.target.closest('.sq'),pc=sq&&sq.querySelector('.pc');
    if(!pc||e.button)return;
    e.preventDefault();
    const from=sq.dataset.sq,size=sq.offsetWidth,x0=e.clientX,y0=e.clientY;
    let ghost;
    const move=ev=>{
      if(!ghost){
        if(Math.hypot(ev.clientX-x0,ev.clientY-y0)<6)return;
        ghost=document.createElement('div');ghost.className=pc.className+' ghost';
        ghost.style.width=ghost.style.height=size+'px';document.body.append(ghost);pc.style.opacity=.3;
      }
      ghost.style.left=ev.clientX-size/2+'px';ghost.style.top=ev.clientY-size/2+'px';
    };
    const end=ev=>{
      removeEventListener('pointermove',move);removeEventListener('pointerup',end);removeEventListener('pointercancel',end);
      if(!ghost)return;
      ghost.remove();pc.style.opacity='';
      const to=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('.sq');
      if(ev.type==='pointercancel'||!to||!board.contains(to)||to.dataset.sq===from)return;
      const click=s=>board.querySelector(`[data-sq="${s}"]`)?.click();
      dragged=true;
      if(!board.querySelector(`[data-sq="${from}"]`).classList.contains('sel'))click(from);
      click(to.dataset.sq);
      dragged=false;
    };
    addEventListener('pointermove',move);addEventListener('pointerup',end);addEventListener('pointercancel',end);
  });
}

// Board colours and sound switch in the header.
const themes={Green:['#ebecd0','#739552'],Brown:['#f0d9b5','#b58863'],Blue:['#dee3e6','#788a9e'],Purple:['#eae6f2','#8877b0'],Grey:['#dcdcdc','#8b8b8b']};
const pick=document.createElement('select'),sound=document.createElement('button');
pick.id='theme';pick.setAttribute('aria-label','Board colour');
for(const n in themes)pick.add(new Option(n));
const paint=n=>{const [l,d]=themes[n]||themes.Green;document.documentElement.style.setProperty('--sl',l);document.documentElement.style.setProperty('--sd',d);};
pick.value=themes[get('theme')]?get('theme'):'Green';paint(pick.value);
pick.onchange=()=>{set('theme',pick.value);paint(pick.value);};
const label=()=>{sound.textContent=muted?'🔇':'🔊';sound.setAttribute('aria-label',muted?'Turn sound on':'Turn sound off');};
sound.onclick=()=>{muted=!muted;set('muted',muted?'1':'0');label();};label();
document.querySelector('header').append(pick,sound);

// Group the right-hand panel for wide screens.
const side=document.createElement('div');side.id='side';
side.append($('coach'),$('list'),document.querySelector('#review nav'));$('review').append(side);

// Coach: Professor Hoot.
const face=mood=>`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 14L20 18Q32 10 44 18L54 14 52 32Q58 58 32 60Q6 58 12 32Z" fill="#8a6242"/><ellipse cx="32" cy="46" rx="13" ry="11" fill="#e8d3ae"/><g fill="#fff" stroke="#262522" stroke-width="2"><circle cx="23" cy="28" r="9"/><circle cx="41" cy="28" r="9"/></g>${mood==='happy'?'<path d="M19 29q4-6 8 0M37 29q4-6 8 0" fill="none" stroke="#262522" stroke-width="2.5"/>':'<circle cx="23" cy="29" r="3.5"/><circle cx="41" cy="29" r="3.5"/>'}${mood==='sad'?'<path d="M14 15l14 5M50 15l-14 5" stroke="#262522" stroke-width="3"/>':''}<path d="M28 36h8l-4 7z" fill="#f2a93b"/></svg>`;
const coach=document.createElement('div');coach.id='hoot';coach.innerHTML=face('calm');
$('coach').prepend(coach);
new MutationObserver(()=>{
  const t=$('comment').querySelector('.tag')?.textContent;
  coach.innerHTML=face(['??','?','?!','✕'].includes(t)?'sad':['!!','!','★'].includes(t)?'happy':'calm');
  if(innerWidth>=900)$('list').querySelector('.on')?.scrollIntoView({block:'nearest'});
}).observe($('comment'),{childList:true,subtree:true});

// Arrow keys step through the game on a laptop.
addEventListener('keydown',e=>{
  if($('result').hidden||$('review').hidden||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
  const b=$(e.key==='ArrowLeft'?'prev':e.key==='ArrowRight'?'next':'');
  if(b){e.preventDefault();b.click();}
});
