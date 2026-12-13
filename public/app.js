/* Slowpoke League — interfaz (parejas, organización y vista stream) */
const nickOf = s => s?.nickname || s?.species || "";
const {monLabel,TYPES,NATURES,NATURE_STATS,STATS,PHASES,RARITY_LABEL,KIND_LABEL,CARDS,NEGATIVE,CHOICE_ITEMS,teamPaste,toPaste,pairName,bankById,totalRounds,standings,currentMatches,spriteUrl,cardIconUrl,availableIds,describeChoice,effectiveTeam,pasteTeam,lastRival,mainStats,natureLowering,toID} = Logic;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hhmm = t => new Date(t).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"});
function toast(msg){ const t=document.getElementById("toast"); t.textContent=msg; t.hidden=false; clearTimeout(toast._t); toast._t=setTimeout(()=>t.hidden=true,3500); }
const store = {
  get(k){ try{ return localStorage.getItem(k); }catch{ return null; } },
  set(k,v){ try{ v==null?localStorage.removeItem(k):localStorage.setItem(k,v); }catch{} },
};
const STREAM_KEY = new URLSearchParams(location.search).get("stream") || "";
const STARS = {comun:"★",rara:"★★",epica:"★★★",legendaria:"★★★★"};
const STAT_ES = {hp:"PS",atk:"Ataque",def:"Defensa",spa:"At. Esp.",spd:"Def. Esp.",spe:"Velocidad"};

/* ===================== Estado del cliente ===================== */
const S = {sid:store.get("slowpoke-sid"), you:{role:"public"}, st:null, connected:false, es:null};
const ui = {tab:"control", card:null, p:{}, busy:false, editing:null, confirmReset:false, bankMsg:"", bankEdit:null, bankDel:null, bankQ:"", bankF:"all", bankLegendAdd:false};

/* ===================== Nombres en español ===================== */
let META = {moves:{},abilities:{},items:{},natures:{},types:{}};
fetch("/api/dex/meta").then(r=>r.ok?r.json():null).then(j=>{ if(j&&j.moves){ META=j; render(); } }).catch(()=>{});
const speciesCache = {};
function speciesInfo(name){
  const k=toID(name); if(speciesCache[k]!==undefined) return speciesCache[k];
  speciesCache[k]=null;
  fetch("/api/dex/species?name="+encodeURIComponent(name)).then(r=>r.ok?r.json():false).then(j=>{ speciesCache[k]=j||false; render(); }).catch(()=>{ speciesCache[k]=false; });
  return null;
}
const both = (es,en) => !es||es===en ? en : `${es} (${en})`;
const moveEs = en => { const m=META.moves[toID(en)]; return m?m[1]:en; };
const moveLabel = en => { const m=META.moves[toID(en)]; return m?both(m[1],m[0]):en; };
const moveLabelId = id => { const m=META.moves[id]; return m?both(m[1],m[0]):id; };
const itemLabel = en => { if(!en) return "Ninguno"; const m=META.items[toID(en)]; return m?both(m[1],m[0]):en; };
const abilityLabel = en => { const m=META.abilities[toID(en)]; return m?both(m[1],m[0]):en; };
const natureLabel = n => { const x=META.natures[n]; const [up,down]=NATURE_STATS[n]||[]; return `${x?both(x.es,n):n}${up?` · +${STAT_ES[up]} −${STAT_ES[down]}`:" · neutra"}`; };
const natureShort = n => { const x=META.natures[n]; return x?both(x.es,n):(n||"—"); };
const typeLabel = t => (TYPES[t]||[t])[0];

/* ===================== Conexión ===================== */
let lastRaw="", polling=null, gotEvent=false, sseTimer=null;
function apply(raw){
  if(raw===lastRaw) return; lastRaw=raw;
  const msg=JSON.parse(raw);
  const prev=S.st;
  S.st=msg.state; S.you=msg.you; S.connected=true;
  if(S.sid && msg.you.role==="public"){ S.sid=null; store.set("slowpoke-sid",null); toast("Tu sesión ha terminado. Vuelve a entrar con tu código."); connect(); return; }
  const pid=S.you.pairId;
  const sig=st=>st?`${st.phase}|${st.round}|${JSON.stringify((st.cardOffers?.[pid]||[]).map(o=>o.card))}|${st.cardChoices?.[pid]?.list?.length||0}`:"";
  if(sig(prev)!==sig(S.st)){ ui.card=null; ui.p={}; }
  render();
}
function query(){ const q=new URLSearchParams(); if(S.sid) q.set("sid",S.sid); if(STREAM_KEY) q.set("stream",STREAM_KEY); const t=q.toString(); return t?"?"+t:""; }
async function pollOnce(){
  try{ const r=await fetch("/api/state"+query(),{cache:"no-store"}); if(!r.ok) throw 0; apply(await r.text()); if(!S.connected){ S.connected=true; render(); } }
  catch{ if(S.connected){ S.connected=false; render(); } }
}
function startPolling(){ if(S.es){ S.es.close(); S.es=null; } clearInterval(polling); pollOnce(); polling=setInterval(pollOnce,1500); }
function connect(){
  lastRaw="";
  if(polling){ startPolling(); return; }
  if(S.es) S.es.close();
  gotEvent=false;
  const es=new EventSource("/api/events"+query());
  S.es=es;
  clearTimeout(sseTimer); sseTimer=setTimeout(()=>{ if(!gotEvent) startPolling(); },6000);
  es.onerror=()=>{ S.connected=false; render(); if(!gotEvent) startPolling(); };
  es.onmessage=ev=>{ gotEvent=true; apply(ev.data); };
}
async function post(url, body){
  const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(j.error||"No se pudo completar la acción.");
  return j;
}
async function act(action,data){
  if(ui.busy) return false;
  ui.busy=true; render();
  try{ await post("/api/action",{sid:S.sid,action,data}); if(polling) await pollOnce(); return true; }
  catch(e){ toast(e.message); return false; }
  finally{ ui.busy=false; render(); }
}

/* ===================== Piezas ===================== */
const membersOf = (st,pid) => (st.players?.[pid]||[]);
const mName = (st,pid,m) => st.memberNames?.[pid]?.[m] || `Miembro ${m+1}`;
function sprite(s, size=""){
  const url=spriteUrl(s?.dex);
  return url ? `<img class="spr ${size}" src="${url}" alt="" loading="lazy" data-spr>` : `<span class="spr ${size} none" aria-hidden="true"></span>`;
}
function typeChips(types){ return `<div class="types">${(types||[]).map(t=>{const x=TYPES[t]||[t,"#777"];return `<span class="type" style="--tc:${x[1]}">${esc(x[0])}</span>`;}).join("")}</div>`; }
function monCard(s, opts={}){
  if(!s) return "";
  const ev=STATS.filter(([k])=>Number(s.evs?.[k]||0)>0).map(([k,l])=>`${s.evs[k]} ${l}`).join(" / ")||"—";
  const iv=STATS.filter(([k])=>s.ivs&&Number(s.ivs[k])!==31).map(([k,l])=>`${s.ivs[k]} ${l}`).join(" / ");
  const attrs = opts.act ? ` role="button" tabindex="0" data-act="${opts.act}" data-id="${esc(opts.id)}"` : "";
  const badges=[s.legend?`<span class="badge leg">LEGENDARIO · SOLO ESTE COMBATE</span>`:"", s.amuleto?`<span class="badge amu">AMULETO</span>`:"", s.benched?`<span class="badge out">BANQUILLO</span>`:""].join("");
  return `<article class="mon${opts.act?" pickable":""}${opts.selected?" selected":""}${s.benched?" out":""}${s.legend?" legend":""}"${attrs}>
    <div class="head">${sprite(s)}<div style="min-width:0"><div class="name">${esc(nickOf(s))}${Number(s.level)&&Number(s.level)!==100?` <span class="lv">Nv. ${s.level}</span>`:""}</div>${s.nickname?`<div class="small muted">${esc(s.species)}</div>`:""}${typeChips(s.types)}</div></div>
    ${badges?`<div class="badges">${badges}</div>`:""}
    ${s.tempNote?`<div class="small" style="color:var(--yellow)">${esc(s.tempNote)}</div>`:""}
    <dl><dt>Objeto</dt><dd>${esc(itemLabel(s.item))}</dd><dt>Habilidad</dt><dd>${esc(s.ability?abilityLabel(s.ability):"—")}</dd>
    <dt>Naturaleza</dt><dd>${esc(natureShort(s.nature))}</dd>${s.teraType?`<dt>Tera</dt><dd>${esc(typeLabel(s.teraType))}</dd>`:""}
    <dt>EVs</dt><dd>${esc(ev)}</dd>${iv?`<dt>IVs</dt><dd>${esc(iv)}</dd>`:""}</dl>
    <ul>${(s.moves||[]).map(m=>`<li class="${m==="Splash"?"splash":""}" title="${esc(m)}">${esc(moveEs(m))}</li>`).join("")}</ul>
    ${(s.mods||[]).length?`<div class="mods">${s.mods.map(m=>`<span class="mod${/\(/.test(m)?" bad":""}">${esc(m)}</span>`).join("")}</div>`:""}
    ${opts.footer||""}
  </article>`;
}
function rosterList(st,pid,size="xs"){
  const round=st.phase==="battle"?st.round:null;
  const team=round?effectiveTeam(st,pid,round):(st.teams?.[pid]||[]);
  if(!team.length) return `<p class="muted small">Sin Pokémon todavía.</p>`;
  return `<div class="roster">${team.map(s=>`<div class="slot${s.legend?" leg":""}">${sprite(s,size)}<b title="${esc(s.species)}">${esc(nickOf(s))}</b>${s.benched?`<span class="benched">FUERA</span>`:s.legend?`<span class="small" style="color:var(--yellow)">Legendario</span>`:`<span class="small muted">${esc(itemLabel(s.item))}</span>`}</div>`).join("")}</div>`;
}
/* Versión compacta para el stream con muchas parejas: solo sprite y mote */
function rosterMini(st,pid){
  const round=st.phase==="battle"?st.round:null;
  const team=round?effectiveTeam(st,pid,round):(st.teams?.[pid]||[]);
  if(!team.length) return `<p class="muted small">Sin Pokémon todavía.</p>`;
  return `<div class="mini-roster">${team.map(s=>`<div class="mini${s.benched?" out":""}${s.legend?" leg":""}" title="${esc(monLabel(s))}">${sprite(s,"sm")}<span>${esc(nickOf(s))}</span></div>`).join("")}</div>`;
}
function pips(n){ return `<div class="pips" aria-label="${n} de 6">${Array.from({length:6},(_,i)=>`<i class="${i<n?"on":""}"></i>`).join("")}</div>`; }
function cardTile(o, i, opts={}){
  const c=CARDS[o.card]; if(!c) return "";
  return `<button type="button" class="card${opts.sel?" sel":""}${opts.mini?" mini":""}${opts.big?" big":""}" data-r="${c.rarity}" ${opts.act?`data-act="${opts.act}" data-i="${i}"`:"disabled"}>
    ${opts.badge?`<span class="chosen-badge">${esc(opts.badge)}</span>`:""}
    <span class="row between"><span class="rar">${RARITY_LABEL[c.rarity]}</span><span class="stars">${STARS[c.rarity]}</span></span>
    <span class="card-head">${c.icon?`<img class="card-ico" src="${cardIconUrl(c.icon)}" alt="" loading="lazy" data-ico>`:""}<span class="card-title"><span class="ct">${esc(c.name)}</span><span class="ck">${KIND_LABEL[c.kind]}</span></span></span>
    ${opts.mini?"":`<p>${esc(c.text)}</p>`}</button>`;
}
function standingsTable(st){
  const rows=standings(st);
  return `<div class="scroll"><table class="standings"><thead><tr><th>#</th><th>Pareja</th><th>V</th><th>D</th></tr></thead><tbody>
  ${rows.map((r,i)=>`<tr><td class="pos">${i+1}</td><td class="name">${esc(r.name)}</td><td class="w">${r.w}</td><td class="l">${r.l}</td></tr>`).join("")}
  </tbody></table></div>`;
}
function byeLine(st,round){ const b=st.schedule?.[round-1]?.bye; return b?`<p class="small muted">Descansa esta ronda: <b style="color:var(--ink)">${esc(pairName(st,b))}</b></p>`:""; }
function matchesList(st, admin){
  const ms=currentMatches(st); const res=st.results?.["r"+st.round]||{};
  if(!ms.length) return `<p class="muted">No hay combates en curso.</p>`;
  return ms.map((m,i)=>{
    const w=res[i];
    const side=pid=> admin
      ? `<button class="pick${w===pid?" on":""}" data-act="result" data-m="${i}" data-p="${pid}" ${ui.busy?"disabled":""}>${esc(pairName(st,pid))}</button>`
      : `<span class="${w?(w===pid?"win":"lose"):""}">${esc(pairName(st,pid))}</span>`;
    return `<div class="match"><div class="side">${side(m.a)}</div><span class="vs">VS</span><div class="side r">${side(m.b)}</div></div>`;
  }).join("")+byeLine(st,st.round);
}
function nextMatchesList(st){
  return `<div style="display:grid;gap:8px"><span class="eyebrow">Próximos combates</span>${(st.schedule?.[st.round]?.matches||[]).map(m=>`<div class="match"><div class="side">${esc(pairName(st,m.a))}</div><span class="vs">VS</span><div class="side r">${esc(pairName(st,m.b))}</div></div>`).join("")}${byeLine(st,st.round+1)}</div>`;
}
function logList(st,n,cls=""){
  const items=(st.log||[]).slice(-n).reverse();
  if(!items.length) return `<p class="muted small">Aún no ha pasado nada.</p>`;
  return `<div class="log ${cls}">${items.map(l=>`<div><time>${hhmm(l.t)}</time><span class="k-${esc(l.kind)}">${esc(l.text)}</span></div>`).join("")}</div>`;
}
function pasteBlock(team,id,label="Para importar en Showdown"){
  return `<div class="row between"><span class="eyebrow">${label}</span><button class="btn sm" data-act="copy" data-target="${id}">Copiar</button></div>
  <textarea id="${id}" rows="10" readonly>${esc(teamPaste(team))}</textarea>`;
}

function header(){
  const st=S.st; const stream=location.hash==="#stream";
  const roundTxt = st && st.round ? ` · R${st.round}/${totalRounds(st)}` : "";
  let tabs="";
  if(S.you.role==="admin" && !stream)
    tabs=[["control","Control"],["equipos","Equipos"],["banco","Banco"],["registro","Registro"]].map(([k,l])=>`<button data-act="tab" data-tab="${k}" aria-current="${ui.tab===k}">${l}</button>`).join("");
  if(!STREAM_KEY) tabs += stream ? `<a href="#">Volver</a>` : `<a href="#stream">Stream</a>`;
  if(S.sid && !stream) tabs += `<button data-act="logout">Salir</button>`;
  return `<header class="top"><div class="wrap"><div class="brand">SLOWPOKE <span>LEAGUE</span></div>
    ${st?`<span class="phase"><i></i>${esc(PHASES[st.phase])}${roundTxt}</span>`:""}
    ${S.connected?"":`<span class="conn">RECONECTANDO…</span>`}
    <nav class="tabs">${tabs}</nav></div></header>`;
}

/* ===================== Vistas ===================== */
function viewLoading(){ return `<main class="wrap"><div class="panel login"><p class="insert">CARGANDO…</p><p class="muted" style="text-align:center">Si tarda mucho, comprueba que el servidor está encendido.</p></div></main>`; }

function viewLogin(){
  return `<main class="wrap"><div class="panel login hot">
    <div class="logo-big">SLOWPOKE<span>LEAGUE</span></div>
    <p class="insert">INSERT COIN</p>
    <p>Escribe tu código personal. Cada miembro de la pareja tiene el suyo.</p>
    <form id="loginForm" style="display:grid;gap:14px">
      <label class="f" for="code">Código<input type="text" id="code" autocomplete="off" placeholder="SLOW-XXXX" required></label>
      <button class="btn primary" type="submit" ${ui.busy?"disabled":""}>${ui.busy?"Entrando…":"▶ Press start"}</button>
    </form>
    <p class="small muted">La organización entra con su contraseña en el mismo campo.</p>
  </div>
  ${S.st?`<div class="panel login"><span class="eyebrow">Clasificación</span>${standingsTable(S.st)}</div>`:""}</main>`;
}

/* ---------- Pareja ---------- */
const nextRound = st => st.phase==="battle" ? st.round : st.round+1;
/* Pantalla de combate: VS, los dos equipos enfrentados (con banquillo, lío y legendario aplicados) */
function combatBlock(st,pid){
  const round=nextRound(st);
  const m=(st.schedule?.[round-1]?.matches||[]).find(x=>x.a===pid||x.b===pid); const rival=m?(m.a===pid?m.b:m.a):null;
  const mine=effectiveTeam(st,pid,round), theirs=rival?effectiveTeam(st,rival,round):[];
  const notes=[];
  const out=mine.filter(s=>s.benched).map(monLabel); if(out.length) notes.push(`No podéis usar a <b>${esc(out.join(", "))}</b>: está en el banquillo y ya no sale en el paste.`);
  const leg=mine.find(s=>s.legend); if(leg) notes.push(`¡<b>${esc(monLabel(leg))}</b> juega con vosotros este combate!`);
  if(mine.some(s=>/Movimientos de/.test(s.tempNote||""))) notes.push(`Lío de movimientos: dos de vuestros Pokémon llevan los movimientos cambiados este combate.`);
  const msg = !rival
    ? `<p>Esta ronda no jugáis. Aprovechad para ver los combates de las demás parejas; luego también recibiréis cartas.</p>`
    : st.phase==="battle"
    ? `<p>Importad vuestro paste en Showdown en formato <b>Custom Game</b> y retad a vuestro rival. La organización registra el resultado.</p>`
    : `<p class="muted">La ronda empezará cuando la organización la lance.</p>`;
  return `<div class="panel gold">
      <span class="eyebrow">${!rival?`Ronda ${round} · descanso`:st.phase==="battle"?`Ronda ${round} · ¡a combatir!`:`Próximo combate · ronda ${round}`}</span>
      ${rival?`<div class="versus"><div class="who me">${esc(pairName(st,pid))}</div><div class="vs">VS</div><div class="who them">${esc(pairName(st,rival))}</div></div>`:`<h2>Descansáis esta ronda</h2>`}
      ${msg}${notes.map(n=>`<p class="notice warn">${n}</p>`).join("")}
    </div>
    <div class="faceoff">
      <div class="panel side-me"><span class="eyebrow">Vuestro equipo · ${esc(pairName(st,pid))}</span><div class="mons">${mine.map(s=>monCard(s)).join("")}</div></div>
      ${rival?`<div class="panel side-them"><span class="eyebrow">Equipo rival · ${esc(pairName(st,rival))}</span><div class="mons">${theirs.map(s=>monCard(s)).join("")}</div></div>`:""}
    </div>`;
}
function pastePanel(st,pid,isNew){
  const round=nextRound(st);
  const playing=(st.schedule?.[round-1]?.matches||[]).some(x=>x.a===pid||x.b===pid);
  const team=playing?pasteTeam(st,pid,round):(st.teams[pid]||[]);
  return `<div class="panel hot">${isNew?`<span class="new-tag">¡NUEVO PASTE!</span>`:""}${pasteBlock(team,"myPaste",playing?"Vuestro paste para el combate":"Vuestro equipo")}
    <p class="small muted">Lleva aplicados todos los efectos de las cartas. En Showdown: Teambuilder → New Team → Import from text.</p></div>`;
}
/* Una carta revelada: quién la jugó, qué eligió y qué ha pasado */
function revealEntry(st,e,big,last){
  const c=e.card?CARDS[e.card]:null;
  return `<div class="reveal-item${last?" last":""}">
    <div class="row between"><h3>${esc(pairName(st,e.pid))}</h3>${e.member!==undefined&&e.member!==null?`<span class="small muted">eligió ${esc(mName(st,e.pid,e.member))}</span>`:""}</div>
    ${c?cardTile({card:e.card},0,{mini:!big,big}):`<div class="card back">SIN CARTA</div>`}
    ${e.desc?`<p class="small">${esc(e.desc)}</p>`:""}
    ${e.outcome.map(t=>`<p class="small outcome">▸ ${esc(t)}</p>`).join("")}
  </div>`;
}
function revealBoard(st,big){
  const rv=st.reveal; if(!rv) return "";
  const total=rv.queueLength??rv.queue?.length??rv.entries.length, n=Math.min(rv.step,total);
  const entries=rv.entries.slice();
  const lastE=entries.length?entries[entries.length-1]:null;
  const pend=rv.pending;
  return `<div style="display:grid;gap:14px">
    <div class="row between"><span class="eyebrow">Carta ${n} de ${total}</span>${rv.done?`<span class="ready-pill on">TODAS REVELADAS</span>`:`<span class="ready-pill">REVELANDO…</span>`}</div>
    ${pend?reflectBox(st,pend):""}
    ${lastE&&!rv.done?`<div class="reveal-spot">${revealEntry(st,lastE,true,true)}</div>`:""}
    ${entries.length?`<div class="reveal">${entries.slice().reverse().filter(e=>rv.done||e!==lastE).map(e=>revealEntry(st,e,false,false)).join("")}</div>`:`<p class="muted">Todavía no se ha revelado ninguna carta. La organización las va sacando una a una.</p>`}
  </div>`;
}
/* Reflejo pendiente: la pareja que lo tenía elige a qué Pokémon del atacante va el sabotaje */
function reflectBox(st,pend){
  const mine=S.you.role==="player"&&S.you.pairId===pend.reflector, myTurn=mine&&S.you.member===pend.member;
  const team=st.teams?.[pend.attacker]||[];
  if(myTurn) return `<div class="notice warn" style="display:grid;gap:12px"><h3>¡Vuestro Reflejo! Elegid a qué Pokémon de ${esc(pairName(st,pend.attacker))} le cae ${esc(CARDS[pend.card]?.name||"")}</h3>
    <div class="grid3">${team.map(s=>s.amuleto?monCard(s,{footer:`<span class="small muted">Tiene Amuleto: no se puede elegir</span>`}):monCard(s,{footer:`<button class="btn primary" data-act="reflect" data-id="${esc(s.bankId)}" ${ui.busy?"disabled":""}>Elegir ${esc(nickOf(s))}</button>`})).join("")}</div></div>`;
  return `<div class="notice warn"><b>¡Reflejo!</b> ${esc(pairName(st,pend.reflector))} está eligiendo a qué Pokémon de ${esc(pairName(st,pend.attacker))} le rebota ${esc(CARDS[pend.card]?.name||"")}${mine?` (le toca a ${esc(mName(st,pend.reflector,pend.member))})`:""}.</div>`;
}
function readyBar(st){
  const n=st.pairs.filter(p=>st.ready?.[p.id]).length;
  return `<div class="row">${st.pairs.map(p=>`<span class="ready-pill${st.ready?.[p.id]?" on":""}">${esc(p.name)}</span>`).join("")}</div><span class="small muted">${n}/${st.pairs.length} parejas listas</span>`;
}
function turnLine(st,pid){
  const t=st.turn?.[pid]; if(t===undefined) return "";
  return t===S.you.member ? `<span class="turn me">▶ TE TOCA ELEGIR</span>` : `<span class="turn">Le toca elegir a ${esc(mName(st,pid,t))}</span>`;
}

function viewPlayer(){
  const st=S.st, pid=S.you.pairId, team=st.teams[pid]||[], me=S.you.member??0;
  const partner=mName(st,pid,1-me);
  let body="", showTeam=false;
  if(st.phase==="setup") body=`<div class="panel"><h2>Todo listo</h2><p>Ya estás dentro. El draft empezará cuando la organización lo indique.</p><p>En el draft y en las cartas os turnáis: la primera elección la hace ${esc(mName(st,pid,0))}, la segunda ${esc(mName(st,pid,1))}, y así. Quien no elige no ve las opciones, así que tendréis que hablarlo.</p><p class="insert" style="text-align:left">ESPERANDO JUGADORES…</p></div>`;
  else if(st.phase==="draft"){
    showTeam=true;
    const dr=st.draft[pid]||{offer:[]}, r=st.draftRound||1;
    const done=st.pairs.filter(p=>(st.progress?.[p.id]||0)>=r).length;
    const waitBar=`<div class="row">${st.pairs.map(p=>`<span class="ready-pill${(st.progress?.[p.id]||0)>=r?" on":""}">${esc(p.name)}</span>`).join("")}</div><span class="small muted">${done}/${st.pairs.length} parejas han elegido en esta ronda</span>`;
    if(team.length>=r) body=`<div class="panel"><span class="eyebrow">Draft · elección ${r} de 6</span><h2>¡Elegido! Esperando al resto</h2>
      <p>Cuando todas las parejas hayan elegido, saldrán las opciones de la siguiente elección${r<6?`, y le tocará a ${esc(mName(st,pid,r%2))}`:""}.</p><div class="readybox">${waitBar}</div></div>`;
    else if(dr.hidden) body=`<div class="panel"><span class="eyebrow">Draft · elección ${r} de 6</span>${turnLine(st,pid)}<h2>${esc(partner)} está eligiendo</h2>
      <p>Tu compañero ve dos Pokémon y tiene que quedarse con uno. Tú no puedes verlos: preguntadle y decidid juntos.</p><div class="readybox">${waitBar}</div></div>`;
    else body=`<div class="panel hot"><span class="eyebrow">Draft · elección ${r} de 6</span>${turnLine(st,pid)}<h2>Elige uno de estos dos</h2>
      <p class="muted">${esc(partner)} no ve estas opciones. El que no elijas vuelve al banco.</p>
      ${dr.offer.length?`<div class="grid2">${dr.offer.map(id=>monCard(bankById(st,id),{footer:`<button class="btn primary" data-act="pick" data-id="${esc(id)}" ${ui.busy?"disabled":""}>Elegir ${esc(nickOf(bankById(st,id)))}</button>`})).join("")}</div>`
      :`<p class="notice warn">No quedan Pokémon disponibles en el banco. Avisad a la organización.</p>`}
      <div class="readybox">${waitBar}</div></div>`;
  }
  else if(st.phase==="cards"){
    showTeam=true;
    const offers=st.cardOffers[pid]||[], ch=st.cardChoices[pid]||{picks:1,list:[]};
    const nDone=st.pairs.filter(p=>st.cardChoices?.[p.id]?.done).length;
    const chosen=(ch.list||[]).map(x=>`<b>${esc(CARDS[x.card]?.name||"")}</b>${x.params?` <span class="small muted">${esc(describeChoice(st,pid,x.card,x.params))}</span>`:""}`).join(" · ");
    if(ch.done) body=`<div class="panel"><span class="eyebrow">Cartas · ronda ${st.round}</span><h2>${ch.picks>1?"Cartas elegidas":"Carta elegida"}</h2><p>${chosen}</p>
      <p>Esperando al resto (${nDone}/${st.pairs.length}). Cuando todas hayan elegido, la organización irá revelando las cartas una a una.</p></div>`;
    else if(!offers.length) body=`<div class="panel"><span class="eyebrow">Cartas · ronda ${st.round}</span>${turnLine(st,pid)}<h2>${esc(partner)} está eligiendo carta</h2>
      <p>Solo quien tiene el turno ve las cartas. Preguntadle qué le ha salido y decidid juntos.</p>${chosen?`<p>Ya elegida: ${chosen}</p>`:""}</div>`;
    else body=`<div class="panel hot"><span class="eyebrow">Cartas · ronda ${st.round}${ch.picks>1?` · Doble acción: elige ${ch.picks} (${(ch.list||[]).length}/${ch.picks})`:""}</span>${turnLine(st,pid)}<h2>Elige ${ch.picks>1&&(ch.list||[]).length?"tu segunda carta":"una carta"}</h2>
      <p class="muted">${esc(partner)} no ve estas cartas. Las demás parejas tampoco, hasta la revelación.</p>
      ${chosen?`<p>Ya elegida: ${chosen}</p>`:""}
      <div class="cards">${offers.map((o,i)=>(ch.list||[]).some(x=>x.idx===i)?cardTile(o,i,{badge:"ELEGIDA",sel:true}):cardTile(o,i,{act:"selCard",sel:ui.card===i})).join("")}</div>
      ${ui.card!==null&&offers[ui.card]?cardForm(st,pid,offers[ui.card]):""}</div>`;
  }
  else if(st.phase==="reveal"){
    const rv=st.reveal, mine=st.ready?.[pid];
    body=`<div class="panel hot"><span class="eyebrow">Revelación · cartas de la ronda ${rv?.round||st.round}</span><h2>${rv?.done?"Esto es lo que ha pasado":"Se están revelando las cartas"}</h2>
      ${revealBoard(st,false)}
      ${rv?.done?`<div class="readybox">${mine?`<p><b style="color:var(--green)">¡Listos!</b> Esperando al resto y a que la organización dé paso a la siguiente ronda.</p>`:`<p>Revisad vuestro paste nuevo y, cuando lo tengáis, marcad que estáis listos.</p><button class="btn go" data-act="ready" ${ui.busy?"disabled":""}>▶ ¡Estamos listos!</button>`}
      ${readyBar(st)}</div>`:""}</div>
      ${rv?.done&&st.round<totalRounds(st)?pastePanel(st,pid,true)+combatBlock(st,pid):""}`;
    if(!rv?.done) showTeam=true;
  }
  else if(st.phase==="ready") body = st.round<totalRounds(st) ? `<div class="panel"><h2>Draft terminado</h2><p>Ya podéis ver todos los equipos. La primera ronda empezará cuando la organización la lance.</p></div>`+pastePanel(st,pid,true)+combatBlock(st,pid) : "";
  else if(st.phase==="battle") body=combatBlock(st,pid)+pastePanel(st,pid,false);
  else if(st.phase==="finished"){ showTeam=true; body=`<div class="panel gold"><span class="eyebrow">Fin de la jornada</span><h1>Primera clasificada: ${esc(standings(st)[0]?.name||"")}</h1></div>`; }

  return `<main class="wrap">
    <div class="row between"><div style="display:grid;gap:8px"><span class="eyebrow">Tu pareja</span><h1>${esc(pairName(st,pid))}</h1>
    <span class="muted">Eres <b style="color:var(--ink)">${esc(mName(st,pid,me))}</b> · con ${esc(partner)}</span></div></div>
    ${body}
    ${showTeam?`<div class="panel"><span class="eyebrow">Vuestro equipo · ${team.length}/6</span>
      ${team.length?`<div class="team6">${team.map(s=>monCard(s)).join("")}</div>`:`<p class="muted">Vuestro equipo aparecerá aquí durante el draft.</p>`}</div>`:""}
    <div class="panel standings-solo"><span class="eyebrow">Clasificación</span>${standingsTable(st)}</div>
    <div class="panel"><span class="eyebrow">Overlay para tu directo</span>
      <p class="small">En OBS: Fuentes → + → <b>Navegador</b>, pega este enlace (sin marcar «Archivo local»), 1920 × 1080, y ponlo encima de todo. Debajo: la captura de la ventana en x 32, y 104, tamaño 1408 × 792, y la cámara en x 1472, y 104, tamaño 416 × 234. Muestra tu nombre y vuestro equipo, pero durante el draft no enseña qué habéis elegido.</p>
      <div class="row"><input type="text" id="myOverlay" readonly value="${esc(overlayUrl(pid,me))}" style="flex:1;min-width:0"><button class="btn sm" data-act="copy" data-target="myOverlay">Copiar</button><a class="btn sm" href="${esc(overlayUrl(pid,me))}&guia=1" target="_blank" rel="noopener">Ver con guía</a></div></div>
    </main>`;
}

/* ---------- Formulario de cada carta ---------- */
function evsOk(e){ if(!e) return false; let s=0; for(const [k] of STATS){ const v=Number(e[k]||0); if(!(v>=0&&v<=252)) return false; s+=v; } return s<=508; }
function cardReady(offer){
  const c=CARDS[offer.card];
  return c.params.every(k=> k==="evs" ? evsOk(ui.p.evs) : ui.p[k]!==undefined&&ui.p[k]!==""&&ui.p[k]!==null);
}
function sel(key,label,options,ph){
  return `<label class="f" for="f-${key}">${label}<select id="f-${key}" data-ui="${key}"><option value="">${ph||"Elige…"}</option>${options.map(o=>{ const [v,l,dis]=o; return `<option value="${esc(v)}"${String(ui.p[key]??"")===String(v)?" selected":""}${dis?" disabled":""}>${esc(l)}</option>`; }).join("")}</select></label>`;
}
/* Lista con buscador (para cientos de movimientos) */
function searchList(key,label,options){
  const cur=options.find(o=>o[0]===ui.p[key]);
  return `<label class="f" for="f-${key}">${label}<input type="text" id="f-${key}" list="dl-${key}" data-search="${key}" value="${esc(cur?cur[1]:(ui.p["_txt_"+key]||""))}" placeholder="Escribe para buscar…" autocomplete="off">
    <datalist id="dl-${key}">${options.map(o=>`<option value="${esc(o[1])}"></option>`).join("")}</datalist>
    <span class="small ${cur?"":"muted"}" style="${cur?"color:var(--green)":""}">${cur?"✓ "+esc(cur[1]):`${options.length} opciones`}</span></label>`;
}
function cardForm(st,pid,offer){
  const c=CARDS[offer.card], P=ui.p, team=st.teams[pid]||[];
  const own=team.find(x=>x.bankId===P.own);
  const tTeam=st.teams[P.tpair]||[], tgt=tTeam.find(x=>x.bankId===P.tslot);
  const fields=[]; let extra="";
  for(const k of c.params){
    if(k==="own") fields.push(sel("own", offer.card==="ladron"?"Tu Pokémon que recibe el objeto":"Tu Pokémon", team.filter(s=>!(offer.card==="amuleto"&&s.amuleto)).map(s=>[s.bankId,monLabel(s)])));
    if(k==="own2") fields.push(sel("own2","Tu otro Pokémon",team.filter(s=>s.bankId!==P.own).map(s=>[s.bankId,`${monLabel(s)} · ${itemLabel(s.item)}`]),own?"Elige…":"Elige antes el primero"));
    if(k==="moveSlot") fields.push(sel("moveSlot","Movimiento que olvida",(own?.moves||[]).map((m,i)=>[i,moveLabel(m)]),own?"Elige…":"Elige antes el Pokémon"));
    if(k==="move"){
      let opts=[]; let note="";
      const known=(own?.moves||[]).map(toID);
      if(!own) note="Elige antes el Pokémon";
      else if(c.moveFrom==="learn"){ const sp=speciesInfo(own.species); if(sp===null) note="Cargando movimientos…"; else if(sp===false) note=`No tengo datos de ${own.species}`; else opts=sp.moves; }
      else if(c.moveFrom==="rival"){ const r=lastRival(st,pid); opts=[...new Set((st.teams[r]||[]).flatMap(s=>s.moves||[]).map(toID))]; }
      else opts=Object.keys(META.moves);
      opts=opts.filter(id=>!known.includes(id)).map(id=>[id,moveLabelId(id)]).sort((a,b)=>a[1].localeCompare(b[1],"es"));
      fields.push(note?`<label class="f">Movimiento nuevo<span class="muted small">${esc(note)}</span></label>`:searchList("move",c.moveFrom==="rival"?`Movimiento de ${pairName(st,lastRival(st,pid))}`:"Movimiento nuevo",opts));
    }
    if(k==="item") fields.push(sel("item","Objeto nuevo",Object.entries(META.items).filter(([id])=>id!==toID(own?.item)).map(([id,[en,es]])=>[id,both(es,en)]).sort((a,b)=>a[1].localeCompare(b[1],"es"))));
    if(k==="nature"){
      let list=NATURES;
      if(offer.card==="mentaamarga") list=tgt?mainStats(tgt).flatMap(natureLowering):[];
      fields.push(sel("nature",offer.card==="mentaamarga"?"Naturaleza amarga":"Naturaleza",list.map(n=>[n,natureLabel(n)]),offer.card==="mentaamarga"&&!tgt?"Elige antes el Pokémon":"Elige…"));
    }
    if(k==="tera") fields.push(sel("tera","Teratipo",Object.keys(TYPES).map(t=>[t,typeLabel(t)])));
    if(k==="ability"){
      if(!own) fields.push(`<label class="f">Habilidad nueva<span class="muted small">Elige antes el Pokémon</span></label>`);
      else { const sp=speciesInfo(own.species);
        if(!sp) fields.push(`<label class="f">Habilidad nueva<span class="muted small">${sp===null?"Cargando…":"No tengo datos de "+esc(own.species)}</span></label>`);
        else { const opts=sp.abilities.filter(a=>toID(a)!==toID(own.ability)); fields.push(opts.length?sel("ability","Habilidad nueva",opts.map(a=>[a,abilityLabel(a)])):`<label class="f">Habilidad nueva<span class="small" style="color:var(--orange)">${esc(own.species)} no tiene otra habilidad posible: elige otro Pokémon.</span></label>`); } }
    }
    if(k==="evs"){
      if(!P.evs&&own) P.evs={...own.evs};
      const e=P.evs||{hp:0,atk:0,def:0,spa:0,spd:0,spe:0}; const sum=STATS.reduce((a,[s])=>a+Number(e[s]||0),0);
      extra+=`<div style="display:grid;gap:8px"><span class="eyebrow">Reparto de EVs · ${sum}/508</span>
        <div class="evs">${STATS.map(([s])=>`<label class="f" for="f-ev-${s}">${STAT_ES[s]}<input type="number" min="0" max="252" step="4" id="f-ev-${s}" data-ev="${s}" value="${Number(e[s]||0)}"></label>`).join("")}</div>
        ${sum>508?`<span class="small" style="color:var(--red)">Te pasas de 508.</span>`:`<span class="small muted">Máximo 252 por estadística y 508 en total.</span>`}</div>`;
    }
    if(k==="bank") extra+=`<div style="display:grid;gap:8px"><span class="eyebrow">Elige el fichaje</span><div class="grid3">${(offer.options||[]).map(id=>monCard(bankById(st,id),{act:"pickOpt",id,selected:P.bank===id})).join("")}</div></div>`;
    if(k==="legend") extra+=`<div style="display:grid;gap:8px"><span class="eyebrow">Elige tu legendario</span><div class="grid3">${(offer.options||[]).map(id=>monCard(bankById(st,id),{act:"pickLegend",id,selected:P.legend===id})).join("")}</div></div>`;
    if(k==="out") fields.push(sel("out","Tu Pokémon que se queda fuera ese combate",team.map(s=>[s.bankId,monLabel(s)])));
    if(k==="tpair") fields.push(sel("tpair",offer.card==="forzoso"?"Pareja con la que intercambias":"Pareja objetivo",st.pairs.filter(p=>p.id!==pid).map(p=>[p.id,p.name])));
    if(k==="tslot") fields.push(sel("tslot","Pokémon objetivo",tTeam.map(s=>[s.bankId,`${monLabel(s)} · ${itemLabel(s.item)}${s.amuleto?" · Amuleto":""}`, s.amuleto||(offer.card==="bloqueo"&&CHOICE_ITEMS.includes(s.item))]),P.tpair?"Elige…":"Elige antes la pareja"));
    if(k==="tslot2") fields.push(sel("tslot2","Segundo Pokémon",tTeam.filter(s=>s.bankId!==P.tslot).map(s=>[s.bankId,monLabel(s)+(s.amuleto?" · Amuleto":""),s.amuleto]),tgt?"Elige…":"Elige antes el primero"));
    if(k==="tmove") fields.push(sel("tmove","Movimiento que pierde",(tgt?.moves||[]).map((m,i)=>[i,moveLabel(m)]),tgt?"Elige…":"Elige antes el Pokémon"));
    if(k==="choiceItem") fields.push(sel("choiceItem","Objeto Elección",CHOICE_ITEMS.map(x=>[x,itemLabel(x)])));
  }
  return `<div class="notice" style="display:grid;gap:14px"><h3>${esc(c.name)}</h3>
    ${fields.length?`<div class="grid3">${fields.join("")}</div>`:""}${extra}
    ${c.kind==="sabotaje"?`<p class="small muted">No afecta a Pokémon con Amuleto ni a parejas que elijan Protección esta ronda. Si la pareja tiene Reflejo, os rebota.</p>`:""}
    ${c.kind==="caos"&&c.params.length?`<p class="small muted">Si la pareja elige Protección esta ronda, no tendrá efecto.</p>`:""}
    <div class="row"><button class="btn primary" data-act="confirmCard" ${cardReady(offer)&&!ui.busy?"":"disabled"}>${ui.busy?"Enviando…":offer.card==="reroll"?"Usar Reroll":"Confirmar carta"}</button></div></div>`;
}

/* ---------- Organización ---------- */
function viewAdmin(){
  const st=S.st; let body="";
  if(ui.tab==="control") body=adminControl(st);
  if(ui.tab==="equipos") body=adminTeams(st);
  if(ui.tab==="banco") body=adminBank(st);
  if(ui.tab==="registro") body=`<div class="panel"><span class="eyebrow">Registro completo</span>${logList(st,600)}</div>`;
  return `<main class="wrap">${body}</main>`;
}
const simRow = btn => `<div class="notice test" style="display:grid;gap:10px"><h3>Modo prueba</h3><span class="small muted">La app juega por las parejas que aún no lo han hecho. No lo uses en el evento real.</span><div class="row">${btn}</div></div>`;
function streamLink(st){
  const url=`${location.origin}/?stream=${st.streamKey}#stream`;
  return `<div class="panel"><span class="eyebrow">Vista para OBS</span>
    <p class="small">Añade esta dirección como <b>fuente de navegador</b> en OBS (1920×1080). Muestra el draft en directo y las cartas a medida que se revelan. No se la pases a los participantes.</p>
    <div class="row"><input type="text" id="streamUrl" readonly value="${esc(url)}" style="flex:1;min-width:0"><button class="btn sm" data-act="copy" data-target="streamUrl">Copiar</button><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Abrir</a></div></div>`;
}
const overlayUrl = (pid,m) => `${location.origin}/overlay.html?pareja=${pid}&miembro=${m+1}`;
function overlayLinks(st){
  return `<div class="panel"><span class="eyebrow">Overlays para los directos</span>
    <p class="small">Cada participante pone su enlace en OBS como <b>fuente de navegador</b> de 1920×1080, encima de la captura y la cámara. Muestra su nombre, su pareja, su equipo y la clasificación en directo. Solo enseña lo público: durante el draft no se ve qué Pokémon han elegido. Si se añade <code>&amp;guia=1</code> al enlace, salen los huecos marcados para colocar la captura y la cámara.</p>
    <div class="scroll"><table><tbody>${st.pairs.map(p=>[0,1].map(m=>`<tr><td>${esc(p.name)}</td><td>${esc(mName(st,p.id,m))}</td>
      <td style="width:100%"><input type="text" id="ov-${p.id}-${m}" readonly value="${esc(overlayUrl(p.id,m))}" style="width:100%"></td>
      <td style="white-space:nowrap"><button class="btn sm" data-act="copy" data-target="ov-${p.id}-${m}">Copiar</button> <a class="btn sm" href="${esc(overlayUrl(p.id,m))}&guia=1" target="_blank" rel="noopener">Ver</a></td></tr>`).join("")).join("")}</tbody></table></div></div>`;
}
const turnAdmin = (st,p,dis) => `<span class="small">Elige: <b>${esc(mName(st,p.id,st.turn?.[p.id]??0))}</b></span> <button class="btn sm" data-act="passTurn" data-p="${p.id}" ${dis}>Pasar turno</button>`;
function adminControl(st){
  const dis=ui.busy?"disabled":"";
  const free=availableIds(st).length, legN=(st.bank||[]).filter(s=>s.legendario).length, need=st.pairs.length*8;
  let phase="";
  if(st.phase==="setup"){
    phase=`<div class="panel hot"><span class="eyebrow">Paso 1</span><h2>Parejas, miembros y códigos</h2>
      <p class="small muted">Cada persona tiene su propio código. El miembro 1 elige primero en el draft (elecciones 1, 3 y 5) y en las cartas de las rondas impares; el miembro 2, en las demás.</p>
      <div class="scroll"><table><thead><tr><th>Pareja</th><th>Miembro 1</th><th>Código</th><th>Miembro 2</th><th>Código</th><th>Dentro</th></tr></thead><tbody>
      ${st.pairs.map(p=>`<tr><td><input type="text" id="pname-${p.id}" value="${esc(p.name)}" style="width:100%;min-width:130px"></td>
        ${[0,1].map(i=>`<td><input type="text" id="mname-${p.id}-${i}" value="${esc(st.members?.[p.id]?.[i]?.name||"")}" placeholder="Nombre" style="width:120px"></td>
        <td><input type="text" id="mcode-${p.id}-${i}" value="${esc(st.members?.[p.id]?.[i]?.code||"")}" style="width:120px;text-transform:uppercase"></td>`).join("")}
        <td class="small">${membersOf(st,p.id).map(m=>`<span class="row" style="gap:6px">${esc(m.name)}<button class="btn sm" data-act="kick" data-sid="${esc(m.sid)}" ${dis}>Quitar</button></span>`).join("")||`<span class="muted">Nadie</span>`}</td></tr>`).join("")}
      </tbody></table></div>
      <div class="row"><button class="btn primary" data-act="savePairs" ${dis}>Guardar parejas</button>
      <label class="f" for="npairs" style="grid-auto-flow:column;align-items:center;gap:8px">Número de parejas <select id="npairs">${[2,3,4,5,6,7,8,9,10].map(n=>`<option${n===st.pairs.length?" selected":""}>${n}</option>`).join("")}</select></label>
      <button class="btn" data-act="setPairsN" ${dis}>Aplicar</button></div></div>
      <div class="panel"><span class="eyebrow">Paso 2</span><h2>Empezar el draft</h2>
      <p>Banco: <b>${free}</b> Pokémon para el draft y <b>${legN}</b> legendarios. ${free<need?`<span style="color:var(--orange)">Para ${st.pairs.length} parejas conviene tener al menos ${need} no legendarios.</span>`:"Suficiente para el draft."}${legN<3?` <span style="color:var(--orange)">La carta Legendaria necesita al menos 3 legendarios marcados.</span>`:""}</p>
      <p class="small muted">Al empezar se sortea el calendario de ${totalRounds(st)} rondas${st.pairs.length%2?" (cada pareja descansa una)":""} y cada pareja recibe sus dos primeras opciones.</p>
      <div class="row"><button class="btn go" data-act="startDraft" ${dis} ${free<st.pairs.length*2?"disabled":""}>▶ Empezar draft</button></div></div>`;
  }
  if(st.phase==="draft"){
    const r=st.draftRound||1, done=st.pairs.filter(p=>(st.teams[p.id]||[]).length>=r).length;
    phase=`<div class="panel hot"><span class="eyebrow">Draft · elección ${r} de 6 · ${done}/${st.pairs.length} han elegido</span><h2>Lo que le está saliendo a cada pareja</h2>
      <div class="grid3">${st.pairs.map(p=>{ const t=st.teams[p.id]||[]; const o=st.draft[p.id]?.offer||[]; const picked=t.length>=r;
        return `<div class="mon"><div class="row between"><h3>${esc(p.name)}</h3>${pips(t.length)}</div>
        ${picked?`<span class="small" style="color:var(--green)">Ha elegido a ${esc(monLabel(t[t.length-1]))}</span>`:`<div class="row" style="gap:4px">${o.map(id=>{const b=bankById(st,id);return `<span class="row" style="gap:2px">${sprite(b,"sm")}<span class="small">${esc(monLabel(b)||id)}</span></span>`;}).join(`<span class="muted small">o</span>`)||"—"}</div>
        <div class="row">${turnAdmin(st,p,dis)}</div>`}
        <div class="row" style="gap:0">${t.map(s=>sprite(s,"xs")).join("")}</div>
        ${picked?"":`<button class="btn sm" data-act="reroll" data-p="${p.id}" ${dis}>Volver a sortear</button>`}</div>`; }).join("")}</div>
      ${simRow(`<button class="btn" data-act="simDraft" ${dis}>Elegir al azar por las que faltan</button>`)}</div>`;
  }
  if(st.phase==="cards"){
    const n=st.pairs.filter(p=>st.cardChoices[p.id]?.done).length;
    phase=`<div class="panel hot"><span class="eyebrow">Cartas · ${n}/${st.pairs.length} parejas han elegido</span><h2>Cartas de la ronda ${st.round}</h2>
      <div class="grid3">${st.pairs.map(p=>{ const offs=st.cardOffers[p.id]||[]; const ch=st.cardChoices[p.id]||{list:[]};
        return `<div style="display:grid;gap:10px;align-content:start"><h3>${esc(p.name)}${ch.picks>1?` · elige ${ch.picks}`:""}</h3>
        <div style="display:grid;gap:10px">${offs.map((o,i)=>{ const x=ch.list.find(y=>y.idx===i); return cardTile(o,i,{mini:true,sel:!!x,badge:x?"ELEGIDA":""}); }).join("")}</div>
        ${ch.list.map(x=>`<p class="small">${esc(CARDS[x.card]?.name||"")}: ${esc(describeChoice(st,p.id,x.card,x.params))}</p>`).join("")}
        ${ch.done?`<span class="small" style="color:var(--green)">Lista</span>`:`<div class="row">${turnAdmin(st,p,dis)}</div>`}</div>`; }).join("")}</div>
      <div class="row"><button class="btn" data-act="resolveNow" ${dis}>Revelar ya (quien no haya elegido se queda sin carta)</button></div>
      ${simRow(`<button class="btn" data-act="simCards" ${dis}>Elegir cartas al azar por las que faltan</button>`)}</div>`;
  }
  if(st.phase==="reveal"){
    const rv=st.reveal||{}, all=st.pairs.every(p=>st.ready?.[p.id]);
    const upcoming=(rv.queue||[]).slice(rv.step).map(q=>`<span class="chip" data-r="${CARDS[q.card]?.rarity}"><span>${esc(pairName(st,q.pid))} · ${esc(CARDS[q.card]?.name||"")}</span></span>`).join("");
    phase=`<div class="panel hot"><span class="eyebrow">Revelación · ronda ${rv.round||st.round}</span><h2>${rv.done?"Todas las cartas reveladas":"Saca las cartas una a una"}</h2>
      ${!rv.done?`<div class="row"><button class="btn go big-btn" data-act="revealNext" ${dis} ${rv.pending?"disabled":""}>▶ Siguiente carta</button>
        ${rv.pending?`<button class="btn sm" data-act="reflectRandom" ${dis}>Resolver el Reflejo al azar</button><button class="btn sm" data-act="passTurn" data-p="${rv.pending.reflector}" ${dis}>Pasar turno del Reflejo</button>`:""}</div>
        ${upcoming?`<div style="display:grid;gap:6px"><span class="eyebrow">Por revelar (solo lo ves tú)</span><div class="scards">${upcoming}</div></div>`:""}`:""}
      ${revealBoard(st,false)}
      ${rv.done?`<div class="readybox">${readyBar(st)}
      <div class="row">${st.round<totalRounds(st)?`<button class="btn go" data-act="startRound" ${dis} ${all?"":"disabled"}>▶ Empezar ronda ${st.round+1}</button>${all?"":`<button class="btn sm" data-act="forceRound" ${dis}>Dar paso igualmente</button>`}`:""}</div></div>
      ${st.round<totalRounds(st)?nextMatchesList(st):""}`:""}
      ${!rv.done?simRow(`<button class="btn" data-act="simRevealAll" ${dis}>Revelar todas de golpe</button>`):all?"":simRow(`<button class="btn" data-act="simReady" ${dis}>Marcar todas como listas</button>`)}</div>`;
  }
  if(st.phase==="ready" && st.round<totalRounds(st)){
    phase=`<div class="panel gold"><span class="eyebrow">Siguiente paso</span><h2>Lanzar la ronda ${st.round+1}</h2>
      ${nextMatchesList(st)}
      <p class="small muted">Las parejas ya ven su paste para este combate.</p>
      <div class="row"><button class="btn go" data-act="startRound" ${dis}>▶ Empezar ronda ${st.round+1}</button></div></div>`;
  }
  if(st.phase==="battle"){
    const res=st.results["r"+st.round]||{}; const all=currentMatches(st).every((_,i)=>res[i]);
    phase=`<div class="panel gold"><span class="eyebrow">Ronda ${st.round} de ${totalRounds(st)}</span><h2>Marca quién gana cada combate</h2>
      <div style="display:grid;gap:10px">${matchesList(st,true)}</div>
      <div class="row"><button class="btn go" data-act="closeRound" ${dis} ${all?"":"disabled"}>${st.round>=totalRounds(st)?"Cerrar la última ronda":"Cerrar ronda y repartir cartas"}</button>
      ${all?"":`<span class="small muted">Faltan resultados.</span>`}</div>
      ${all?"":simRow(`<button class="btn" data-act="simResults" ${dis}>Resultados al azar</button>`)}</div>`;
  }
  if(st.phase==="finished") phase=`<div class="panel gold"><span class="eyebrow">Jornada terminada</span><h1>Primera clasificada: ${esc(standings(st)[0]?.name||"")}</h1></div>`;
  return `${phase}<div class="grid2">
    <div class="panel"><span class="eyebrow">Clasificación</span>${standingsTable(st)}</div>
    <div class="panel"><span class="eyebrow">Lo último</span>${logList(st,12)}</div></div>
    ${streamLink(st)}
    ${overlayLinks(st)}
    <div class="panel"><span class="eyebrow">Overlay de la organización</span>
      <p class="small">Pantalla + dos cámaras, con la clasificación y los combates en directo. En OBS: fuente de navegador 1920×1080 encima de todo. Debajo: pantalla en x 32, y 104 (1408×792); cámara 1 en x 1472, y 104; cámara 2 en x 1472, y 376 (las dos de 416×234).</p>
      <div class="row"><input type="text" id="ovOrg" readonly value="${esc(location.origin+"/overlay-org.html")}" style="flex:1;min-width:0"><button class="btn sm" data-act="copy" data-target="ovOrg">Copiar</button><a class="btn sm" href="/overlay-org.html?guia=1" target="_blank" rel="noopener">Ver con guía</a></div></div>
    <div class="panel"><span class="eyebrow">Zona peligrosa</span>
      <p class="small">Reiniciar borra equipos, resultados, cartas y registro. Se mantienen las parejas, los miembros, los códigos, quién está dentro y el banco. Apunta antes la clasificación si la necesitas.</p>
      <div class="row">${ui.confirmReset?`<button class="btn danger" data-act="reset" ${dis}>Sí, reiniciar el evento</button><button class="btn" data-act="cancelReset">Cancelar</button>`:`<button class="btn danger" data-act="askReset" ${dis}>Reiniciar evento</button>`}</div></div>`;
}
function adminTeams(st){
  return `<div class="grid2">${st.pairs.map(p=>{ const t=st.teams[p.id]||[];
    return `<div class="panel"><div class="row between"><h2>${esc(p.name)}</h2><span class="small muted">${esc(mName(st,p.id,0))} y ${esc(mName(st,p.id,1))}</span></div>
    ${t.length?`<div class="grid3">${t.map(s=>monCard(s,{footer: ui.editing&&ui.editing.p===p.id&&ui.editing.b===s.bankId
      ? `<textarea id="editPaste" rows="9">${esc(toPaste(s))}</textarea><div class="row"><button class="btn sm primary" data-act="saveEdit">Guardar</button><button class="btn sm" data-act="cancelEdit">Cancelar</button></div>`
      : `<button class="btn sm" data-act="edit" data-p="${p.id}" data-b="${esc(s.bankId)}">Editar a mano</button>`})).join("")}</div>${pasteBlock(t,"paste-"+p.id)}`:`<p class="muted">Equipo vacío.</p>`}</div>`; }).join("")}</div>`;
}
function adminBank(st){
  const sets=st.bank||[]; const owner={};
  Object.entries(st.teams||{}).forEach(([pid,t])=>t.forEach(s=>owner[s.bankId]=pairName(st,pid)));
  const freeIds=new Set([...availableIds(st),...Logic.availableLegends(st)]);
  const q=ui.bankQ.trim().toLowerCase();
  const legN=sets.filter(s=>s.legendario).length;
  const shown=sets.filter(s=>(!q||s.species.toLowerCase().includes(q)||(s.nickname||"").toLowerCase().includes(q)||(s.item||"").toLowerCase().includes(q)) && (ui.bankF==="all"||(ui.bankF==="leg")===!!s.legendario));
  const row=s=>{
    const status = owner[s.id] ? `<span style="color:var(--pink)">${esc(owner[s.id])}</span>` : freeIds.has(s.id) ? `<span class="muted">Libre</span>` : `<span style="color:var(--orange)">En uso</span>`;
    if(ui.bankEdit===s.id) return `<tr><td colspan="5"><div style="display:grid;gap:10px">
      <span class="eyebrow">Editando ${esc(monLabel(s))}</span>
      <textarea id="bankEditText" rows="9">${esc(toPaste(s))}</textarea>
      <p class="small muted">Formato de Showdown. Si cambias de especie, la imagen y los tipos se actualizan solos. Los equipos que ya tienen este Pokémon no cambian.</p>
      <div class="row"><button class="btn sm primary" data-act="bankSave" data-id="${esc(s.id)}">Guardar</button><button class="btn sm" data-act="bankCancel">Cancelar</button></div></div></td></tr>`;
    return `<tr${s.legendario?' class="legrow"':""}><td style="width:60px">${sprite(s,"sm")}</td><td><b style="font-weight:400;font-size:21px">${esc(nickOf(s))}</b>${s.nickname?` <span class="small muted">${esc(s.species)}</span>`:""}<br><span class="small muted">${esc(itemLabel(s.item))} · ${esc((s.moves||[]).map(moveEs).join(", "))}</span></td>
      <td><label class="legchk"><input type="checkbox" data-legend="${esc(s.id)}" ${s.legendario?"checked":""} ${freeIds.has(s.id)?"":"disabled"}> Legendario</label></td>
      <td class="small">${status}</td>
      <td style="white-space:nowrap">${ui.bankDel===s.id
        ? `<span class="row" style="gap:6px"><button class="btn sm danger" data-act="bankDelYes" data-id="${esc(s.id)}">Eliminar</button><button class="btn sm" data-act="bankDelNo">No</button></span>`
        : `<span class="row" style="gap:6px"><button class="btn sm" data-act="bankEditOpen" data-id="${esc(s.id)}">Editar</button><button class="btn sm" data-act="bankDelAsk" data-id="${esc(s.id)}" ${freeIds.has(s.id)?"":"disabled title=\"Está en un equipo o se está ofreciendo\""}>Borrar</button></span>`}</td></tr>`;
  };
  return `<div class="grid2">
    <div class="panel hot"><span class="eyebrow">Añadir Pokémon</span><h2>Banco de datos</h2>
      <p class="small">Pega uno o varios sets en formato de <b>Showdown</b> (separados por una línea en blanco) o carga un archivo <b>JSON</b>. La imagen y los tipos se ponen solos a partir del nombre.</p>
      <p class="small">Los <b>legendarios</b> solo salen con la carta Legendaria, nunca en el draft ni en los fichajes. Márcalos en la lista, añádelos con la casilla de abajo o pon <code>"legendario": true</code> en el JSON.</p>
      <div class="row"><input type="file" id="bankFile" accept=".json,.txt,application/json,text/plain"></div>
      <textarea id="bankText" rows="10" placeholder="Garchomp @ Rocky Helmet&#10;Ability: Rough Skin&#10;Tera Type: Steel&#10;EVs: 252 HP / 4 Atk / 252 Spe&#10;Jolly Nature&#10;- Earthquake&#10;- Dragon Tail&#10;- Stealth Rock&#10;- Spikes"></textarea>
      <label class="legchk"><input type="checkbox" id="bankLegendAdd" ${ui.bankLegendAdd?"checked":""}> Añadir todos como legendarios</label>
      <div class="row"><button class="btn primary" data-act="bankAdd">Añadir al banco</button>
      <button class="btn danger" data-act="bankReplace" ${st.phase!=="setup"?"disabled":""}>Sustituir banco entero</button></div>
      ${st.phase!=="setup"?`<span class="small muted">Sustituir el banco entero solo se puede antes del draft.</span>`:""}
      ${ui.bankMsg?`<p class="small" style="color:var(--green)">${esc(ui.bankMsg)}</p>`:""}</div>
    <div class="panel"><div class="row between"><span class="eyebrow">${sets.length-legN} normales · ${legN} legendarios</span>
      <span class="row"><select id="bankF" data-bankf>${[["all","Todos"],["norm","Normales"],["leg","Legendarios"]].map(([v,l])=>`<option value="${v}"${ui.bankF===v?" selected":""}>${l}</option>`).join("")}</select>
      <input type="text" id="bankQ" data-bankq placeholder="Buscar…" value="${esc(ui.bankQ)}" style="width:160px"></span></div>
      <div class="scroll" style="max-height:640px"><table><thead><tr><th></th><th>Pokémon</th><th></th><th>Estado</th><th></th></tr></thead><tbody>
      ${shown.map(row).join("")||`<tr><td colspan="5" class="muted">${sets.length?"Nada coincide con la búsqueda.":"El banco está vacío. Pega sets de Showdown o carga un JSON."}</td></tr>`}
      </tbody></table></div></div></div>`;
}

/* ---------- Stream ---------- */
function viewStream(){
  const st=S.st;
  let centre="";
  if(st.phase==="draft") centre=`<div class="panel hot"><span class="eyebrow">Draft en directo · elección ${st.draftRound||1} de 6</span>
    <div style="display:grid">${st.pairs.map(p=>{ const t=st.teams[p.id]||[]; const n=st.progress?.[p.id]??t.length; const o=st.draft?.[p.id]?.offer||[];
      return `<div class="offer-pair"><div class="row between"><h3>${esc(p.name)} <span class="small muted">· elige ${esc(mName(st,p.id,st.turn?.[p.id]??0))}</span></h3>${pips(n)}</div>
      ${n<6&&o.length?`<div class="opts">${o.map(id=>{const b=bankById(st,id);return `${sprite(b,"sm")}<span>${esc(monLabel(b))}</span>`;}).join(`<span class="or">O</span>`)}</div>`:n>=6?`<span class="small" style="color:var(--green)">Equipo completo</span>`:""}</div>`; }).join("")}</div></div>`;
  else if(st.phase==="cards") centre=`<div class="panel hot"><span class="eyebrow">Cartas de la ronda ${st.round}</span>
    <div class="scards">${st.pairs.map(p=>{ const ch=st.cardChoices[p.id]||{};
      return `<div class="scards-pair"><div class="row between"><h3>${esc(p.name)}</h3><span class="ready-pill${ch.done?" on":""}">${ch.done?"ELEGIDA":"…"}</span></div>
      <span class="small muted">${ch.done?"Esperando la revelación":`Elige ${esc(mName(st,p.id,st.turn?.[p.id]??0))}`}</span><div class="card back">? ? ?</div></div>`; }).join("")}</div></div>`;
  else if(st.phase==="reveal") centre=`<div class="panel hot"><span class="eyebrow">Revelación · cartas de la ronda ${st.reveal?.round||st.round}</span>${revealBoard(st,true)}</div>`;
  else if(st.phase==="battle") centre=`<div class="panel gold"><span class="eyebrow">Ronda ${st.round} de ${totalRounds(st)}</span><div style="display:grid;gap:10px">${matchesList(st,false)}</div></div>`;
  else if(st.phase==="finished") centre=`<div class="panel gold"><span class="eyebrow">Primera clasificada</span><div class="bigtitle">${esc(standings(st)[0]?.name||"")}</div></div>`;
  else centre=`<div class="panel gold"><span class="eyebrow">${esc(PHASES[st.phase])}</span><div class="bigtitle">${st.phase==="setup"?"MUY PRONTO":st.round?`RONDA ${st.round} COMPLETADA`:"DRAFT TERMINADO"}</div>
    ${st.phase==="ready"&&st.schedule[st.round]?nextMatchesList(st):""}</div>`;
  return `<main class="wrap">
    <div class="grid-s">
      <div class="panel"><span class="eyebrow">Clasificación</span>${standingsTable(st)}</div>
      ${centre}
      <div class="panel"><span class="eyebrow">En directo</span>${logList(st,14,"feed")}</div>
    </div>
    ${(()=>{ const n=st.pairs.length, compact=n>5;
      return `<div class="rosters${compact?" compact":""}" style="--cols:${n};--sc:${n<=6?3:2}">${st.pairs.map(p=>`<div class="panel"><h3>${esc(p.name)}</h3>${compact?rosterMini(st,p.id):rosterList(st,p.id,"sm")}</div>`).join("")}</div>`; })()}
  </main>`;
}

/* ===================== Render ===================== */
function render(){
  const app=document.getElementById("app");
  const a=document.activeElement, fid=a&&a.id, ss=a&&"selectionStart" in a&&!["file","number","checkbox"].includes(a.type)?[a.selectionStart,a.selectionEnd]:null;
  const scrollers={}; app.querySelectorAll(".scroll[style*=max-height],.log").forEach((el,i)=>scrollers[i]=el.scrollTop);
  const keep={}; app.querySelectorAll("input[id],textarea[id]:not([readonly])").forEach(el=>{ if(!["file","checkbox"].includes(el.type) && el.dataset.dirty) keep[el.id]=el.value; });
  const stream=location.hash==="#stream" || !!STREAM_KEY;
  document.body.classList.toggle("stream", stream);
  let view;
  if(!S.st) view=viewLoading();
  else if(stream) view=viewStream();
  else if(S.you.role==="admin") view=viewAdmin();
  else if(S.you.role==="player") view=viewPlayer();
  else view=viewLogin();
  app.innerHTML=header()+view;
  for(const [id,v] of Object.entries(keep)){ const el=document.getElementById(id); if(el && !el.dataset.ui && !el.dataset.search && !el.dataset.ev){ el.value=v; el.dataset.dirty="1"; } }
  app.querySelectorAll(".scroll[style*=max-height],.log").forEach((el,i)=>{ if(scrollers[i]) el.scrollTop=scrollers[i]; });
  if(fid){ const el=document.getElementById(fid); if(el){ el.focus({preventScroll:true}); if(ss&&el.setSelectionRange) try{el.setSelectionRange(ss[0],ss[1]);}catch{} } }
}
window.addEventListener("hashchange",render);
document.addEventListener("error",e=>{ const img=e.target; if(img.tagName==="IMG"&&img.dataset.ico!==undefined){ img.remove(); return; } if(img.tagName==="IMG"&&img.dataset.spr!==undefined){ const s=document.createElement("span"); s.className=img.className+" none"; img.replaceWith(s); } },true);

/* ===================== Eventos ===================== */
function refreshConfirm(){ const b=document.querySelector('[data-act="confirmCard"]'); const o=S.st?.cardOffers?.[S.you.pairId]?.[ui.card]; if(b) b.disabled=!o||!cardReady(o)||ui.busy; }
document.addEventListener("submit",async e=>{
  if(e.target.id!=="loginForm") return;
  e.preventDefault();
  const code=document.getElementById("code").value.trim();
  ui.busy=true; render();
  try{ const r=await post("/api/login",{code}); S.sid=r.sid; store.set("slowpoke-sid",r.sid); connect(); }
  catch(err){ toast(err.message); }
  finally{ ui.busy=false; render(); }
});
document.addEventListener("change",e=>{
  const t=e.target, k=t.dataset?.ui;
  if(k){ ui.p[k]=t.value;
    if(k==="tpair"){ delete ui.p.tslot; delete ui.p.tslot2; delete ui.p.tmove; delete ui.p.nature; }
    if(k==="tslot"){ delete ui.p.tmove; delete ui.p.tslot2; if(CARDS[S.st?.cardOffers?.[S.you.pairId]?.[ui.card]?.card]?.params.includes("tpair")) delete ui.p.nature; }
    if(k==="own"){ delete ui.p.moveSlot; delete ui.p.move; delete ui.p._txt_move; delete ui.p.ability; delete ui.p.own2; delete ui.p.evs; }
    render(); return; }
  if(t.dataset?.legend!==undefined){ act("bankLegend",{id:t.dataset.legend,value:t.checked}); return; }
  if(t.id==="bankLegendAdd"){ ui.bankLegendAdd=t.checked; return; }
  if(t.dataset?.bankf!==undefined){ ui.bankF=t.value; render(); return; }
  if(t.id==="bankFile"){ const f=t.files?.[0]; if(!f) return; const rd=new FileReader();
    rd.onload=()=>{ const ta=document.getElementById("bankText"); ta.value=rd.result; ta.dataset.dirty="1"; ui.bankMsg=`Archivo ${f.name} cargado. Revisa y pulsa Añadir o Sustituir.`; render(); }; rd.readAsText(f); }
});
document.addEventListener("input",e=>{
  const t=e.target;
  if(t.id) t.dataset.dirty="1";
  if(t.dataset?.bankq!==undefined){ ui.bankQ=t.value; render(); return; }
  if(t.dataset?.search){ const key=t.dataset.search; ui.p["_txt_"+key]=t.value;
    const dl=document.getElementById("dl-"+key); const labels=[...(dl?.options||[])].map(o=>o.value);
    const card=S.st?.cardOffers?.[S.you.pairId]?.[ui.card];
    if(labels.includes(t.value)){
      /* buscar el id que corresponde a esa etiqueta */
      const id=Object.keys(META.moves).find(x=>moveLabelId(x)===t.value);
      if(id){ ui.p[key]=id; render(); return; }
    }
    if(ui.p[key]){ delete ui.p[key]; render(); return; }
    refreshConfirm(); return; }
  if(t.dataset?.ev){ ui.p.evs=ui.p.evs||{hp:0,atk:0,def:0,spa:0,spd:0,spe:0}; ui.p.evs[t.dataset.ev]=Math.max(0,Math.min(252,Number(t.value)||0)); clearTimeout(refreshConfirm._t); refreshConfirm._t=setTimeout(render,500); refreshConfirm(); return; }
  const k=t.dataset?.ui; if(k){ ui.p[k]=t.value; refreshConfirm(); }
});
document.addEventListener("keydown",e=>{ if((e.key==="Enter"||e.key===" ")&&e.target.matches?.('[role="button"][data-act]')){ e.preventDefault(); e.target.click(); } });

document.addEventListener("click",async e=>{
  const el=e.target.closest("[data-act]"); if(!el) return;
  const a=el.dataset.act, st=S.st;
  if(a==="tab"){ ui.tab=el.dataset.tab; render(); return; }
  if(a==="copy"){ const ta=document.getElementById(el.dataset.target); if(!ta) return;
    try{ await navigator.clipboard.writeText(ta.value); toast("¡Copiado!"); }catch{ ta.focus(); ta.select(); toast("Pulsa Ctrl+C para copiar"); } return; }
  if(a==="logout"){ const sid=S.sid; S.sid=null; store.set("slowpoke-sid",null); post("/api/logout",{sid}).catch(()=>{}); connect(); render(); return; }
  /* Parejas */
  if(a==="pick"){ act("draftPick",{bankId:el.dataset.id}); return; }
  if(a==="ready"){ act("ready",{}); return; }
  if(a==="reflect"){ act("reflectTarget",{bankId:el.dataset.id}); return; }
  if(a==="selCard"){ const i=Number(el.dataset.i); if(ui.card!==i){ ui.card=i; ui.p={}; } render(); return; }
  if(a==="pickOpt"){ ui.p.bank=el.dataset.id; render(); return; }
  if(a==="pickLegend"){ ui.p.legend=el.dataset.id; render(); return; }
  if(a==="confirmCard"){ const o=st.cardOffers[S.you.pairId]?.[ui.card]; if(!o) return; const params={};
    CARDS[o.card].params.forEach(k=>params[k]=ui.p[k]);
    if(await act("chooseCard",{idx:ui.card,params})){ ui.card=null; ui.p={}; render(); } return; }
  /* Organización */
  if(S.you.role!=="admin") return;
  if(a==="askReset"){ ui.confirmReset=true; render(); return; }
  if(a==="cancelReset"){ ui.confirmReset=false; render(); return; }
  if(a==="edit"){ ui.editing={p:el.dataset.p,b:el.dataset.b}; render(); return; }
  if(a==="cancelEdit"){ ui.editing=null; render(); return; }
  if(a==="savePairs"){ const names={}, members={};
    st.pairs.forEach(p=>{ names[p.id]=document.getElementById("pname-"+p.id).value; members[p.id]=[0,1].map(i=>({name:document.getElementById(`mname-${p.id}-${i}`).value, code:document.getElementById(`mcode-${p.id}-${i}`).value})); });
    if(await act("savePairs",{names,members})){ document.querySelectorAll('[id^="pname-"],[id^="mname-"],[id^="mcode-"]').forEach(x=>delete x.dataset.dirty); toast("Parejas guardadas"); render(); } return; }
  if(a==="setPairsN"){ act("setPairsN",{n:Number(document.getElementById("npairs").value)}); return; }
  if(a==="kick"){ act("kick",{sid:el.dataset.sid}); return; }
  if(["startDraft","startRound","closeRound","resolveNow","simDraft","simResults","simCards","simReady","revealNext","reflectRandom","simRevealAll"].includes(a)){ act(a,{}); return; }
  if(a==="passTurn"){ act("passTurn",{pid:el.dataset.p}); return; }
  if(a==="forceRound"){ act("startRound",{force:true}); return; }
  if(a==="reroll"){ act("reroll",{pid:el.dataset.p}); return; }
  if(a==="result"){ act("result",{mi:el.dataset.m,pid:el.dataset.p}); return; }
  if(a==="saveEdit"){ const {p,b}=ui.editing; if(await act("editSet",{pid:p,bankId:b,paste:document.getElementById("editPaste").value})){ ui.editing=null; render(); } return; }
  if(a==="reset"){ ui.confirmReset=false; act("reset",{}); return; }
  if(a==="bankAdd"||a==="bankReplace"){ const ta=document.getElementById("bankText");
    if(await act(a,{text:ta.value,legend:ui.bankLegendAdd})){ ta.value=""; delete ta.dataset.dirty; ui.bankMsg="Banco actualizado. Las imágenes aparecen en unos segundos."; render(); } return; }
  if(a==="bankEditOpen"){ ui.bankEdit=el.dataset.id; ui.bankDel=null; render(); return; }
  if(a==="bankCancel"){ ui.bankEdit=null; render(); return; }
  if(a==="bankSave"){ const ta=document.getElementById("bankEditText"); if(await act("bankEdit",{id:el.dataset.id,paste:ta.value})){ ui.bankEdit=null; toast("Pokémon guardado"); render(); } return; }
  if(a==="bankDelAsk"){ ui.bankDel=el.dataset.id; ui.bankEdit=null; render(); return; }
  if(a==="bankDelNo"){ ui.bankDel=null; render(); return; }
  if(a==="bankDelYes"){ if(await act("bankDelete",{id:el.dataset.id})){ ui.bankDel=null; toast("Eliminado del banco"); render(); } return; }
});

render();
connect();
