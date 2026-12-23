/* 아이소메트릭 타운 빌더 — Google AI Studio(Gemini API) 2:1 픽셀아트 마을 건설
 * Gemini 역할: ① 테마 → 마을 이름·소개·바이옴 비율·강 유무·시작 자원·목표 3개(구조화 출력 → 지도 생성과 승리 조건에 그대로 사용)
 *              ② 고문: 현재 마을 상태 → 조언 + 사건(축제/상인/폭풍/이주민/풍년/화재, 자원 변화량) → 게임에 즉시 반영
 * 키가 없으면 기본 지도, ?demo 는 사전 생성 결과로 모든 AI 기능 체험 */
import { $, $$, DEMO, S, initCore, t, esc, applyI18n, setupChrome, toast, gemini, langName, tone, noise } from "./core.js";

initCore("townbuilder");

const N = 22, TW = 32, TH = 16, DAY_SEC = 6;
const WPX = N * TW + 64, HPX = N * TH + 120, OX = WPX / 2, OY = 70;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let seed = 1;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let q = Math.imul(seed ^ (seed >>> 15), 1 | seed); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

const BIOMES = ["grass", "forest", "desert", "snow", "water", "rock"];
const BCOL = { grass: ["#7fbf4d", "#6fae42", "#8ccb59"], forest: ["#4f9a45", "#43883b", "#5aa64f"], desert: ["#e8c27a", "#dbb26a", "#f0cd8a"], snow: ["#eef4fa", "#dfe9f3", "#ffffff"], water: ["#3f8fd8", "#3681c9", "#4b9be0"], rock: ["#8d8a84", "#7a7771", "#9d9a93"] };
const BTAG = { grass: "#5f9a3a", forest: "#3d7a35", desert: "#c79a4a", snow: "#8aa6c0", water: "#2f74b8", rock: "#6d6a64" };
const TYPES = ["road", "house", "farm", "mill", "well", "market", "park", "mine", "dock", "tower", "bulldoze"];
const ICON = { road: "🛤️", house: "🏠", farm: "🌾", mill: "🪚", well: "⛲", market: "🏪", park: "🌳", mine: "⛏️", dock: "⚓", tower: "🕰️", bulldoze: "🧹" };
const COST = { road: { wood: 1 }, house: { wood: 10 }, farm: { wood: 8, gold: 2 }, mill: { wood: 4, gold: 6 }, well: { wood: 5, gold: 6 }, market: { wood: 15, gold: 10 }, park: { wood: 6, gold: 2 }, mine: { wood: 12 }, dock: { wood: 10, gold: 4 }, tower: { wood: 40, gold: 30 }, bulldoze: {} };

/* ---------- 상태 ---------- */
const G = { phase: "menu", src: "preset", data: null, map: [], bld: [], res: { wood: 0, food: 0, gold: 0 }, pop: 0, cap: 0, happy: 0, day: 1, dayT: 0, tool: "house", goalsDone: [], hover: null, frame: 0, villagers: [], smoke: [], advIdx: 0, completed: false, flash: {} };
const cam = { x: WPX / 2, y: HPX / 2, z: 2 };
const D = () => (G.src === "ai" ? G.data : DEMO ? I18N[S.lang].demo : I18N[S.lang].preset);
const at = (i, j) => (i >= 0 && j >= 0 && i < N && j < N ? G.map[j * N + i] : null);
const bAt = (i, j) => (i >= 0 && j >= 0 && i < N && j < N ? G.bld[j * N + i] : null);
const nb8 = (i, j) => { const o = []; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (di || dj) { const tt = at(i + di, j + dj); if (tt) o.push([i + di, j + dj, tt]); } return o; };
const near = (i, j, r, type) => { let c = 0; for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if ((di || dj) && bAt(i + di, j + dj) === type) c++; return c; };
const isShore = (i, j) => at(i, j) !== "water" && nb8(i, j).some(([, , tt]) => tt === "water");

/* ---------- 지도 생성 ---------- */
function vnoise(sz) {
  const g = Array.from({ length: (sz + 2) * (sz + 2) }, () => rnd());
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, s = (a) => a * a * (3 - 2 * a), q = (a, b) => g[(b + 1) * (sz + 2) + a + 1];
    const a = q(xi, yi) + (q(xi + 1, yi) - q(xi, yi)) * s(fx), b = q(xi, yi + 1) + (q(xi + 1, yi + 1) - q(xi, yi + 1)) * s(fx); return a + (b - a) * s(fy); };
}
function genMap() {
  const d = D(); seed = hash(d.townName) || 7;
  const W = d.biomes, tot = BIOMES.reduce((a, b) => a + Math.max(0, W[b] || 0), 0) || 1;
  const n1 = vnoise(8), n2 = vnoise(8), n3 = vnoise(8);
  const cells = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const e = n1(i / 4, j / 4) * 0.7 + n1(i / 2, j / 2) * 0.3, tmp = (i + j) / (2 * N) * 0.55 + n2(i / 5, j / 5) * 0.45, m = n3(i / 3, j / 3);
    cells.push({ i, j, e, tmp, m, b: null });
  }
  const center = (c) => Math.abs(c.i - N / 2) <= 2 && Math.abs(c.j - N / 2) <= 2;
  const take = (arr, frac, key, desc, b) => { const k = Math.round(arr.length * frac); arr.sort((a, c) => (desc ? c[key] - a[key] : a[key] - c[key])); arr.slice(0, k).forEach((c) => (c.b = b)); return arr.slice(k); };
  let rest = cells.filter((c) => !center(c));
  rest = take(rest, (W.water || 0) / tot, "e", false, "water");
  rest = take(rest, (W.rock || 0) / tot / (1 - (W.water || 0) / tot), "e", true, "rock");
  const remW = (W.grass || 0) + (W.forest || 0) + (W.desert || 0) + (W.snow || 0) || 1;
  rest = take(rest, (W.snow || 0) / remW, "tmp", false, "snow");
  rest = take(rest, (W.desert || 0) / (remW - (W.snow || 0) || 1), "tmp", true, "desert");
  rest = take(rest, (W.forest || 0) / ((W.grass || 0) + (W.forest || 0) || 1), "m", true, "forest");
  rest.forEach((c) => (c.b = "grass"));
  cells.filter(center).forEach((c) => (c.b = "grass"));
  G.map = cells.map((c) => c.b);
  if (d.river) { let x = Math.floor(rnd() * N); for (let y = 0; y < N; y++) { if (!(Math.abs(x - N / 2) <= 2 && Math.abs(y - N / 2) <= 2)) G.map[y * N + x] = "water"; if (rnd() < 0.45) x = clamp(x + (rnd() < 0.5 ? -1 : 1), 0, N - 1); if (!(Math.abs(x - N / 2) <= 2 && Math.abs(y - N / 2) <= 2)) G.map[y * N + x] = "water"; } }
  // 작은 연못이 없으면 중앙 근처에 하나
  if (!G.map.includes("water")) G.map[(N / 2 + 3) * N + N / 2 + 3] = "water";
  G.deco = G.map.map(() => rnd());
  G.bld = new Array(N * N).fill(null);
  drawTerrain();
}

/* ---------- 픽셀 그리기 (열 단위 사각형 → 계단 픽셀) ---------- */
const terr = document.createElement("canvas"); terr.width = WPX; terr.height = HPX; const T = terr.getContext("2d");
const world = document.createElement("canvas"); world.width = WPX; world.height = HPX; const Wc = world.getContext("2d");
const tc = (i, j) => [OX + (i - j) * (TW / 2), OY + (i + j) * (TH / 2) + TH / 2];
function diamond(c, cx, cy, a, col, lift = 0) { // a = 반폭(px), 높이 a/2
  c.fillStyle = col; const h = a / 2;
  for (let y = -h; y < h; y++) { const w = Math.round(a * (1 - Math.abs(y + 0.5) / h)); c.fillRect(cx - w, cy + y - lift, w * 2, 1); }
}
function box(c, cx, cy, a, H, top, left, right) {
  for (let x = -a; x < a; x++) {
    const k = (a - Math.abs(x + 0.5)) / 2, yLow = Math.round(cy + k), yUp = Math.round(cy - k);
    c.fillStyle = x < 0 ? left : right; c.fillRect(cx + x, yLow - H, 1, H);
    c.fillStyle = top; c.fillRect(cx + x, yUp - H, 1, yLow - yUp);
  }
}
function roof(c, cx, cy, a, H, R, l, r) {
  for (let x = -a; x < a; x++) { const k = (a - Math.abs(x + 0.5)) / 2, yLow = Math.round(cy + k) - H, yTop = Math.round(cy - H - R + (Math.abs(x + 0.5) / a) * R); c.fillStyle = x < 0 ? l : r; c.fillRect(cx + x, yTop, 1, Math.max(1, yLow - yTop)); }
}
const px = (c, x, y, col, w = 1, h = 1) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
function pine(c, x, y, s = 1, snowy = false) {
  px(c, x, y - 2, "#6b4a2b", 1, 3);
  for (let k = 0; k < 4; k++) { const w = Math.round((4 - k) * s); px(c, x - w, y - 3 - k * 2, snowy && k > 1 ? "#f2f7ff" : k % 2 ? "#2f7a3d" : "#2a6b35", w * 2 + 1, 2); }
}
function roundTree(c, x, y) { px(c, x, y - 2, "#6b4a2b", 1, 3); px(c, x - 3, y - 8, "#3f8f3f", 7, 5); px(c, x - 2, y - 9, "#4fa04a", 5, 1); px(c, x - 1, y - 7, "#6cc060", 2, 2); }
function drawTile(c, i, j) {
  const b = at(i, j), [cx, cy] = tc(i, j), r = G.deco[j * N + i], col = BCOL[b];
  const lift = b === "water" ? -2 : 0;
  diamond(c, cx, cy + 1, TW / 2, "rgba(0,0,0,.22)", lift);
  diamond(c, cx, cy, TW / 2, col[0], lift);
  // 디더링
  seed = (i * 73856093) ^ (j * 19349663);
  for (let k = 0; k < 10; k++) { const ox = Math.round((rnd() - 0.5) * 22), oy = Math.round((rnd() - 0.5) * 9); if (Math.abs(ox) / 16 + Math.abs(oy) / 8 < 0.9) px(c, cx + ox, cy + oy + lift, col[k % 2 ? 1 : 2], 2, 1); }
  if (b === "rock") { box(c, cx, cy, 13, 7 + Math.round(r * 5), "#a29f98", "#7a7771", "#8d8a84"); if (nb8(i, j).some(([, , tt]) => tt === "snow") || r > 0.7) diamond(c, cx, cy - 8 - Math.round(r * 5), 8, "#f6faff"); }
  if (b === "forest" && !bAt(i, j)) { pine(c, cx - 6, cy + 2, 1); pine(c, cx + 5, cy, 1.1); if (r > 0.4) pine(c, cx - 1, cy - 3, 0.9); }
  if (b === "snow" && !bAt(i, j) && r > 0.75) pine(c, cx + 3, cy + 1, 0.9, true);
  if (b === "desert" && !bAt(i, j) && r > 0.8) { px(c, cx + 2, cy - 6, "#3d8a3d", 2, 7); px(c, cx, cy - 4, "#3d8a3d", 2, 1); px(c, cx, cy - 6, "#3d8a3d", 1, 2); }
  if (b === "grass" && !bAt(i, j) && r > 0.86) roundTree(c, cx - 3, cy + 1);
  if (b === "grass" && r < 0.12) { px(c, cx - 4, cy, "#ff7aa8"); px(c, cx + 3, cy + 2, "#ffe066"); }
}
function drawBuilding(c, type, i, j, ghost = false) {
  const [cx, cy] = tc(i, j), b = at(i, j);
  switch (type) {
    case "road": diamond(c, cx, cy, 15, "#b9a888"); diamond(c, cx, cy, 9, "#c9b998"); px(c, cx - 1, cy, "#e8dcc0", 2, 1); break;
    case "house": { const wall = ["#f4e1c1", "#ffd6d6", "#d9ecff", "#e6f5d0"][(i * 7 + j) % 4], rf = ["#c8553d", "#3d6fc8", "#8a5a33", "#5a9a4a"][(i + j * 3) % 4];
      box(c, cx, cy, 10, 9, wall, shade(wall, 0.85), shade(wall, 0.72)); roof(c, cx, cy, 11, 9, 8, shade(rf, 0.9), rf);
      px(c, cx + 3, cy - 4, "#5a3b2a", 2, 4); px(c, cx - 6, cy - 6, "#ffe9a0", 2, 2); px(c, cx + 6, cy - 7, "#ffe9a0", 2, 2); px(c, cx + 4, cy - 19, "#7a6a6a", 2, 4); break; }
    case "farm": diamond(c, cx, cy, 15, b === "snow" ? "#c9b99a" : "#a8823e");
      for (let k = -3; k <= 3; k++) for (let x = -10 + Math.abs(k) * 2; x < 10 - Math.abs(k) * 2; x += 3) px(c, cx + x + k, cy + k * 1.5 - 1, isWet(i, j) ? "#7bd34a" : "#c8d44a", 2, 1);
      box(c, cx + 8, cy - 2, 4, 5, "#d8473a", "#b33a2f", "#9a3028"); break;
    case "mill": box(c, cx, cy, 10, 8, "#a87a4a", "#8a6038", "#74502e"); roof(c, cx, cy, 11, 8, 5, "#5a4030", "#4a3424");
      for (let k = 0; k < 3; k++) px(c, cx - 12 + k * 3, cy + 1, "#8a5a33", 3, 2); px(c, cx + 9, cy - 10, "#c0c6cc", 3, 3); break;
    case "well": box(c, cx, cy, 5, 4, "#9fb3c8", "#8395a8", "#6f8193"); px(c, cx - 5, cy - 11, "#6b4a2b", 1, 7); px(c, cx + 4, cy - 11, "#6b4a2b", 1, 7); roof(c, cx, cy - 7, 6, 4, 3, "#c8553d", "#a8452f"); px(c, cx - 2, cy - 3, "#4fa8ff", 4, 1); break;
    case "market": for (const [dx, dy, col] of [[-6, 2, "#e0703a"], [6, -2, "#3d8ac8"]]) { box(c, cx + dx, cy + dy, 6, 5, "#e8d4b0", "#c9b28a", "#b39a72"); for (let x = -7; x < 7; x++) px(c, cx + dx + x, cy + dy - 9 - Math.abs(x) * 0.2, x % 2 ? col : "#fff", 1, 3); } px(c, cx - 1, cy + 3, "#ffd23f", 2, 2); break;
    case "park": diamond(c, cx, cy, 14, "#6cc050"); roundTree(c, cx - 5, cy + 1); roundTree(c, cx + 6, cy - 1); px(c, cx - 1, cy + 3, "#8a5a33", 5, 1); px(c, cx + 1, cy - 3, "#ff7aa8"); px(c, cx - 3, cy + 5, "#ffe066"); break;
    case "mine": box(c, cx, cy, 12, 9, "#9a968e", "#77736c", "#86827a"); px(c, cx - 4, cy - 6, "#2a2420", 6, 6); px(c, cx - 5, cy - 7, "#6b4a2b", 8, 1); px(c, cx + 5, cy - 1, "#5a5a5a", 4, 3); px(c, cx + 5, cy - 2, "#ffd23f", 3, 1); break;
    case "dock": { let w = null; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(i + di, j + dj) === "water") { w = [di, dj]; break; } w = w || [1, 0];
      const [wx, wy] = tc(i + w[0], j + w[1]); for (let k = 0; k < 6; k++) { const f = k / 6; px(c, cx + (wx - cx) * f * 0.8 - 4, cy + (wy - cy) * f * 0.8, "#9a6a3a", 8, 2); }
      px(c, wx - 4, wy - 2, "#fff", 6, 2); px(c, wx - 3, wy - 6, "#e0703a", 1, 4); px(c, wx - 2, wy - 6, "#fff", 3, 3); box(c, cx, cy, 5, 4, "#c9a070", "#a88058", "#8a6844"); break; }
    case "tower": box(c, cx, cy, 7, 26, "#e8dcc8", "#cbbfa8", "#b0a48e"); roof(c, cx, cy, 8, 26, 12, "#3d5fa8", "#2f4f90"); px(c, cx + 1, cy - 20, "#fff", 4, 4); px(c, cx + 2, cy - 19, "#333", 1, 2); px(c, cx + 3, cy - 18, "#333", 1, 1); px(c, cx - 1, cy - 39, "#ffd23f", 2, 2); break;
  }
}
const shade = (h, k) => "#" + [1, 3, 5].map((s) => Math.round(parseInt(h.slice(s, s + 2), 16) * k).toString(16).padStart(2, "0")).join("");
const isWet = (i, j) => nb8(i, j).some(([, , tt]) => tt === "water");
function drawTerrain() {
  T.clearRect(0, 0, WPX, HPX);
  for (let s = 0; s < N * 2 - 1; s++) for (let i = 0; i < N; i++) { const j = s - i; if (j < 0 || j >= N) continue; drawTile(T, i, j); const b = bAt(i, j); if (b) drawBuilding(T, b, i, j); }
}

/* ---------- 규칙 ---------- */
function canBuild(type, i, j) {
  const b = at(i, j); if (!b) return false;
  if (type === "bulldoze") return !!bAt(i, j);
  if (bAt(i, j) || b === "water") return false;
  if (type === "mine") return b === "rock";
  if (b === "rock") return false;
  if (type === "dock") return isShore(i, j);
  return true;
}
const afford = (type) => Object.entries(COST[type]).every(([k, v]) => G.res[k] >= v);
function build(type, i, j) {
  if (G.phase !== "play") return false;
  if (!canBuild(type, i, j)) { toast(type === "mine" ? t("needBiome").mine : type === "dock" ? t("needBiome").dock : t("badTile")); tone([[160, 0.1]], "square", 0.05); return false; }
  if (type === "bulldoze") {
    const old = bAt(i, j); G.bld[j * N + i] = null; for (const [k, v] of Object.entries(COST[old])) G.res[k] += Math.floor(v / 2);
    toast(t("removed")); noise(0.2, 0.3, 400); drawTerrain(); recalc(); hud(); return true;
  }
  if (!afford(type)) { toast(t("noRes")); tone([[160, 0.1]], "square", 0.05); return false; }
  for (const [k, v] of Object.entries(COST[type])) G.res[k] -= v;
  if (at(i, j) === "forest") { G.map[j * N + i] = "grass"; G.res.wood += 3; }
  G.bld[j * N + i] = type; drawTerrain(); recalc();
  G.puffs.push({ i, j, t: 0 });
  tone(type === "road" ? [[330, 0.04]] : [[392, 0.06], [523, 0.06], [659, 0.1]], "triangle", 0.1); noise(0.08, 0.15, 900);
  if (type !== "road") toast(t("built", { n: t("B")[type][0] }), 1400);
  checkGoals(); hud(); return true;
}
function counts() { const c = {}; for (const b of G.bld) if (b) c[b] = (c[b] || 0) + 1; return c; }
function recalc() {
  const c = counts(); G.cap = (c.house || 0) * 4;
  let h = (c.park || 0) * 3 + (c.tower || 0) * 6, roadHouses = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const b = bAt(i, j);
    if (b === "well") h += Math.min(3, near(i, j, 2, "house"));
    if (b === "house" && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, d]) => bAt(i + a, j + d) === "road")) roadHouses++;
  }
  h += Math.floor(roadHouses / 2) - Math.max(0, Math.floor(((c.house || 0) - 6) / 3)) + (G.bonusHappy || 0);
  G.happy = h; G.pop = Math.min(G.pop, G.cap);
}
function produce() {
  const gain = { wood: 0, food: 0, gold: 0 };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const b = bAt(i, j); if (!b) continue; const tile = at(i, j);
    if (b === "farm") gain.food += isWet(i, j) ? 5 : tile === "desert" || tile === "snow" ? 1 : 3;
    if (b === "mill") gain.wood += Math.max(1, Math.min(5, nb8(i, j).filter(([, , tt]) => tt === "forest").length));
    if (b === "mine") gain.gold += 3;
    if (b === "market") gain.gold += Math.min(5, near(i, j, 2, "house"));
    if (b === "dock") { gain.food += 2; gain.gold += 1; }
  }
  gain.gold += Math.floor(G.pop / 8);
  gain.food -= Math.ceil(G.pop / 4);
  G.res.wood += gain.wood + 1; G.res.food += gain.food; G.res.gold += gain.gold;
  if (G.res.food < 0) { G.res.food = 0; G.pop = Math.max(0, G.pop - 2); toast(t("starving")); }
  else if (G.pop < G.cap) G.pop = Math.min(G.cap, G.pop + (G.happy >= 0 ? 2 : 1));
  G.day++; G.lastGain = gain; checkGoals();
  for (const k of ["wood", "food", "gold"]) if (gain[k]) G.flash[k] = 0.6;
}
function goalProgress(g) {
  const c = counts();
  if (g.type === "pop") return [G.pop, g.n];
  if (g.type === "build") return [c[g.b] || 0, g.n];
  if (g.type === "res") return [G.res[g.r] || 0, g.n];
  if (g.type === "happy") return [G.happy, g.n];
  return [0, 1];
}
function goalText(g) {
  const L = t("goalTxt");
  return String(L[g.type]).replace("{n}", g.n).replace("{b}", t("B")[g.b]?.[0] || "").replace("{r}", t("resName")[g.r] || "");
}
function checkGoals() {
  D().goals.forEach((g, k) => {
    if (G.goalsDone[k]) return; const [a, b] = goalProgress(g);
    if (a >= b) { G.goalsDone[k] = true; G.res.gold += g.reward || 0; pop(t("goalDone", { g: goalText(g), r: g.reward || 0 })); tone([[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.25]], "square", 0.09); }
  });
  renderGoals();
  if (!G.completed && G.goalsDone.length === D().goals.length && G.goalsDone.every(Boolean)) { G.completed = true; setTimeout(showEnd, 1200); }
}
function showEnd() {
  $("#endTitle").textContent = t("townDone", { n: D().townName });
  const c = counts(), nb = Object.values(c).reduce((a, b) => a + b, 0);
  $("#endKpis").innerHTML = [[t("kDay"), G.day], [t("kPop"), G.pop], [t("kBld"), nb], [t("kHappy"), G.happy]].map(([a, b]) => `<div class="kpi"><span>${a}</span><b>${b}</b></div>`).join("");
  $("#endScr").hidden = false;
}

/* ---------- 화면 ---------- */
const cv = $("#cv"), ctx = cv.getContext("2d");
let VW = 0, VH = 0, DPR = 1;
function resize() { DPR = Math.min(devicePixelRatio || 1, 2); VW = innerWidth; VH = innerHeight; cv.width = VW * DPR; cv.height = VH * DPR; clampCam(); }
addEventListener("resize", resize);
function clampCam() { cam.z = clamp(cam.z, 1, 6); cam.x = clamp(cam.x, 0, WPX); cam.y = clamp(cam.y, 0, HPX); }
const s2w = (sx, sy) => [(sx - VW / 2) / cam.z + cam.x, (sy - VH / 2) / cam.z + cam.y];
const w2s = (x, y) => [(x - cam.x) * cam.z + VW / 2, (y - cam.y) * cam.z + VH / 2];
function tileAt(sx, sy) { const [x, y] = s2w(sx, sy), a = (x - OX) / (TW / 2), b = (y - OY - TH / 2) / (TH / 2); const i = Math.round((a + b) / 2), j = Math.round((b - a) / 2); return at(i, j) ? [i, j] : null; }
function render() {
  Wc.clearRect(0, 0, WPX, HPX); Wc.drawImage(terr, 0, 0);
  // 물결
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (at(i, j) === "water" && (i * 7 + j * 3 + Math.floor(G.frame / 20)) % 5 === 0) { const [cx, cy] = tc(i, j); px(Wc, cx - 4 + ((G.frame / 6 + i) % 8), cy + 1, "#9fd3ff", 4, 1); }
  // 건설 먼지
  for (const p of G.puffs) { p.t += 1 / 60; const [cx, cy] = tc(p.i, p.j); for (let k = 0; k < 6; k++) { const a = k * 1.05 + p.t * 2, r = 6 + p.t * 20; px(Wc, cx + Math.cos(a) * r, cy - 4 + Math.sin(a) * r * 0.5 - p.t * 8, `rgba(255,255,255,${Math.max(0, 0.8 - p.t)})`, 2, 2); } }
  G.puffs = G.puffs.filter((p) => p.t < 0.8);
  // 굴뚝 연기
  if (G.frame % 14 === 0) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (bAt(i, j) === "house" && Math.random() < 0.3) { const [cx, cy] = tc(i, j); G.smoke.push({ x: cx + 5, y: cy - 20, t: 0 }); }
  for (const s of G.smoke) { s.t += 1 / 60; s.y -= 0.25; s.x += 0.12; px(Wc, s.x, s.y, `rgba(230,230,230,${Math.max(0, 0.7 - s.t / 2)})`, 2, 2); }
  G.smoke = G.smoke.filter((s) => s.t < 1.4);
  // 주민
  for (const v of G.villagers) { const [x0, y0] = tc(v.i, v.j), [x1, y1] = tc(v.ti, v.tj), x = x0 + (x1 - x0) * v.k, y = y0 + (y1 - y0) * v.k; px(Wc, x, y - 4, v.c, 2, 3); px(Wc, x, y - 5, "#f6d2b4", 2, 1); }
  // 고스트
  if (G.hover && G.phase === "play") {
    const [i, j] = G.hover, ok = canBuild(G.tool, i, j) && (G.tool === "bulldoze" || afford(G.tool)), [cx, cy] = tc(i, j);
    Wc.globalAlpha = 0.55; diamond(Wc, cx, cy, 16, ok ? "#7dff7a" : "#ff5a5a"); if (G.tool !== "bulldoze" && ok) drawBuilding(Wc, G.tool, i, j, true); Wc.globalAlpha = 1;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  const sky = ctx.createLinearGradient(0, 0, 0, cv.height); sky.addColorStop(0, "#2b3a2f"); sky.addColorStop(1, "#1d271f"); ctx.fillStyle = sky; ctx.fillRect(0, 0, cv.width, cv.height);
  const z = cam.z * DPR; ctx.setTransform(z, 0, 0, z, (VW / 2 - cam.x * cam.z) * DPR, (VH / 2 - cam.y * cam.z) * DPR);
  ctx.drawImage(world, 0, 0);
  // 밤 색조
  const dk = dayDark(); if (dk > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(20,30,80,${dk})`; ctx.fillRect(0, 0, cv.width, cv.height); }
}
const dayDark = () => { const p = G.dayT / DAY_SEC; return G.phase === "play" ? Math.max(0, Math.sin(p * Math.PI * 2 - Math.PI / 2) * 0.12 - 0.02) : 0; };
function updateVillagers(dt) {
  const roads = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (bAt(i, j) === "road") roads.push([i, j]);
  const want = Math.min(30, Math.floor(G.pop / 3));
  while (G.villagers.length < want && roads.length) { const [i, j] = roads[Math.floor(Math.random() * roads.length)]; G.villagers.push({ i, j, ti: i, tj: j, k: 1, c: ["#e0703a", "#3d8ac8", "#5a9a4a", "#b05ad0", "#d84a4a"][Math.floor(Math.random() * 5)] }); }
  G.villagers.length = Math.min(G.villagers.length, want);
  for (const v of G.villagers) {
    v.k += dt * 1.2;
    if (v.k >= 1) { v.i = v.ti; v.j = v.tj; const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [v.i + a, v.j + b]).filter(([a, b]) => bAt(a, b) === "road"); if (opts.length) { [v.ti, v.tj] = opts[Math.floor(Math.random() * opts.length)]; } v.k = 0; }
  }
}

/* ---------- HUD ---------- */
function hud() {
  $("#rWood").textContent = G.res.wood; $("#rFood").textContent = G.res.food; $("#rGold").textContent = G.res.gold;
  $("#rPop").textContent = `${G.pop}/${G.cap}`; $("#rHappy").textContent = G.happy; $("#rDay").textContent = G.day; $("#rDayLbl").textContent = t("day");
  $$("#toolbar button").forEach((b) => b.classList.toggle("na", b.dataset.t !== "bulldoze" && !afford(b.dataset.t)));
}
function renderToolbar() {
  const L = t("B");
  $("#toolbar").innerHTML = TYPES.map((k, n) => `<button data-t="${k}" class="${G.tool === k ? "on" : ""}" title="${esc(L[k][1])}"><i>${ICON[k]}</i>${esc(L[k][0])}<small>${Object.entries(COST[k]).map(([r, v]) => (r === "wood" ? "🪵" : "🪙") + v).join(" ") || "—"}</small></button>`).join("");
  $$("#toolbar button").forEach((b) => (b.onclick = () => selectTool(b.dataset.t)));
  hud();
}
function selectTool(k) { G.tool = k; $$("#toolbar button").forEach((b) => b.classList.toggle("on", b.dataset.t === k)); const L = t("B")[k]; $("#tip").textContent = `${ICON[k]} ${L[0]} — ${L[1]}`; tone([[700, 0.03]], "square", 0.04); }
function renderGoals() {
  $("#goals").innerHTML = D().goals.map((g, k) => { const [a, b] = goalProgress(g); return `<li class="${G.goalsDone[k] ? "done" : ""}"><span>${G.goalsDone[k] ? "✅" : "🎯"}</span><span>${esc(goalText(g))}</span><small>${Math.min(a, b)}/${b}</small></li>`; }).join("");
}
function pop(msg) { const el = $("#pop"); el.textContent = msg; el.classList.remove("on"); void el.offsetWidth; el.classList.add("on"); }
function renderStart() {
  const d = D();
  $("#sTown").textContent = "🏘️ " + d.townName; $("#townName").textContent = d.townName; $("#sIntro").textContent = d.intro;
  $("#srcTag").textContent = G.src === "ai" ? t("srcAI") : DEMO ? t("srcDemo") : t("srcPreset");
  const bn = t("biomeNames"); $("#biomes").innerHTML = BIOMES.filter((b) => d.biomes[b] > 0).map((b) => `<span style="background:${BTAG[b]}">${bn[b]} ${d.biomes[b]}</span>`).join("");
  $("#sGoals").innerHTML = d.goals.map((g) => `<li>${esc(goalText(g))} <small>🪙+${g.reward || 0}</small></li>`).join("");
}

/* ---------- 루프 ---------- */
const keys = new Set(); let last = 0;
function loop(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; G.frame++;
  if (G.phase === "play") {
    G.dayT += dt; if (G.dayT >= DAY_SEC) { G.dayT -= DAY_SEC; produce(); hud(); renderGoals(); }
    $("#rDayBar").style.width = (G.dayT / DAY_SEC) * 100 + "%";
    const sp = (420 / cam.z) * dt;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) cam.x -= sp; if (keys.has("ArrowRight") || keys.has("KeyD")) cam.x += sp;
    if (keys.has("ArrowUp") || keys.has("KeyW")) cam.y -= sp; if (keys.has("ArrowDown") || keys.has("KeyS")) cam.y += sp;
    clampCam(); updateVillagers(dt);
    for (const k of ["wood", "food", "gold"]) { if (G.flash[k] > 0) G.flash[k] -= dt; $("#r" + k[0].toUpperCase() + k.slice(1)).parentElement.classList.toggle("flash", G.flash[k] > 0); }
  } else if (G.phase === "menu") { cam.x = WPX / 2 + Math.sin(ts / 4000) * 60; cam.y = HPX / 2 - 10; }
  render(); requestAnimationFrame(loop);
}

/* ---------- 입력 ---------- */
const ptrs = new Map(); let down = null, pinch = null;
cv.addEventListener("pointermove", (e) => {
  const p = ptrs.get(e.pointerId);
  if (p) {
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()]; cam.z = pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d; if (down) down.m = 99; }
    else if (down && (down.m += Math.abs(dx) + Math.abs(dy)) > 6 && G.phase === "play") { cam.x -= dx / cam.z; cam.y -= dy / cam.z; }
    clampCam();
  }
  G.hover = tileAt(e.clientX, e.clientY);
});
cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); down = { m: 0, b: e.button }; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z }; } });
cv.addEventListener("pointerup", (e) => {
  ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
  if (down && down.m < 6 && ptrs.size === 0 && G.phase === "play") { const tl = tileAt(e.clientX, e.clientY); if (tl) build(down.b === 2 ? "bulldoze" : G.tool, tl[0], tl[1]); }
  if (!ptrs.size) down = null;
});
cv.addEventListener("pointerleave", () => (G.hover = null));
cv.addEventListener("contextmenu", (e) => e.preventDefault());
cv.addEventListener("wheel", (e) => { e.preventDefault(); const [wx, wy] = s2w(e.clientX, e.clientY); cam.z = clamp(cam.z * Math.exp(-e.deltaY * 0.0015), 1, 6); cam.x = wx - (e.clientX - VW / 2) / cam.z; cam.y = wy - (e.clientY - VH / 2) / cam.z; clampCam(); }, { passive: false });
addEventListener("keydown", (e) => {
  if (e.target.closest?.("input,select,dialog")) return; keys.add(e.code);
  if (e.code.startsWith("Arrow")) e.preventDefault();
  const n = "1234567890".indexOf(e.key); if (n >= 0 && G.phase === "play") selectTool(TYPES[n]);
  if (e.code === "KeyX" && G.phase === "play") selectTool("bulldoze");
});
addEventListener("keyup", (e) => keys.delete(e.code));
$("#zIn").onclick = () => { cam.z = clamp(cam.z * 1.3, 1, 6); };
$("#zOut").onclick = () => { cam.z = clamp(cam.z / 1.3, 1, 6); };

/* ---------- Gemini ---------- */
const GOAL_T = ["pop", "build", "res", "happy"], BUILD_T = TYPES.filter((x) => x !== "bulldoze" && x !== "road"), RES_T = ["wood", "food", "gold"];
const MAP_SCHEMA = {
  type: "OBJECT",
  properties: {
    townName: { type: "STRING" }, intro: { type: "STRING", description: "2문장" },
    biomes: { type: "OBJECT", properties: Object.fromEntries(BIOMES.map((b) => [b, { type: "INTEGER", minimum: 0, maximum: 6 }])), required: BIOMES },
    river: { type: "BOOLEAN" },
    start: { type: "OBJECT", properties: { wood: { type: "INTEGER" }, food: { type: "INTEGER" }, gold: { type: "INTEGER" } }, required: ["wood", "food", "gold"] },
    goals: { type: "ARRAY", minItems: 3, maxItems: 3, items: { type: "OBJECT", properties: { type: { type: "STRING", enum: GOAL_T }, b: { type: "STRING", enum: BUILD_T }, r: { type: "STRING", enum: RES_T }, n: { type: "INTEGER" }, reward: { type: "INTEGER" } }, required: ["type", "n", "reward"] } },
  },
  required: ["townName", "intro", "biomes", "river", "start", "goals"],
};
function normMap(m) {
  for (const b of BIOMES) m.biomes[b] = clamp(Math.round(+m.biomes?.[b] || 0), 0, 6);
  if (BIOMES.every((b) => !m.biomes[b])) m.biomes.grass = 4; if ((m.biomes.grass || 0) + (m.biomes.desert || 0) + (m.biomes.snow || 0) + (m.biomes.forest || 0) < 3) m.biomes.grass = 3;
  m.start = { wood: clamp(+m.start?.wood || 60, 30, 120), food: clamp(+m.start?.food || 30, 10, 80), gold: clamp(+m.start?.gold || 25, 10, 80) };
  m.goals = (m.goals || []).slice(0, 3).map((g) => {
    const type = GOAL_T.includes(g.type) ? g.type : "pop", o = { type, reward: clamp(+g.reward || 20, 5, 80) };
    if (type === "pop") o.n = clamp(+g.n || 24, 12, 60);
    if (type === "build") { o.b = BUILD_T.includes(g.b) ? g.b : "farm"; if (o.b === "mine" && !m.biomes.rock) o.b = "farm"; if (o.b === "dock" && !m.biomes.water && !m.river) o.b = "park"; o.n = clamp(+g.n || 2, 1, o.b === "tower" ? 1 : 6); }
    if (type === "res") { o.r = RES_T.includes(g.r) ? g.r : "gold"; o.n = clamp(+g.n || 100, 50, 300); }
    if (type === "happy") o.n = clamp(+g.n || 10, 5, 30);
    return o;
  });
  while (m.goals.length < 3) m.goals.push({ type: "pop", n: 20, reward: 20 });
  return m;
}
async function genMapAI() {
  if (DEMO) { const bt = $("#genBtn"); bt.disabled = true; $("#sIntro").textContent = t("generating"); setTimeout(() => { newTown(); toast(t("genDone", { n: D().townName })); bt.disabled = false; tone([[523, 0.08], [784, 0.12]]); }, 1100); return; }
  if (!S.key) { toast(t("needKey")); $("#keyBtn").click(); return; }
  const btn = $("#genBtn"); btn.disabled = true; $("#sIntro").textContent = t("generating");
  try {
    const theme = $("#themeIn").value.trim() || (S.lang === "ko" ? "강가의 평화로운 시골 마을" : "a peaceful riverside village");
    const m = await gemini(`Design the starting map for a 2:1 isometric pixel-art town builder. Theme: "${theme}".
biomes: relative weights 0-6 for grass, forest, desert, snow, water (lakes) and rock (rocky hills) that fit the theme. river: true if a river crosses the map.
start resources: wood 30-120, food 10-80, gold 10-80. goals: exactly 3 town goals that fit the theme and are achievable in ~10 minutes:
type pop (n=residents 12-60) | build (b=building, n=count) | res (r=wood/food/gold, n=amount) | happy (n=5-30), with a gold reward.
Buildings: house, farm, mill (lumber mill), well, market, park, mine (needs rock), dock (needs water), tower (clock tower, max 1).
Write townName and intro (2 sentences, evocative) in ${langName()}.`, MAP_SCHEMA, { temperature: 1 });
    G.data = normMap(m); G.src = "ai"; toast(t("genDone", { n: G.data.townName })); newTown();
  } catch (e) { toast(t("fail") + ": " + e.message); renderStart(); }
  btn.disabled = false;
}
const EV_T = ["festival", "merchant", "storm", "migrants", "harvest", "fire"];
const ADV_SCHEMA = {
  type: "OBJECT",
  properties: { title: { type: "STRING" }, advice: { type: "STRING" },
    event: { type: "OBJECT", properties: { type: { type: "STRING", enum: EV_T }, text: { type: "STRING" }, wood: { type: "INTEGER" }, food: { type: "INTEGER" }, gold: { type: "INTEGER" }, pop: { type: "INTEGER" }, happy: { type: "INTEGER" } }, required: ["type", "text", "wood", "food", "gold", "pop", "happy"] } },
  required: ["title", "advice", "event"],
};
function applyEvent(ev) {
  const c = (v, a, b) => clamp(Math.round(+v || 0), a, b);
  const e = { wood: c(ev.wood, -30, 40), food: c(ev.food, -30, 40), gold: c(ev.gold, -20, 40), pop: c(ev.pop, -4, 8), happy: c(ev.happy, -5, 6) };
  G.res.wood = Math.max(0, G.res.wood + e.wood); G.res.food = Math.max(0, G.res.food + e.food); G.res.gold = Math.max(0, G.res.gold + e.gold);
  G.cap += 0; G.pop = clamp(G.pop + e.pop, 0, Math.max(G.cap, G.pop + Math.max(0, e.pop))); G.bonusHappy = (G.bonusHappy || 0) + e.happy; recalc();
  const fx = Object.entries(e).filter(([, v]) => v).map(([k, v]) => `${{ wood: "🪵", food: "🌾", gold: "🪙", pop: "👪", happy: "😊" }[k]}${v > 0 ? "+" : ""}${v}`).join(" ");
  return fx;
}
function showAdvice(a) {
  const fx = applyEvent(a.event);
  $("#advice").classList.remove("muted");
  $("#advice").innerHTML = `<b>${esc(a.title)}</b>${esc(a.advice)}<div class="ev"><b>${t("evNames")[a.event.type] || "📜"}</b>${esc(a.event.text)}<br><small>${fx}</small></div>`;
  pop(t("evNames")[a.event.type] || "📜"); tone([[523, 0.08], [440, 0.08], [659, 0.15]], "triangle", 0.1);
  checkGoals(); hud();
}
async function advisor() {
  if (G.phase !== "play") return;
  if (DEMO) { const L = I18N[S.lang].demoAdvice; showAdvice(JSON.parse(JSON.stringify(L[G.advIdx++ % L.length]))); return; }
  if (!S.key) { toast(t("needKey")); $("#keyBtn").click(); return; }
  const btn = $("#advBtn"); btn.disabled = true; $("#advice").textContent = t("consulting");
  try {
    const d = D(), bio = {}; G.map.forEach((b) => (bio[b] = (bio[b] || 0) + 1));
    const state = { town: d.townName, day: G.day, resources: G.res, population: G.pop, housingCap: G.cap, happiness: G.happy, buildings: counts(), mapTiles: bio, lastDayIncome: G.lastGain || null,
      goals: d.goals.map((g, k) => ({ goal: goalText(g), progress: goalProgress(g).join("/"), done: !!G.goalsDone[k] })) };
    const a = await gemini(`You are the witty royal advisor of a small pixel-art town in an isometric town builder. Look at the town state (JSON) and:
1) title + advice: 2-3 sentences of concrete, actionable advice using the real numbers (which building to build next and where: forests for mills, water for farms/docks, rock for mines).
2) event: one random event that fits the town's situation and theme (festival, merchant, storm, migrants, harvest, fire) with a short story text and resource changes
   (wood/food/gold between -30 and 40, pop -4..8, happy -5..6). Keep it balanced: mostly helpful, sometimes a small setback.
Write title, advice and event.text in ${langName()}.\n${JSON.stringify(state)}`, ADV_SCHEMA, { temperature: 0.9 });
    if (!EV_T.includes(a.event?.type)) a.event = { ...(a.event || {}), type: "festival" };
    showAdvice(a);
  } catch (e) { $("#advice").textContent = t("fail") + ": " + e.message; }
  btn.disabled = false;
}

/* ---------- 시작 ---------- */
function newTown() {
  genMap(); renderStart();
  const d = D(); G.res = { ...d.start }; G.pop = 0; G.cap = 0; G.happy = 0; G.day = 1; G.dayT = 0; G.goalsDone = []; G.villagers = []; G.smoke = []; G.puffs = []; G.completed = false; G.bonusHappy = 0; G.advIdx = 0;
  cam.z = Math.max(1.4, Math.min(VW / (WPX * 0.9), VH / (HPX * 0.9))); cam.x = WPX / 2; cam.y = HPX / 2;
}
function startGame() {
  G.phase = "play"; $("#startScr").hidden = true; $("#hud").hidden = false; $("#endScr").hidden = true;
  $("#advice").innerHTML = esc(t("adviceEmpty")); $("#advice").classList.add("muted");
  // 시작 선물: 중앙에 집 한 채 + 길
  const c = N / 2; G.bld[c * N + c] = "house"; G.bld[c * N + c + 1] = "road"; G.bld[(c + 1) * N + c + 1] = "road"; G.pop = 2; drawTerrain(); recalc();
  cam.z = Math.max(2, Math.min(4, VW / 420)); const [x, y] = tc(c, c); cam.x = x; cam.y = y;
  renderToolbar(); selectTool("house"); renderGoals(); hud();
}
$("#startBtn").onclick = () => { tone([[523, 0.08], [659, 0.1]]); startGame(); };
$("#genBtn").onclick = genMapAI;
$("#advBtn").onclick = advisor;
$("#contBtn").onclick = () => ($("#endScr").hidden = true);
$("#newBtn").onclick = () => { $("#endScr").hidden = true; $("#hud").hidden = true; $("#startScr").hidden = false; G.phase = "menu"; newTown(); };

setupChrome({ onLang: () => { renderStart(); if (G.phase === "play") { renderToolbar(); selectTool(G.tool); renderGoals(); } } });
resize(); newTown();
if (DEMO) toast(t("demoOn"));
requestAnimationFrame(loop);

// 녹화·테스트용 훅
window.__town = { G, cam, tc, w2s, build, selectTool, advisor, produce, counts,
  tileScreen: (i, j) => { const [x, y] = tc(i, j); return w2s(x, y); },
  findSpot(type, ci = N / 2, cj = N / 2, skip = 0) { const L = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (canBuild(type, i, j)) L.push([Math.hypot(i - ci, j - cj) + (type === "farm" && isWet(i, j) ? -3 : 0) + (type === "mill" ? -nb8(i, j).filter(([, , tt]) => tt === "forest").length : 0), i, j]); L.sort((a, b) => a[0] - b[0]); return L[skip] ? [L[skip][1], L[skip][2]] : null; } };
