// [팀원 2 전용] 여행 준비: 예산안과 떠나기 전 확인
// 금액은 모두 한 사람 기준 어림값입니다. 계산 기준은 draw.js의 costs()에 있습니다.
// 출발할 수 있는 주요 기차역(대략적인 위치). 첫 번째가 처음 값
const STATIONS = {
  "수도권": [["서울역", 37.5547, 126.9707], ["용산역", 37.5299, 126.9648], ["청량리역", 37.5802, 127.0479], ["수서역", 37.4874, 127.1015], ["광명역", 37.4165, 126.8849], ["수원역", 37.2659, 126.9999]],
  "강원": [["춘천역", 37.8848, 127.7170], ["강릉역", 37.7637, 128.8990]],
  "충청": [["천안아산역", 36.7946, 127.1045], ["오송역", 36.6200, 127.3275], ["대전역", 36.3324, 127.4345]],
  "전라": [["익산역", 35.9403, 126.9464], ["전주역", 35.8497, 127.1617], ["광주송정역", 35.1376, 126.7910], ["목포역", 34.7911, 126.3866], ["순천역", 34.9457, 127.5033], ["여수엑스포역", 34.7530, 127.7480]],
  "경상": [["동대구역", 35.8795, 128.6285], ["포항역", 36.0717, 129.3420], ["경주역", 35.7983, 129.1389], ["울산역", 35.5515, 129.1386], ["부산역", 35.1151, 129.0413], ["창원중앙역", 35.2415, 128.7010], ["진주역", 35.1508, 128.1180]]
};
const stationOf = (name) => { const [n, lat, lng] = Object.values(STATIONS).flat().find((x) => x[0] === name) || STATIONS["수도권"][0]; return { name: n, lat, lng }; };
const stationList = (now) => Object.entries(STATIONS).map(([area, list]) => `<optgroup label="${area}">${list.map(([n]) => `<option${n === now ? " selected" : ""}>${n}</option>`).join("")}</optgroup>`).join("");
const Prep = {
  // 티켓에 나오는 준비 과정: 1 도시만 열기, 2 기차표와 숙소 찾기, 3 예산 확정
  budget(c, route) {
    return `${s.started ? "" : s.city ? this.checks(c, route, s.prep || []) : `<section class="bill"><h2>기차표와 숙소부터 정할까요?</h2><p>도시만 먼저 열어서 실제 표와 숙소를 찾아볼 수 있어요. 들를 장소 세 곳은 계속 비밀이에요.</p><button class="chip" data-do="openPrep" style="width:100%">${icon("train")}도시만 열고 표와 숙소 찾기</button></section>`}
      ${this.bill(c, route)}${this.days(c, route)}`;
  },
  // 계산. 직접 적은 금액(c.real)이 있으면 어림값 대신 씀
  sum(c, route) {
    const x = costs(c, regionOf(route)), real = c.real || {}, spots = route.reduce((n, p) => n + p.cost, 0), night = isNight(c);
    const inside = Math.min(MEALS[c.time], route.filter((p) => p.tags.includes("먹거리") && p.cost >= 8000).length), out = MEALS[c.time] - inside; // 찾아갈 곳에서 먹는 끼니는 두 번 세지 않음
    const meals = real.meals !== undefined ? real.meals : out * MEAL, total = x.fare + x.local + spots + meals + x.lodging;
    const rows = [["fare", "왕복 교통비", x.fare], ["local", "현지 교통비", x.local], ["", "찾아갈 곳 3곳의 식사와 이용료", spots], ["meals", "그 밖의 식사 " + out + "끼", meals], ...(night ? [["lodging", "숙소 1박, " + innKind(c), x.lodging]] : [])];
    return { rows, total, left: BUDGETS[c.budget] - total, night };
  },
  bill(c, route) {
    const { rows, total, left, night } = this.sum(c, route), real = c.real || {}, box = "display:inline-block;width:112px;height:44px;padding:0 10px;text-align:right;font-weight:500";
    return `<section class="bill"><h2>금액을 눌러 예산을 수정할 수 있어요</h2><table><tbody>${rows.map(([id, name, v]) => `<tr><th scope="row">${name}<small id="mark-${id}" style="display:block">${id ? (real[id] !== undefined ? "직접 적은 금액" : "어림값") : "비밀이라 고칠 수 없어요"}</small></th><td>${id ? `<input data-cost="${id}" type="text" inputmode="numeric" autocomplete="off" maxlength="11" aria-label="${name} 금액" value="${v.toLocaleString()}" style="${box}">원` : v ? won(v) : "무료"}</td></tr>`).join("")}</tbody>
      <tfoot><tr><th scope="row">합계</th><td id="bill-total">${won(total)}</td></tr><tr><th scope="row" id="bill-name">${this.leftName(left)}</th><td id="bill-left">${won(Math.abs(left))}</td></tr></tfoot></table>
      <small>${distance(c.from, START) < 60000 && regionOf(route).id !== "seoul" ? "KTX 일반실 요금(할인 전)과 " : ""}한 끼 ${won(MEAL)}을 기준으로 계산했어요.${night ? " 숙소비는 혼자 묵을 때의 어림값이에요." : ""} 칸을 비우면 어림값으로 돌아가요.</small></section>`;
  },
  // 숙소 이름이나 주소로 위치 찾기 (OpenStreetMap Nominatim). 버튼을 누를 때만 물어보고, 입력 중에는 묻지 않음
  finding: false, said: "", last: 0,
  async findInn() {
    const name = (s.c.innName || "").trim(), city = region();
    if (this.finding || Date.now() - this.last < 1500) return;
    if (name.length < 2) { this.said = "숙소 이름이나 주소를 먼저 적어주세요."; return render(); }
    this.finding = true; this.said = ""; this.last = Date.now(); render();
    let hit = null, fail = false;
    try {
      const st = city.station, box = [st.lng - .4, st.lat + .35, st.lng + .4, st.lat - .35].map((n) => n.toFixed(3)).join(",");
      const res = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=kr&accept-language=ko&limit=5&bounded=1&viewbox=" + box + "&q=" + encodeURIComponent(name), { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error("지도 검색 오류 " + res.status);
      hit = (await res.json()).map((x) => ({ lat: Number(x.lat), lng: Number(x.lon), address: String(x.display_name || "").split(",").slice(0, 4).join(",") })).find((x) => x.lat && x.lng && distance(x, st) < 40000);
    } catch (e) { fail = true; }
    this.finding = false;
    if (region().id !== city.id || (s.c.innName || "").trim() !== name) return render(); // 찾는 사이 바뀌었으면 버림
    if (hit) s.c.innAt = { region: city.id, name, lat: hit.lat, lng: hit.lng, address: hit.address };
    else this.said = fail ? "지금은 지도 검색이 안 돼요. " + INN_AT[city.id].name + " 근처로 안내할게요." : "지도에서 찾지 못했어요. 도로명 주소로 다시 찾아보세요.";
    render();
  },
  // 첫날 마지막 장소와 둘째 날 장소 양쪽에서 가까운 숙소 세 곳. 장소 이름은 알려주지 않음
  picks: [], picksFor: "", looking: false,
  tripKey: () => s.ids.join() + innKind(s.c),
  async nearInns() {
    if (this.looking || Date.now() - this.last < 1500) return;
    const key = this.tripKey(), city = region(), [, a, b] = route(), kinds = innKind(s.c) === "게스트하우스" ? ["guest house", "hostel", "hotel"] : ["hotel", "motel"];
    this.looking = true; this.picks = []; this.picksFor = key; this.said = ""; render();
    const pad = .02, box = [Math.min(a.lng, b.lng) - pad, Math.max(a.lat, b.lat) + pad, Math.max(a.lng, b.lng) + pad, Math.min(a.lat, b.lat) - pad].map((n) => n.toFixed(4)).join(",");
    const found = new Map(); let fail = false;
    for (const kind of kinds) { // 세 곳이 모일 때까지만, 1초 넘게 띄워서 차례로 물어봄
      if (found.size >= 3) break;
      const wait = this.last + 1200 - Date.now(); if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
      this.last = Date.now();
      try {
        const res = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=kr&accept-language=ko&limit=30&bounded=1&viewbox=" + box + "&amenity=" + encodeURIComponent(kind), { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error("지도 검색 오류 " + res.status);
        (await res.json()).forEach((x) => {
          const p = { name: String(x.name || "").trim().slice(0, 30), lat: Number(x.lat), lng: Number(x.lon), address: String(x.display_name || "").split(",").slice(0, 4).join(",") };
          if (p.name && p.lat && p.lng && ["hotel", "motel", "hostel", "guest_house"].includes(x.type)) found.set(p.name, { ...p, far: (distance(p, a) + distance(p, b)) / 2 });
        });
      } catch (e) { fail = true; break; }
      if (this.tripKey() !== key) break;
    }
    this.looking = false;
    if (this.tripKey() === key && region().id === city.id) {
      this.picks = [...found.values()].sort((x, y) => x.far - y.far).slice(0, 3);
      if (!this.picks.length) this.said = fail ? "지금은 추천을 불러오지 못했어요. 여기어때에서 찾아보세요." : "가까운 숙소를 지도에서 찾지 못했어요. 여기어때에서 찾아보세요.";
    }
    render();
  },
  pickInn(i) {
    const p = this.picks[i]; if (!p || this.picksFor !== this.tripKey()) return;
    s.c.innName = p.name; s.c.innAt = { region: region().id, name: p.name, lat: p.lat, lng: p.lng, address: p.address }; this.said = ""; render();
  },
  suggest(c) {
    const list = this.picksFor === this.tripKey() ? this.picks : [], km = (m) => (m < 1000 ? Math.round(m / 100) * 100 + "m" : (m / 1000).toFixed(1) + "km");
    return `<button class="pick" data-do="nearInns" style="width:100%;justify-content:center"${this.looking ? " disabled" : ""}>${icon("spark")}${this.looking ? "가까운 숙소를 찾는 중" : "들를 곳과 가까운 숙소 추천"}</button>
      ${list.length ? `<div class="picks" style="display:grid;grid-template-columns:1fr;gap:8px;padding:0;border:0" role="group" aria-label="추천 숙소">${list.map((p, i) => `<button class="pick" aria-pressed="${!!c.innAt && c.innAt.lat === p.lat && c.innAt.lng === p.lng}" data-do="pickInn" data-value="${i}" style="width:100%"><span>${esc(p.name)}<small>들를 두 곳에서 평균 ${km(p.far)}</small></span></button>`).join("")}</div><small>거리만 보고 골랐어요. 가격, 후기, 빈방은 여기어때에서 확인하세요.</small>` : ""}`;
  },
  // 여기어때 검색 결과로 연결. 동네, 떠나는 날부터 1박, 한 명이 미리 들어감
  stays(c, town) {
    const out = new Date(c.date + "T12:00Z"); out.setUTCDate(out.getUTCDate() + 1);
    return "https://www.yeogi.com/domestic-accommodations?keyword=" + encodeURIComponent(town) + "&checkIn=" + c.date + "&checkOut=" + out.toISOString().slice(0, 10) + "&personal=1&freeForm=true";
  },
  leftName: (left) => (left < 0 ? "예산에서 넘는 돈" : "남는 비상금"),
  // 금액을 적는 동안 화면 전체를 다시 그리지 않고 합계만 바꿈 (키보드가 닫히지 않게)
  type(box) {
    const id = box.dataset.cost, text = box.value.replace(/[^0-9]/g, "").slice(0, 8);
    s.c.real = { ...(s.c.real || {}) }; if (text) s.c.real[id] = Number(text); else delete s.c.real[id];
    box.value = text ? Number(text).toLocaleString() : "";
    const { total, left } = this.sum(s.c, route()), put = (at, v) => { const e = document.getElementById(at); if (e) e.textContent = v; };
    put("mark-" + id, text ? "직접 적은 금액" : "어림값"); put("bill-total", won(total)); put("bill-name", this.leftName(left)); put("bill-left", won(Math.abs(left)));
  },
  actions: { findInn: () => Prep.findInn(), nearInns: () => Prep.nearInns(), pickInn: (v) => Prep.pickInn(Number(v)), openPrep: () => { s.city = 1; render(); const h = document.querySelector(".prep"); if (h) h.scrollIntoView({ block: "center" }); } },
  // 이름을 가린 일정표. 1박 2일이면 숙소를 거쳐 둘째 날로 이어짐
  days(c, route) {
    const said = { city: "도시 도착", inn: "숙소 도착, " + innKind(c), morning: "숙소에서 출발", home: "출발지에 돌아옴" }, rows = schedule(c, route), nth = ["첫 번째 장소", "두 번째 장소", "세 번째 장소"];
    const table = (day) => `<table><tbody>${rows.filter((r) => r.day === day).map((r) => `<tr><th scope="row">${said[r.what] || nth[r.what]}</th><td>${toTime(Math.round(r.at / 10) * 10)}쯤</td></tr>`).join("")}</tbody></table>`;
    return `<section class="bill"><h2>${isNight(c) ? "첫째 날" : "하루 일정"}, 어림값</h2>${table(1)}</section>${isNight(c) ? `<section class="bill"><h2>둘째 날</h2>${table(2)}</section>` : ""}`;
  },
  // 도시를 연 뒤에만 보임. 앱이 빈자리를 아는 것은 아니므로 직접 확인하고 표시하게 함
  checks(c, route, done) {
    const r = regionOf(route), st = r.station, near = distance(c.from, st) < 30000, map = (w) => "https://map.kakao.com/link/search/" + encodeURIComponent(w), web = (w) => "https://search.naver.com/search.naver?query=" + encodeURIComponent(w);
    const start = REGIONS.find((x) => distance(c.from, x.station) < 60000), area = INN_AT[r.id].name, town = area.startsWith(r.name) ? area : r.name + " " + area;
    const list = [
      near ? ["go", "가는 길", [["대중교통 길찾기", "https://map.kakao.com/link/to/" + encodeURIComponent(st.name) + "," + st.lat + "," + st.lng]]]
        : ["go", "왕복 기차표", [["요금과 시간표", web((c.from.name !== "현위치" ? c.from.name + " " : start ? start.name + " " : "") + st.name + " 기차 시간표 요금")], ["코레일 예매", "https://www.korail.com"]]],
      ...(isNight(c) ? [["stay", "숙소, " + area + " 근처", [["여기어때에서 찾기", this.stays(c, c.innAt ? (c.innAt.name.includes(r.name) ? "" : r.name + " ") + c.innAt.name : town)], ["지도에서 보기", map(town + " " + innKind(c))]]]] : [])
    ];
    return `<section class="prep"><h2>떠나기 전에 확인</h2>${list.map(([id, name, links]) => `<div><p><b>${name}</b>${links.map(([label, url]) => `<a style="margin-right:14px" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`).join("")}</p><button class="chip" aria-pressed="${done.includes(id)}" aria-label="${name} 확인함" data-do="prep" data-value="${id}">${done.includes(id) ? "확인함" : "확인 전"}</button></div>`).join("")}
      ${isNight(c) ? `${this.suggest(c)}<label style="display:grid;gap:6px;font-size:13px">예약한 숙소 이름<input id="inn-name" maxlength="30" autocomplete="off" placeholder="정했으면 적어주세요" value="${esc(c.innName || "")}"></label><button class="pick" data-do="findInn" style="width:100%;justify-content:center"${this.finding ? " disabled" : ""}>${icon("pin")}${this.finding ? "찾는 중" : "지도에 표시"}</button><small id="inn-said" aria-live="polite">${esc(this.said || (c.innAt ? "지도에 표시했어요: " + c.innAt.address : "이름으로 못 찾으면 도로명 주소를 적어보세요."))}</small>` : ""}
      <small>${s.started ? "" : "찾은 금액은 아래 예산안에 적어주세요. "}${list.every((x) => done.includes(x[0])) ? "모두 확인했어요. 이제 떠나면 돼요!" : "빈자리는 앱이 알 수 없어요. 열어서 확인한 뒤 표시해 주세요."}</small></section>`;
  }
};
document.addEventListener("input", (e) => {
  if (e.target.dataset.cost) Prep.type(e.target); else if (e.target.id === "inn-name") { s.c.innName = e.target.value; s.c.innAt = null; Prep.said = ""; const m = document.getElementById("inn-said"); if (m) m.textContent = "이름을 다 적고 '지도에 표시'를 눌러주세요."; } else return;
  save();
});

// 가는 방법: 걷기, 버스, 택시. 목적지 이름은 끝까지 숨김
const Guide = {
  way: "", key: "", road: null, asked: 0, // 고른 방법, 안내 중인 곳, 받은 길, 마지막으로 길을 물은 시각
  WALK: 1600, GATE: 150, // 이보다 가까우면 걷기 추천(m), 목적지에서 이만큼 앞을 "안개 입구"로 씀(m)
  secret: () => !needInn(), // 숙소는 비밀이 아님
  here: () => World.pos || lastSpot(),
  far(to) { return distance(this.here(), to) * 1.3; }, // 길 따라 가는 거리 어림값(m)
  // 새 목적지면 처음부터 다시
  sync(to) {
    const key = [to.lat, to.lng, s.at, !!s.slept].join();
    if (key !== this.key) { this.key = key; this.road = null; this.asked = 0; this.way = this.far(to) <= this.WALK ? "걷기" : "버스"; }
  },
  // 목적지보다 조금 앞의 길 위. 지도 앱에 이 점을 넘겨서 목적지를 숨김
  gate(to) {
    if (!this.secret()) return to;
    let left = this.GATE; const road = this.road && this.road.length > 2 ? this.road : [this.here(), to];
    for (let i = road.length - 1; i > 0; i--) {
      const a = road[i], b = road[i - 1], d = distance(a, b);
      if (d >= left) return { lat: a.lat + (b.lat - a.lat) * left / d, lng: a.lng + (b.lng - a.lng) * left / d };
      left -= d;
    }
    return road[0];
  },
  bus(to) {
    const a = this.here(), b = this.gate(to), at = (n, p) => encodeURIComponent(n) + "," + p.lat.toFixed(5) + "," + p.lng.toFixed(5);
    return "https://map.kakao.com/link/by/traffic/" + at("지금 있는 곳", a) + "/" + at(this.secret() ? "안개 입구" : "숙소 근처", b);
  },
  // 서울 중형택시 낮 요금(1.6km까지 4,800원, 131m마다 100원)으로 어림. 다른 도시는 조금 다를 수 있음
  taxi(to) { const m = this.far(to); return { min: Math.max(3, Math.round(4 + m / 400)), won: Math.round((4800 + Math.max(0, m - 1600) / 131 * 100) / 100) * 100 }; },

  box(to) {
    this.sync(to);
    if (this.far(to) > 80000) return `<small>지금 위치에서 너무 멀어요. ${region().name}에 도착하면 걷기, 버스, 택시로 가는 방법을 알려드려요.</small>`;
    this.load(to);
    const m = this.far(to), t = this.taxi(to), best = m <= this.WALK ? "걷기" : "버스", info = { "걷기": "약 " + Math.max(1, Math.round(m / 70)) + "분", "버스": "카카오맵", "택시": "약 " + t.min + "분" };
    return `<div style="display:grid;gap:12px"><div class="picks three" role="group" aria-label="가는 방법">${Object.keys(info).map((w) => `<button class="pick" aria-pressed="${this.way === w}" data-do="way" data-value="${w}"><span>${w}${w === best ? " 추천" : ""}<small>${info[w]}</small></span></button>`).join("")}</div>
      ${this.way === "걷기" ? `<p id="turn" aria-live="polite" style="font-weight:700">${this.turn(to)}</p>`
      : this.way === "버스" ? `<a class="chip" id="bus" style="display:flex;align-items:center;justify-content:center;color:inherit;text-decoration:none" href="${esc(this.bus(to))}" target="_blank" rel="noopener">버스 번호와 정류장 보기</a><small>${this.secret() ? "목적지 대신 조금 앞의 '안개 입구'까지만 알려줘요. 거기부터는 앱의 화살표를 따라오세요." : s.c.innAt ? "숙소까지 안내해요." : "숙소가 모인 동네까지 안내해요."}</small>`
      : `<button class="chip" data-do="driver" style="width:100%">${icon("lock")}기사님께 보여주기</button><small>약 ${won(t.won)}, 어림값이에요. ${this.secret() ? "화면을 보지 말고 기사님께 건네주세요. 이름은 기사님만 봐요." : "기사님께 숙소 위치를 보여주세요."}</small>`}</div>`;
  },
  // 길을 받아 두기. 못 받으면 화살표만 씀
  load(to) {
    if (this.road || World.walking || performance.now() - this.asked < 20000 && this.asked) return;
    this.asked = performance.now(); const key = this.key, from = { lat: this.here().lat, lng: this.here().lng };
    World.path(from, to).then((road) => { if (key !== this.key) return; this.road = road.length > 2 ? road : []; this.update(); });
  },
  // 받은 길에서 지금 위치와 가장 가까운 점. i: 그 점이 있는 구간의 시작 번호
  onRoad() {
    const pos = this.here(), k = Math.cos(pos.lat * RAD); let best = { i: 0, at: pos, near: Infinity };
    this.road.forEach((b, j) => {
      if (!j) return; const a = this.road[j - 1], x = (b.lng - a.lng) * k, y = b.lat - a.lat, size = x * x + y * y;
      const f = size ? Math.max(0, Math.min(1, ((pos.lng - a.lng) * k * x + (pos.lat - a.lat) * y) / size)) : 0;
      const at = { lat: a.lat + y * f, lng: a.lng + (b.lng - a.lng) * f }, near = distance(at, pos);
      if (near < best.near) best = { i: j - 1, at, near };
    });
    return best;
  },
  // 가장 가까운 길 위의 점에서 다음에 꺾는 곳까지
  turn(to) {
    if (!this.road) return "길을 찾고 있어요.";
    if (!this.road.length) return "길 안내를 받지 못했어요. 화살표 방향으로 걸어주세요.";
    const { i, at, near } = this.onRoad(), road = [...this.road.slice(0, i + 1), at, ...this.road.slice(i + 1)];
    if (near > 80) return "안내하던 길에서 벗어났어요. 화살표를 보고 걸어주세요.";
    const angle = (a, b) => Math.atan2((b.lng - a.lng) * Math.cos(a.lat * RAD), b.lat - a.lat) / RAD;
    // 20m 앞뒤 방향을 비교해서 짧게 휘는 길은 꺾는 것으로 보지 않음
    const step = (k, way) => { let d = 0, j = k; while (road[j + way] && d < 20) { d += distance(road[j], road[j + way]); j += way; } return road[j]; };
    const long = (m) => (m < 1000 ? Math.round(m / 10) * 10 + "m" : (m / 1000).toFixed(1) + "km");
    let gone = 0;
    for (let k = i + 2; k < road.length - 1; k++) {
      gone += distance(road[k - 1], road[k]);
      const turn = ((angle(road[k], step(k, 1)) - angle(step(k, -1), road[k]) + 540) % 360) - 180;
      if (Math.abs(turn) > 45 && gone > 12) return (gone < 30 ? "곧 " : "약 " + long(gone) + " 간 뒤 ") + (turn > 0 ? "오른쪽" : "왼쪽") + "으로 꺾으세요.";
    }
    const left = road.slice(i + 2).reduce((d, p, k) => d + distance(road[i + 1 + k], p), 0);
    return left < 60 ? "거의 다 왔어요. 주변을 둘러보세요." : "약 " + long(left) + " 쭉 가면 돼요.";
  },
  // 위치가 바뀔 때마다 글자와 주소만 바꿈
  update() {
    if (s.screen !== "trip" || s.city !== 2) return; const to = goal(); if (!to) return;
    this.sync(to);
    if (this.far(to) > 80000) return;
    if (this.road && this.road.length > 2 && !World.walking && this.onRoad().near > 80) this.road = null; // 길을 벗어나면 다시 물음
    this.load(to);
    const t = document.getElementById("turn"), b = document.getElementById("bus"), say = t && this.turn(to);
    if (t && t.textContent !== say) t.textContent = say;
    if (b) b.href = this.bus(to);
  },
  // 기사님에게만 보여주는 화면. 10초 뒤 저절로 닫힘
  driver() {
    const to = goal(); if (!to) return; const secret = this.secret(), name = secret ? to.name : s.c.innName || to.name + " 근처";
    const full = name.startsWith(region().name) ? name : region().name + " " + name, d = document.createElement("dialog"); d.setAttribute("aria-label", "기사님께 보여주기");
    d.style.cssText = "width:min(430px,94vw);margin:auto;border:0;border-radius:20px;padding:28px 24px;background:var(--paper,#F4F0E6);color:#101010";
    const show = () => {
      d.innerHTML = `<div style="display:grid;gap:14px"><p>기사님, 여기로 가주세요.</p><h1 style="font-size:34px;line-height:1.25">${esc(full)}</h1>${secret ? "<p><b>손님은 목적지를 모르는 여행 중이에요. 이름은 말하지 말아 주세요!</b></p>" : ""}<a href="https://map.kakao.com/link/map/${encodeURIComponent(full)},${to.lat},${to.lng}" target="_blank" rel="noopener" style="color:inherit">지도에서 위치 보기</a><button class="main" type="button">닫기</button></div>`;
      d.querySelector("button").onclick = () => d.close(); if (secret) setTimeout(() => { if (d.open) d.close(); }, 10000);
    };
    if (secret) {
      d.innerHTML = `<div style="display:grid;gap:14px"><h1 style="font-size:28px;line-height:1.3">잠깐, 여기부터는<br>보지 마세요</h1><p>휴대폰을 기사님께 건넨 다음 눌러달라고 해주세요. 목적지는 10초 뒤에 다시 숨겨져요.</p><button class="main" type="button">기사님이 눌러주세요</button><button class="link center" type="button" style="color:inherit">취소</button></div>`;
      const [ok, no] = d.querySelectorAll("button"); ok.onclick = show; no.onclick = () => d.close();
    } else show();
    d.onclose = () => d.remove(); document.body.append(d); d.showModal();
  }
};
Object.assign(Prep.actions, { way: (v) => { Guide.way = v; render(); }, driver: () => Guide.driver() });

// 구역 미션. 여행마다 다르게 섞고, 한 도시 안에서는 겹치지 않게 함. 누구나 그 자리에서 1~3분 안에 안전하게 할 수 있는 것만 넣기
const Quest = {
  ANY: {
    "눈": ["무지개 일곱 색 중 다섯 가지 찾기", "얼굴처럼 생긴 사물 하나 찾기", "숫자 1부터 5까지 간판에서 차례로 찾기", "완벽한 동그라미 세 개 찾기", "나와 이름 한 글자가 같은 간판 찾기", "지금 가장 긴 그림자 찾기", "이 거리에서 혼자만 다른 색인 것 찾기", "하늘이 가장 크게 보이는 자리 찾기", "내가 태어난 해보다 오래돼 보이는 것 찾기", "잘못 놓인 것 같은 물건 하나 찾기"],
    "귀": ["눈 감고 들리는 소리 다섯 개 세기", "가장 멀리서 오는 소리의 정체 맞히기", "이 동네 소리를 한 글자로 적기", "1분 동안 서로 다른 발소리 세기", "지금 들리는 소리에 어울리는 노래 떠올리기", "가장 조용한 자리를 찾아 30초 서 있기", "처음 듣는 낱말 하나 귀로 줍기"],
    "코와 손": ["지금 나는 냄새를 색으로 표현하기", "차가운 것과 따뜻한 것 하나씩 만져보기", "가장 거친 벽을 손끝으로 느껴보기", "바람이 어디서 불어오는지 알아내기", "주머니 속 물건 하나로 이 거리 설명하기", "배고파지는 냄새가 어디서 나는지 추리하기"],
    "상상": ["이 거리가 영화라면 첫 장면 정하기", "저 건물에서 일어났을 법한 일 상상하기", "이 동네 이름을 새로 지어주기", "100년 뒤 여기에 뭐가 있을지 정하기", "가장 수상한 문 뒤에 뭐가 있을지 상상하기", "이 골목의 전설을 하나 지어내기", "가로등에 이름 붙여주기", "여기서 숨바꼭질한다면 숨을 곳 정하기", "이 동네를 다스리는 동물 정하기"],
    "글": ["지금 기분을 다섯 글자로 적기", "이 거리로 삼행시 짓기", "간판 세 개를 이어 문장 만들기", "1년 뒤의 나에게 한 줄 남기기", "지금 보이는 것에 별점과 한 줄 평 남기기", "이곳을 모르는 친구에게 세 단어로 설명하기", "방금 떠오른 엉뚱한 생각 적어두기"],
    "몸": ["다음 모퉁이까지 평소보다 두 배 느리게 걷기", "멈춰 서서 지나온 길 1분 돌아보기", "안전한 곳에 서서 하늘만 30초 보기", "기지개 크게 켜고 다시 출발하기", "안전한 곳에 쪼그려 앉아 거리 보기", "열 걸음 걷는 동안 한 번도 휴대폰 안 보기", "한 발로 서서 열까지 세기"],
    "사진": ["대칭이 딱 맞는 장면 찍기", "내 그림자를 주인공으로 찍기", "바닥만 찍어서 이곳 소개하기", "유리에 비친 풍경 찍기", "한 가지 색만 가득한 사진 찍기", "일부러 흔들린 사진 한 장 찍기", "가장 작은 것을 가장 크게 찍기", "엽서로 쓸 만한 한 장 찍기", "액자처럼 생긴 틀 안에 풍경 담기"],
    "우연": ["동전을 던져 어느 쪽 풍경을 볼지 정하기", "다음에 보이는 숫자만큼 천천히 숨 쉬기", "가장 먼저 눈에 띈 색을 오늘의 색으로 정하기", "눈앞의 간판 첫 글자로 오늘의 운세 짓기", "다음에 지나가는 차의 색 맞혀보기", "평소라면 안 볼 것을 1분 동안 보기", "지금 떠오른 사람에게 하늘 사진 보내기"]
  },
  // 낯선 사람과의 대화를 고른 사람에게만
  PEOPLE: ["마주친 분께 먼저 가볍게 인사하기", "가게 사장님께 이 동네 자랑 하나 묻기", "여기 사는 분만 아는 길 하나 물어보기", "오늘 처음 만난 사람에게 고맙다고 말하기", "근처에서 뭐가 제일 맛있는지 여쭤보기"],
  // 구역의 성격에 맞는 미션
  NEAR: [
    [/바다|바닷|해변|해상|파도|방파제|항$|물가|섬/, ["파도 소리를 글자로 받아 적기", "가장 이상하게 생긴 조개나 돌 찾기", "수평선 위에 뭐가 있는지 세어보기", "갈매기에게 별명 붙여주기", "바다색을 음식 이름으로 표현하기", "배 한 척을 골라 어디로 가는지 상상하기"]],
    [/시장|먹자골목|식당|카페/, ["처음 보는 먹거리 이름 세 개 모으기", "가장 재미있는 손글씨 메뉴판 찾기", "간판만 보고 맛 상상하기", "줄이 가장 긴 가게의 비결 추리하기", "이 거리에서 가장 많이 파는 것 맞히기", "만 원으로 차릴 한 상 상상하기"]],
    [/골목|마을|한옥|벽화|성당|관아|향교|서원|고택/, ["서로 다른 대문 무늬 세 개 모으기", "담장 너머로 고개 내민 식물 찾기", "가장 오래 쓴 듯한 손잡이 찾기", "길고양이가 좋아할 자리 찾기", "처마나 지붕 끝 모양 따라 그려보기", "옛날 이 길로 다녔을 사람 상상하기"]],
    [/공원|숲|산$|산성|호수|호$|습지|천$|정원|생태|릉|총/, ["서로 다른 잎이나 가지 세 개 비교하기", "가장 나이 많아 보이는 나무에게 말 걸기", "새소리 흉내 내보기", "구름 하나를 골라 이름 붙이기", "나만의 명당자리에 1분 앉기", "흙, 물, 나무 냄새 구별해보기"]],
    [/박물관|미술관|기념관|전시|뮤지엄|책|서점|도서관/, ["건물 밖에서 가장 멋진 각도 찾기", "마음에 드는 글자체 하나 찾기", "입구만 보고 안에 뭐가 있을지 적어보기", "여기에 내 물건을 전시한다면 뭘 둘지 정하기", "가장 짧은 안내문 찾아 읽기"]]
  ],
  // 씨앗이 같으면 늘 같은 순서로 섞음
  mix(list, seed) {
    let h = 2166136261; for (const x of String(seed)) h = Math.imul(h ^ x.charCodeAt(0), 16777619);
    const next = () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out;
  },
  made: {},
  // 한 도시의 구역마다 미션 하나씩. 종류를 번갈아 써서 비슷한 것이 이어지지 않게 함
  city(id, seed, talk) {
    const key = [id, seed, talk].join(); if (this.made[key]) return this.made[key];
    const pools = this.mix([...Object.entries(this.ANY).map(([k, l]) => this.mix(l, seed + id + k)), ...(talk ? [this.mix(this.PEOPLE, seed + id)] : [])], seed + id), near = this.NEAR.map(([, l], n) => this.mix(l, seed + id + n)), out = {}; let turn = 0;
    this.mix(ZONES.filter((z) => z.region === id), seed + id + "z").forEach((z, i) => {
      const n = this.NEAR.findIndex(([re]) => re.test(z.name.replace(REGIONS.find((r) => r.id === id).name, ""))), own = i % 2 === 0 && n >= 0 ? near[n].pop() : null;
      let text = own; for (let k = 0; !text && k < pools.length; k++) text = pools[turn++ % pools.length].pop();
      out[z.id] = text || "이 자리에서 가장 마음에 드는 것 하나 고르기";
    });
    return (this.made[key] = out);
  },
  text(z) {
    if (typeof s === "undefined") return "";
    if (!s.quest) s.quest = Math.random().toString(36).slice(2, 8); // 여행마다 새로 정하고 함께 저장됨
    return this.city(z.region, s.quest, s.c.meet !== "혼자 할래요")[z.id];
  }
};
ZONES.forEach((z) => Object.defineProperty(z, "mission", { get: () => Quest.text(z), configurable: true }));
