// [팀원 1 전용] 화면과 버튼, 모두의 기능 연결
// 팀원 2, 3, 5의 기능은 이미 연결돼 있습니다. 각 파일의 ready가 true가 되면 켜집니다.
const KEY = "blind-trip-3";
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const fresh = () => ({
  screen: "home",
  c: { date: today(), start: "09:00", time: "당일", budget: "10만원", from: { ...START }, avoid: [], pace: "느긋하게", tastes: ["자연", "먹거리"], meet: "혼자 할래요" },
  ids: [], city: 0, at: -1, notes: ["", "", ""], changed: [], started: false, mode: "gps" // city: 0 비밀, 1 도시 공개, 2 도시 도착
});
let s = fresh();
let ui = { open: false, sos: false, zone: "", wipe: false, photos: [null, null, null], info: "", finding: false, rain: false, thinking: false, message: "", mood: "", said: "", moving: false }; // 저장하지 않는 값
let contact = ""; // 비상 연락처는 개인정보라 저장하지 않음
try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved && saved.c && saved.c.from) s = saved; if (!s.started && s.c.from.name === "현위치") s.c.from = { ...START }; } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };

const esc = (t) => String(t).replace(/[&<>"']/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[x]));
const route = () => s.ids.map((id) => PLACES.find((p) => p.id === id));
const region = () => regionOf(route());
const span = (n) => (n >= 60 ? Math.floor(n / 60) + "시간" + (n % 60 ? " " + (n % 60) + "분" : "") : n + "분");
const won = (n) => n.toLocaleString() + "원";
const backBy = () => (s.c.time === "1박 2일" ? "다음 날" : toTime(Math.min(toMin(s.c.start) + HOURS[s.c.time], 23 * 60 + 30)) + " 전");
const day = () => { const [, m, d] = s.c.date.split("-"); return Number(m) + "월 " + Number(d) + "일"; };
const kind = (p) => (liked(p, s.c) ? "취향에 맞춘 곳" : "의외의 곳");
const chips = (key, list, cls) => `<div class="${cls}">` + list.map((x) => {
  const v = s.c[key]; const on = Array.isArray(v) ? v.includes(x) : v === x;
  return `<button class="chip" aria-pressed="${on}" data-do="choose" data-key="${key}" data-value="${x}">${x}</button>`;
}).join("") + "</div>";

const screens = {
  home: () => Home.screen(), // 첫 화면 (팀원 2의 home.js)
  plan: () => `<main class="screen">
    <header><div class="top"><div class="logo"><b>BLIND</b> TRIP</div><strong>2단계 중 1</strong></div>
    <h1>어디로 갈지는<br>묻지 않을게요</h1><p>계획하는 여행 말고, 발견하는 여행</p><button class="link" data-do="go" data-value="home">내 지도로 돌아가기</button></header>
    <section class="groups">
      <div class="two"><label>떠나는 날<input type="date" data-c="date" value="${s.c.date}"></label>
      <label>출발 시각<input type="time" data-c="start" value="${s.c.start}"></label></div>
      <div><h2>출발지</h2><div class="two"><button class="chip" aria-pressed="${s.c.from.name === "현위치"}" data-do="locate">${ui.finding ? "찾는 중" : "현위치에서 출발"}</button>
        <select aria-label="출발할 역 고르기" id="from"><option value="">역 고르기</option>${REGIONS.map((r) => `<option value="${r.id}"${s.c.from.name === r.station.name ? " selected" : ""}>${r.station.name}</option>`).join("")}</select></div>
        <small aria-live="polite">${esc(ui.info || "현위치는 거리 계산에만 쓰고, 저장하는 이미지나 링크에는 넣지 않아요.")}</small></div>
      <div><h2>쓸 수 있는 시간</h2>${chips("time", Object.keys(HOURS), "three")}</div>
      <div><h2>한 사람 예산, 교통비와 식비 포함</h2>${chips("budget", Object.keys(BUDGETS), "two")}</div>
      <div><h2>이것만은 빼주세요</h2>${chips("avoid", ["오래 걷기", "높은 곳", "사람 많은 곳", "야외"], "wrap cross")}</div>
    </section>
    <button class="main" data-do="go" data-value="taste">다음</button></main>`,

  taste: () => `<main class="screen">
    <header><div class="top"><button class="link" data-do="go" data-value="plan">이전</button><strong>2단계 중 2</strong></div>
    <h1>어떤 우연이 좋아요?</h1></header>
    <section class="groups">
      <div><h2>여행 스타일</h2>${chips("pace", ["느긋하게", "부지런하게"], "two")}</div>
      <div><h2>끌리는 것, 여러 개도 좋아요</h2>${chips("tastes", ["자연", "먹거리", "책과 전시", "오래된 골목", "손으로 체험", "사진"], "wrap")}</div>
      <div><h2>낯선 사람과의 만남</h2>${chips("meet", ["혼자 할래요", "가벼운 대화 좋아요"], "two")}</div>
      <label>긴급할 때 연락할 사람<input type="tel" id="contact" placeholder="연락처 입력" autocomplete="off" value="${esc(contact)}">
      <small>긴급 버튼을 누르면 이 번호로 보낼 위치 문자를 써드려요. 번호는 저장하지 않아요.</small></label>
    </section>
    <button class="main" data-do="draw">블라인드 티켓 뽑기</button></main>`,

  relax: () => { const list = suggestRelax(s.c); return `<main class="screen">
    <header><button class="link" data-do="go" data-value="taste">이전</button>
    <h1>조건에 맞는<br>도시가 없어요</h1><p>${list.length ? "하나만 풀어주면 바로 티켓을 뽑을게요." : "조건을 두 가지 이상 바꿔야 해요."}</p></header>
    <section class="groups">${list.slice(0, 4).map((r) => `<button class="option" data-do="relax" data-value="${esc(JSON.stringify(r.change))}"><b>${r.label}</b><span>${r.now}</span></button>`).join("")}</section>
    <button class="main" data-do="go" data-value="plan">조건 처음부터 고르기</button></main>`; },

  ticket: () => { const r = route(), city = region(), go = travel(s.c.from, city); return `<main class="screen">
    <header><button class="link" data-do="${s.started ? "go" : "again"}" data-value="trip">${s.started ? "여행으로 돌아가기" : "조건 다시 고르기"}</button><h1>${ui.open || s.city ? city.name + "행" : "어디로 가는지는"}<br>${ui.open || s.city ? "티켓이에요" : "비밀이에요"}</h1></header>
    <section class="full"><div class="slot tall"></div></section>
    ${ui.open ? `<ol class="names">${r.map((p) => `<li>${esc(p.name)}</li>`).join("")}</ol>` : `<p>취향에 맞춘 ${r.filter((p) => liked(p, s.c)).length}곳, 의외의 ${r.filter((p) => !liked(p, s.c)).length}곳이 ${s.city ? city.name : "어느 도시"}에 숨어 있어요.</p>`}
    <dl><div><dt>${day()} 출발</dt><dd>${s.c.start}</dd></div><div><dt>돌아오기</dt><dd>${backBy()}</dd></div>
      <div><dt>예산</dt><dd>${s.c.budget} 이내</dd></div><div class="wide"><dt>도시까지, 어림값</dt><dd>약 ${span(go.min)}, 편도 약 ${won(go.fare)}</dd></div><div class="wide"><dt>챙길 것</dt><dd>${r.some((p) => !p.indoor) ? "겉옷, 교통카드" : "교통카드"}${s.c.time === "1박 2일" ? ", 숙소 예약" : ""}</dd></div></dl>
    ${Prep.budget(s.c, r)}
    <footer>${s.started ? `<button class="main" data-do="go" data-value="trip">여행 계속하기</button>` : `<button class="main" data-do="depart" data-value="gps">안개 속으로 출발</button>
    <button class="chip" data-do="depart" data-value="demo">걷지 않고 시연해보기</button>`}
    ${Together.ready && !s.started ? `<button class="link center" data-do="invite">${esc(ui.info || "친구와 같은 여행 하기")}</button>` : ""}
    <button class="link center" data-do="open">${ui.open ? "다시 가리기" : "불안하면 지금 전부 공개"}</button></footer></main>`; },

  trip: () => { const r = route(), p = r[s.at], next = r[s.at + 1], demo = s.mode === "demo", city = region(), go = travel(s.c.from, city); return `<main class="screen trip">
    <section class="full hero"><div class="top"><strong>${p ? "3곳 중 " + (s.at + 1) + "번째" : s.city === 2 ? "첫 장소로 가는 중" : s.city ? city.name + "행" : "모르는 도시로"}</strong><span><button class="link" data-do="go" data-value="ticket">내 티켓</button><button class="sos" data-do="sos">긴급</button></span></div>
      <div class="slot${s.city < 2 ? " wide-map" : ""}">${s.city === 2 ? `<div class="rate" id="rate"></div>` : ""}</div></section>
    <div id="zone" aria-live="polite"></div>
    ${p ? `<section class="place${ui.moving ? " rise" : ""}"><small>${kind(p)}</small><h1>${esc(p.name)}</h1>
      <p class="big"><b>도전</b> ${esc(s.c.meet === "혼자 할래요" ? p.mission : p.talk)}</p>
      <input id="note" aria-label="발견한 것 한 줄 기록" maxlength="60" placeholder="발견한 것 한 줄 남기기" value="${esc(s.notes[s.at])}">
      ${Photo.ready ? `<button class="chip" data-do="photo">${ui.photos[s.at] ? "사진 다시 찍기" : "도전 사진 남기기"}</button>` : ""}
      ${ui.photos[s.at] ? `<img class="shot" src="${esc(ui.photos[s.at])}" alt="내가 남긴 도전 사진">` : ""}</section>` : ""}
    ${s.city < 2 ? `<section class="place${ui.moving ? " rise" : ""}"><small>${s.city ? "오늘의 도시" : "오늘의 도시는 비밀"}</small><h1>${s.city ? city.name : "어디일까요?"}</h1><p class="big">${esc(city.hint)}</p></section>
    <section class="next"><h2>${s.city ? city.station.name + "까지" : "거기까지"}</h2><p class="big">약 ${span(go.min)}, 편도 약 ${won(go.fare)}</p><p>거리로 어림한 값이에요. ${s.city ? "실제 차편과 요금은 예매할 때 확인하세요." : "표를 사기 직전에 열어보세요."}</p></section>
    ${s.city ? Prep.checks(s.c, r, s.prep || []) : ""}
    <button class="main stick" data-do="${!s.city ? "openCity" : demo ? "ride" : "inCity"}">${!s.city ? "도시 열어보기" : demo ? "시연: " + city.station.name + "으로 이동" : city.station.name + "에 도착했어요"}</button>`
    : next ? `<section class="next"><h2>안개 너머 ${p ? "다음" : "첫"} 장소</h2><p class="big">${esc(next.hint)}</p><p><b id="compass"></b> ${next.indoor ? "실내" : "야외"}, ${next.cost ? next.cost.toLocaleString() + "원 안팎" : "무료"}</p></section>
    <section class="talk"><p aria-live="polite">${esc(ui.thinking ? "무슨 뜻인지 생각하고 있어요." : ui.message || (ui.rain ? "지금 비가 와요. 다음 장소가 야외인데, 실내로 바꿀까요? 아래 '비 와'를 눌러주세요." : "상황이 바뀌면 가린 채로 바꿔드려요."))}</p>
      <div class="three">${["비 와", "힘들어", "배고파"].map((m) => `<button class="chip" aria-pressed="${ui.mood === m}" data-do="mood" data-value="${m}">${m}</button>`).join("")}</div>
      <form id="say"><input id="said" aria-label="지금 상황 직접 말하기" placeholder="직접 말하기: 발 아프고 추워" value="${esc(ui.said)}"><button class="chip">보내기</button></form>
      ${Weather.ready ? `<small class="credit">${demo ? "시연 모드의 비는 가상이에요. 실제 여행의 날씨 출처: " : "날씨 출처: "}<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></small>` : ""}</section>
    <button class="main stick" data-do="${demo ? "walk" : "arrive"}"${demo && ui.thinking ? " disabled" : ""}>${demo ? "시연: 다음 장소까지 걷기" : "도착했어요"}</button>`
    : `<h1>안개 너머를<br>모두 만났어요</h1><button class="main" data-do="go" data-value="record">오늘의 발견 보기</button>`}
    ${ui.sos ? `<div class="veil"><section role="dialog" aria-label="긴급 도움"><h1 class="small">도움이 필요한가요?</h1>
      <p>위급하면 먼저 112나 119에 전화하세요. ${demo ? "시연 모드의 위치는 가짜라 문자를 만들지 않아요." : World.pos ? "문자 앱이 열리면 직접 보내기를 눌러주세요." : "아직 내 위치를 찾지 못했어요."}</p>
      ${!demo && World.pos ? `<a class="main red" href="${esc(smsLink())}">내 위치 문자 쓰기</a>` : ""}<button class="chip" data-do="sosOpen">목적지 전부 확인하기</button>
      <button class="link center" data-do="sosClose">괜찮아요, 계속할게요</button></section></div>` : ""}</main>`; },

  record: () => `<main class="screen clear">
    <header><h1>모르는 채로<br>${region().obj} 열었어요</h1><p>${day()}의 여행</p></header>
    <section class="full"><div class="slot"><div class="rate" id="rate"></div></div></section>
    <p>새로 연 구역 ${ZONES.filter((z) => z.region === region().id && World.zones[z.id]).length}곳: ${ZONES.filter((z) => z.region === region().id && World.zones[z.id]).map((z) => z.name + (World.zones[z.id] === "done" ? "(미션 성공)" : "")).join(", ") || "아직 없음"}</p>
    <section class="notes">${route().map((p, i) => `<article><div><i>${i + 1}</i><b>${esc(p.name)}</b>${s.changed.includes(p.id) ? "<em>상황이 바뀌어 만난 곳</em>" : ""}${liked(p, s.c) ? "" : "<em>의외의 곳</em>"}</div><p class="big">${esc(s.notes[i] || "말없이 지나온 곳")}</p>${ui.photos[i] ? `<img class="shot" src="${esc(ui.photos[i])}" alt="${esc(p.name)}에서 남긴 사진">` : ""}</article>`).join("")}</section>
    ${Share.ready ? `<button class="chip" data-do="share">${esc(ui.info || "이미지로 저장하기")}</button>` : ""}<button class="main" data-do="reset">내 지도에서 깃발 보기</button><button class="link center" data-do="wipe">${ui.wipe ? "한 번 더 누르면 이동 기록과 깃발이 사라져요" : "내 이동 기록 지우기"}</button></main>`
};

function render() {
  if (["ticket", "trip", "record"].includes(s.screen) && (s.ids.length !== 3 || route().some((p) => !p))) s = fresh();
  // 다시 그린 뒤에도 방금 누른 버튼에 초점을 유지
  const f = document.activeElement && document.activeElement.dataset.do ? document.activeElement.dataset : null;
  const same = f ? { do: f.do, value: f.value, key: f.key } : null;
  document.getElementById("app").innerHTML = screens[s.screen]();
  const slot = document.querySelector(".slot");
  if (slot && s.screen === "home") Home.mount(slot);
  else if (slot) {
    const ticket = s.screen === "ticket", all = ticket && ui.open, stops = all ? route() : route().slice(0, s.at + 1), far = s.city < 2 && !all;
    World.setRegion(region());
    World.hideMe = s.screen === "record";
    World.mount(slot, stops, all || s.screen === "record" ? "stops" : far ? "nation" : ticket ? "area" : "", all ? [region().station, ...route()] : far ? [s.c.from] : []);
    hud();
  }
  if (same) { const b = [...document.querySelectorAll("[data-do]")].find((x) => x.dataset.do === same.do && x.dataset.value === same.value && x.dataset.key === same.key); if (b) b.focus({ preventScroll: true }); }
  if (World.walking && s.screen === "trip") lockWalk();
  ui.moving = false;
  save();
}
// 시연으로 걷는 동안 버튼을 잠금. 걷는 중에 화면을 다시 그려도 유지됨
function lockWalk() {
  const b = document.querySelector(".stick"); if (b) { b.disabled = true; b.textContent = s.city < 2 ? "모르는 도시로 가는 중" : "안개를 걷는 중"; }
  document.querySelectorAll(".talk button, .talk input, .hero button, .place button").forEach((x) => { x.disabled = true; });
}
// 화면 전체를 다시 그리지 않고 거리와 개척률만 바꿈
function hud() {
  const next = route()[s.at + 1], q = (id) => document.getElementById(id);
  if (q("rate")) q("rate").textContent = region().name + " 개척률 " + World.rate().toFixed(1) + "%";
  if (q("compass") && next) { const t = World.status || (World.pos ? World.compass(next) + "." : ""); if (q("compass").textContent !== t) q("compass").textContent = t; }
  const z = ZONES.find((x) => x.id === ui.zone && World.zones[x.id] === "open"), box = q("zone");
  if (box && box.dataset.id !== (z ? z.id : "")) { box.dataset.id = z ? z.id : ""; box.innerHTML = z ? `<p><b>새 구역을 열었어요</b>${z.mission}</p><button class="chip" data-do="zoneDone">해냈어요</button>` : ""; }
}
const smsLink = () => "sms:" + contact.replace(/[^0-9+]/g, "") + "?&body=" + encodeURIComponent("도움이 필요해요. 지금 제 위치예요: https://www.google.com/maps?q=" + World.pos.lat.toFixed(5) + "," + World.pos.lng.toFixed(5));
// 도시의 역에 도착. 여기서부터 장소를 하나씩 찾아감
function inCity() {
  if (s.city === 2) return;
  s.city = 2; const st = region().station; World.setRegion(region());
  if (s.mode === "demo") { World.pos = null; World.visit({ lat: st.lat, lng: st.lng }); }
  ui.moving = true; go("trip"); checkRain();
}
function arrive() { if (s.at >= 2 || s.city < 2) return; s.at += 1; Log.add(s.mode, s.ids[s.at], s.c.date, ""); ui.moving = true; go("trip"); checkRain(); }
// 비가 오고 다음 장소가 야외이면 실내로 바꾸자고 제안 (팀원 5의 weather.js)
async function checkRain() {
  ui.rain = false; const next = route()[s.at + 1], at = s.at;
  if (!Weather.ready || s.city < 2 || !next || next.indoor) return;
  try { const wet = await Weather.raining(World.pos || route()[s.at] || START, s.mode === "demo"); if (wet && s.at === at && s.screen === "trip" && !World.walking) { ui.rain = true; if (document.activeElement.tagName !== "INPUT") render(); } } catch (e) {}
}
// 직접 쓴 말 이해하기: AI가 안 되면 단어 찾기로 (팀원 3의 ai.js)
async function listen(text) {
  let mood = null;
  if (AI.ready && text.trim()) {
    const at = s.at; ui.thinking = true; render();
    try { mood = await Promise.race([AI.understand(text), new Promise((_, no) => setTimeout(() => no(new Error("시간 초과")), 4000))]); } catch (e) {}
    if (s.at !== at || s.screen !== "trip") return; // 기다리는 사이 도착했으면 늦은 답은 버림
    ui.thinking = false;
  }
  react(["비 와", "힘들어", "배고파"].includes(mood) ? mood : readSituation(text));
}
// 친구가 보낸 링크 확인 (팀원 5의 together.js). 이상한 값이 들어 있으면 무시
function openShared() {
  try {
    const t = Together.ready && !s.started ? Together.read() : null; if (!t) return;
    const ids = t.ids.map(Number), c = t.c;
    if (new Set(ids).size !== 3 || ids.some((id) => !PLACES.find((p) => p.id === id)) || new Set(ids.map((id) => PLACES.find((p) => p.id === id).region)).size !== 1 || !/^\d{4}-\d{2}-\d{2}$/.test(c.date) || !/^\d{2}:\d{2}$/.test(c.start) || !HOURS[c.time] || !BUDGETS[c.budget]) return;
    Object.assign(s, { ids, city: 0, at: -1, screen: "ticket" });
    Object.assign(s.c, { date: c.date, start: c.start, time: c.time, budget: c.budget, pace: c.pace === "부지런하게" ? "부지런하게" : "느긋하게" });
    history.replaceState(null, "", location.pathname + location.search); // 새로고침할 때 같은 링크가 다시 열리지 않게
  } catch (e) {}
}
World.onZone = (z) => { ui.zone = z.id; };
World.onMove = () => {
  hud();
  const next = route()[s.at + 1];
  const live = s.mode === "gps" && s.started && s.screen === "trip" && !ui.sos && World.pos;
  if (live && s.city === 1 && distance(World.pos, region().station) < 1500) return inCity();
  if (live && s.city === 2 && next && World.pos && distance(World.pos, next) < ARRIVE) arrive();
};
function go(screen) { s.screen = screen; ui.message = ""; ui.info = ""; ui.mood = ""; ui.said = ""; ui.thinking = false; render(); scrollTo(0, 0); }
function draw() {
  const r = drawPlaces(s.c);
  if (!r) return go("relax");
  Object.assign(s, { ids: r.map((p) => p.id), prep: [], city: 0, at: -1, notes: ["", "", ""], changed: [], started: false });
  ui.open = false; ui.photos = [null, null, null]; go("ticket");
}
function react(mood) {
  if (!mood) { ui.message = "조금만 더 알려주세요. 날씨, 체력, 배고픔 중 무엇 때문인가요?"; ui.mood = ""; return render(); }
  const old = s.ids, res = changePlan({ conditions: s.c, route: route(), at: s.at }, mood);
  s.ids = res.route.map((p) => p.id);
  s.changed = s.ids.filter((id, i) => i > s.at ? (!old.includes(id) || s.changed.includes(id)) : s.changed.includes(id));
  ui.rain = false; ui.message = res.message; ui.mood = mood; ui.said = ""; render();
}
const actions = {
  go: (v) => go(v), draw, arrive, inCity,
  prep: (id) => { const done = s.prep || []; s.prep = done.includes(id) ? done.filter((x) => x !== id) : [...done, id]; render(); },
  openCity: () => { s.city = 1; ui.moving = true; go("trip"); World.onMove(); },
  ride: () => { lockWalk(); scrollTo(0, 0); World.ride(s.c.from, region().station, inCity); },
  // 현위치를 약 100m 단위로 뭉뚱그려 출발지로 사용
  locate: () => {
    const fail = (t) => { ui.finding = false; ui.info = t; if (s.screen === "plan") render(); };
    if (!navigator.geolocation) return fail("이 브라우저에서는 위치를 쓸 수 없어요. 역을 골라주세요.");
    ui.finding = true; ui.info = ""; render();
    navigator.geolocation.getCurrentPosition((g) => {
      const lat = +g.coords.latitude.toFixed(3), lng = +g.coords.longitude.toFixed(3);
      if (lat < 33 || lat > 38.7 || lng < 124.5 || lng > 131) return fail("지금은 국내에서만 출발할 수 있어요. 역을 골라주세요.");
      s.c.from = { name: "현위치", lat, lng }; fail("현위치에서 출발해요.");
    }, (e) => fail(e.code === 1 ? "위치 권한이 꺼져 있어요. 역을 골라주세요." : "위치를 찾지 못했어요. 역을 골라주세요."), { timeout: 10000, maximumAge: 60000 });
  },
  walk: () => { lockWalk(); scrollTo(0, 0); World.walkTo(route()[s.at + 1], arrive); },
  zoneDone: () => { World.zones[ui.zone] = "done"; World.save(); hud(); },
  wipe: () => { if (ui.wipe) { World.clear(); Log.clear(s.mode); } ui.wipe = !ui.wipe; render(); },
  again: () => go("plan"),
  depart: (mode) => {
    s.started = true; s.mode = mode; ui.open = false; World.load(mode);
    if (mode === "demo") { World.stop(); World.clear(); } else World.startGps(); // 시연은 매번 새 안개로 시작
    ui.photos = [null, null, null]; go("trip"); checkRain();
  },
  open: () => { ui.open = !ui.open; render(); },
  mood: react,
  photo: async () => { const at = s.at; try { const img = await Photo.pick(); if (img && String(img).startsWith("data:image/")) { ui.photos[at] = img; render(); } } catch (e) {} },
  invite: async () => { const { date, start, time, budget, pace } = s.c; try { ui.info = await Together.send({ ids: s.ids, c: { date, start, time, budget, pace } }); } catch (e) { ui.info = "링크를 만들지 못했어요."; } render(); },
  share: async () => { try { ui.info = await Share.save({ day: day(), city: region(), from: s.c.from, rate: World.rate().toFixed(1), places: route().map((p, i) => ({ name: p.name, note: s.notes[i], photo: ui.photos[i], surprise: !liked(p, s.c) })) }); } catch (e) { ui.info = "이미지를 저장하지 못했어요."; } render(); },
  relax: (v) => { Object.assign(s.c, JSON.parse(v)); draw(); },
  sos: () => { ui.sos = true; render(); }, sosClose: () => { ui.sos = false; render(); },
 sosOpen: () => { ui.sos = false; ui.open = true; go("ticket"); },
  ...Home.actions,
  reset: () => { World.stop(); Home.mode = s.mode; Home.city = ""; Home.sure = false; ui.wipe = false; ui.zone = ""; const c = s.c; s = fresh(); s.c = { ...c, date: today(), from: c.from.name === "현위치" ? { ...START } : c.from }; World.load(Home.mode); go("home"); },
  choose: (v, key) => {
    const old = s.c[key];
    s.c[key] = Array.isArray(old) ? (old.includes(v) ? old.filter((x) => x !== v) : [...old, v]) : v; render();
  }
};
document.addEventListener("click", (e) => { const b = e.target.closest("[data-do]"); if (b) actions[b.dataset.do](b.dataset.value, b.dataset.key); });
document.addEventListener("change", (e) => {
  if (e.target.id !== "from") return;
  const r = REGIONS.find((x) => x.id === e.target.value); s.c.from = r ? { ...r.station } : { ...START }; ui.info = s.c.from.name + "에서 출발해요."; render();
});
document.addEventListener("submit", (e) => { e.preventDefault(); if (!ui.thinking) listen(ui.said); });
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.c && t.value) s.c[t.dataset.c] = t.value;
  if (t.id === "note") { s.notes[s.at] = t.value; Log.add(s.mode, s.ids[s.at], s.c.date, t.value); }
  if (t.id === "said") ui.said = t.value;
  if (t.id === "contact") contact = t.value;
  save();
});
if (!s.started && s.screen === "plan") s.screen = "home";
openShared();
// 새로고침해도 하던 여행을 이어감
if (s.started) {
  World.load(s.mode);
  const here = route()[s.at] || region().station; World.setRegion(region());
  if (s.mode === "demo") { if (s.city === 2) World.visit({ lat: here.lat, lng: here.lng }); } else if (s.at < 2) World.startGps();
} else World.load("gps"); // 전에 실제로 걸었던 곳은 티켓 지도에도 보임
render();
