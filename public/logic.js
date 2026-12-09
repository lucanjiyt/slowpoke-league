/* Slowpoke League — reglas del juego.
   Lo usa el servidor (que es quien decide) y el navegador (para mostrar datos).
   El servidor carga además los datos de movimientos, habilidades y objetos con setDex(). */
(function (root) {
  const TYPES = {Normal:["Normal","#9a9a7a"],Fire:["Fuego","#e2733a"],Water:["Agua","#4a86d9"],Grass:["Planta","#5aa846"],Electric:["Eléctrico","#d9b52a"],Ice:["Hielo","#5fc0c9"],Fighting:["Lucha","#c03a33"],Poison:["Veneno","#9a4bb0"],Ground:["Tierra","#c69a4a"],Flying:["Volador","#8e9be8"],Psychic:["Psíquico","#e5507a"],Bug:["Bicho","#94a827"],Rock:["Roca","#b09c50"],Ghost:["Fantasma","#6a5a9a"],Dragon:["Dragón","#6a4fe0"],Dark:["Siniestro","#6f5b50"],Steel:["Acero","#8a9aac"],Fairy:["Hada","#e08ec0"],Stellar:["Astral","#7aa0c0"]};
  /* naturaleza: [sube, baja] (null = neutra) */
  const NATURE_STATS = {Adamant:["atk","spa"],Bashful:[null,null],Bold:["def","atk"],Brave:["atk","spe"],Calm:["spd","atk"],Careful:["spd","spa"],Docile:[null,null],Gentle:["spd","def"],Hardy:[null,null],Hasty:["spe","def"],Impish:["def","spa"],Jolly:["spe","spa"],Lax:["def","spd"],Lonely:["atk","def"],Mild:["spa","def"],Modest:["spa","atk"],Naive:["spe","spd"],Naughty:["atk","spd"],Quiet:["spa","spe"],Quirky:[null,null],Rash:["spa","spd"],Relaxed:["def","spe"],Sassy:["spd","spe"],Serious:[null,null],Timid:["spe","atk"]};
  const NATURES = Object.keys(NATURE_STATS);
  const STATS = [["hp","HP"],["atk","Atk"],["def","Def"],["spa","SpA"],["spd","SpD"],["spe","Spe"]];
  const PHASES = {setup:"Preparación",draft:"Draft",ready:"Entre rondas",battle:"Combates",cards:"Cartas",reveal:"Revelación",finished:"Final"};
  const RARITY_LABEL = {comun:"Común",rara:"Rara",epica:"Épica",legendaria:"Legendaria"};
  const KIND_LABEL = {mejora:"Mejora",ventaja:"Ventaja",sabotaje:"Sabotaje",caos:"Caos"};
  const CHOICE_ITEMS = ["Choice Band","Choice Specs","Choice Scarf"];

  /* ---------- Las 34 cartas ----------
     icon: objeto de la PokéAPI (p. ej. "toxic-orb") o "pokemon:NÚMERO".
     params (lo que elige quien juega la carta):
       own / own2   Pokémon propio (y un segundo distinto)
       moveSlot     movimiento propio que se olvida (0-3)
       move         movimiento nuevo · moveFrom: learn (lo que aprende) | rival (último rival) | all (cualquiera)
       item         objeto competitivo · nature · tera · evs · ability (de su especie)
       bank         uno de los 3 Pokémon del banco ofrecidos · legend / out: legendario elegido y Pokémon que se queda fuera
       tpair / tslot / tslot2 / tmove   pareja rival, su Pokémon (y otro), su movimiento
       choiceItem   Cinta, Gafas o Pañuelo Elección */
  const CARDS = {
    /* Mejora */
    tutor:        {kind:"mejora", rarity:"comun", icon:"tm-normal", name:"Tutor de movimientos", text:"Cambia un movimiento de un Pokémon tuyo por otro que pueda aprender.", params:["own","moveSlot","move"], moveFrom:"learn"},
    mercader:     {kind:"mejora", rarity:"comun", icon:"amulet-coin", name:"Mercader", text:"Cambia el objeto de un Pokémon tuyo por uno de la lista competitiva.", params:["own","item"]},
    menta:        {kind:"mejora", rarity:"comun", icon:"adamant-mint", name:"Menta", text:"Cambia la naturaleza de un Pokémon tuyo.", params:["own","nature"]},
    teracristal:  {kind:"mejora", rarity:"comun", icon:"tera-orb", name:"Teracristal", text:"Cambia el teratipo de un Pokémon tuyo.", params:["own","tera"]},
    entrenamiento:{kind:"mejora", rarity:"comun", icon:"power-weight", name:"Entrenamiento", text:"Reparte de nuevo los EVs de un Pokémon tuyo.", params:["own","evs"]},
    trueque:      {kind:"mejora", rarity:"comun", icon:"exp-share", name:"Trueque interno", text:"Intercambia los objetos de dos Pokémon tuyos.", params:["own","own2"]},
    capsula:      {kind:"mejora", rarity:"comun", icon:"ability-capsule", name:"Cápsula habilidad", text:"Cambia la habilidad de un Pokémon tuyo por otra que pueda tener su especie.", params:["own","ability"]},
    fichaje:      {kind:"mejora", rarity:"rara", icon:"great-ball", name:"Fichaje", text:"Cambia un Pokémon tuyo por uno de estos 3 del banco.", params:["own","bank"]},
    preparador:   {kind:"mejora", rarity:"rara", icon:"macho-brace", name:"Preparador", text:"Cambia la naturaleza y los EVs de un Pokémon tuyo.", params:["own","nature","evs"]},
    esquema:      {kind:"mejora", rarity:"rara", icon:"pokemon:235", name:"Esquema", text:"Un Pokémon tuyo aprende un movimiento de los 6 Pokémon de tu último rival, aunque no pueda aprenderlo.", params:["own","moveSlot","move"], moveFrom:"rival"},
    prohibido:    {kind:"mejora", rarity:"epica", icon:"pokemon:151", name:"Movimiento prohibido", text:"Enseña cualquier movimiento a un Pokémon tuyo, aunque no pueda aprenderlo.", params:["own","moveSlot","move"], moveFrom:"all"},
    amuleto:      {kind:"mejora", rarity:"epica", icon:"cleanse-tag", name:"Amuleto", text:"Un Pokémon tuyo es inmune a los sabotajes durante toda la jornada.", params:["own"]},
    legendaria:   {kind:"mejora", rarity:"legendaria", icon:"master-ball", name:"Legendaria", text:"Elige 1 de estos 3 legendarios para tu próximo combate. Uno de tus Pokémon se queda fuera y después vuelve.", params:["legend","out"]},
    /* Ventaja */
    reroll:       {kind:"ventaja", rarity:"comun", icon:"pokemon:132", name:"Reroll", text:"Descarta tus cartas y recibe otras nuevas al momento (sin Reroll).", params:[]},
    proteccion:   {kind:"ventaja", rarity:"rara", icon:"protective-pads", name:"Protección", text:"Anula todos los sabotajes y cartas de caos que te lancen esta ronda.", params:[]},
    seguro:       {kind:"ventaja", rarity:"rara", icon:"focus-band", name:"Seguro", text:"Si pierdes tu próximo combate, recibes 4 cartas en lugar de 3 y eliges 1.", params:[]},
    reflejo:      {kind:"ventaja", rarity:"epica", icon:"pokemon:202", name:"Reflejo", text:"El primer sabotaje que te lancen esta ronda se aplica a quien lo lanzó. Tú eliges a qué Pokémon suyo. Atraviesa su Protección.", params:[]},
    dobleaccion:  {kind:"ventaja", rarity:"epica", icon:"pokemon:84", name:"Doble acción", text:"La próxima ronda eliges 2 de tus cartas en lugar de 1.", params:[]},
    /* Sabotaje */
    toxiesfera:   {kind:"sabotaje", rarity:"comun", icon:"toxic-orb", name:"Toxiesfera", text:"Equipa una Toxiesfera a un Pokémon rival.", params:["tpair","tslot"]},
    malosgenes:   {kind:"sabotaje", rarity:"comun", icon:"iron-ball", name:"Malos genes", text:"Los IVs de Velocidad de un Pokémon rival pasan a 0.", params:["tpair","tslot"]},
    mentaamarga:  {kind:"sabotaje", rarity:"comun", icon:"black-sludge", name:"Menta amarga", text:"Pone a un Pokémon rival una naturaleza que baja su estadística con más EVs.", params:["tpair","tslot","nature"]},
    bloqueo:      {kind:"sabotaje", rarity:"comun", icon:"choice-scarf", name:"Bloqueo", text:"Equipa a un Pokémon rival una Cinta, Gafas o Pañuelo Elección, a tu elección.", params:["tpair","tslot","choiceItem"]},
    desentrenado: {kind:"sabotaje", rarity:"rara", icon:"pomeg-berry", name:"Desentrenado", text:"Un Pokémon rival pierde todos sus EVs.", params:["tpair","tslot"]},
    amnesia:      {kind:"sabotaje", rarity:"rara", icon:"pokemon:129", name:"Amnesia", text:"Un movimiento de un Pokémon rival se convierte en Salpicadura.", params:["tpair","tslot","tmove"]},
    ladron:       {kind:"sabotaje", rarity:"rara", icon:"pokemon:52", name:"Ladrón", text:"Robas el objeto de un Pokémon rival y se lo das a uno tuyo. El rival se queda sin objeto.", params:["tpair","tslot","own"]},
    teramaldito:  {kind:"sabotaje", rarity:"rara", icon:"pokemon:1024", name:"Teratipo maldito", text:"Cambias el teratipo de un Pokémon rival por el que elijas.", params:["tpair","tslot","tera"]},
    bajon:        {kind:"sabotaje", rarity:"rara", icon:"pokemon:79", name:"Bajón de nivel", text:"Un Pokémon rival baja 10 niveles (mínimo nivel 50).", params:["tpair","tslot"]},
    banquillo:    {kind:"sabotaje", rarity:"epica", icon:"smoke-ball", name:"Banquillo", text:"Un Pokémon rival no puede usarse en su próximo combate.", params:["tpair","tslot"]},
    lio:          {kind:"sabotaje", rarity:"epica", icon:"pokemon:54", name:"Lío de movimientos", text:"Dos Pokémon de una pareja rival se intercambian todos sus movimientos durante su próximo combate.", params:["tpair","tslot","tslot2"]},
    ausente:      {kind:"sabotaje", rarity:"legendaria", icon:"pokemon:287", name:"Ausente", text:"La habilidad de un Pokémon rival pasa a ser Ausente (Truant).", params:["tpair","tslot"]},
    /* Caos */
    ruleta:       {kind:"caos", rarity:"rara", icon:"pokemon:327", name:"Ruleta", text:"Un Pokémon tuyo al azar se cambia por uno al azar del banco.", params:[]},
    mercadillo:   {kind:"caos", rarity:"rara", icon:"pokemon:1000", name:"Gran mercadillo", text:"Cada pareja pasa un objeto al azar a la siguiente de la clasificación, y lo recibe un Pokémon al azar.", params:[]},
    rotacion:     {kind:"caos", rarity:"epica", icon:"pokemon:479", name:"Rotación", text:"Cada pareja pasa un Pokémon al azar a la siguiente de la clasificación.", params:[]},
    forzoso:      {kind:"caos", rarity:"legendaria", icon:"red-card", name:"Fichaje forzoso", text:"Eliges una pareja e intercambias un Pokémon tuyo al azar por uno suyo al azar.", params:["tpair"]},
  };
  const DEFENSE = new Set(["proteccion","reflejo","amuleto"]);      /* se revelan antes que el resto */
  const NEGATIVE = new Set(["sabotaje","caos"]);
  /* Probabilidad de cada rareza. Quien pierde el combate tiene mejores cartas. */
  const WEIGHTS = {normal:{comun:55,rara:30,epica:11,legendaria:4}, loser:{comun:35,rara:38,epica:19,legendaria:8}};

  /* ---------- utilidades ---------- */
  const clone = o => JSON.parse(JSON.stringify(o));
  const slug = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"") || "set";
  const toID = s => String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");
  const rnd = n => Math.floor(Math.random()*n);
  const pick = a => a[rnd(a.length)];
  const shuffle = a => { for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]];} return a; };
  const code4 = () => "SLOW-" + Array.from({length:4},()=>"ABCDEFGHJKMNPQRSTUVWXYZ23456789"[rnd(31)]).join("");
  class GameError extends Error {}
  const fail = msg => { throw new GameError(msg); };
  let DEX = null;                                   /* datos de movimientos, habilidades y objetos (solo en el servidor) */
  const setDex = d => { DEX = d; };

  /* ---------- formato Showdown ---------- */
  function toPaste(s){
    const L=[];
    L.push(`${s.nickname?`${s.nickname} (${s.species})`:s.species}${s.item?` @ ${s.item}`:""}`);
    if(s.ability) L.push(`Ability: ${s.ability}`);
    if(s.level && Number(s.level)!==100) L.push(`Level: ${s.level}`);
    if(s.teraType) L.push(`Tera Type: ${s.teraType}`);
    const ev=STATS.filter(([k])=>Number(s.evs?.[k]||0)>0).map(([k,l])=>`${s.evs[k]} ${l}`);
    if(ev.length) L.push(`EVs: ${ev.join(" / ")}`);
    if(s.nature) L.push(`${s.nature} Nature`);
    const iv=STATS.filter(([k])=>s.ivs && s.ivs[k]!==undefined && Number(s.ivs[k])!==31).map(([k,l])=>`${s.ivs[k]} ${l}`);
    if(iv.length) L.push(`IVs: ${iv.join(" / ")}`);
    (s.moves||[]).filter(Boolean).forEach(m=>L.push(`- ${m}`));
    return L.join("\n");
  }
  const teamPaste = team => (team||[]).map(toPaste).join("\n\n");

  function parsePaste(text){
    const blocks=String(text).replace(/\r/g,"").split(/\n\s*\n/).map(b=>b.trim()).filter(Boolean);
    const out=[];
    for(const b of blocks){
      const lines=b.split("\n").map(l=>l.trim()).filter(Boolean);
      if(!lines.length) continue;
      let first=lines[0], item="";
      const at=first.lastIndexOf(" @ ");
      if(at>=0){ item=first.slice(at+3).trim(); first=first.slice(0,at).trim(); }
      first=first.replace(/\s*\((M|F)\)\s*$/,"").trim();
      const m=first.match(/^(.*)\(([^()]+)\)\s*$/);
      const species=(m?m[2]:first).trim();
      if(!species) continue;
      const nick=m?m[1].trim():"";
      const s={species,...(nick&&nick!==species?{nickname:nick.slice(0,24)}:{}),item,ability:"",nature:"",level:100,teraType:"",evs:{},ivs:{},moves:[]};
      STATS.forEach(([k])=>{s.evs[k]=0;s.ivs[k]=31;});
      const statOf=l=>{const f=STATS.find(([,x])=>x.toLowerCase()===String(l).toLowerCase());return f&&f[0];};
      for(const l of lines.slice(1)){
        if(l.startsWith("- ")) s.moves.push(l.slice(2).replace(/\s*\[.*\]$/,"").trim());
        else if(/^Ability:/i.test(l)) s.ability=l.split(":")[1].trim();
        else if(/^Level:/i.test(l)) s.level=Number(l.split(":")[1])||100;
        else if(/^Tera Type:/i.test(l)) s.teraType=l.split(":")[1].trim();
        else if(/^EVs:/i.test(l)||/^IVs:/i.test(l)){
          const tgt=/^EVs/i.test(l)?s.evs:s.ivs;
          l.slice(4).split("/").forEach(p=>{const [n,st]=p.trim().split(/\s+/);const k=statOf(st||"");if(k)tgt[k]=Number(n)||0;});
        }
        else if(/ Nature$/i.test(l)) s.nature=l.replace(/ Nature$/i,"").trim();
      }
      s.moves=s.moves.slice(0,4);
      out.push(s);
    }
    return out;
  }
  function normalizeSet(raw){
    const s={species:String(raw.species||raw.name||"").trim(),item:raw.item||"",ability:raw.ability||"",nature:raw.nature||"",
      level:Number(raw.level)||100,teraType:raw.teraType||raw.tera||"",types:Array.isArray(raw.types)?raw.types:[],
      evs:{},ivs:{},moves:Array.isArray(raw.moves)?raw.moves.slice(0,4):[]};
    STATS.forEach(([k])=>{s.evs[k]=Number(raw.evs?.[k]||0); s.ivs[k]=raw.ivs?.[k]===undefined?31:Number(raw.ivs[k]);});
    if(raw.legendario===true||raw.legendary===true) s.legendario=true;
    const nick=String(raw.nickname||raw.mote||"").trim(); if(nick&&nick!==s.species) s.nickname=nick.slice(0,24);
    if(raw.id) s.id=slug(raw.id);
    return s;
  }
  /* Acepta JSON (lista o {sets:[...]}) o texto exportado de Showdown */
  function parseBankText(text){
    const t=String(text||"").trim();
    if(!t) return [];
    let list;
    if(t[0]==="{"||t[0]==="["){
      let j; try{ j=JSON.parse(t); }catch(e){ fail("El JSON no es válido: "+e.message); }
      list=(Array.isArray(j)?j:(j.sets||j.pokemon||[])).map(normalizeSet);
    } else list=parsePaste(t).map(normalizeSet);
    return list.filter(s=>s.species);
  }
  function assignIds(list, existing){
    const used=new Set(existing||[]);
    return list.map(s=>{ let base=s.id||slug(s.species), id=base, i=2; while(used.has(id)) id=`${base}-${i++}`; used.add(id); return {...s,id}; });
  }

  /* ---------- Pokédex: nombre de Showdown -> [número, tipos] (imágenes) ---------- */
  function dexKey(name){
    let k=slug(String(name).replace(/['’.:]/g,""));
    k=k.replace(/-f$/,"-female").replace(/-m$/,"-male");
    return k;
  }
  function resolveDex(name, dex){
    if(!dex) return null; const k=dexKey(name);
    if(dex[k]) return dex[k];
    if(dex[k+"-mask"]) return dex[k+"-mask"];
    const pre=Object.keys(dex).find(x=>x.startsWith(k+"-")); return pre?dex[pre]:null;
  }
  function enrichSets(sets, dex){
    const missing=[];
    for(const s of sets){
      if(s.dex && (s.types||[]).length) continue;
      const r=resolveDex(s.species, dex);
      if(r){ if(!s.dex) s.dex=r[0]; if(!(s.types||[]).length) s.types=r[1].split("/").filter(Boolean); }
      else missing.push(s);
    }
    return missing;
  }
  const cardIconUrl = icon => !icon ? "" : String(icon).startsWith("pokemon:")
    ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${String(icon).slice(8)}.png`
    : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${icon}.png`;
  const spriteUrl = dexNo => dexNo ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dexNo}.png` : "";

  /* ---------- estado ---------- */
  function newMembers(){ return [{name:"",code:code4()},{name:"",code:code4()}]; }
  function initState(pairs, bank){
    pairs = pairs || Array.from({length:5},(_,i)=>({id:`p${i+1}`,name:`Pareja ${i+1}`}));
    const members={}; pairs.forEach(p=>members[p.id]=newMembers());
    return {v:0, phase:"setup", round:0, pairs, members, sessions:{}, streamKey:code4().slice(5)+code4().slice(5)+code4().slice(5),
      bank: bank || [], teams:{}, draft:{}, schedule:[], results:{}, cardOffers:{}, cardChoices:{},
      temp:[], pending:{}, turnOverride:{}, reveal:null, ready:{}, log:[]};
  }
  const pairName = (st,id) => (st.pairs.find(p=>p.id===id)||{}).name || id;
  const monLabel = s => !s ? "" : s.nickname ? `${s.nickname} (${s.species})` : s.species;
  const memberName = (st,pid,m) => st.members?.[pid]?.[m]?.name || `Miembro ${m+1}`;
  const bankById = (st,id) => (st.bank||[]).find(s=>s.id===id);
  /* 8 parejas = 7 rondas; 5 parejas = 5 rondas (cada pareja descansa una) */
  const totalRounds = st => st.pairs.length%2 ? st.pairs.length : st.pairs.length-1;
  function addLog(st, kind, text, secret){ const e={t:Date.now(), r:st.round, kind, text}; if(secret) e.secret=secret; st.log.push(e); if(st.log.length>600) st.log=st.log.slice(-600); }

  /* Pokémon del banco en uso (en equipos, ofrecidos o prestados como legendario) */
  function usedIds(st){
    const used=new Set();
    Object.values(st.teams||{}).forEach(t=>t.forEach(s=>used.add(s.bankId)));
    Object.values(st.draft||{}).forEach(d=>(d.offer||[]).forEach(i=>used.add(i)));
    Object.values(st.cardOffers||{}).forEach(arr=>arr.forEach(o=>(o.options||[]).forEach(i=>used.add(i))));
    (st.temp||[]).forEach(t=>{ if(t.type==="legend") used.add(t.legend); });
    return used;
  }
  /* Libres del banco normal (sin legendarios) */
  function availableIds(st){ const u=usedIds(st); return (st.bank||[]).filter(s=>!s.legendario&&!u.has(s.id)).map(s=>s.id); }
  function availableLegends(st){ const u=usedIds(st); return (st.bank||[]).filter(s=>s.legendario&&!u.has(s.id)).map(s=>s.id); }
  const drawN = (st,n) => shuffle(availableIds(st)).slice(0,n);
  function fromBank(st,id){ const b=bankById(st,id); if(!b) return null; const s=clone(b); s.bankId=b.id; delete s.id; delete s.legendario; s.mods=[]; return s; }

  /* ---------- calendario y clasificación ---------- */
  function roundRobin(ids){
    const a=shuffle(ids.slice()); if(a.length%2) a.push(null);
    const n=a.length, rounds=[];
    for(let r=0;r<n-1;r++){
      const matches=[]; let bye=null;
      for(let i=0;i<n/2;i++){ const x=a[i], y=a[n-1-i]; if(x===null) bye=y; else if(y===null) bye=x; else matches.push({a:x,b:y}); }
      rounds.push(bye?{matches,bye}:{matches}); a.splice(1,0,a.pop());
    }
    return rounds;
  }
  const currentMatches = st => st.schedule?.[st.round-1]?.matches || [];
  function standings(st){
    const rows=st.pairs.map(p=>({id:p.id,name:p.name,w:0,l:0})); const m=Object.fromEntries(rows.map(r=>[r.id,r]));
    (st.schedule||[]).forEach((rd,ri)=>{ const res=st.results?.["r"+(ri+1)]||{};
      rd.matches.forEach((mt,mi)=>{ const w=res[mi]; if(!w||!m[w]) return; const l=w===mt.a?mt.b:mt.a; m[w].w++; if(m[l]) m[l].l++; }); });
    return rows.sort((a,b)=>b.w-a.w||a.l-b.l||a.name.localeCompare(b.name));
  }
  /* Quién ganó el enfrentamiento directo entre a y b (o null) */
  function headToHead(st,a,b){
    for(let r=0;r<(st.schedule||[]).length;r++){
      const res=st.results?.["r"+(r+1)]||{};
      const i=st.schedule[r].matches.findIndex(m=>(m.a===a&&m.b===b)||(m.a===b&&m.b===a));
      if(i>=0&&res[i]) return res[i];
    }
    return null;
  }
  /* Orden para las cartas: clasificación con desempate por enfrentamiento directo y, si no, al azar */
  function cardOrder(st){
    const t=standings(st); const tie=new Map(t.map(r=>[r.id,Math.random()]));
    const sorted=t.slice().sort((x,y)=>{
      if(y.w!==x.w) return y.w-x.w; if(x.l!==y.l) return x.l-y.l;
      const h=headToHead(st,x.id,y.id); if(h===x.id) return -1; if(h===y.id) return 1;
      return tie.get(x.id)-tie.get(y.id);
    });
    return sorted.map(r=>r.id);                     /* de primera a última */
  }
  /* Rondas en las que juega una pareja */
  const playsIn = (st,pid,r) => (st.schedule?.[r-1]?.matches||[]).some(m=>m.a===pid||m.b===pid);
  function nextPlayRound(st,pid,after){ for(let r=after+1;r<=(st.schedule||[]).length;r++) if(playsIn(st,pid,r)) return r; return null; }
  /* Último rival contra el que ha jugado una pareja (hasta la ronda actual) */
  function lastRival(st,pid){
    for(let r=st.round;r>=1;r--){ const m=(st.schedule?.[r-1]?.matches||[]).find(x=>x.a===pid||x.b===pid); if(m) return m.a===pid?m.b:m.a; }
    return null;
  }
  function findMon(st,pid,bankId){ const t=st.teams[pid]||[]; const i=t.findIndex(s=>s.bankId===bankId); return i<0?null:{team:t,i,s:t[i]}; }

  /* ---------- efectos temporales: banquillo, lío de movimientos, legendario ---------- */
  /* Equipo que juega una pareja en una ronda concreta (lo que va en el paste) */
  function effectiveTeam(st,pid,round){
    let team=clone(st.teams[pid]||[]);
    const temps=(st.temp||[]).filter(t=>t.pid===pid&&t.round===round);
    for(const t of temps.filter(x=>x.type==="lio")){
      const a=team.find(s=>s.bankId===t.a), b=team.find(s=>s.bankId===t.b);
      if(a&&b){ const m=a.moves; a.moves=b.moves; b.moves=m; a.tempNote=`Movimientos de ${b.species} este combate`; b.tempNote=`Movimientos de ${a.species} este combate`; }
    }
    for(const t of temps.filter(x=>x.type==="legend")){
      const i=team.findIndex(s=>s.bankId===t.out); const L=fromBank(st,t.legend);
      if(L){ L.legend=true; L.tempNote="Legendario solo este combate"; if(i>=0) team[i]=L; else team.push(L); }
    }
    const benched=temps.filter(x=>x.type==="bench").map(x=>x.bankId);
    team=team.map(s=>benched.includes(s.bankId)?{...s,benched:true}:s);
    return team;
  }
  const pasteTeam = (st,pid,round) => effectiveTeam(st,pid,round).filter(s=>!s.benched);
  function tempOutFor(st,pid,round){ return (st.temp||[]).filter(t=>t.pid===pid&&t.round===round); }

  /* ---------- turnos dentro de la pareja ---------- */
  function turnKey(st){ return st.phase==="draft" ? `draft-${st.draftRound||1}` : st.phase==="cards" ? `cards-${st.round}` : st.phase==="reveal" ? `cards-${st.reveal?.round||st.round}` : ""; }
  /* Miembro (0 o 1) que decide ahora en una pareja */
  function chooser(st,pid){
    const key=turnKey(st); const ov=st.turnOverride?.[pid];
    if(ov&&ov.key===key) return ov.member;
    if(st.phase==="draft") return ((st.draftRound||1)-1)%2;
    const r=st.phase==="reveal"?(st.reveal?.round||st.round):st.round;
    return (Math.max(1,r)-1)%2;
  }

  /* ---------- reparto de cartas ---------- */
  function drawRarity(loser){
    const w=WEIGHTS[loser?"loser":"normal"]; const total=Object.values(w).reduce((a,b)=>a+b,0);
    let x=Math.random()*total; for(const [k,v] of Object.entries(w)){ if((x-=v)<0) return k; } return "comun";
  }
  /* ¿Se puede ofrecer esta carta a esta pareja ahora? */
  function cardPossible(st,pid,key){
    if(key==="esquema") return !!lastRival(st,pid);
    if(key==="legendaria") return availableLegends(st).length>0;
    if(key==="fichaje"||key==="ruleta") return availableIds(st).length>0;
    if(NEGATIVE.has(CARDS[key].kind)&&key!=="ruleta"&&key!=="mercadillo"&&key!=="rotacion") return st.pairs.length>1;
    return true;
  }
  /* Para dar variedad se evitan (si se puede) las cartas que ya tiene otra pareja esta ronda
     y las que esta pareja recibió la ronda anterior. Si no queda ninguna de esa rareza, se permiten. */
  function makeOffers(st,pid,n,loser,exclude){
    const offers=[]; let guard=0;
    const avoid=new Set(st.prevOffers?.[pid]||[]);
    Object.entries(st.cardOffers||{}).forEach(([p,list])=>{ if(p!==pid) (list||[]).forEach(o=>avoid.add(o.card)); });
    while(offers.length<n && guard++<200){
      const rar=drawRarity(loser);
      const base=Object.keys(CARDS).filter(k=>CARDS[k].rarity===rar && !offers.some(o=>o.card===k) && !(exclude||[]).includes(k) && cardPossible(st,pid,k));
      const fresh=base.filter(k=>!avoid.has(k));
      if(!fresh.length && guard<120) continue;          /* prueba otra rareza antes de repetir */
      const pool=fresh.length?fresh:base;
      if(!pool.length) continue;
      const card=pick(pool); const o={card};
      if(card==="fichaje"){ o.options=drawN(st,3); if(!o.options.length) continue; }
      if(card==="legendaria"){ o.options=shuffle(availableLegends(st)).slice(0,3); if(!o.options.length) continue; }
      offers.push(o);
    }
    return offers;
  }
  function dealCards(st){
    const res=st.results["r"+st.round]||{}; const losers=new Set(), played=new Set();
    currentMatches(st).forEach((m,i)=>{ played.add(m.a); played.add(m.b); const w=res[i]; if(w) losers.add(w===m.a?m.b:m.a); });
    st.prevOffers={}; Object.entries(st.cardOffers||{}).forEach(([p,list])=>st.prevOffers[p]=(list||[]).map(o=>o.card));
    st.cardOffers={}; st.cardChoices={};
    for(const p of shuffle(st.pairs.slice())){
      const pend=st.pending[p.id]=st.pending[p.id]||{};
      let n=3;
      if(pend.seguro && played.has(p.id)){ if(losers.has(p.id)){ n=4; addLog(st,"carta",`El Seguro de ${p.name} se activa: recibe 4 cartas.`); } delete pend.seguro; }
      const picks = pend.doble ? 2 : 1; delete pend.doble;
      st.cardOffers[p.id]=makeOffers(st,p.id,n,losers.has(p.id));
      st.cardChoices[p.id]={picks, list:[], done:false};
    }
    addLog(st,"carta",`Se reparten las cartas de la ronda ${st.round}.`);
  }

  /* ---------- validación de lo que elige quien juega la carta ---------- */
  const moveName = id => DEX?.moves?.[id]?.en || id;
  const duo = x => !x ? "" : (x.es && x.es!==x.en ? `${x.es} (${x.en})` : x.en);
  const moveEsEn = id => duo(DEX?.moves?.[id]) || id;
  const moveEsEnName = en => moveEsEn(toID(en));
  const itemEsEn = en => en ? (duo(DEX?.items?.[toID(en)]) || en) : "nada";
  const abilEsEn = en => duo(DEX?.abilities?.[toID(en)]) || en;
  const natEsEn = n => { const x=DEX?.natures?.[n]; return x&&x.es&&x.es!==n ? `${x.es} (${n})` : n; };
  function speciesData(species){ return DEX?.species?.[toID(species)] || null; }
  function natureLowering(stat){ return NATURES.filter(n=>NATURE_STATS[n][1]===stat); }
  /* Estadística "principal" de un set: la que tiene más EVs, sin contar PS */
  function mainStats(s){
    const ks=["atk","def","spa","spd","spe"]; const mx=Math.max(...ks.map(k=>Number(s.evs?.[k]||0)));
    return ks.filter(k=>Number(s.evs?.[k]||0)===mx);
  }
  function validEvs(e){
    if(!e||typeof e!=="object") return false; let sum=0;
    for(const [k] of STATS){ const v=Number(e[k]||0); if(!Number.isInteger(v)||v<0||v>252) return false; sum+=v; }
    return sum<=508;
  }
  function rivalMoveIds(st,pid){
    const r=lastRival(st,pid); if(!r) return [];
    return [...new Set((st.teams[r]||[]).flatMap(s=>s.moves||[]).map(toID).filter(id=>id!=="splash"||true))];
  }
  /* Comprueba la elección y devuelve los parámetros limpios */
  function checkChoice(st,pid,offer,raw){
    const c=CARDS[offer.card], P={}, team=st.teams[pid]||[];
    const own = id => { const s=team.find(x=>x.bankId===id); if(!s) fail("Elige uno de tus Pokémon."); return s; };
    for(const k of c.params){ if(raw?.[k]===undefined||raw[k]===null||raw[k]==="") fail("Faltan datos de la carta."); }
    const s = c.params.includes("own") ? own(raw.own) : null; if(s) P.own=s.bankId;
    if(c.params.includes("own2")){ const s2=own(raw.own2); if(s2.bankId===P.own) fail("Elige dos Pokémon distintos."); P.own2=s2.bankId; }
    if(c.params.includes("moveSlot")){ const i=Number(raw.moveSlot); if(!(Number.isInteger(i)&&i>=0&&i<Math.max(1,(s.moves||[]).length))) fail("Elige el movimiento que olvida."); P.moveSlot=i; }
    if(c.params.includes("move")){
      const id=toID(raw.move); if(!DEX?.moves?.[id]) fail("Ese movimiento no existe.");
      if((s.moves||[]).map(toID).includes(id)) fail("Ese Pokémon ya conoce ese movimiento.");
      if(c.moveFrom==="learn"){ const sp=speciesData(s.species); if(!sp) fail(`No tengo datos de ${s.species}.`); if(!sp.moves.includes(id)) fail(`${s.species} no puede aprender ese movimiento.`); }
      if(c.moveFrom==="rival"&&!rivalMoveIds(st,pid).includes(id)) fail("Ese movimiento no estaba en el equipo de tu último rival.");
      P.move=id;
    }
    if(c.params.includes("item")){ const id=toID(raw.item); if(!DEX?.items?.[id]) fail("Elige un objeto de la lista."); if(toID(s.item)===id) fail("Ya lleva ese objeto."); P.item=id; }
    if(c.params.includes("tera")){ if(!TYPES[raw.tera]) fail("Teratipo no válido."); P.tera=raw.tera; }
    if(c.params.includes("evs")){ const e={}; STATS.forEach(([k])=>e[k]=Number(raw.evs?.[k]||0)); if(!validEvs(e)) fail("Reparto de EVs no válido: máximo 252 por estadística y 508 en total."); P.evs=e; }
    if(c.params.includes("ability")){
      const sp=speciesData(s.species); if(!sp) fail(`No tengo datos de ${s.species}.`);
      const opts=sp.abilities.filter(a=>toID(a)!==toID(s.ability)); const a=opts.find(x=>toID(x)===toID(raw.ability));
      if(!a) fail("Esa habilidad no es posible para ese Pokémon."); P.ability=a;
    }
    if(c.params.includes("bank")){ if(!(offer.options||[]).includes(raw.bank)) fail("Elige uno de los Pokémon ofrecidos."); P.bank=raw.bank; }
    if(c.params.includes("legend")){ if(!(offer.options||[]).includes(raw.legend)) fail("Elige uno de los legendarios ofrecidos."); P.legend=raw.legend; }
    if(c.params.includes("out")){ P.out=own(raw.out).bankId; }
    let tgt=null;
    if(c.params.includes("tpair")){ if(raw.tpair===pid||!st.pairs.some(p=>p.id===raw.tpair)) fail("Elige otra pareja."); P.tpair=raw.tpair; }
    if(c.params.includes("tslot")){ tgt=(st.teams[P.tpair]||[]).find(x=>x.bankId===raw.tslot); if(!tgt) fail("Elige un Pokémon de esa pareja."); P.tslot=tgt.bankId; }
    if(c.params.includes("tslot2")){ const t2=(st.teams[P.tpair]||[]).find(x=>x.bankId===raw.tslot2); if(!t2||t2.bankId===P.tslot) fail("Elige dos Pokémon distintos de esa pareja."); P.tslot2=t2.bankId; }
    if(c.params.includes("tmove")){ const i=Number(raw.tmove); if(!(Number.isInteger(i)&&i>=0&&i<(tgt.moves||[]).length)) fail("Elige un movimiento del Pokémon rival."); P.tmove=i; }
    if(c.params.includes("choiceItem")){ if(!CHOICE_ITEMS.includes(raw.choiceItem)) fail("Elige Cinta, Gafas o Pañuelo Elección."); if(CHOICE_ITEMS.includes(tgt.item)) fail("Ese Pokémon ya lleva un objeto Elección."); P.choiceItem=raw.choiceItem; }
    if(c.params.includes("nature")){
      if(!NATURES.includes(raw.nature)) fail("Naturaleza no válida.");
      if(offer.card==="mentaamarga"){ const ok=mainStats(tgt).flatMap(natureLowering); if(!ok.includes(raw.nature)) fail("Esa naturaleza no baja su estadística principal."); }
      P.nature=raw.nature;
    }
    return P;
  }

  /* ---------- aplicar cartas ----------
     ctx: { shield:Set de parejas con Protección activa, reflect:{pid:true}, entry: entrada de la revelación } */
  function applyCard(st, pid, card, P, ctx){
    const c=CARDS[card], me=pairName(st,pid), tag=`R${ctx.round}`;
    const say=(text,kind)=>{ ctx.entry.outcome.push(text); addLog(st,kind||(NEGATIVE.has(c.kind)?"sabotaje":"carta"),text); };
    const fizz=why=>say(`${c.name} no tiene efecto: ${why}.`,"carta");
    const own = P.own ? findMon(st,pid,P.own) : null;
    if(c.kind==="mejora"&&c.params.includes("own")&&!own) return fizz("ese Pokémon ya no está en el equipo");
    switch(card){
      case "tutor": case "esquema": case "prohibido":{
        const i=Math.min(P.moveSlot,(own.s.moves||[]).length-1); const old=own.s.moves[i]||"—", nm=moveName(P.move);
        own.s.moves[i]=nm; own.s.mods.push(`${tag}: ${nm}`); return say(`${me}: ${own.s.species} aprende ${moveEsEn(P.move)} y olvida ${moveEsEnName(old)}.`); }
      case "mercader":{ const it=DEX?.items?.[P.item]?.en||P.item, old=own.s.item||"nada"; own.s.item=it; own.s.mods.push(`${tag}: ${it}`); return say(`${me}: ${own.s.species} cambia ${itemEsEn(old==="nada"?"":old)} por ${itemEsEn(it)}.`); }
      case "menta":{ own.s.nature=P.nature; own.s.mods.push(`${tag}: ${P.nature}`); return say(`${me}: ${own.s.species} pasa a naturaleza ${natEsEn(P.nature)}.`); }
      case "teracristal":{ own.s.teraType=P.tera; own.s.mods.push(`${tag}: Tera ${P.tera}`); return say(`${me}: ${own.s.species} pasa a teratipo ${TYPES[P.tera][0]}.`); }
      case "entrenamiento":{ own.s.evs={...P.evs}; own.s.mods.push(`${tag}: EVs nuevos`); return say(`${me} reparte de nuevo los EVs de ${own.s.species}.`); }
      case "preparador":{ own.s.nature=P.nature; own.s.evs={...P.evs}; own.s.mods.push(`${tag}: ${P.nature} y EVs`); return say(`${me}: ${own.s.species} pasa a ${natEsEn(P.nature)} con EVs nuevos.`); }
      case "trueque":{ const b=findMon(st,pid,P.own2); if(!b) return fizz("ese Pokémon ya no está en el equipo");
        const x=own.s.item; own.s.item=b.s.item; b.s.item=x; own.s.mods.push(`${tag}: trueque`); b.s.mods.push(`${tag}: trueque`);
        return say(`${me}: ${own.s.species} y ${b.s.species} se intercambian los objetos.`); }
      case "capsula":{ const old=own.s.ability; own.s.ability=P.ability; own.s.mods.push(`${tag}: ${P.ability}`); return say(`${me}: ${own.s.species} cambia ${abilEsEn(old)} por ${abilEsEn(P.ability)}.`); }
      case "fichaje":{ const n=fromBank(st,P.bank); if(!n) return fizz("ese Pokémon ya no está en el banco");
        n.mods.push(`${tag}: fichado`); const old=own.s.species; own.team[own.i]=n; return say(`${me} ficha a ${n.species} y devuelve a ${old} al banco.`); }
      case "amuleto":{ own.s.amuleto=true; own.s.mods.push(`${tag}: Amuleto`); return say(`${me} protege a ${own.s.species} con un Amuleto durante toda la jornada.`); }
      case "legendaria":{
        const out=findMon(st,pid,P.out); const L=bankById(st,P.legend); if(!L) return fizz("ese legendario ya no está");
        const r=nextPlayRound(st,pid,ctx.round); if(!r) return fizz("no os quedan combates en esta jornada");
        st.temp.push({pid,round:r,type:"legend",legend:P.legend,out:out?out.s.bankId:null});
        return say(`${me} invoca a ${L.species} para su próximo combate (ronda ${r}).${out?` ${out.s.species} se queda fuera.`:""}`,"carta"); }
      case "reroll": return;                                    /* se aplica al momento, al elegirla */
      case "proteccion":{ ctx.shield.add(pid); return say(`${me} se protege con un escudo esta ronda.`,"carta"); }
      case "reflejo":{ ctx.reflect[pid]=true; return say(`${me} prepara un Reflejo: el primer sabotaje que le lancen rebotará.`,"carta"); }
      case "seguro":{ (st.pending[pid]=st.pending[pid]||{}).seguro=true; return say(`${me} contrata un Seguro: si pierde su próximo combate, recibirá 4 cartas.`,"carta"); }
      case "dobleaccion":{ (st.pending[pid]=st.pending[pid]||{}).doble=true; return say(`${me} tendrá Doble acción en la próxima ronda de cartas.`,"carta"); }
      case "ruleta":{
        const team=st.teams[pid]||[]; const free=availableIds(st); if(!team.length||!free.length) return fizz("no hay Pokémon disponibles");
        const i=rnd(team.length), old=team[i], n=fromBank(st,pick(free)); n.mods.push(`${tag}: Ruleta`); team[i]=n;
        return say(`Ruleta: ${me} pierde a ${old.species} y le toca ${n.species}.`,"carta"); }
      case "mercadillo": return caosChain(st,pid,"item",ctx,say);
      case "rotacion": return caosChain(st,pid,"mon",ctx,say);
      case "forzoso":{
        if(ctx.shield.has(P.tpair)) return say(`${me} lanza Fichaje forzoso contra ${pairName(st,P.tpair)}, pero su Protección lo bloquea.`);
        const A=st.teams[pid]||[], B=st.teams[P.tpair]||[]; if(!A.length||!B.length) return fizz("no hay Pokémon que intercambiar");
        const i=rnd(A.length), j=rnd(B.length), a=A[i], b=B[j]; A[i]=b; B[j]=a; a.mods.push(`${tag}: cedido`); b.mods.push(`${tag}: fichado a la fuerza`);
        return say(`Fichaje forzoso: ${me} se lleva a ${b.species} de ${pairName(st,P.tpair)} y le da a ${a.species}.`); }
    }
    if(c.kind==="sabotaje") return sabotage(st,pid,card,P,ctx,say);
  }
  /* Gran mercadillo y Rotación: cada pareja pasa algo a la siguiente de la clasificación (la última al primero).
     Las parejas con Protección se libran y la cadena salta a la siguiente. */
  function caosChain(st,pid,what,ctx,say){
    const order=cardOrder(st).filter(p=>!ctx.shield.has(p));
    const skipped=st.pairs.filter(p=>ctx.shield.has(p.id)).map(p=>p.name);
    if(order.length<2) return say(`${CARDS[what==="item"?"mercadillo":"rotacion"].name} no tiene efecto: no hay suficientes parejas sin Protección.`,"carta");
    const moves=[];
    for(let i=0;i<order.length;i++){
      const from=order[i], to=order[(i+1)%order.length], team=st.teams[from]||[];
      if(what==="item"){ const holders=team.filter(s=>s.item); if(!holders.length) continue; const s=pick(holders); moves.push({from,to,item:s.item,src:s}); }
      else { if(!team.length) continue; const k=rnd(team.length); moves.push({from,to,mon:team[k],k}); }
    }
    if(what==="item"){
      moves.forEach(m=>{ m.src.item=""; });
      moves.forEach(m=>{ const team=st.teams[m.to]||[]; if(!team.length) return; const r=pick(team); r.item=m.item; r.mods.push(`R${ctx.round}: ${m.item} (mercadillo)`); m.dst=r; });
      say(`Gran mercadillo de ${pairName(st,pid)}: ${moves.map(m=>`${pairName(st,m.from)} pasa ${itemEsEn(m.item)} a ${m.dst?m.dst.species:"—"} de ${pairName(st,m.to)}`).join("; ")}.${skipped.length?` Se libra${skipped.length>1?"n":""} por Protección: ${skipped.join(", ")}.`:""}`,"carta");
    } else {
      const outgoing=moves.map(m=>({...m})); outgoing.forEach(m=>{ st.teams[m.from].splice(st.teams[m.from].indexOf(m.mon),1); });
      outgoing.forEach(m=>{ m.mon.mods.push(`R${ctx.round}: rotación`); st.teams[m.to].push(m.mon); });
      say(`Rotación de ${pairName(st,pid)}: ${outgoing.map(m=>`${m.mon.species} pasa de ${pairName(st,m.from)} a ${pairName(st,m.to)}`).join("; ")}.${skipped.length?` Se libra${skipped.length>1?"n":""} por Protección: ${skipped.join(", ")}.`:""}`,"carta");
    }
  }
  /* Sabotajes. El orden de las defensas: Amuleto del Pokémon atacado → Protección de la pareja → Reflejo. */
  function sabotage(st,pid,card,P,ctx,say){
    const c=CARDS[card], me=pairName(st,pid), T=P.tpair, tn=pairName(st,T);
    const tgt=findMon(st,T,P.tslot);
    if(!tgt) return say(`${me} lanza ${c.name} contra ${tn}, pero ese Pokémon ya no está en su equipo.`,"carta");
    if(tgt.s.amuleto) return say(`${me} lanza ${c.name} contra ${tgt.s.species} de ${tn}, pero su Amuleto lo protege.`);
    if(ctx.shield.has(T)) return say(`${me} lanza ${c.name} contra ${tn}, pero su Protección la bloquea.`);
    if(ctx.reflect[T]){
      delete ctx.reflect[T];
      ctx.pending={type:"reflect", reflector:T, attacker:pid, card, params:P, member:chooser(st,T)};
      return say(`¡${tn} tenía un Reflejo! ${c.name} rebota contra ${me}. ${tn} elige a qué Pokémon de ${me} le afecta.`);
    }
    return sabotageEffect(st,pid,T,tgt,card,P,ctx,say,false);
  }
  /* Efecto de un sabotaje sobre un Pokémon concreto. reflected: lo ha devuelto un Reflejo. */
  function sabotageEffect(st,from,T,tgt,card,P,ctx,say,reflected){
    const c=CARDS[card], me=pairName(st,from), tn=pairName(st,T), tag=`R${ctx.round}`, s=tgt.s, by=reflected?" (rebotado)":"";
    switch(card){
      case "toxiesfera": s.item="Toxic Orb"; s.mods.push(`${tag}: Toxiesfera (${me})`); return say(`${me} equipa una Toxiesfera a ${s.species} de ${tn}${by}.`);
      case "malosgenes": s.ivs.spe=0; s.mods.push(`${tag}: 0 IVs Vel (${me})`); return say(`${me} deja a ${s.species} de ${tn} con 0 IVs de Velocidad${by}.`);
      case "mentaamarga":{ let n=P.nature; if(reflected||!mainStats(s).flatMap(natureLowering).includes(n)) n=pick(mainStats(s).flatMap(natureLowering));
        s.nature=n; s.mods.push(`${tag}: ${n} (${me})`); return say(`${me} da una Menta amarga a ${s.species} de ${tn}: pasa a ${natEsEn(n)}${by}.`); }
      case "bloqueo": s.item=P.choiceItem; s.mods.push(`${tag}: ${P.choiceItem} (${me})`); return say(`${me} equipa ${itemEsEn(P.choiceItem)} a ${s.species} de ${tn}${by}.`);
      case "desentrenado": STATS.forEach(([k])=>s.evs[k]=0); s.mods.push(`${tag}: sin EVs (${me})`); return say(`${me} quita todos los EVs a ${s.species} de ${tn}${by}.`);
      case "amnesia":{ const i=Math.min(P.tmove,(s.moves||[]).length-1); const old=s.moves[i]||"—"; s.moves[i]="Splash"; s.mods.push(`${tag}: ${old} → Splash (${me})`); return say(`${me}: ${s.species} de ${tn} olvida ${moveEsEnName(old)} y aprende Salpicadura${by}.`); }
      case "ladron":{
        const it=s.item||""; if(!it) return say(`${me} intenta robar a ${s.species} de ${tn}, pero no llevaba objeto${by}.`,"carta");
        const dst = reflected ? findMon(st,from,P.tslot) : findMon(st,from,P.own);   /* rebotado: lo recibe el Pokémon que iba a ser robado */
        s.item=""; s.mods.push(`${tag}: le roban ${it} (${me})`);
        if(dst){ dst.s.item=it; dst.s.mods.push(`${tag}: roba ${it}`); }
        return say(`${me} roba ${it} a ${s.species} de ${tn}${dst?` y se lo da a ${dst.s.species}`:""}${by}.`); }
      case "teramaldito": s.teraType=P.tera; s.mods.push(`${tag}: Tera ${P.tera} (${me})`); return say(`${me} cambia el teratipo de ${s.species} de ${tn} a ${TYPES[P.tera][0]}${by}.`);
      case "bajon":{ const lv=Math.max(50,(Number(s.level)||100)-10); s.level=lv; s.mods.push(`${tag}: nivel ${lv} (${me})`); return say(`${me}: ${s.species} de ${tn} baja a nivel ${lv}${by}.`); }
      case "ausente": s.ability="Truant"; s.mods.push(`${tag}: Ausente (${me})`); return say(`${me}: la habilidad de ${s.species} de ${tn} pasa a ser Ausente${by}.`);
      case "banquillo":{ const r=nextPlayRound(st,T,ctx.round); if(!r) return say(`${me} manda al banquillo a ${s.species} de ${tn}, pero ya no le quedan combates${by}.`,"carta");
        st.temp.push({pid:T,round:r,type:"bench",bankId:s.bankId}); s.mods.push(`${tag}: banquillo R${r} (${me})`); return say(`${me} manda al banquillo a ${s.species} de ${tn} para la ronda ${r}${by}.`); }
      case "lio":{
        let other = reflected ? null : findMon(st,T,P.tslot2);
        if(reflected||!other||other.s.bankId===s.bankId){ const pool=(st.teams[T]||[]).filter(x=>x.bankId!==s.bankId&&!x.amuleto); if(!pool.length) return say(`${me} intenta liar los movimientos de ${tn}, pero no hay un segundo Pokémon${by}.`,"carta"); const o=pick(pool); other={s:o}; }
        if(other.s.amuleto) return say(`${me} intenta liar los movimientos de ${tn}, pero ${other.s.species} tiene Amuleto.`,"carta");
        const r=nextPlayRound(st,T,ctx.round); if(!r) return say(`${me} intenta liar los movimientos de ${tn}, pero ya no le quedan combates${by}.`,"carta");
        st.temp.push({pid:T,round:r,type:"lio",a:s.bankId,b:other.s.bankId});
        return say(`${me}: ${s.species} y ${other.s.species} de ${tn} se intercambian los movimientos en la ronda ${r}${by}.`); }
    }
  }

  /* ---------- revelación carta a carta ---------- */
  /* Prepara la cola: primero las defensas, luego el resto; de la última pareja de la clasificación a la primera */
  function startReveal(st){
    const order=cardOrder(st).reverse();
    const items=[];
    for(const pid of order){ const ch=st.cardChoices[pid]; (ch?.list||[]).forEach(x=>items.push({pid, card:x.card, params:x.params, member:x.member})); }
    const queue=[...items.filter(i=>DEFENSE.has(i.card)), ...items.filter(i=>!DEFENSE.has(i.card))];
    const none=st.pairs.filter(p=>!(st.cardChoices[p.id]?.list||[]).length).map(p=>p.id);
    st.reveal={round:st.round, queue, step:0, entries:[], pending:null, done:false, shield:[], reflect:{}, none};
    st.cardOffers={}; st.cardChoices={}; st.ready={};
    st.phase="reveal";
    addLog(st,"carta",`Empieza la revelación de las cartas de la ronda ${st.round}.`);
    if(!queue.length) finishReveal(st);
  }
  function finishReveal(st){
    const rv=st.reveal; rv.done=true;
    rv.none.forEach(pid=>rv.entries.push({pid,card:null,desc:"",outcome:["No eligió carta."]}));
    addLog(st,"carta","Todas las cartas están reveladas.");
  }
  function ctxOf(st){
    const rv=st.reveal;
    return {round:rv.round, shield:new Set(rv.shield), reflect:rv.reflect, pending:null, entry:null};
  }
  function saveCtx(st,ctx){ st.reveal.shield=[...ctx.shield]; st.reveal.reflect=ctx.reflect; st.reveal.pending=ctx.pending; }
  /* La organización pulsa "Siguiente carta" */
  function revealNext(st){
    const rv=st.reveal; if(!rv||st.phase!=="reveal") fail("No hay revelación en curso.");
    if(rv.pending) fail(`Esperando a que ${pairName(st,rv.pending.reflector)} elija el objetivo de su Reflejo.`);
    if(rv.done) fail("Ya se han revelado todas las cartas.");
    const it=rv.queue[rv.step++]; const ctx=ctxOf(st);
    const entry={pid:it.pid, card:it.card, member:it.member, desc:describeChoice(st,it.pid,it.card,it.params), outcome:[]};
    rv.entries.push(entry); ctx.entry=entry;
    applyCard(st,it.pid,it.card,it.params,ctx);
    saveCtx(st,ctx);
    if(!rv.pending && rv.step>=rv.queue.length) finishReveal(st);
  }
  /* La pareja con Reflejo elige a qué Pokémon del atacante va el sabotaje rebotado */
  function reflectTarget(st,pid,member,bankId){
    const rv=st.reveal, pend=rv?.pending;
    if(!pend||pend.reflector!==pid) fail("No tenéis ningún Reflejo pendiente.");
    if(member!==undefined&&member!==null&&member!==pend.member) fail(`Le toca elegir a ${memberName(st,pid,pend.member)}.`);
    const tgt=findMon(st,pend.attacker,bankId); if(!tgt) fail("Elige un Pokémon de la pareja que os atacó.");
    if(tgt.s.amuleto) fail("Ese Pokémon tiene Amuleto: elige otro.");
    const ctx=ctxOf(st); const entry=rv.entries[rv.entries.length-1]; ctx.entry=entry;
    const say=(text,kind)=>{ entry.outcome.push(text); addLog(st,kind||"sabotaje",text); };
    sabotageEffect(st,pend.reflector,pend.attacker,tgt,pend.card,pend.params,ctx,say,true);
    ctx.pending=null; saveCtx(st,ctx);
    if(rv.step>=rv.queue.length) finishReveal(st);
  }
  /* Si un Reflejo se queda sin respuesta, la organización lo resuelve al azar */
  function reflectRandom(st){
    const pend=st.reveal?.pending; if(!pend) fail("No hay ningún Reflejo pendiente.");
    const pool=(st.teams[pend.attacker]||[]).filter(s=>!s.amuleto);
    if(!pool.length){ const e=st.reveal.entries[st.reveal.entries.length-1]; e.outcome.push("El Reflejo no encuentra ningún Pokémon sin Amuleto."); st.reveal.pending=null; if(st.reveal.step>=st.reveal.queue.length) finishReveal(st); return; }
    reflectTarget(st,pend.reflector,null,pick(pool).bankId);
  }

  /* Texto corto de lo que una pareja ha elegido */
  function describeChoice(st,pid,card,P){
    const c=CARDS[card]; if(!c||!P) return ""; const bits=[];
    const sp=(p,id)=>(st.teams[p]||[]).find(s=>s.bankId===id)?.species;
    if(P.tpair) bits.push(`contra ${pairName(st,P.tpair)}${P.tslot?` (${sp(P.tpair,P.tslot)||"?"}${P.tslot2?` y ${sp(P.tpair,P.tslot2)||"?"}`:""})`:""}`);
    if(P.own) bits.push(`sobre ${sp(pid,P.own)||"?"}${P.own2?` y ${sp(pid,P.own2)||"?"}`:""}`);
    if(P.bank) bits.push(`ficha a ${bankById(st,P.bank)?.species||"?"}`);
    if(P.legend) bits.push(`invoca a ${bankById(st,P.legend)?.species||"?"}`);
    if(P.move) bits.push(`→ ${moveEsEn(P.move)}`);
    if(P.item) bits.push(`→ ${duo(DEX?.items?.[P.item])||P.item}`);
    if(P.choiceItem) bits.push(`→ ${itemEsEn(P.choiceItem)}`);
    if(P.nature) bits.push(`→ ${natEsEn(P.nature)}`);
    if(P.tera) bits.push(`→ Tera ${TYPES[P.tera]?.[0]||P.tera}`);
    if(P.ability) bits.push(`→ ${abilEsEn(P.ability)}`);
    return bits.join(" ");
  }

  /* ---------- draft por rondas ---------- */
  function dealDraftRound(st){
    for(const p of shuffle(st.pairs.slice())){ st.draft[p.id]={offer:drawN(st,2)};
      if(!st.draft[p.id].offer.length) addLog(st,"info",`El banco se ha quedado sin Pokémon para ${pairName(st,p.id)}.`); }
  }
  function advanceDraft(st){
    const r=st.draftRound||1;
    if(!st.pairs.every(p=>(st.teams[p.id]||[]).length>=r)) return;
    if(r>=6){ st.phase="ready"; st.draft={}; addLog(st,"draft","Draft terminado. Todos los equipos están completos."); return; }
    st.draftRound=r+1; dealDraftRound(st);
    addLog(st,"draft",`Todas las parejas han elegido. Empieza la elección ${st.draftRound} de 6.`);
  }

  /* ---------- acciones de participantes ---------- */
  /* member: 0 o 1 (miembro de la pareja que hace la acción); null = organización o modo prueba */
  function checkTurn(st,pid,member){
    if(member===null||member===undefined) return;
    const m=chooser(st,pid); if(m!==member) fail(`Ahora le toca elegir a ${memberName(st,pid,m)}.`);
  }
  function playerAction(st, pid, action, d, member){
    d=d||{};
    if(action==="draftPick"){
      checkTurn(st,pid,member);
      const dr=st.draft[pid]; const team=st.teams[pid]=st.teams[pid]||[];
      if(st.phase!=="draft"||!dr||!dr.offer.includes(d.bankId)||team.length>=(st.draftRound||6)) fail("Esta elección ya no es válida.");
      const s=fromBank(st,d.bankId); if(!s) fail("Ese Pokémon ya no está en el banco.");
      const other=dr.offer.find(x=>x!==d.bankId); team.push(s);
      addLog(st,"draft",`${pairName(st,pid)} elige a ${s.species}${other?` y descarta a ${bankById(st,other)?.species||other}`:""} (${team.length}/6).`, pid);
      dr.offer=[];
      advanceDraft(st);
      return;
    }
    if(action==="chooseCard"){
      if(st.phase!=="cards") fail("Ahora no se eligen cartas.");
      checkTurn(st,pid,member);
      const ch=st.cardChoices[pid]; if(!ch||ch.done) fail("Ya habéis elegido.");
      const idx=Number(d.idx); const o=(st.cardOffers[pid]||[])[idx]; if(!o) fail("Carta no válida.");
      if(ch.list.some(x=>x.idx===idx)) fail("Ya habéis elegido esa carta.");
      const who = member ?? chooser(st,pid);
      if(o.card==="reroll"){
        if(ch.list.length) fail("El Reroll solo se puede elegir como primera carta.");
        const n=(st.cardOffers[pid]||[]).length, old=(st.cardOffers[pid]||[]).map(x=>x.card);
        st.cardOffers[pid]=[]; st.cardOffers[pid]=makeOffers(st,pid,n,false,["reroll",...old]);
        addLog(st,"carta",`${pairName(st,pid)} usa un Reroll y recibe cartas nuevas.`, pid);
        return;
      }
      const P=checkChoice(st,pid,o,d.params);
      ch.list.push({idx, card:o.card, params:P, member:who});
      if(ch.list.length>=ch.picks){ ch.done=true; addLog(st,"carta",`${pairName(st,pid)} ya ha elegido ${ch.picks>1?"sus cartas":"carta"}.`); }
      if(st.pairs.every(x=>st.cardChoices[x.id]?.done)) startReveal(st);
      return;
    }
    if(action==="reflectTarget"){ if(st.phase!=="reveal") fail("No hay revelación en curso."); return reflectTarget(st,pid,member,d.bankId); }
    if(action==="ready"){
      if(st.phase!=="reveal"||!st.reveal?.done) fail("Todavía se están revelando las cartas.");
      st.ready=st.ready||{}; if(st.ready[pid]) return;
      st.ready[pid]=true; addLog(st,"info",`${pairName(st,pid)} está lista.`);
      return;
    }
    fail("Acción desconocida.");
  }

  /* ---------- acciones de la organización ---------- */
  function allCodes(st){ return Object.values(st.members||{}).flatMap(ms=>ms.map(m=>m.code)); }
  function adminAction(st, action, d){
    d=d||{};
    switch(action){
      case "savePairs":{
        const members={};
        st.pairs.forEach(p=>{
          const n=String(d.names?.[p.id]||"").trim().slice(0,40); if(n) p.name=n;
          members[p.id]=[0,1].map(i=>({ name:String(d.members?.[p.id]?.[i]?.name||"").trim().slice(0,30),
            code:String(d.members?.[p.id]?.[i]?.code||"").trim().toUpperCase().slice(0,20)||st.members?.[p.id]?.[i]?.code||code4() }));
        });
        const codes=Object.values(members).flatMap(ms=>ms.map(m=>m.code));
        if(new Set(codes).size!==codes.length) fail("Cada persona necesita un código distinto.");
        st.members=members;
        Object.values(st.sessions).forEach(s=>{ if(s.role==="player") s.name=members[s.pairId]?.[s.member]?.name||s.name; });
        return;
      }
      case "setPairsN":{
        if(st.phase!=="setup") fail("Solo se puede cambiar antes del draft.");
        const n=Number(d.n); if(!(Number.isInteger(n)&&n>=2&&n<=10)) fail("Número de parejas no válido (entre 2 y 10).");
        const old=st.pairs; st.pairs=Array.from({length:n},(_,i)=>old[i]||{id:`p${i+1}`,name:`Pareja ${i+1}`});
        st.pairs.forEach(p=>{ if(!st.members[p.id]) st.members[p.id]=newMembers(); });
        Object.keys(st.members).forEach(k=>{ if(!st.pairs.some(p=>p.id===k)) delete st.members[k]; });
        Object.keys(st.sessions).forEach(t=>{ const s=st.sessions[t]; if(s.role==="player"&&!st.pairs.some(p=>p.id===s.pairId)) delete st.sessions[t]; });
        return;
      }
      case "kick":{ const s=st.sessions[d.sid]; if(s&&s.role==="player") delete st.sessions[d.sid]; return; }
      case "passTurn":{
        const pid=d.pid; if(!st.pairs.some(p=>p.id===pid)) fail("Pareja no válida.");
        const key=turnKey(st); if(!key) fail("Ahora no hay turnos.");
        let m=chooser(st,pid); if(st.phase==="reveal"){ const pend=st.reveal?.pending; if(!pend||pend.reflector!==pid) fail("Esa pareja no tiene nada pendiente."); pend.member=1-pend.member; m=pend.member; }
        else { st.turnOverride[pid]={key, member:1-m}; m=1-m; }
        addLog(st,"info",`La organización pasa el turno de ${pairName(st,pid)} a ${memberName(st,pid,m)}.`); return;
      }
      case "startDraft":{
        if(st.phase!=="setup") fail("El draft ya ha empezado.");
        if(availableIds(st).length<st.pairs.length*2) fail("No hay suficientes Pokémon (no legendarios) en el banco.");
        st.schedule=roundRobin(st.pairs.map(p=>p.id)); st.teams={}; st.draft={}; st.phase="draft"; st.round=0; st.temp=[]; st.pending={}; st.turnOverride={};
        for(const p of st.pairs) st.teams[p.id]=[];
        st.draftRound=1; dealDraftRound(st);
        addLog(st,"draft","¡Empieza el draft! Cada pareja tiene sus dos primeras opciones."); return;
      }
      case "reroll":{
        const pid=d.pid; if(st.phase!=="draft"||!st.draft[pid]||(st.teams[pid]||[]).length>=st.draftRound) fail("Esa pareja ya ha elegido en esta ronda del draft.");
        st.draft[pid].offer=[]; st.draft[pid].offer=drawN(st,2);
        addLog(st,"info",`La organización vuelve a sortear las opciones de ${pairName(st,pid)}.`); return;
      }
      case "startRound":{
        if(!["ready","reveal"].includes(st.phase)||st.round>=totalRounds(st)) fail("No se puede empezar ronda ahora.");
        if(st.phase==="reveal" && !st.reveal?.done) fail("Todavía quedan cartas por revelar.");
        if(st.phase==="reveal" && !d.force && !st.pairs.every(p=>st.ready?.[p.id])) fail("Aún hay parejas que no están listas.");
        st.ready={}; st.round++; st.phase="battle";
        const bye=st.schedule[st.round-1]?.bye;
        addLog(st,"info",`Empieza la ronda ${st.round}: ${currentMatches(st).map(m=>`${pairName(st,m.a)} vs ${pairName(st,m.b)}`).join(", ")}${bye?`. Descansa ${pairName(st,bye)}`:""}.`); return;
      }
      case "result":{
        if(st.phase!=="battle") fail("No hay combates en curso.");
        const mi=String(d.mi), pid=d.pid, m=currentMatches(st)[mi]; if(!m||(m.a!==pid&&m.b!==pid)) fail("Combate no válido.");
        const k="r"+st.round; st.results[k]=st.results[k]||{};
        if(st.results[k][mi]===pid) delete st.results[k][mi];
        else { st.results[k][mi]=pid; addLog(st,"info",`${pairName(st,pid)} gana a ${pairName(st,m.a===pid?m.b:m.a)}.`); }
        return;
      }
      case "closeRound":{
        if(st.phase!=="battle") fail("No hay ronda que cerrar.");
        const res=st.results["r"+st.round]||{}; if(!currentMatches(st).every((_,i)=>res[i])) fail("Faltan resultados.");
        st.temp=(st.temp||[]).filter(t=>t.round>st.round);        /* se acaban banquillos, líos y legendarios de esta ronda */
        if(st.round>=totalRounds(st)){ st.phase="finished"; addLog(st,"info",`Fin de la liga. Primera clasificada: ${standings(st)[0].name}.`); }
        else { dealCards(st); st.phase="cards"; }
        return;
      }
      case "resolveNow":{
        if(st.phase!=="cards") fail("No hay cartas pendientes.");
        st.pairs.forEach(p=>{ const ch=st.cardChoices[p.id]; if(ch) ch.done=true; });
        startReveal(st); return;
      }
      case "revealNext": return revealNext(st);
      case "reflectRandom": return reflectRandom(st);
      case "editSet":{
        const parsed=parsePaste(d.paste||"")[0]; if(!parsed) fail("No se ha podido leer el set.");
        const f=findMon(st,d.pid,d.bankId); if(!f) fail("Ese Pokémon ya no está en el equipo.");
        const n=normalizeSet(parsed); delete n.id; delete n.legendario;
        f.team[f.i]={...n, types:f.s.types, dex:f.s.dex, bankId:d.bankId, amuleto:f.s.amuleto, mods:[...(f.s.mods||[]),"Editado por la organización"]};
        if(!f.team[f.i].amuleto) delete f.team[f.i].amuleto;
        addLog(st,"info",`La organización edita a ${n.species} de ${pairName(st,d.pid)}.`); return;
      }
      case "bankAdd":
      case "bankReplace":{
        const list=parseBankText(d.text); if(!list.length) fail("No se ha encontrado ningún Pokémon en el texto.");
        if(action==="bankReplace" && st.phase!=="setup") fail("Solo se puede sustituir el banco antes del draft.");
        if(d.legend) list.forEach(s=>s.legendario=true);
        const base = action==="bankAdd" ? (st.bank||[]) : [];
        st.bank = base.concat(assignIds(list, base.map(s=>s.id)));
        addLog(st,"info",`Banco actualizado: ${list.length} Pokémon ${action==="bankAdd"?"añadidos":"cargados"} (${st.bank.length} en total).`);
        return;
      }
      case "bankLegend":{
        const b=bankById(st,d.id); if(!b) fail("Ese Pokémon ya no está en el banco.");
        if(usedIds(st).has(b.id)) fail("No se puede cambiar: ese Pokémon está ahora en un equipo o en una oferta.");
        if(d.value) b.legendario=true; else delete b.legendario; return;
      }
      case "bankEdit":{
        const b=bankById(st,d.id); if(!b) fail("Ese Pokémon ya no está en el banco.");
        const parsed=parsePaste(d.paste||"")[0]; if(!parsed) fail("No se ha podido leer el set. Usa el formato de Showdown.");
        const n=normalizeSet(parsed); delete n.id;
        if(n.species.toLowerCase()===b.species.toLowerCase()){ n.types=b.types; n.dex=b.dex; }
        if(b.legendario) n.legendario=true;
        Object.keys(b).forEach(k=>{ if(k!=="id") delete b[k]; }); Object.assign(b,n);
        addLog(st,"info",`Banco: se modifica ${b.species}.`); return;
      }
      case "bankDelete":{
        const i=(st.bank||[]).findIndex(s=>s.id===d.id); if(i<0) fail("Ese Pokémon ya no está en el banco.");
        if(usedIds(st).has(d.id)) fail("No se puede eliminar: está en un equipo o se le está ofreciendo a alguna pareja.");
        const [gone]=st.bank.splice(i,1); addLog(st,"info",`Banco: se elimina ${gone.species}.`); return;
      }
      case "reset":{
        const fresh=initState(st.pairs, st.bank); fresh.members=st.members; fresh.sessions=st.sessions; fresh.v=st.v; if(st.streamKey) fresh.streamKey=st.streamKey;
        Object.keys(st).forEach(k=>delete st[k]); Object.assign(st,fresh);
        addLog(st,"info","La organización reinicia el evento."); return;
      }
      /* ---- Modo prueba: la app juega por las parejas que no han hecho su parte ---- */
      case "simDraft":{
        if(st.phase!=="draft") fail("No hay draft en curso.");
        let n=0; const r=st.draftRound;
        for(const p of st.pairs){ if(st.phase!=="draft"||st.draftRound!==r) break; const o=st.draft[p.id]?.offer||[];
          if(o.length && (st.teams[p.id]||[]).length<r){ playerAction(st,p.id,"draftPick",{bankId:pick(o)},null); n++; } }
        if(!n) fail("No queda nada que elegir.");
        return;
      }
      case "simResults":{
        if(st.phase!=="battle") fail("No hay combates en curso.");
        const k="r"+st.round; st.results[k]=st.results[k]||{};
        currentMatches(st).forEach((m,i)=>{ if(!st.results[k][i]){ const w=Math.random()<.5?m.a:m.b; st.results[k][i]=w; addLog(st,"info",`${pairName(st,w)} gana a ${pairName(st,w===m.a?m.b:m.a)} (prueba).`); } });
        return;
      }
      case "simReady":{
        if(st.phase!=="reveal"||!st.reveal?.done) fail("Todavía se están revelando las cartas.");
        st.pairs.forEach(p=>{ if(!st.ready?.[p.id]) playerAction(st,p.id,"ready",{},null); }); return;
      }
      case "simCards":{
        if(st.phase!=="cards") fail("No hay cartas pendientes.");
        const pending=st.pairs.filter(p=>!st.cardChoices[p.id]?.done);
        if(!pending.length) fail("Todas las parejas han elegido ya.");
        for(const p of pending){ simChoose(st,p.id); if(st.phase!=="cards") break; }
        return;
      }
      case "simRevealAll":{
        if(st.phase!=="reveal") fail("No hay revelación en curso.");
        let guard=0; while(!st.reveal.done&&guard++<100){ if(st.reveal.pending) reflectRandom(st); else revealNext(st); }
        return;
      }
    }
    fail("Acción desconocida.");
  }
  /* Elección al azar de una carta válida (modo prueba y pruebas automáticas) */
  function randomParams(st,pid,o){
    const c=CARDS[o.card], P={}, team=st.teams[pid]||[];
    const rivals=st.pairs.filter(x=>x.id!==pid&&(st.teams[x.id]||[]).length>1); const rv=rivals.length?pick(rivals).id:null;
    if(c.params.includes("own")){ const s=pick(team); P.own=s.bankId; }
    const s=team.find(x=>x.bankId===P.own);
    for(const k of c.params){
      if(k==="own2"){ const o2=team.filter(x=>x.bankId!==P.own); if(!o2.length) return null; P.own2=pick(o2).bankId; }
      if(k==="moveSlot") P.moveSlot=rnd(Math.max(1,(s.moves||[]).length));
      if(k==="move"){
        let pool=[]; const known=(s.moves||[]).map(toID);
        if(c.moveFrom==="learn") pool=(speciesData(s.species)?.moves||[]);
        if(c.moveFrom==="rival") pool=rivalMoveIds(st,pid);
        if(c.moveFrom==="all") pool=Object.keys(DEX?.moves||{});
        pool=pool.filter(m=>!known.includes(m)&&DEX?.moves?.[m]); if(!pool.length) return null; P.move=pick(pool);
      }
      if(k==="item"){ const pool=Object.keys(DEX?.items||{}).filter(i=>i!==toID(s.item)); P.item=pick(pool); }
      if(k==="tera") P.tera=pick(Object.keys(TYPES));
      if(k==="evs"){ P.evs={hp:4,atk:0,def:0,spa:0,spd:0,spe:0}; const a=pick(["atk","spa","def","spd"]); P.evs[a]=252; P.evs.spe=252; }
      if(k==="ability"){ const sp=speciesData(s.species); const opts=(sp?.abilities||[]).filter(a=>toID(a)!==toID(s.ability)); if(!opts.length) return null; P.ability=pick(opts); }
      if(k==="bank"||k==="legend") P[k]=pick(o.options||[""]);
      if(k==="out") P.out=pick(team).bankId;
      if(k==="tpair"){ if(!rv) return null; P.tpair=rv; }
      if(k==="tslot") P.tslot=pick(st.teams[P.tpair]).bankId;
      if(k==="tslot2"){ const o2=st.teams[P.tpair].filter(x=>x.bankId!==P.tslot); P.tslot2=pick(o2).bankId; }
      if(k==="tmove"){ const t=st.teams[P.tpair].find(x=>x.bankId===P.tslot); P.tmove=rnd(Math.max(1,(t.moves||[]).length)); }
      if(k==="choiceItem") P.choiceItem=pick(CHOICE_ITEMS);
      if(k==="nature"){
        if(o.card==="mentaamarga"){ const t=st.teams[P.tpair].find(x=>x.bankId===P.tslot); P.nature=pick(mainStats(t).flatMap(natureLowering)); }
        else P.nature=pick(NATURES);
      }
    }
    if(o.card==="bloqueo"){ const t=st.teams[P.tpair].find(x=>x.bankId===P.tslot); if(CHOICE_ITEMS.includes(t.item)) return null; }
    return P;
  }
  function simChoose(st,pid,force){
    let guard=0;
    while(st.phase==="cards" && !st.cardChoices[pid]?.done && guard++<30){
      const offs=st.cardOffers[pid]||[]; const ch=st.cardChoices[pid];
      const free=offs.map((o,i)=>i).filter(i=>!ch.list.some(x=>x.idx===i));
      if(!free.length){ ch.done=true; break; }
      const prefer=force?free.filter(i=>offs[i].card===force):[];
      const idx=prefer.length?prefer[0]:pick(free); const o=offs[idx];
      if(o.card==="reroll"){ if(ch.list.length) continue; playerAction(st,pid,"chooseCard",{idx},null); continue; }
      const P=randomParams(st,pid,o); if(!P) continue;
      try{ playerAction(st,pid,"chooseCard",{idx,params:P},null); }catch(e){ if(!(e instanceof GameError)) throw e; }
    }
    if(st.phase==="cards"&&st.cardChoices[pid]&&!st.cardChoices[pid].done){ st.cardChoices[pid].done=true; if(st.pairs.every(x=>st.cardChoices[x.id]?.done)) startReveal(st); }
  }

  /* ---------- lo que ve cada cual ----------
     admin: todo.  stream (con su clave): todo menos códigos, sesiones y la cola de cartas sin revelar.
     pareja: solo ve las opciones del draft y las cartas quien tiene el turno; durante el draft y las
     cartas no ve nada de las demás parejas; el rival de la ronda siguiente no se envía hasta la revelación. */
  function publicView(st, role, pairId, member){
    const v=clone(st); delete v.members; delete v.sessions; delete v.streamKey; delete v.prevOffers;
    v.players={}; Object.entries(st.sessions||{}).forEach(([sid,s])=>{ if(s.role==="player") (v.players[s.pairId]=v.players[s.pairId]||[]).push({sid:role==="admin"?sid:undefined,name:s.name,member:s.member}); });
    v.memberNames={}; st.pairs.forEach(p=>v.memberNames[p.id]=[0,1].map(i=>memberName(st,p.id,i)));
    v.turn={}; st.pairs.forEach(p=>v.turn[p.id]=chooser(st,p.id));
    v.progress={}; st.pairs.forEach(p=>v.progress[p.id]=(st.teams?.[p.id]||[]).length);
    v.legendCount=(st.bank||[]).filter(s=>s.legendario).length;
    if(role==="admin"){ v.members=st.members; v.streamKey=st.streamKey; return v; }
    if(v.reveal){ v.reveal.queueLength=v.reveal.queue.length; delete v.reveal.queue; }
    const visible = ["reveal","ready"].includes(st.phase) ? st.round+1 : st.round;
    v.schedule=(v.schedule||[]).slice(0, Math.max(0,visible));
    v.temp=(v.temp||[]).filter(t=>t.round<=Math.max(0,visible));
    if(role==="stream") return v;
    const mine = id => role==="player" && id===pairId;
    const myTurn = role==="player" && chooser(st,pairId)===member;
    if(st.phase==="draft"){
      Object.keys(v.teams||{}).forEach(pid=>{ if(!mine(pid)) v.teams[pid]=[]; });
      Object.keys(v.draft||{}).forEach(pid=>{ if(!mine(pid)) delete v.draft[pid]; else if(!myTurn) v.draft[pid]={offer:[],hidden:true}; });
      v.log=(v.log||[]).filter(e=>!e.secret||mine(e.secret));
    }
    if(st.phase==="cards"){
      Object.keys(v.cardOffers||{}).forEach(pid=>{ if(!mine(pid)||!myTurn) v.cardOffers[pid]=[]; });
      Object.keys(v.cardChoices||{}).forEach(pid=>{ const c=v.cardChoices[pid]; v.cardChoices[pid]= mine(pid) ? c : {picks:c.picks, list:c.list.map(()=>({hidden:true})), done:c.done}; });
      v.log=(v.log||[]).filter(e=>!e.secret||mine(e.secret));
    }
    v.pending={}; if(role==="player"&&st.pending?.[pairId]) v.pending[pairId]=st.pending[pairId];
    v.log=(v.log||[]).map(e=>{ const x={...e}; delete x.secret; return x; });
    return v;
  }

  const api = {TYPES,NATURES,NATURE_STATS,STATS,PHASES,RARITY_LABEL,KIND_LABEL,CARDS,DEFENSE,NEGATIVE,WEIGHTS,CHOICE_ITEMS,GameError,
    monLabel,clone,slug,toID,code4,setDex,dexKey,resolveDex,enrichSets,spriteUrl,cardIconUrl,toPaste,teamPaste,parsePaste,normalizeSet,parseBankText,assignIds,
    initState,pairName,memberName,bankById,totalRounds,availableIds,availableLegends,drawN,standings,cardOrder,roundRobin,currentMatches,findMon,
    playsIn,nextPlayRound,lastRival,effectiveTeam,pasteTeam,tempOutFor,chooser,dealCards,applyCard,startReveal,revealNext,describeChoice,
    mainStats,natureLowering,validEvs,rivalMoveIds,simChoose,playerAction,adminAction,publicView};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Logic = api;
})(this);
