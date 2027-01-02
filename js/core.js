// Built from templates/pairing_core.js by tools/build_pages.py. Edit that file, not this one.
/* Shared by live_board.html and offline_pairing.html (engine.py puts it into both). Ranking follows standings() in scripts/engine.py:
   points, then the tiebreaks in turn; head-to-head separates exactly two tied players; a recorded playoff beats every tiebreak. */
function rankRows(rows,tbs,po){tbs=tbs||["h2h","buchholz","wins","sb"];
 const lastFirst=n=>{const i=n.indexOf(" ");return(i<0?n:n.slice(i+1)+" "+n.slice(0,i)).toLowerCase()},r4=x=>Math.round(x*1e4)/1e4;
 const KEY={buchholz:r=>r4(r.bch),median_buchholz:r=>r4(r.mb||0),wins:r=>r.wins,sb:r=>r4(r.sb)};
 const h2h=(a,b)=>{const x=a.g.filter(y=>y[0]==b.n),z=b.g.filter(y=>y[0]==a.n);return x.length?x.reduce((s,y)=>s+y[1],0)-z.reduce((s,y)=>s+y[1],0):0};
 const two=(g,d)=>d>0?[[g[0]],[g[1]]]:[[g[1]],[g[0]]];
 const split=(g,tb)=>{if(g.length==1)return[g];
  if(!tb.length){const d=g.length==2&&tbs.includes("h2h")?h2h(g[0],g[1]):0;return d?two(g,d):[g]}
  const k=tb[0],rest=tb.slice(1);if(k=="h2h"){const d=g.length==2?h2h(g[0],g[1]):0;return d?two(g,d):split(g,rest)}
  if(!KEY[k])return split(g,rest);
  return[...new Set(g.map(KEY[k]))].sort((a,b)=>b-a).flatMap(v=>split(g.filter(r=>KEY[k](r)==v),rest))};
 const all=rows.slice().sort((a,b)=>{const x=lastFirst(a.nm||a.n),y=lastFirst(b.nm||b.n);return x<y?-1:x>y?1:0});let out=[];
 [...new Set(all.map(r=>r.pts))].sort((a,b)=>b-a).forEach(v=>{let part=split(all.filter(r=>r.pts==v),tbs);
  (po||[]).forEach(L=>{const I=L.map(n=>part.flat().find(r=>r.n==n));if(I.length<2||I.some(x=>!x))return;
   const flat=part.flatMap((g,n)=>g.map(r=>[r,n])),sl=[];flat.forEach((x,i)=>{if(I.includes(x[0]))sl.push(i)});sl.forEach((s,i)=>flat[s]=[I[i],"po"+i]);
   part=[];let prev=null;flat.forEach(([r,c])=>{if(c===prev&&typeof c=="number")part[part.length-1].push(r);else part.push([r]);prev=c})});
  out=out.concat(part)});
 const res=[];let n=0;out.forEach(g=>{g.forEach(r=>res.push(Object.assign({},r,{rank:n+1,tied:g.length>1,lab:(g.length>1?"T":"")+(n+1)})));n+=g.length});return res}
/* One division's rows from the live state plus the results tapped so far: {board: W|D|B}. Opponents are looked up in every division, so a moved player still counts. */
function tallySec(s,S,R){const P={},G={},W={};
 S.sections.forEach(x=>{x.st.forEach(p=>{const n=p[0];P[n]=+p[1];G[n]=((x.gm&&x.gm[n])||((x.opp&&x.opp[n])||[]).map(o=>[o,0])).slice();W[n]=(x.wn||{})[n]||0});if(!R||x.done)return;
  x.boards.forEach(b=>{const r=R[b[0]];if(!r)return;[[b[1],b[2],"W"],[b[2],b[1],"B"]].forEach(([me,op,c])=>{if(!(me in P))return;const p=r=="D"?S.draw:r==c?S.win:0;P[me]+=p;G[me].push([op,p]);if(r==c)W[me]++})});
  if(x.byeName&&x.byeName in P)P[x.byeName]+=+x.byepts||0;Object.entries(x.hbp||{}).forEach(([n,v])=>{if(n in P)P[n]+=v})});
 return s.st.map(p=>{const n=p[0],o=G[n].map(g=>P[g[0]]||0),so=o.slice().sort((a,b)=>a-b),sum=a=>a.reduce((x,y)=>x+y,0);
  return{n,ini:p[3],pts:P[n],g:G[n],wins:W[n],bch:sum(o),mb:sum(so.length>2?so.slice(1,-1):so),sb:sum(G[n].map(g=>(P[g[0]]||0)*g[1]/(S.win||1)))}})}

export { rankRows, tallySec };
