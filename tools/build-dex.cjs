/* Genera data/dexdata.json para la Slowpoke League:
   - por especie (Gen 9): habilidades y movimientos que puede aprender en Escarlata/Púrpura
   - todos los movimientos y habilidades de la Gen 9, con nombre en inglés (Showdown) y español
   - lista de objetos competitivos, naturalezas y tipos en español
   Uso: node build-dex.cjs <carpeta csv PokéAPI> <salida.json> */
const fs = require("fs");
const path = require("path");
const { Dex } = require("@pkmn/dex");
const { Generations } = require("@pkmn/data");

const [csvDir, out] = process.argv.slice(2);
const toID = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
function csv(name) {
  const [head, ...rows] = fs.readFileSync(path.join(csvDir, name + ".csv"), "utf8").trim().split(/\r?\n/);
  const cols = head.split(",");
  return rows.map(line => {
    const out = []; let cur = "", q = false;
    for (const ch of line) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; }
    out.push(cur);
    return Object.fromEntries(cols.map((c, i) => [c, out[i]]));
  });
}
/* nombre en español por identificador de PokéAPI → id de Showdown */
function spanish(table, namesTable, key) {
  const idOf = Object.fromEntries(csv(table).map(r => [r.id, r.identifier]));
  const res = {};
  for (const r of csv(namesTable)) if (r.local_language_id === "7" && idOf[r[key]]) res[toID(idOf[r[key]])] = r.name;
  return res;
}
const esMoves = spanish("moves", "move_names", "move_id");
const esAbil = spanish("abilities", "ability_names", "ability_id");
const esItems = spanish("items", "item_names", "item_id");
const esNat = spanish("natures", "nature_names", "nature_id");
const esTypes = spanish("types", "type_names", "type_id");

const COMPETITIVE_ITEMS = ["Leftovers","Life Orb","Choice Band","Choice Specs","Choice Scarf","Assault Vest","Rocky Helmet","Heavy-Duty Boots","Focus Sash","Sitrus Berry","Lum Berry","Black Sludge","Eviolite","Light Clay","Booster Energy","Loaded Dice","Expert Belt","Weakness Policy","Air Balloon","Clear Amulet","Covert Cloak","Mirror Herb","White Herb","Mental Herb","Power Herb","Safety Goggles","Shell Bell","Throat Spray","Room Service","Eject Button","Eject Pack","Red Card","Quick Claw","King's Rock","Scope Lens","Razor Claw","Wide Lens","Zoom Lens","Muscle Band","Wise Glasses","Damp Rock","Heat Rock","Smooth Rock","Icy Rock","Terrain Extender","Toxic Orb","Flame Orb","Iron Ball","Lagging Tail","Sticky Barb","Ability Shield","Protective Pads","Punching Glove","Blunder Policy","Adrenaline Orb","Bright Powder","Big Root","Binding Band","Grip Claw","Metronome","Utility Umbrella","Aguav Berry","Figy Berry","Iapapa Berry","Mago Berry","Wiki Berry","Chople Berry","Occa Berry","Passho Berry","Wacan Berry","Rindo Berry","Yache Berry","Coba Berry","Kebia Berry","Shuca Berry","Payapa Berry","Tanga Berry","Charti Berry","Kasib Berry","Haban Berry","Colbur Berry","Babiri Berry","Chilan Berry","Roseli Berry"];

(async () => {
  const gen = new Generations(Dex).get(9);
  const moves = {}, abilities = {}, items = {}, species = {};
  for (const m of gen.moves) moves[m.id] = { en: m.name, es: esMoves[m.id] || m.name };
  for (const a of gen.abilities) abilities[a.id] = { en: a.name, es: esAbil[a.id] || a.name };
  for (const name of COMPETITIVE_ITEMS) {
    const it = gen.items.get(name) || Dex.items.get(name);
    if (!it || !it.exists) { console.error("Objeto no encontrado:", name); continue; }
    items[it.id] = { en: it.name, es: esItems[it.id] || it.name };
  }
  let fallback = 0;
  for (const sp of gen.species) {
    const learn = await gen.learnsets.learnable(sp.name) || {};
    let ids = Object.entries(learn).filter(([, src]) => src.some(s => s.startsWith("9"))).map(([id]) => id);
    if (!ids.length) { ids = Object.keys(learn); fallback++; }
    ids = ids.filter(id => moves[id]).sort();
    species[sp.id] = { name: sp.name, abilities: Object.values(sp.abilities).filter(Boolean), moves: ids };
  }
  /* Especies que no están en Escarlata/Púrpura (Alakazam, Ferrothorn…): se usa todo lo que
     han podido aprender en cualquier generación, para que el banco pueda incluirlas igualmente */
  const genAll = new Generations(Dex, d => !!d.exists && !["CAP","LGPE","Custom","Future"].includes(d.isNonstandard)).get(9);
  let extra = 0;
  for (const sp of genAll.species) {
    if (species[sp.id]) continue;
    const learn = await genAll.learnsets.learnable(sp.name) || {};
    const ids = Object.keys(learn).filter(id => moves[id]).sort();
    species[sp.id] = { name: sp.name, abilities: Object.values(sp.abilities).filter(Boolean), moves: ids, fuera: true };
    extra++;
  }
  console.log("especies fuera de Escarlata/Púrpura añadidas:", extra);
  const natures = {};
  for (const n of gen.natures) natures[n.name] = { es: esNat[n.id] || n.name, plus: n.plus || null, minus: n.minus || null };
  const types = {};
  for (const t of gen.types) types[t.name] = esTypes[toID(t.name)] || t.name;
  types.Stellar = esTypes.stellar || "Astral";
  const data = { species, moves, abilities, items, natures, types };
  fs.writeFileSync(out, JSON.stringify(data));
  console.log(`especies ${Object.keys(species).length} (sin datos de Gen 9: ${fallback}), movimientos ${Object.keys(moves).length}, habilidades ${Object.keys(abilities).length}, objetos ${Object.keys(items).length}, naturalezas ${Object.keys(natures).length}`);
  console.log("tamaño", (fs.statSync(out).size / 1024).toFixed(0), "KB");
  const g = species.garchomp; console.log("Garchomp:", g.abilities.join("/"), g.moves.length, "movs;", g.moves.includes("earthquake"), g.moves.includes("thunderbolt"));
  console.log("ES:", moves.earthquake.es, "|", moves.uturn.es, "|", abilities.roughskin.es, "|", items.choicescarf.es, "|", natures.Jolly.es, "|", types.Stellar, types.Dragon);
})();
