// [팀원 4 전용] 추첨과 일정 변경. 화면 코드는 여기에 넣지 마세요.
const HOURS = { "반나절": 300, "당일": 840, "1박 2일": 2160 };
const BUDGETS = { "5만원": 50000, "10만원": 100000, "20만원": 200000, "30만원": 300000 }; // 교통비, 식비, 숙소비 포함
const LODGING = 60000, MEAL = 10000, LOCAL = 6000; // 1박 숙소비, 한 끼, 하루 현지 교통비 어림값
const RAD = Math.PI / 180;
// 두 지점의 직선거리(m)
function distance(a, b) {
  const x = (b.lng - a.lng) * RAD * Math.cos((a.lat + b.lat) / 2 * RAD), y = (b.lat - a.lat) * RAD;
  return Math.sqrt(x * x + y * y) * 6371000;
}
// 이동 시간 어림값(분). 가까우면 걷고, 멀면 대중교통으로 계산. 실제 길찾기 결과가 아닙니다.
function moveTime(a, b) {
  const km = distance(a, b) / 1000 * 1.3;
  return Math.ceil(km <= 1.6 ? km * 14 : 16 + km * 4);
}

// 출발지에서 도시까지 시간(분)과 편도 요금(원). 직선거리로 어림한 값이며 실제 차편이 아닙니다.
function travel(from, region) {
  const km = distance(from, region.station) / 1000;
  if (km < 30) return { min: Math.ceil(10 + km * 3.5), fare: 1500 + Math.round(km / 10) * 500 };
  const viaSeoul = [from, region.station].some((p) => distance(p, START) < 60000); // 서울을 오가는 기차가 아니면 더 오래 걸린다고 봄
  return { min: Math.ceil((60 + km * .5) * (viaSeoul ? 1 : 1.4) / 10) * 10, fare: Math.max(5000, Math.round(km * .185) * 1000) };
}
// 장소 비용을 뺀 나머지 비용(원)과,
// 도시에 도착하는 시각, 그 도시를 떠나야 하는 시각, 현지에서 쓸 수 있는 돈
function costs(c, region) {
  const days = c.time === "1박 2일" ? 2 : 1;
  return { fare: travel(c.from, region).fare * 2, local: LOCAL * days, meals: c.time === "반나절" ? 0 : MEAL * (days === 2 ? 3 : 1), lodging: days === 2 ? LODGING : 0 };
}
function limits(c, region) {
  const start = toMin(c.start), go = travel(c.from, region), night = c.time === "1박 2일", x = costs(c, region);
  return { clock: start + go.min, end: night ? 22 * 60 : Math.min(start + HOURS[c.time], 23 * 60 + 30) - go.min, money: BUDGETS[c.budget] - x.fare - x.local - x.meals - x.lodging };
}
const regionOf = (route) => REGIONS.find((r) => r.id === (route[0] || {}).region) || REGIONS[0];
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toTime = (n) => String(Math.floor(n / 60) % 24).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const stay = (p, c) => (c.pace === "부지런하게" ? Math.round(p.minutes * 0.7) : p.minutes);
const liked = (p, c) => p.tags.some((t) => c.tastes.includes(t));

// count곳을 순서대로 고르는 모든 방법 중, 예산·시간·영업시간에 맞는 것만 반환
function findRoutes(pool, count, from, clock, end, money, c, home) {
  if (count === 0) return clock + moveTime(from, home) <= end ? [[]] : []; // 역으로 돌아올 시간까지 확인
  const out = [];
  for (const p of pool) {
    const arrive = clock + moveTime(from, p);
    const leave = arrive + stay(p, c);
    if (p.cost > money || arrive < p.open * 60 || leave > p.close * 60) continue;
    const rest = findRoutes(pool.filter((q) => q !== p), count - 1, p, leave, end, money - p.cost, c, home);
    for (const r of rest) out.push([p, ...r]);
  }
  return out;
}

// 여행 날짜에 여는 곳인지, 싫어하는 특징은 없는지
const usable = (p, c) => !p.closed.includes(new Date(c.date + "T12:00").getDay()) && !p.avoid.some((a) => c.avoid.includes(a));

// 조건 → 한 도시의 장소 3곳. 맞는 곳이 없으면 null
function drawPlaces(c) {
  const cities = REGIONS.map((region) => {
    const t = limits(c, region), pool = PLACES.filter((p) => p.region === region.id && usable(p, c));
    return findRoutes(pool, 3, region.station, t.clock, t.end, t.money, c, region.station);
  }).filter((all) => all.length);
  if (!cities.length) return null;
  const all = pickOne(cities); // 도시마다 뽑힐 확률이 같음
  // 취향 2곳 + 의외 1곳을 먼저 찾고, 없으면 가능한 것 중에서 뽑기
  const best = all.filter((r) => liked(r[0], c) && liked(r[1], c) && !liked(r[2], c));
  return pickOne(best.length ? best : all);
}

// 하나만 풀었을 때 실제로 티켓이 나오는 조건만 제안
function suggestRelax(c) {
  const tries = [];
  ["20만원", "30만원"].filter((b) => BUDGETS[b] > BUDGETS[c.budget]).forEach((b) => tries.push({ label: "예산을 " + b + "으로", now: "지금은 " + c.budget, change: { budget: b } }));
  if (c.time !== "당일") tries.push({ label: "당일치기로", now: "지금은 " + c.time, change: { time: "당일" } });
  if (c.pace !== "부지런하게") tries.push({ label: "조금 부지런하게", now: "머무는 시간을 줄여요", change: { pace: "부지런하게" } });
  c.avoid.forEach((a) => tries.push({ label: a + "도 괜찮아요", now: "지금은 제외", change: { avoid: c.avoid.filter((x) => x !== a) } }));
  if (c.start !== "09:00") tries.push({ label: "오전 9시에 출발", now: "지금은 " + c.start, change: { start: "09:00" } });
  return tries.filter((t) => drawPlaces({ ...c, ...t.change }));
}

// 직접 쓴 말 → 상황. 나중에 이 함수만 AI 호출로 바꾸면 됩니다.
function readSituation(text) {
  if (/발|다리|힘들|피곤|지쳐|지쳤/.test(text)) return "힘들어";
  if (/배고|배가 고|먹고/.test(text)) return "배고파";
  if (/비|눈 와|눈이|젖|추워|춥/.test(text)) return "비 와";
  return null;
}

// 상황에 맞게 남은 장소만 교체. { ok, route, message }
function changePlan(trip, situation) {
  const c = trip.conditions;
  const done = trip.route.slice(0, trip.at + 1);
  const left = trip.route.length - done.length;
  if (!left) return { ok: false, route: trip.route, message: "이미 마지막 장소예요." };
  const region = regionOf(trip.route), home = region.station, lim = limits(c, region);
  const clock = done.reduce((t, p, i) => t + moveTime(done[i - 1] || home, p) + stay(p, c), lim.clock);
  const money = lim.money - done.reduce((s, p) => s + p.cost, 0);
  const pool = PLACES.filter((p) => p.region === region.id && !done.includes(p) && usable(p, c));
  const fits = {
    "비 와": (r) => r.every((p) => p.indoor),
    "힘들어": (r) => r[0].rest && !r[0].avoid.includes("오래 걷기"),
    "배고파": (r) => r[0].tags.includes("먹거리")
  }[situation];
  const now = trip.route.slice(trip.at + 1);
  if (fits(now)) return { ok: true, route: trip.route, message: "다음 장소가 이미 잘 맞아요. 그대로 가도 괜찮아요." };
  const routes = findRoutes(pool, left, done[done.length - 1] || home, clock, lim.end, money, c, home).filter(fits);
  if (!routes.length) return { ok: false, route: trip.route, message: "남은 예산과 시간에 맞는 곳이 없어요. 일정은 그대로예요." };
  const said = { "비 와": "실내로 바꿨어요.", "힘들어": "쉴 수 있는 곳으로 바꿨어요.", "배고파": "먹을 수 있는 곳을 먼저 넣었어요." };
  return { ok: true, route: [...done, ...pickOne(routes)], message: said[situation] + " 어디인지는 아직 비밀이에요." };
}
