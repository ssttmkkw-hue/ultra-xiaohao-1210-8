// Level authoring: one continuous hand-composed level in three movements.
//   A  沉睡之森   x 0..6600      B  幽蓝水晶洞穴   x 6600..11200      C  失落的生命神殿   x 11200..15600
import { smoothPath, densify, roughen, strokePoly, MAT } from './terrain.js';
import { smoothstep } from '../core/util.js';

export const LEVEL_W = 16000, LEVEL_H = 3200;

export function zoneWeights(x, y) {
  let a = 0, b = 0, c = 0;
  if (x < 11000) { b = smoothstep(6480, 6820, x); a = 1 - b; }
  else { c = Math.max(smoothstep(11300, 11420, x), smoothstep(2250, 1820, y)); b = 1 - c; }
  return [a, b, c];
}

class Builder {
  constructor() { this.ops = []; this.seed = 1; this.ents = []; this.cams = []; this.water = []; this.oneways = []; this.boxes = []; }
  _add(mat, pts, o, closedSmooth) {
    const rough = o.rough ?? (mat === MAT.temple ? 1.5 : mat === MAT.wood ? 5 : 8);
    let p = o.smooth === false ? densify(pts, true, 12) : smoothPath(pts, true, 12);
    p = roughen(p, true, rough, this.seed++, o.freq ?? 0.011);
    this.ops.push({ mat, pts: p, carve: !!o.carve, nowall: !!o.nowall });
  }
  blob(mat, pts, o = {}) { this._add(mat, pts, o); }
  carve(pts, o = {}) { this._add(0, pts, { ...o, carve: true }); }
  ground(mat, prof, bottom, o = {}) {
    const rough = o.rough ?? 6;
    let p = roughen(smoothPath(prof, false, 12), false, rough, this.seed++, 0.009);
    p.push([prof[prof.length - 1][0], bottom], [prof[0][0], bottom]);
    this.ops.push({ mat, pts: p, carve: false });
  }
  stroke(mat, pts, rad, o = {}) {
    const c = smoothPath(pts, false, 10);
    const p = roughen(strokePoly(c, rad), true, o.rough ?? 3, this.seed++, 0.02);
    this.ops.push({ mat, pts: p, carve: !!o.carve, nowall: !!o.nowall });
  }
  carveStroke(pts, rad, o = {}) { this.stroke(0, pts, rad, { rough: 7, ...o, carve: true }); }
  rect(mat, x0, y0, x1, y1, o = {}) { this._add(mat, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { smooth: false, ...o }); }
  ent(type, x, y, props = {}) { const e = { type, x, y, ...props }; this.ents.push(e); return e; }
}

export function buildLevel() {
  const L = new Builder();
  const E = MAT.earth, Wd = MAT.wood, C = MAT.cave, T = MAT.temple;

  // =========================== A · 沉睡之森 ===========================
  L.ground(E, [[-80, 1150], [600, 1150], [900, 1130], [1010, 1127], [1120, 1131], [1230, 1152], [1400, 1188], [1600, 1212], [1850, 1210],
    [2050, 1194], [2300, 1190], [2480, 1186], [2640, 1198], [2705, 1236], [2790, 1256], [3000, 1262], [3150, 1257], [3225, 1232],
    [3300, 1198], [3500, 1188], [3750, 1182], [3990, 1184], [4300, 1230], [4585, 1262], [4800, 1276], [5000, 1262], [5400, 1262],
    [5800, 1186], [5992, 1184], [6004, 1250], [6030, 1292], [6200, 1300], [6345, 1292], [6370, 1250], [6384, 1190], [6480, 1190], [6700, 1196]], 2000);
  // ancient tree root mass with the birth hollow
  L.blob(Wd, [[-90, 600], [300, 540], [640, 590], [850, 740], [945, 930], [1000, 1040], [1030, 1135], [1010, 1210], [700, 1300], [-90, 1300]], { rough: 9 });
  L.carve([[226, 1020], [320, 952], [470, 934], [600, 962], [662, 1040], [656, 1110], [600, 1131], [300, 1131], [240, 1100]], { rough: 4 });
  L.carveStroke([[610, 1088], [760, 1082], [880, 1090], [1060, 1084]], 41, { rough: 4 });
  // a hidden burrow under the tunnel (seed 1)
  L.carveStroke([[1060, 1180], [960, 1215], [840, 1222], [760, 1206]], 30, { rough: 4 });
  // fallen log, boulder stack
  L.stroke(Wd, [[1690, 1196], [1770, 1186], [1860, 1192]], (t) => 27 - t * 5, { rough: 2.5 });
  L.blob(E, [[2084, 1210], [2104, 1126], [2176, 1103], [2334, 1106], [2356, 1215]], { rough: 5 });
  L.blob(E, [[2316, 1220], [2326, 1036], [2398, 1010], [2560, 1013], [2622, 1052], [2646, 1220]], { rough: 6 });
  // pond stepping stones
  L.blob(E, [[2792, 1262], [2800, 1232], [2834, 1221], [2872, 1232], [2880, 1262]], { rough: 2 });
  L.blob(E, [[2940, 1266], [2946, 1232], [2982, 1219], [3024, 1231], [3030, 1266]], { rough: 2 });
  L.blob(E, [[3078, 1264], [3084, 1236], [3112, 1225], [3144, 1236], [3150, 1264]], { rough: 2 });
  // hidden canopy branch
  L.stroke(Wd, [[2990, 925], [3140, 950], [3330, 972], [3480, 968], [3570, 958]], (t) => 21 - t * 9, { rough: 2 });
  // the cleft cliff (wall-jump chimney) and plateau
  L.blob(E, [[3990, 1300], [3984, 1010], [3958, 830], [4006, 770], [4200, 754], [4400, 760], [4540, 771], [4578, 836], [4562, 1010], [4588, 1300]], { rough: 9 });
  L.carveStroke([[3960, 1136], [4090, 1138], [4150, 1090], [4152, 900], [4150, 700]], 56, { rough: 5 });
  // far side of the chasm, terraces down
  L.blob(E, [[5060, 1300], [5078, 1010], [5062, 836], [5100, 778], [5200, 768], [5400, 773], [5442, 806], [5432, 1300]], { rough: 9 });
  L.blob(E, [[5400, 1300], [5410, 908], [5442, 893], [5600, 897], [5627, 932], [5632, 1300]], { rough: 6 });
  L.blob(E, [[5600, 1300], [5612, 1052], [5642, 1037], [5770, 1041], [5797, 1078], [5802, 1300]], { rough: 6 });

  // =========================== B · 幽蓝水晶洞穴 ===========================
  L.blob(C, [[6536, 3200], [6540, 1400], [6548, 1205], [6592, 1085], [6640, 905], [6760, 742], [6900, 664], [7200, 624], [8000, 610], [9000, 610], [10000, 610], [11000, 610],
    [11210, 620], [11210, 2000], [11210, 3200], [9000, 3200]], { rough: 10 });
  L.rect(T, 11100, 560, 16000, 3200, { rough: 0 });
  L.carveStroke([[6470, 1135], [6640, 1140], [6790, 1190], [6900, 1290], [6985, 1420], [7000, 1500], [7008, 1700], [7000, 1900], [7024, 2030]], (t) => 56 + Math.sin(t * 9) * 5, { rough: 8 });
  // great lake cavern
  L.carve([[7010, 2000], [7150, 1830], [7500, 1722], [7900, 1692], [8300, 1740], [8610, 1850], [8770, 2050], [8790, 2300], [8715, 2470], [8500, 2580], [8100, 2640],
    [7600, 2640], [7250, 2620], [7085, 2470], [7044, 2250]], { rough: 16, nowall: true });
  L.blob(C, [[7030, 2380], [7040, 2118], [7120, 2098], [7250, 2108], [7296, 2156], [7262, 2380]], { rough: 6 });
  L.blob(C, [[7346, 2700], [7358, 2432], [7400, 2403], [7480, 2401], [7522, 2430], [7534, 2700]], { rough: 4 });
  L.blob(C, [[7636, 2700], [7648, 2392], [7690, 2363], [7770, 2361], [7802, 2394], [7808, 2700]], { rough: 4 });
  L.blob(C, [[7936, 2700], [7946, 2422], [7990, 2393], [8070, 2391], [8102, 2422], [8108, 2700]], { rough: 4 });
  L.blob(C, [[8228, 2700], [8236, 2332], [8270, 2303], [8330, 2301], [8364, 2332], [8370, 2700]], { rough: 4 });
  L.blob(C, [[8466, 2700], [8480, 2412], [8540, 2383], [8700, 2379], [8830, 2372], [8830, 2700]], { rough: 5 });
  // hanging columns -> chimney to the ceiling nook (seed 3)
  L.blob(C, [[7812, 1660], [7902, 1660], [7896, 1950], [7884, 2180], [7862, 2292], [7838, 2180], [7822, 1950]], { rough: 4 });
  L.blob(C, [[7984, 1660], [8066, 1660], [8052, 1900], [8034, 2140], [8014, 2262], [7998, 2140], [7990, 1900]], { rough: 4 });
  L.carveStroke([[7942, 1730], [7944, 1580], [8040, 1530], [8110, 1540]], 46, { rough: 6 });
  // dark tunnel -> resonance chamber
  L.carveStroke([[8740, 2330], [8900, 2322], [9050, 2362], [9210, 2356]], 47, { rough: 7 });
  L.carve([[9180, 2360], [9232, 2184], [9400, 2084], [9700, 2062], [9950, 2112], [10062, 2250], [10084, 2400], [9990, 2442], [9300, 2442]], { rough: 9 });
  L.blob(C, [[9536, 2470], [9558, 2312], [9620, 2291], [9720, 2289], [9772, 2317], [9794, 2470]], { rough: 4 });
  L.carveStroke([[10040, 2384], [10200, 2388], [10340, 2402]], 50, { rough: 5 });
  // waterfall cavern + hidden upstream nook (seed 4)
  L.carve([[10300, 2440], [10332, 2204], [10452, 2064], [10650, 2022], [10852, 2082], [10932, 2252], [10944, 2452], [10800, 2504], [10450, 2504]], { rough: 10 });
  L.blob(C, [[10398, 2520], [10410, 2362], [10446, 2342], [10492, 2362], [10500, 2520]], { rough: 3 });
  L.blob(C, [[10498, 2520], [10514, 2262], [10546, 2192], [10590, 2187], [10612, 2252], [10622, 2520]], { rough: 4 });
  L.carveStroke([[10640, 2060], [10642, 1900], [10560, 1842], [10450, 1842]], 45, { rough: 5 });
  // tunnel and the old well up into the temple
  L.carveStroke([[10900, 2400], [11040, 2392], [11150, 2386]], 48, { rough: 5 });
  L.carveStroke([[11156, 2390], [11160, 2200], [11156, 1950], [11160, 1720]], 60, { rough: 2 });

  // =========================== C · 失落的生命神殿 ===========================
  const poly = (pts, rough = 2, nowall = false) => L.carve(pts, { smooth: false, rough, nowall });
  // great hall + broken dome
  poly([[11092, 1712], [11092, 1260], [11250, 1030], [11600, 905], [12400, 905], [12750, 1030], [12880, 1260], [12880, 1712]], 3, true);
  poly([[11850, 915], [11790, 700], [11900, 540], [12150, 540], [12260, 700], [12200, 915]], 6, true);
  poly([[11752, 1700], [11764, 1900], [11900, 1962], [12100, 1962], [12238, 1900], [12250, 1700]], 5); // collapsed floor
  L.blob(T, [[11470, 1720], [11474, 1650], [11500, 1636], [11560, 1638], [11584, 1656], [11588, 1720]], { rough: 2 }); // broken column stump
  L.blob(T, [[12420, 1720], [12426, 1600], [12456, 1584], [12510, 1588], [12530, 1612], [12536, 1720]], { rough: 2 });
  poly([[12860, 1556], [13070, 1556], [13070, 1712], [12860, 1712]], 1.5);
  // mirror hall
  poly([[13050, 1712], [13050, 1210], [13200, 1085], [13700, 1085], [13800, 1210], [13800, 1712]], 3);
  poly([[13172, 540], [13232, 540], [13236, 1100], [13168, 1100]], 2, true);
  poly([[13790, 1556], [13970, 1556], [13970, 1712], [13790, 1712]], 1.5);
  // heart chamber + dome
  poly([[13950, 1752], [13950, 1300], [14150, 1005], [14500, 865], [14900, 865], [15250, 1005], [15450, 1300], [15450, 1752]], 3, true);
  poly([[14500, 880], [14440, 700], [14560, 540], [14840, 540], [14960, 700], [14900, 880]], 6, true);

  // ---- floating rune stones (jump-through) ----
  const stone = (x, y, w) => { L.oneways.push({ x0: x - w / 2, x1: x + w / 2, y, on: true }); L.ent('runestone', x, y, { w }); };
  stone(11850, 1640, 96); stone(12000, 1588, 100); stone(12150, 1640, 96);
  stone(11812, 1812, 84); stone(12188, 1812, 84);
  stone(13310, 1560, 100); stone(13460, 1430, 130);
  stone(14280, 1612, 104); stone(14420, 1502, 100); stone(14560, 1402, 110);
  stone(15120, 1612, 104); stone(14980, 1502, 100); stone(14840, 1402, 110); stone(14700, 1300, 150);

  // ---- water bodies: x0,x1,surfaceY,bottomY, deep? ----
  L.water.push({ x0: 2690, x1: 3240, y: 1239, bottom: 1300, deep: false, zone: 0 });
  L.water.push({ x0: 7040, x1: 8760, y: 2444, bottom: 2700, deep: true, zone: 1 });
  L.water.push({ x0: 10380, x1: 10900, y: 2478, bottom: 2540, deep: false, zone: 1 });

  // ---- camera regions: gentle framing hints; `reveal` plays once ----
  L.cams = [
    { x0: 0, y0: 800, x1: 900, y1: 1300, zoom: 1.22, lockY: 1010 },
    { x0: 900, y0: 600, x1: 2100, y1: 1400, zoom: 0.8, dy: -70, reveal: { id: 'forest', title: '沉睡之森', sub: 'THE SLEEPING WOOD' } },
    { x0: 2100, y0: 500, x1: 3900, y1: 1400, zoom: 0.9, dy: -40 },
    { x0: 3940, y0: 700, x1: 4250, y1: 1250, zoom: 1.1 },
    { x0: 4210, y0: 300, x1: 5440, y1: 780, zoom: 0.78, dy: -60 },
    { x0: 5440, y0: 500, x1: 6480, y1: 1400, zoom: 0.92, dy: -30 },
    { x0: 6480, y0: 1000, x1: 7100, y1: 2040, zoom: 1.25 },
    { x0: 7000, y0: 1650, x1: 8800, y1: 2700, zoom: 0.7, dy: -30, reveal: { id: 'cave', title: '幽蓝水晶洞穴', sub: 'THE AZURE HOLLOW' } },
    { x0: 8780, y0: 2200, x1: 9200, y1: 2500, zoom: 1.25 },
    { x0: 9200, y0: 2000, x1: 10090, y1: 2500, zoom: 0.92, dy: -50 },
    { x0: 10090, y0: 2300, x1: 10310, y1: 2500, zoom: 1.15 },
    { x0: 10310, y0: 1780, x1: 10950, y1: 2540, zoom: 0.85, dy: -40 },
    { x0: 10950, y0: 1740, x1: 11230, y1: 2500, zoom: 1.2 },
    { x0: 11092, y0: 800, x1: 12880, y1: 1740, zoom: 0.7, dy: -150, reveal: { id: 'temple', title: '失落的生命神殿', sub: 'THE LOST SANCTUM' } },
    { x0: 12880, y0: 1500, x1: 13050, y1: 1740, zoom: 1.1 },
    { x0: 13050, y0: 1000, x1: 13800, y1: 1740, zoom: 0.84, dy: -110 },
    { x0: 13800, y0: 1500, x1: 13960, y1: 1740, zoom: 1.1 },
    { x0: 13950, y0: 800, x1: 15460, y1: 1780, zoom: 0.72, dy: -150, arena: true },
  ];
  // camera world bounds per zone (keeps the frame off unpainted areas)
  L.bounds = [
    { x0: 0, x1: 6560, y0: 150, y1: 1396 },
    { x0: 6480, x1: 11240, y0: 1000, y1: 2760 },
    { x0: 11060, x1: 15560, y0: 500, y1: 1990 },
  ];

  // ---- entities (y is a hint; 'g' snaps to the ground below) ----
  const g = true;
  L.spawn = { x: 420, y: 1120 };
  L.ent('cocoon', 420, 1000);
  L.ent('checkpoint', 2560, 990, { g });
  L.ent('checkpoint', 3880, 1150, { g });
  L.ent('checkpoint', 5140, 740, { g });
  L.ent('checkpoint', 6440, 1160, { g });
  L.ent('checkpoint', 7180, 2080, { g });
  L.ent('checkpoint', 8640, 2350, { g });
  L.ent('checkpoint', 10220, 2400, { g });
  L.ent('checkpoint', 11330, 1680, { g });
  L.ent('checkpoint', 12960, 1680, { g });
  L.ent('checkpoint', 13880, 1680, { g });
  // light seeds (hidden collectibles)
  L.ent('seed', 790, 1210);
  L.ent('seed', 3040, 890);
  L.ent('seed', 8090, 1535);
  L.ent('seed', 10470, 1846);
  L.ent('seed', 12000, 1930);
  // bounce shrooms
  L.ent('bouncer', 3622, 1150, { g });
  L.ent('bouncer', 9440, 2420, { g });
  // forest mechanisms
  L.ent('bloom', 4466, 740, { g, id: 'bridge' });
  L.ent('bridge', 4830, 776, { x0: 4560, x1: 5112, id: 'bridge' });
  L.ent('thorns', 4820, 1250, { x0: 4630, x1: 5056, g });
  L.ent('thorns', 6190, 1280, { x0: 6040, x1: 6340, g });
  // enemies
  L.ent('beetle', 3720, 1150, { g, x0: 3650, x1: 3810 });
  L.ent('wisp', 5230, 700, {});
  L.ent('beetle', 5880, 1150, { g, x0: 5820, x1: 5945 });
  L.ent('lurker', 8950, 2330, { g });
  L.ent('wisp', 9700, 2180, {});
  L.ent('lurker', 11030, 2400, { g });
  L.ent('wisp', 11640, 1500, {});
  L.ent('wisp', 12000, 1420, {});
  L.ent('beetle', 12680, 1680, { g, x0: 12560, x1: 12840 });
  // cave: tone crystals puzzle + gate
  L.ent('tone', 9330, 2420, { g, idx: 0, note: 0 });
  L.ent('tone', 9668, 2260, { g, idx: 1, note: 2 });
  L.ent('tone', 9960, 2420, { g, idx: 2, note: 4 });
  L.ent('mural', 9660, 2140, { order: [2, 0, 1] });
  L.ent('gate', 10140, 2388, { id: 'tones', kind: 'crystal', x0: 10118, x1: 10162, y0: 2330, y1: 2445 });
  // temple: mirror puzzle + sun gate
  L.ent('beamsrc', 13202, 1100, {});
  L.ent('mirror', 13202, 1640, { idx: 0, dirs: [[-1, 0], [-1, -1], [1, -1]], state: 0 });
  L.ent('mirror', 13462, 1380, { idx: 1, dirs: [[0, -1], [1, 0], [1, 1], [0, 1]], state: 0 });
  L.ent('seal', 13722, 1640, { id: 'sun' });
  L.ent('gate', 13830, 1634, { id: 'sun', kind: 'stone', x0: 13806, x1: 13856, y0: 1550, y1: 1716 });
  // heart chamber
  L.ent('heart', 14700, 1752, {});
  L.ent('lantern', 14190, 1720, { g, idx: 0 });
  L.ent('lantern', 15210, 1720, { g, idx: 1 });
  L.ent('lantern', 14700, 1300, { idx: 2 });
  L.ent('bossgate', 13990, 1650, { x0: 13960, x1: 14000, y0: 1540, y1: 1756 });

  // ---- sun shafts (volumetric light): x at top, top y, length, width, angle(rad), zone ----
  L.shafts = [];
  L.lights = [];
  return L;
}
