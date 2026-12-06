/* ---------- Klasik kurallar ---------- */
const FILES='abcdefgh';
const nm=i=>FILES[i%8]+(8-(i>>3));
const col=p=>p?(p===p.toUpperCase()?'w':'b'):null;
const opp=c=>c==='w'?'b':'w';
const isK=p=>p==='k'||p==='K';
const DIRS={n:[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]],b:[[1,1],[1,-1],[-1,1],[-1,-1]],r:[[1,0],[-1,0],[0,1],[0,-1]]};
DIRS.q=DIRS.k=[...DIRS.b,...DIRS.r];
function start(){return{b:[...'rnbqkbnrpppppppp'+'.'.repeat(32)+'PPPPPPPPRNBQKBNR'].map(c=>c==='.'?null:c),t:'w',c:'KQkq',ep:-1,h:0,n:1}}
function attacked(b,i,by){
  const f=i%8,r=i>>3,W=by==='w',on=(ff,rr)=>ff>=0&&ff<8&&rr>=0&&rr<8;
  const pr=W?r+1:r-1;for(const df of[-1,1])if(on(f+df,pr)&&b[pr*8+f+df]===(W?'P':'p'))return true;
  for(const[df,dr]of DIRS.n)if(on(f+df,r+dr)&&b[(r+dr)*8+f+df]===(W?'N':'n'))return true;
  for(const[df,dr]of DIRS.k)if(on(f+df,r+dr)&&b[(r+dr)*8+f+df]===(W?'K':'k'))return true;
  for(const[df,dr]of DIRS.r)if(on(f+df,r+dr)&&b[(r+dr)*8+f+df]===(W?'E':'e'))return true;
  const Q=W?'Q':'q';
  for(const[set,a]of[['b',W?'BE':'be'],['r',W?'R':'r']])for(const[df,dr]of DIRS[set]){
    let ff=f+df,rr=r+dr;while(on(ff,rr)){const p=b[rr*8+ff];if(p){if(a.includes(p)||p===Q)return true;break}ff+=df;rr+=dr}}
  return false}
function gen(s){
  const m=[],b=s.b,me=s.t,op=opp(me);
  for(let i=0;i<64;i++){const p=b[i];if(!p||col(p)!==me)continue;const t=p.toLowerCase(),f=i%8,r=i>>3;
    if(t==='p'){const d=me==='w'?-1:1,sr=me==='w'?6:1,lr=me==='w'?0:7,r1=r+d;if(r1<0||r1>7)continue;
      const add=(to,x)=>{if((to>>3)===lr)for(const q of'qrbn')m.push({f:i,t:to,p:q,...x});else m.push({f:i,t:to,...x})};
      if(!b[r1*8+f]){add(r1*8+f);if(r===sr&&!b[(r+2*d)*8+f])m.push({f:i,t:(r+2*d)*8+f,dbl:1})}
      for(const df of[-1,1]){const ff=f+df;if(ff<0||ff>7)continue;const to=r1*8+ff;if(b[to]&&col(b[to])===op)add(to);else if(to===s.ep)add(to,{e:1})}
    }else{const sets=t==='e'?[[DIRS.b,0],[DIRS.r,1]]:[[DIRS[t],t==='n'||t==='k'?1:0]];
      for(const[ds,one]of sets)for(const[df,dr]of ds){let ff=f+df,rr=r+dr;while(ff>=0&&ff<8&&rr>=0&&rr<8){const to=rr*8+ff,q=b[to];if(q){if(col(q)===op)m.push({f:i,t:to});break}m.push({f:i,t:to});if(one)break;ff+=df;rr+=dr}}
      if(t==='k'){const W=me==='w',k=W?60:4,R=W?'R':'r';
        if(i===k&&!attacked(b,k,op)){
          if(s.c.includes(W?'K':'k')&&!b[k+1]&&!b[k+2]&&b[k+3]===R&&!attacked(b,k+1,op)&&!attacked(b,k+2,op))m.push({f:k,t:k+2,k:1});
          if(s.c.includes(W?'Q':'q')&&!b[k-1]&&!b[k-2]&&!b[k-3]&&b[k-4]===R&&!attacked(b,k-1,op)&&!attacked(b,k-2,op))m.push({f:k,t:k-2,k:1})}}
    }}
  return m}
function make(s,m){
  const b=s.b.slice(),p=b[m.f],t=p.toLowerCase(),me=s.t;let cap=b[m.t];
  b[m.t]=m.p?(me==='w'?m.p.toUpperCase():m.p):p;b[m.f]=null;
  if(m.e){const ci=m.t+(me==='w'?8:-8);cap=b[ci];b[ci]=null}
  if(m.k){const right=m.t>m.f,rf=right?m.t+1:m.t-2,rt=right?m.t-1:m.t+1;b[rt]=b[rf];b[rf]=null}
  let c=s.c;if(t==='k')c=c.replace(me==='w'?/[KQ]/g:/[kq]/g,'');
  for(const[q,ch]of[[63,'K'],[56,'Q'],[7,'k'],[0,'q']])if(m.f===q||m.t===q)c=c.replace(ch,'');
  return{b,t:opp(me),c,ep:m.dbl?(m.f+m.t)/2:-1,h:(t==='p'||cap)?0:s.h+1,n:s.n+(me==='b'?1:0)}}
const kingAt=(b,c)=>b.indexOf(c==='w'?'K':'k');
const inCheck=s=>attacked(s.b,kingAt(s.b,s.t),opp(s.t));
const legal=s=>gen(s).filter(m=>{const n=make(s,m);return!attacked(n.b,kingAt(n.b,s.t),n.t)});
const uci=m=>nm(m.f)+nm(m.t)+(m.p||'');
function san(s,m,L){
  if(m.k)return m.t>m.f?'O-O':'O-O-O';
  const p=s.b[m.f],t=p.toLowerCase(),cap=s.b[m.t]||m.e;let o='';
  if(t==='p'){if(cap)o=FILES[m.f%8]}else{o=t.toUpperCase();
    const amb=L.filter(x=>x.t===m.t&&x.f!==m.f&&s.b[x.f]===p);
    if(amb.length){if(amb.every(x=>x.f%8!==m.f%8))o+=FILES[m.f%8];else if(amb.every(x=>(x.f>>3)!==(m.f>>3)))o+=8-(m.f>>3);else o+=nm(m.f)}}
  o+=(cap?'x':'')+nm(m.t)+(m.p?'='+m.p.toUpperCase():'');
  const n=make(s,m);if(inCheck(n))o+=legal(n).length?'+':'#';return o}
const key=s=>s.b.map(p=>p||'.').join('')+s.t+s.c+s.ep;
function replay(moves){
  let s=start(),prev=null;const seen={[key(s)]:1},sans=[],ok=[];let last=null,rep=1;
  for(const u of moves){const L=legal(s),m=L.find(x=>uci(x)===u);if(!m)break;sans.push(san(s,m,L));ok.push(u);prev=s;s=make(s,m);last=m;const k=key(s);rep=seen[k]=(seen[k]||0)+1}
  const ev=[];
  if(last){const cs=last.e?last.t+(prev.t==='w'?8:-8):last.t;if(prev.b[cs])ev.push({k:'kill',sq:cs,p:prev.b[cs]});ev.push({k:'mv',f:last.f,t:last.t});
    if(last.k){const R=last.t>last.f;ev.push({k:'mv',f:R?last.t+1:last.t-2,t:R?last.t-1:last.t+1})}}
  return{s,sans,moves:ok,last,rep,ev}}
function outcome(r){
  const s=r.s,L=legal(s);
  if(!L.length)return inCheck(s)?{result:s.t==='w'?'0-1':'1-0',reason:'mate'}:{result:'1/2',reason:'stalemate'};
  if(s.h>=100)return{result:'1/2',reason:'fifty'};
  if(r.rep>=3)return{result:'1/2',reason:'rep'};
  const rest=s.b.filter(p=>p&&!'kK'.includes(p));
  if(!rest.length||(rest.length===1&&'nNbB'.includes(rest[0])))return{result:'1/2',reason:'material'};
  return null}

/* ---------- Klasik bilgisayar ---------- */
const VAL={p:100,n:320,b:330,e:450,r:500,q:900,k:0};
function evalB(b){let v=0;for(let i=0;i<64;i++){const p=b[i];if(!p)continue;const t=p.toLowerCase(),f=i%8,r=i>>3,W=p!==t;
  let x=VAL[t];const cen=7-Math.abs(f-3.5)-Math.abs(r-3.5);
  if(t==='n'||t==='b'||t==='e')x+=cen*5;else if(t==='p')x+=(W?6-r:r-1)*8+(f>1&&f<6?cen*2:0);else if(t==='q')x+=cen*2;
  v+=W?x:-x}return v}
function think(s,level){
  const depth=level===3?4:level;let best=null;
  const search=(s,d,a,bt,ply)=>{
    if(d===0)return(s.t==='w'?1:-1)*evalB(s.b);
    const L=legal(s);if(!L.length)return inCheck(s)?-1e5+ply:0;
    if(ply===0)L.sort(()=>Math.random()-.5);
    L.sort((x,y)=>(s.b[y.t]?VAL[s.b[y.t].toLowerCase()]:0)-(s.b[x.t]?VAL[s.b[x.t].toLowerCase()]:0)+(y.p?800:0)-(x.p?800:0));
    for(const m of L){const v=-search(make(s,m),d-1,-bt,-a,ply+1);if(v>a){a=v;if(ply===0)best=m}if(a>=bt)break}
    return a};
  const L=legal(s);if(depth===1&&Math.random()<.3)return L[Math.floor(Math.random()*L.length)];
  search(s,depth,-1e9,1e9,0);return best||L[0]}

/* ---------- Süper Güç ---------- */
const FIRE=30000;
const phase=ply=>ply>=60?4:ply>=30?3:ply>=12?2:1;
const PHN={1:'Sessizlik',2:'Uyanış',3:'Öfke',4:'Kıyamet'},PHAT={2:12,3:30,4:60};
const SK={
  p1:{c:3,n:'Piyon Hücumu',d:'Bütün piyonların aynı anda bir kare ileri atılır.'},
  p2:{c:5,n:'Kamikaze',d:'Bu piyon kendini patlatır: yanındaki düşman taşları yok olur, yeri alev alır.'},
  n1:{c:3,n:'Çifte Sıçrayış',d:'Art arda iki at hamlesi; ikincisinde taş alabilir.'},
  n2:{c:6,n:'Alevli Uçuş',d:'Ateş kanatlarla 3 kare içinde istediği yere uçar, yanındaki 3 düşman piyonu yakar ve çevresindeki 5 boş kareye 30 saniyelik alev bırakır.'},
  b1:{c:3,n:'Yıldırım Geçişi',d:'Yan kareye geçip kare rengini değiştirir; oradan çaprazındaki düşmana ardında yıldırımlar bırakarak atılıp alır.'},
  b2:{c:6,n:'Fil Hücumu',d:'Gerçek bir file dönüşür ve dümdüz en öne koşar, yolundaki 3 düşman taşı ezer. Savaş Fili olarak kalır.'},
  r1:{c:4,n:'Gülle',d:'Düz bir hatta gülle atar; ilk vurduğu düşman taşı yok olur.'},
  r2:{c:7,n:'Deprem',d:'Satırı ve sütunu boyunca yer yarılır: düşman piyonları düşer, diğer düşman taşları bir tur sersemler.'},
  q1:{c:4,n:'Buz Fırtınası',d:'2 kare çevresindeki düşman taşlar bir tur donar.'},
  q2:{c:8,n:'Kara Delik',d:'Gidebildiği boş bir kareye kara delik açar; yanındaki düşman taşları yutulur, delik 30 saniye açık kalır.'},
  k1:{c:3,n:'Kraliyet Kalkanı',d:'Yanındaki kendi taşlarına kalkan: rakibin sıradaki turunda alınamazlar.'},
  k2:{c:7,n:'Diriliş',d:'Kaybettiğin bir taşı şahın yanında diriltir. Oyunda bir kez.'},
  p3:{c:2,n:'Kartopu',x:1,d:'Önüne 4 kareye kadar kartopu atar: ilk vurduğu düşman piyonu devrilir, diğer taşlar bir tur donar.'},
  n3:{c:5,n:'Ren Geyiği Koşusu',x:1,d:'At ren geyiğine dönüşüp düz bir hatta dörtnala koşar; üstünden atladığı 2 düşman piyonu ezer.'},
  b3:{c:3,n:'Şeker Kancası',x:1,d:'Şeker bastonuyla çaprazındaki düşman taşı yanına çeker. Alevin üstüne çekilen taş yanar.'},
  r3:{c:4,n:'Hediye Mancınığı',x:1,d:'Satırına ya da sütununa hediye fırlatır: düşmana düşerse patlar, boş kareye düşerse hediye kutusu olur.'},
  q3:{c:6,n:'Yılbaşı Yıldızı',x:1,d:'Yıldıza dönüşüp 8 yöne ışık saçar: ilk vurduğu düşman piyonları ölür, diğerleri donar.'},
  k3:{c:8,n:'Noel Baba Çağır',x:1,d:'Noel Baba kızağıyla seçtiğin sıradan geçer: yaramaz düşmanlara kömür (en fazla 3 taş ölür), kendi taşlarına kalkan ve hediye. Oyunda bir kez.'}};
for(const k in SK)SK[k].ph=k[1]==='1'||k==='p3'||k==='b3'||k==='r3'?2:3;
const GIFT=['Enerji +3','Kalkan','Yükseltme','Sürpriz Bomba!','Kar Fırtınası','Kömür! −2 enerji'];
const PASS={p:'Bombalı piyonlar (c ve f) ölünce patlar. 2 taş alan piyon Vahşi olur, önündeki taşı da alabilir.',
  n:'2 taş alınca Kabus At olur: her hamlesinde ayrıldığı kare alev alır.',
  b:'2 taş alınca Savaş Filine evrilir: çapraz kayar, düz bir kare de gider.',
  e:'Savaş Fili: çapraz kayar, düz bir kare de gider.',
  r:'2 taş alınca Kara Kale olur: aldığı taşın yanındaki düşman piyonları da ölür.',
  q:'2 taş alınca Kan Kraliçesi olur: aldığı her taş 2 kat enerji verir.',
  k:'Tek başına kalırsa BOSS olur: etrafına kaleler diker, 2 kare sıçrar, her 3 turunda yeni kale çıkarır.'};
const PN={p:'Piyon',n:'At',b:'Fil',e:'Savaş Fili',r:'Kale',q:'Vezir',k:'Şah'};
const UC={p:'#7ed957',n:'#ff6a1a',b:'#7fb6ff',e:'#7fb6ff',r:'#d0a46a',q:'#b07bff',k:'#ffd54a'};
const kindOf=t=>t==='e'?'b':t;
const onB=(x,y)=>x>=0&&x<8&&y>=0&&y<8;
const NEAR=r=>Array.from({length:64},(_,i)=>{const o=[],f=i%8,y=i>>3;for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(!dx&&!dy)continue;if(onB(f+dx,y+dy))o.push((y+dy)*8+f+dx)}return o});
const N1=NEAR(1),N2=NEAR(2),N3=NEAR(3);
const STEP=ds=>Array.from({length:64},(_,i)=>ds.filter(([dx,dy])=>onB(i%8+dx,(i>>3)+dy)).map(([dx,dy])=>((i>>3)+dy)*8+i%8+dx));
const KN=STEP(DIRS.n),ORTHO=STEP(DIRS.r);
const LINES=Array.from({length:64},(_,i)=>{const o=[];for(let k=0;k<8;k++){if(k!==i%8)o.push((i>>3)*8+k);if(k!==(i>>3))o.push(k*8+i%8)}return o});
const BOMB0=[10,13,50,53];
function sStart(x){const s=start(),z=()=>Array(64).fill(0);
  return Object.assign(s,{x:x?1:0,gift:{},santa:{w:0,b:0},tag:s.b.map((_,i)=>BOMB0.includes(i)?1:0),xp:z(),en:{w:0,b:0},pe:{w:0,b:0},pp:{w:0,b:0},qInf:{w:0,b:0},hz:{},frz:{},shd:{},ply:0,boss:{w:0,b:0},bc:{w:0,b:0},rez:{w:0,b:0},met:-1})}
const hzAt=(s,i,now)=>{const h=s.hz[i];return!!h&&h[0]>now};
const frozen=(s,i)=>s.frz[i]>=s.ply;
const shielded=(s,i)=>s.shd[i]>=s.ply;
const sAtt=(s,b,i,by)=>attacked(b,i,by)||(!!s.boss[by]&&N2[i].some(q=>b[q]===(by==='w'?'K':'k')));
const sInCheck=s=>sAtt(s,s.b,kingAt(s.b,s.t),opp(s.t));
const canAdv=(s,i,d,now)=>{const to=i+d,r=to>>3;return r>0&&r<7&&!s.b[to]&&!hzAt(s,to,now)};
function chargePath(s,i,now){const me=col(s.b[i]),st=me==='w'?-8:8,path=[];let q=i+st,k=0;
  while(q>=0&&q<64){if(hzAt(s,q,now))break;const x=s.b[q];if(x){if(col(x)===me||isK(x)||shielded(s,q))break;k++}path.push(q);if(k===3)break;q+=st}
  return path}
function cannonPath(s,f,d){const me=col(s.b[f]),[df,dr]=DIRS.r[d];let x=f%8+df,y=(f>>3)+dr;const path=[];
  while(onB(x,y)){const q=y*8+x,p=s.b[q];path.push(q);if(p)return{path,hit:col(p)!==me&&!isK(p)&&!shielded(s,q)?q:-1};x+=df;y+=dr}
  return{path,hit:-1}}
function lostTypes(s,c){const have={q:0,r:0,b:0,n:0,p:0};for(const p of s.b)if(p&&col(p)===c&&!isK(p)){const t=kindOf(p.toLowerCase());have[t]++}
  const st={q:1,r:2,b:2,n:2,p:8};return'qrbnp'.split('').filter(t=>have[t]<st[t])}
function sGen(s,now,sp=true){
  const me=s.t,op=opp(me),b=s.b,out=[],ph=phase(s.ply),d=me==='w'?-8:8,P=me==='w'?'P':'p',OP=op==='w'?'P':'p';
  const okT=q=>!hzAt(s,q,now),foe=q=>!!b[q]&&col(b[q])===op&&!isK(b[q])&&!shielded(s,q);
  for(const m of gen(s)){if(frozen(s,m.f)||!okT(m.t)||(b[m.t]&&shielded(s,m.t)))continue;
    if(m.k&&!okT((m.f+m.t)/2))continue;if(m.e&&shielded(s,m.t-d))continue;out.push(m)}
  if(ph>=2)for(let i=0;i<64;i++){if(b[i]!==P||frozen(s,i)||s.xp[i]<2)continue;const to=i+d;if(to<0||to>63||!foe(to)||!okT(to))continue;
    if((to>>3)===0||(to>>3)===7)for(const q of'qrbn')out.push({f:i,t:to,p:q});else out.push({f:i,t:to})}
  if(s.boss[me]){const k=kingAt(b,me);for(const q of N2[k])if(!N1[k].includes(q)&&okT(q)&&(!b[q]||foe(q)))out.push({f:k,t:q})}
  const sph=Math.max(ph,(s.pp&&s.pp[me])||0);if(!sp||sph<2)return out;
  const queenPower=!!s.qInf?.[me]&&b.some(p=>p&&col(p)===me&&p.toLowerCase()==='q');
  const en=s.en[me],can=k=>(en>=SK[k].c||(k[0]==='q'&&queenPower))&&sph>=SK[k].ph&&(!SK[k].x||s.x);
  if(can('p1')&&b.some((p,i)=>p===P&&!frozen(s,i)&&canAdv(s,i,d,now)))out.push({u:'p1'});
  for(let i=0;i<64;i++){const p=b[i];if(!p||col(p)!==me||frozen(s,i))continue;const t=kindOf(p.toLowerCase());
    if(t==='p'){if(can('p2')&&N1[i].some(foe))out.push({u:'p2',f:i})}
    else if(t==='n'){
      if(can('n1')){const seen=new Set;for(const m of KN[i])if(!b[m]&&okT(m))for(const q of KN[m])if(q!==i&&!seen.has(q)&&okT(q)&&(!b[q]||foe(q))){seen.add(q);out.push({u:'n1',f:i,m,t:q})}}
      if(can('n2'))for(const q of N3[i])if(okT(q)&&(!b[q]||foe(q)))out.push({u:'n2',f:i,t:q})}
    else if(t==='b'){
      if(can('b1')){const seen=new Set;for(const m of ORTHO[i]){if(b[m]||!okT(m))continue;if(!seen.has(m)){seen.add(m);out.push({u:'b1',f:i,m,t:m})}
        for(const[dx,dy]of DIRS.b){let x=m%8+dx,y=(m>>3)+dy;while(onB(x,y)){const q=y*8+x;if(q!==i&&b[q]){if(foe(q)&&okT(q)&&!seen.has(q)){seen.add(q);out.push({u:'b1',f:i,m,t:q})}break}x+=dx;y+=dy}}}}
      if(can('b2')&&chargePath(s,i,now).length)out.push({u:'b2',f:i})}
    else if(t==='r'){
      if(can('r1'))for(let k=0;k<4;k++)if(cannonPath(s,i,k).hit>=0)out.push({u:'r1',f:i,d:k});
      if(can('r2')&&LINES[i].some(q=>b[q]&&col(b[q])===op&&!isK(b[q])&&!shielded(s,q)))out.push({u:'r2',f:i})}
    else if(t==='q'){
      if(can('q1')&&N2[i].some(q=>b[q]&&col(b[q])===op&&!isK(b[q])))out.push({u:'q1',f:i});
      if(can('q2'))for(const[dx,dy]of DIRS.q){let x=i%8+dx,y=(i>>3)+dy;while(onB(x,y)){const q=y*8+x;if(b[q])break;if(okT(q)&&N1[q].some(foe))out.push({u:'q2',f:i,t:q});x+=dx;y+=dy}}}
    else if(t==='k'){
      if(can('k1')&&N1[i].some(q=>b[q]&&col(b[q])===me))out.push({u:'k1',f:i});
      if(can('k2')&&!s.rez[me]){const lost=lostTypes(s,me);for(const q of N1[i])if(!b[q]&&okT(q))for(const x of lost){if(x==='p'&&((q>>3)===0||(q>>3)===7))continue;out.push({u:'k2',f:i,t:q,x})}}}
    if(s.x)xGen(s,now,i,t,can,out,okT,foe)}
  return out}
const ray=(i,dx,dy)=>{const o=[];let x=i%8+dx,y=(i>>3)+dy;while(onB(x,y)){o.push(y*8+x);x+=dx;y+=dy}return o};
function snowHit(s,i){const d=col(s.b[i])==='w'?-8:8;for(let k=1;k<=4;k++){const q=i+d*k;if(q<0||q>63)return-1;if(s.b[q])return q}return-1}
function deerRun(s,i,k,now){const me=col(s.b[i]),[dx,dy]=DIRS.q[k],path=[];let land=-1;
  for(const q of ray(i,dx,dy)){if(hzAt(s,q,now))break;const p=s.b[q];if(p&&(col(p)===me||isK(p)))break;path.push(q);if(!p)land=q}
  const L=land<0?[]:path.slice(0,path.indexOf(land)+1);return{land:L.length>=2?land:-1,path:L}}
function xGen(s,now,i,t,can,out,okT,foe){const b=s.b,me=s.t,op=opp(me);
  if(t==='p'&&can('p3')){const q=snowHit(s,i);if(q>=0&&col(b[q])===op&&!isK(b[q])&&!shielded(s,q))out.push({u:'p3',f:i})}
  if(t==='n'&&can('n3'))for(let k=0;k<8;k++){const r=deerRun(s,i,k,now);if(r.land>=0)out.push({u:'n3',f:i,d:k,t:r.land})}
  if(t==='b'&&can('b3'))for(let k=0;k<4;k++){const[dx,dy]=DIRS.b[k],rr=ray(i,dx,dy);const j=rr.findIndex(q=>b[q]);if(j>=1&&foe(rr[j]))out.push({u:'b3',f:i,d:k,t:rr[j]})}
  if(t==='r'&&can('r3'))for(const[dx,dy]of DIRS.r){const rr=ray(i,dx,dy);for(let j=1;j<rr.length;j++){const q=rr[j];if(b[q]?foe(q):okT(q)&&!s.gift[q])out.push({u:'r3',f:i,t:q})}}
  if(t==='q'&&can('q3')&&DIRS.q.some(([dx,dy])=>{const q=ray(i,dx,dy).find(q=>b[q]);return q!=null&&foe(q)}))out.push({u:'q3',f:i});
  if(t==='k'&&can('k3')&&!s.santa[me])for(let r=0;r<8;r++)if([0,1,2,3,4,5,6,7].some(c=>foe(r*8+c)))out.push({u:'k3',f:i,t:r*8})}
function sApply(s,a,now){
  const me=s.t,op=opp(me),ev=[],Q=[],ph=phase(s.ply),OP=op==='w'?'P':'p';let kills=0,dk=0,cost=0,actor=-1,direct=true;
  const ns={b:s.b.slice(),tag:s.tag.slice(),xp:s.xp.slice(),t:op,c:s.c,ep:-1,h:s.h+1,n:s.n+(me==='b'?1:0),en:{...s.en},pe:{...(s.pe||s.en)},pp:{...(s.pp||{w:0,b:0})},qInf:{...(s.qInf||{w:0,b:0})},hz:{},frz:{},shd:{},ply:s.ply+1,boss:{...s.boss},bc:{...s.bc},rez:{...s.rez},met:s.met,x:s.x,gift:{...s.gift},santa:{...s.santa}};const GQ=[],bonus={w:0,b:0};
  for(const k in s.hz)if(s.hz[k][0]>now)ns.hz[k]=s.hz[k];
  for(const k in s.frz)if(s.frz[k]>=ns.ply)ns.frz[k]=s.frz[k];
  for(const k in s.shd)if(s.shd[k]>=ns.ply)ns.shd[k]=s.shd[k];
  const B=ns.b,T=ns.tag,X=ns.xp,setHz=(i,ty)=>{ns.hz[i]=[now+FIRE,ty]},freeH=i=>!(ns.hz[i]&&ns.hz[i][0]>now);
  const kill=i=>{const p=B[i];if(!p||isK(p)||shielded(s,i))return false;B[i]=null;if(col(p)!==me){kills++;if(direct)dk++}if(T[i]&&ph>=2)Q.push([i,col(p)]);T[i]=0;X[i]=0;delete ns.frz[i];delete ns.shd[i];ev.push({k:'kill',sq:i,p});return true};
  const move=(f,t)=>{B[t]=B[f];T[t]=T[f];X[t]=X[f];B[f]=null;T[f]=0;X[f]=0;delete ns.frz[f];delete ns.frz[t];delete ns.shd[f];if(ns.gift[t]){delete ns.gift[t];GQ.push(t)}};
  const openGift=t=>{const p=B[t];if(!p)return;const c=col(p),r=((Math.imul(ns.ply+7,2654435761)^Math.imul(t+3,40503))>>>0)%6;ev.push({k:'gift',sq:t,r});
    if(r===0)bonus[c]+=3;else if(r===1)ns.shd[t]=ns.ply+2;
    else if(r===2){const lo=p.toLowerCase();if(lo==='p'){B[t]=c==='w'?'N':'n';T[t]=0}else{X[t]=Math.max(X[t],2);if(lo==='b')B[t]=c==='w'?'E':'e'}}
    else if(r===3){if(!isK(p)){ev.push({k:'boom',sq:t});kill(t)}}
    else if(r===4){const v=opp(c);for(const y of N1[t])if(B[y]&&col(B[y])===v&&!isK(B[y]))ns.frz[y]=v===op?ns.ply:ns.ply+1}
    else bonus[c]-=2};
  const flush=()=>{direct=false;while(Q.length){const[i,o]=Q.shift();ev.push({k:'boom',sq:i});if(B[i]&&col(B[i])!==o)kill(i);for(const y of N1[i])if(B[y]&&col(B[y])!==o)kill(y);if(!B[i])setHz(i,'f')}};
  if(!a.u){const p=s.b[a.f],t=p.toLowerCase();
    if(a.e)kill(a.t+(me==='w'?8:-8));else if(B[a.t])kill(a.t);
    if(t==='p'||kills)ns.h=0;
    move(a.f,a.t);actor=a.t;ev.push({k:'mv',f:a.f,t:a.t});
    if(a.p){B[a.t]=me==='w'?a.p.toUpperCase():a.p;T[a.t]=0}
    if(a.k){const R=a.t>a.f,rf=R?a.t+1:a.t-2,rt=R?a.t-1:a.t+1;move(rf,rt);ev.push({k:'mv',f:rf,t:rt})}
    if(a.dbl)ns.ep=(a.f+a.t)/2;
    if(ph>=2&&s.xp[a.f]>=2){if(t==='n'){setHz(a.f,'f');ev.push({k:'fire',sq:a.f})}if(t==='r'&&kills)for(const x of N1[a.t])if(B[x]===OP)kill(x)}
  }else{const queenPower=a.u[0]==='q'&&s.qInf?.[me]&&s.b.some(p=>p&&col(p)===me&&p.toLowerCase()==='q');cost=queenPower?0:SK[a.u].c;ns.h=0;const P=s.b[a.f];ev.push({k:'ult',u:a.u});
    switch(a.u){
      case'p1':{const d=me==='w'?-8:8,PP=me==='w'?'P':'p',o=[];for(let i=0;i<64;i++)if(B[i]===PP&&!frozen(s,i))o.push(i);if(me==='b')o.reverse();
        const l=[];for(const i of o)if(canAdv(ns,i,d,now)){move(i,i+d);l.push(i);ev.push({k:'mv',f:i,t:i+d})}ev.push({k:'charge',l});break}
      case'p2':ev.push({k:'kami',sq:a.f});B[a.f]=null;T[a.f]=0;X[a.f]=0;ev.push({k:'kill',sq:a.f,p:P});Q.push([a.f,me]);break;
      case'n1':ev.push({k:'hop2',f:a.f,m:a.m,t:a.t,p:P});if(B[a.t])kill(a.t);move(a.f,a.t);actor=a.t;break;
      case'n2':{ev.push({k:'fly',f:a.f,t:a.t,p:P});if(B[a.t])kill(a.t);move(a.f,a.t);actor=a.t;const burned=[];
        for(const x of N1[a.t]){if(burned.length>=3)break;if(B[x]===OP&&kill(x))burned.push(x)}
        const fs=[];for(const x of[...ORTHO[a.t],...N1[a.t],...N2[a.t]])if(fs.length<5&&!B[x]&&!burned.includes(x)&&!fs.includes(x)&&freeH(x))fs.push(x);
        fs.forEach(x=>setHz(x,'f'));ev.push({k:'fires',l:fs});break}
      case'b1':ev.push({k:'bolt',f:a.f,m:a.m,t:a.t});if(B[a.t])kill(a.t);move(a.f,a.t);actor=a.t;break;
      case'b2':{const path=chargePath(s,a.f,now),end=path[path.length-1],E=me==='w'?'E':'e';ev.push({k:'stomp',f:a.f,t:end,p:E});
        for(const x of path)if(B[x])kill(x);move(a.f,end);B[end]=E;actor=end;break}
      case'r1':{const{hit}=cannonPath(s,a.f,a.d);ev.push({k:'ball',f:a.f,t:hit});kill(hit);actor=a.f;break}
      case'r2':{ev.push({k:'quake',f:a.f});const l=[];for(const x of LINES[a.f]){const y=B[x];if(!y||col(y)!==op||isK(y)||shielded(s,x))continue;if(y===OP)kill(x);else{ns.frz[x]=ns.ply;l.push(x)}}ev.push({k:'stun',l});actor=a.f;break}
      case'q1':{const l=N2[a.f].filter(x=>B[x]&&col(B[x])===op&&!isK(B[x]));l.forEach(x=>ns.frz[x]=ns.ply);ev.push({k:'freeze',f:a.f,l});actor=a.f;break}
      case'q2':ev.push({k:'hole',f:a.f,t:a.t});for(const x of N1[a.t])if(B[x]&&col(B[x])===op)kill(x);setHz(a.t,'v');actor=a.f;break;
      case'k1':{const l=N1[a.f].filter(x=>B[x]&&col(B[x])===me);l.forEach(x=>ns.shd[x]=ns.ply);ev.push({k:'shield',l});break}
      case'k2':B[a.t]=me==='w'?a.x.toUpperCase():a.x;T[a.t]=0;X[a.t]=0;ns.rez[me]=1;ev.push({k:'revive',f:a.f,t:a.t});if(ns.gift[a.t]){delete ns.gift[a.t];GQ.push(a.t)}break;
      case'p3':{const q=snowHit(s,a.f);ev.push({k:'snow',f:a.f,t:q});if(B[q]===OP)kill(q);else{ns.frz[q]=ns.ply;ev.push({k:'stun',l:[q],c:'#bdefff'})}actor=a.f;break}
      case'n3':{const r=deerRun(s,a.f,a.d,now);ev.push({k:'deer',f:a.f,t:r.land,p:P});let c=0;for(const q of r.path)if(q!==r.land&&B[q]===OP&&c<2&&kill(q))c++;move(a.f,r.land);actor=r.land;break}
      case'b3':{const st=DIRS.b[a.d],to=a.f+st[1]*8+st[0];ev.push({k:'hook',f:a.f,t:a.t,to});move(a.t,to);if(ns.hz[to]&&ns.hz[to][0]>now){ev.push({k:'fire',sq:to});kill(to)}actor=a.f;break}
      case'r3':ev.push({k:'cata',f:a.f,t:a.t,hit:!!B[a.t]});if(B[a.t])kill(a.t);else ns.gift[a.t]=1;actor=a.f;break;
      case'q3':{const l=[];for(const[dx,dy]of DIRS.q){const q=ray(a.f,dx,dy).find(q=>B[q]);if(q==null)continue;l.push(q);const y=B[q];if(col(y)!==op||isK(y)||shielded(s,q))continue;if(y===OP)kill(q);else ns.frz[q]=ns.ply}ev.push({k:'star',f:a.f,l});actor=a.f;break}
      case'k3':{const row=a.t>>3,cols=me==='w'?[0,1,2,3,4,5,6,7]:[7,6,5,4,3,2,1,0];ns.santa[me]=1;ev.push({k:'santa',row,dir:me==='w'?1:-1});let c=0;const em=[],sh=[];
        for(const x of cols){const q=row*8+x,y=B[q];if(!y){if(freeH(q)&&!ns.gift[q])em.push(q);continue}if(isK(y))continue;
          if(col(y)===op){if(c<3&&!shielded(s,q)){ev.push({k:'coal',sq:q});kill(q);c++}}else{ns.shd[q]=ns.ply;sh.push(q)}}
        const gs=em.length?[em[Math.floor(em.length/3)],em[Math.floor(em.length*2/3)]].filter((v,j,A)=>A.indexOf(v)===j):[];gs.forEach(q=>ns.gift[q]=1);
        ev.push({k:'drops',l:gs});if(sh.length)ev.push({k:'shield',l:sh});break}}}
  for(const t of GQ)openGift(t);
  flush();
  if(ph>=2&&actor>=0&&B[actor]&&col(B[actor])===me&&dk&&!isK(B[actor])){const bef=X[actor];X[actor]+=dk;
    if(bef<2&&X[actor]>=2){if(B[actor].toLowerCase()==='b')B[actor]=me==='w'?'E':'e';ev.push({k:'evolve',sq:actor})}}
  const qe=actor>=0&&B[actor]&&B[actor].toLowerCase()==='q'&&X[actor]>=2&&ph>=2?kills:0;
  const cl=v=>Math.max(0,Math.min(10,v)),gain=(ph>=4?2:1)+kills+qe+bonus[me];ns.en[me]=cl(s.en[me]-cost+gain);ns.en[op]=cl(s.en[op]+bonus[op]);ns.pe[me]=cl(ns.pe[me]-cost+gain);ns.pe[op]=cl(ns.pe[op]+bonus[op]);
  const nph=phase(ns.ply);
  if(nph>=2){
    if(ns.boss[me]&&s.boss[me]){ns.bc[me]++;if(ns.bc[me]%3===0){const k=kingAt(B,me),x=N1[k].find(y=>!B[y]&&freeH(y)&&!ns.gift[y]);if(x!=null){B[x]=me==='w'?'R':'r';T[x]=0;X[x]=0;ev.push({k:'rise',l:[x]})}}}
    for(const c of['w','b'])if(!ns.boss[c]&&!B.some(p=>p&&col(p)===c&&!isK(p))){ns.boss[c]=1;const k=kingAt(B,c),l=[];
      for(const x of N1[k])if(!B[x]&&freeH(x)&&!ns.gift[x]){B[x]=c==='w'?'R':'r';T[x]=0;X[x]=0;l.push(x)}ev.push({k:'boss',sq:k,l})}}
  if(nph>=4&&ns.ply%4===0){
    if(ns.met>=0){const x=ns.met;ev.push({k:'meteor',sq:x});kill(x);if(!B[x])setHz(x,'f');flush()}
    let h=Math.imul(ns.ply,2654435761)>>>0;for(let i=0;i<64;i++)if(B[i])h=(h^Math.imul(B[i].charCodeAt(0)*(i+7),40503))>>>0;ns.met=h%64}
  if(ns.x&&nph>=2&&ns.ply%8===0&&Object.keys(ns.gift).length<3){const cs=[];for(let i=16;i<48;i++)if(!B[i]&&freeH(i)&&!ns.gift[i])cs.push(i);
    if(cs.length){const g=cs[(Math.imul(ns.ply,2246822519)>>>0)%cs.length];ns.gift[g]=1;ev.push({k:'giftspawn',sq:g})}}
  if(nph>ph)ev.push({k:'phase',p:nph});
  let c=s.c;const mv=a.u?null:s.b[a.f];
  if(mv==='K'||B[60]!=='K')c=c.replace(/[KQ]/g,'');
  if(mv==='k'||B[4]!=='k')c=c.replace(/[kq]/g,'');
  for(const[x,ch,R]of[[63,'K','R'],[56,'Q','R'],[7,'k','r'],[0,'q','r']])if(B[x]!==R||(!a.u&&(a.f===x||a.t===x)))c=c.replace(ch,'');
  ns.c=c;
  return{s:ns,ev,kills}}
function sLegalR(s,now,sp=true){const out=[];for(const a of sGen(s,now,sp)){const r=sApply(s,a,now);if(!sAtt(r.s,r.s.b,kingAt(r.s.b,s.t),r.s.t))out.push({a,r})}return out}
const code=a=>a.u?'U'+a.u+(a.f!=null?nm(a.f):'')+(a.m!=null?nm(a.m):'')+(a.t!=null?nm(a.t):'')+(a.d!=null?a.d:'')+(a.x||''):uci(a);
function sLabel(s,a,r){let o;
  if(a.u){const e=r.ev.find(e=>e.k==='ball'||e.k==='stomp'),tg=a.t!=null?a.t:e?e.t:-1;o='★'+SK[a.u].n+(a.u==='k3'?' '+(8-(a.t>>3))+'. sıra':tg>=0?' '+nm(tg):'')+(r.kills?' ×'+r.kills:'')}
  else{const p=s.b[a.f],t=p.toLowerCase(),cap=r.ev[0].k==='kill';
    o=a.k?(a.t>a.f?'O-O':'O-O-O'):(t==='p'?(cap?FILES[a.f%8]:''):t.toUpperCase())+(cap?'x':'')+nm(a.t)+(a.p?'='+a.p.toUpperCase():'')}
  if(sInCheck(r.s))o+='+';return o}
function sReplay(list,x){
  let s=sStart(x),ev=[],last=null;const sans=[],ok=[];
  for(const x of list){if(!x||typeof x.a!=='string')break;const t=+x.t||0;
    if(x.a[0]==='Z'){const ns={...s,en:{...s.en}};ev=[];
      if(x.a==='Zen')ns.en[s.t]=10;
      else if(x.a==='Zph'){const p=phase(s.ply);if(p<4){ns.ply=PHAT[p+1];ev=[{k:'phase',p:p+1}]}}
      else if(x.a==='Zpp'){ns.pp={...(s.pp||{w:0,b:0})};ns.pp[s.t]=Math.min(4,Math.max(phase(s.ply),ns.pp[s.t]||0)+1)}
      else if(x.a==='Zq3w'||x.a==='Zq3b'){
        const side=x.a[3],squares=x.squares;
        if(!Array.isArray(squares)||squares.length!==3||new Set(squares).size!==3||
          squares.some(i=>!Number.isInteger(i)||i<0||i>63||s.b[i]||hzAt(s,i,t)||s.gift[i]))break;
        ns.b=s.b.slice();ns.qInf={...(s.qInf||{w:0,b:0}),[side]:1};
        for(const i of squares)ns.b[i]=side==='w'?'Q':'q';
      }else break;
      s=ns;ok.push({a:x.a,t,...(x.squares?{squares:[...x.squares]}:{})});continue}
    const hit=sLegalR(s,t).find(o=>code(o.a)===x.a);if(!hit)break;
    sans.push(sLabel(s,hit.a,hit.r));ok.push({a:x.a,t});s=hit.r.s;ev=hit.r.ev;
    const a=hit.a,e=ev.find(e=>e.k==='ball'||e.k==='stomp');last={f:a.f!=null?a.f:-1,t:a.t!=null?a.t:e?e.t:-1}}
  return{s,sans,moves:ok,last,ev,sup:true,x:x?1:0}}
function sThink(s0,level,now){
  const L0=sLegalR(s0,now);if(!L0.length)return null;if(level===1&&Math.random()<.3)return L0[Math.floor(Math.random()*L0.length)].a;
  const evS=s=>{let v=evalB(s.b)+(s.en.w-s.en.b)*10;for(let i=0;i<64;i++){const p=s.b[i];if(!p)continue;const g=col(p)==='w'?1:-1;if(s.xp[i]>=2)v+=g*60;if(s.tag[i])v+=g*15}return v};
  let best=null;
  const search=(s,d,al,be,ply,L)=>{
    if(d===0)return(s.t==='w'?1:-1)*evS(s);
    L=L||sLegalR(s,now,ply<2);if(!L.length)return sInCheck(s)?-1e5+ply:0;
    L.sort((x,y)=>y.r.kills-x.r.kills);
    for(const{a,r}of L){const v=-search(r.s,d-1,-be,-al,ply+1);if(v>al){al=v;if(!ply)best=a}if(al>=be)break}
    return al};
  search(s0,level,-1e9,1e9,0,L0.slice().sort(()=>Math.random()-.5));return best||L0[0].a}
