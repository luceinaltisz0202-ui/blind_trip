// [팀원 3 전용] 여행 중 AI와 대화하고, 대화 결과에 따라 남은 장소를 바꾸기
// API 키는 절대 이 파일에 쓰지 마세요. 서버(api/understand.js)에만 둡니다.
// 여행 화면의 상황 버튼 자리(.talk)를 채팅창으로 바꿔 끼웁니다. app.js는 고치지 않습니다.
const AI = {
  ready: true, // false로 바꾸면 채팅이 꺼지고 원래 상황 버튼이 나옵니다. 내 PC(localhost)에서는 false여도 채팅이 보입니다.
  url: "https://blindtripfolk.vercel.app/api/understand", // Vercel 배포 주소
  log: [], offer: null, before: null, rainAt: null, turn: 0, // 대화, 제안 중인 조건, 되돌릴 일정
  HELLO: "지금 어때요? 날씨, 몸 상태, 하고 싶은 것을 편하게 말해 주세요.",
  TAGS: ["자연", "책과 전시", "오래된 골목", "손으로 체험", "사진"],

  // 앱과의 약속: "비 와", "힘들어", "배고파" 중 하나. 해당하지 않으면 null.
  async understand(text) {
    const { needs } = await this.ask(text, []);
    return needs.includes("쉴 곳") ? "힘들어" : needs.includes("먹을 곳") ? "배고파" : needs.includes("실내") ? "비 와" : null;
  },

  // 서버에 묻기. { action: "change" | "ask" | "chat" | "undo", needs: [조건], reply: "답" }
  async ask(text, history) {
    if (!this.url) throw new Error("AI 서버 주소가 없습니다.");
    const res = await fetch(this.url, { method: "POST", body: JSON.stringify({ text: text.slice(0, 100), history }), signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error("AI 서버 오류 " + res.status);
    const a = await res.json();
    if (!["change", "ask", "chat", "undo"].includes(a.action) || !Array.isArray(a.needs)) throw new Error("AI 답의 형식이 다릅니다.");
    return { action: a.action, needs: a.needs, reply: String(a.reply || "") };
  },

  // AI가 안 될 때 쓰는 단어 찾기. 돌려주는 값은 ask와 같음
  guess(text) {
    if (/되돌|원래대로|취소/.test(text)) return { action: "undo", needs: [], reply: "" };
    if (this.offer && /^\s*(응|웅|네|넵|예|좋아|그래|ㅇㅇ|바꿔)/.test(text)) return { action: "change", needs: this.offer, reply: "" };
    if (this.offer && /^\s*(아니|괜찮|ㄴㄴ|그대로)/.test(text)) return { action: "chat", needs: [], reply: "좋아요, 그대로 갈게요." };
    const words = {
      "실내": /비\s*(가|도|는)?\s*(많이\s*)?(와|왔|오|온|올|내리)|눈\s*(이|도)?\s*(와|오|내리)|우산|젖|춥|추워|추운|더워|덥|더운|실내/,
      "쉴 곳": /힘들|힘드|피곤|지쳤|지쳐|지친|쉬고|쉴|쉬자|다쳤|넘어졌|(발|다리|무릎|허리|몸)\S*\s*(너무\s*)?(아프|아파|아픈)/,
      "먹을 곳": /배\s*(가|도)?\s*(너무\s*)?고[프파픈픔]|먹고\s*싶|먹을|출출|목\s*(이|도)?\s*말|당\s*(이)?\s*떨어|카페|커피/,
      "가까운 곳": /가까/, "한적한 곳": /조용|한적|시끄|사람\S*\s*(너무\s*)?많/, "무료": /비싸|비싼|무료|공짜|돈\s*(이|도)?\s*없/
    };
    const needs = Object.keys(words).filter((k) => words[k].test(text));
    if (!needs.length && /다른\s*(데|곳)|바꿔|별로|싫어/.test(text)) needs.push("다른 곳");
    return needs.length ? { action: "change", needs, reply: "" } : { action: "ask", needs: [], reply: "조금만 더 알려주세요. 날씨, 몸 상태, 배고픔 중 무엇 때문인가요?" };
  },

  // 조건에 맞게 같은 도시 안에서 남은 장소 바꾸기. 이미 간 곳은 그대로 두고 예산, 시간, 영업시간을 지킴 (draw.js의 계산을 함께 씀)
  change(needs) {
    const c = s.c, all = route(), done = all.slice(0, s.at + 1), now = all.slice(s.at + 1);
    if (!now.length) return "이미 마지막 장소예요.";
    const city = regionOf(all), home = city.station, lim = limits(c, city), here = done[done.length - 1] || home, far = distance(here, now[0]);
    const clock = done.reduce((t, p, i) => t + moveTime(done[i - 1] || home, p) + stay(p, c), lim.clock);
    const money = lim.money - done.reduce((sum, p) => sum + p.cost, 0);
    const test = {
      "실내": (r) => r.every((p) => p.indoor), // 날씨는 남은 장소 전부, 나머지는 다음 장소만
      "쉴 곳": (r) => r[0].rest && !r[0].avoid.includes("오래 걷기"),
      "먹을 곳": (r) => r[0].tags.includes("먹거리"),
      "가까운 곳": (r) => distance(here, r[0]) < far,
      "한적한 곳": (r) => !r[0].avoid.includes("사람 많은 곳"),
      "무료": (r) => r[0].cost === 0,
      "다른 곳": (r) => !r.includes(now[0])
    };
    this.TAGS.forEach((t) => { test[t] = (r) => r[0].tags.includes(t); });
    const list = needs.filter((n) => test[n]), fits = (r) => list.every((n) => test[n](r)), names = list.filter((n) => n !== "다른 곳").join(", ");
    if (!list.length) return "어떤 곳이면 좋을지 조금만 더 알려주세요.";
    if (fits(now)) return "다음 장소가 이미 잘 맞아요. 그대로 가도 괜찮아요.";
    const pool = PLACES.filter((p) => p.region === city.id && !done.includes(p) && usable(p, c));
    const found = findRoutes(pool, now.length, here, clock, lim.end, money, c, home).filter(fits);
    if (!found.length) return list.length > 1 ? names + "을 모두 만족하는 곳은 없어요. 가장 중요한 것 하나만 말해 주세요." : "남은 예산과 시간에 맞는 곳이 없어요. 일정은 그대로예요.";
    const keep = found.filter((r) => r.slice(1).every((p, i) => p === now[i + 1])); // 되도록 다음 장소 하나만 바꿈
    this.before = { at: s.at, ids: s.ids, changed: s.changed };
    this.apply([...done, ...pickOne(keep.length ? keep : found)].map((p) => p.id));
    return (names ? names + " 조건에 맞춰 " : "다른 곳으로 ") + "바꿨어요. 어디인지는 아직 비밀이에요.";
  },
  apply(ids) {
    const old = s.ids;
    s.changed = ids.filter((id, i) => (i > s.at && !old.includes(id)) || s.changed.includes(id));
    s.ids = ids; ui.rain = false;
  },
  undo() {
    const b = this.before; this.before = null;
    if (!b || b.at !== s.at) return "되돌릴 변경이 없어요.";
    s.ids = b.ids; s.changed = b.changed;
    return "바꾸기 전 일정으로 되돌렸어요.";
  },

  // 보낸 말 하나를 처리
  async chat(text) {
    text = text.trim().slice(0, 100);
    if (!text || ui.thinking || World.walking) return;
    const at = s.at, before = s.ids, turn = ++this.turn, history = this.log.slice(-6).map((m) => ({ who: m.who, text: m.text.slice(0, 100) }));
    this.log.push({ who: "me", text }); ui.said = ""; ui.thinking = true;
    const box = document.getElementById("said"); if (box) box.value = "";
    this.paint();
    let a; try { a = await this.ask(text, history); } catch (e) { a = this.guess(text); }
    if (turn !== this.turn) return; // 새 여행이 시작됐으면 늦은 답은 버림
    ui.thinking = false;
    if (s.at !== at) this.log.push({ who: "ai", text: "그 사이 도착했네요. 다음 장소를 바꾸고 싶으면 다시 말해 주세요." });
    else {
      const result = a.action === "change" ? this.change(a.needs) : a.action === "undo" ? this.undo() : "";
      this.offer = null;
      this.log.push({ who: "ai", text: [a.reply, result].filter(Boolean).join(" ") || "조금만 더 알려주세요.", done: s.ids !== before });
    }
    if (s.screen !== "trip") return save();
    const typing = document.activeElement && document.activeElement.id === "said";
    if (s.ids !== before) render(); else this.paint();
    if (typing) { const i = document.getElementById("said"); if (i) i.focus({ preventScroll: true }); }
  },

  bubbles() {
    const list = [{ who: "ai", text: this.HELLO }, ...this.log];
    return list.map((m) => `<p class="${m.who}${m.done ? " done" : ""}">${esc(m.text)}</p>`).join("") + (ui.thinking ? `<p class="ai">생각하고 있어요.</p>` : "");
  },
  // 대화 부분만 다시 그림. 화면 전체를 그리면 휴대폰 키보드가 닫히기 때문
  paint() {
    const log = document.getElementById("ailog"); if (!log) return;
    log.innerHTML = this.bubbles(); log.scrollTop = log.scrollHeight;
    document.querySelectorAll("#say button, .stick").forEach((b) => { b.disabled = ui.thinking || World.walking; });
  },
  box(credit) {
    if (ui.rain && this.rainAt !== s.at) { this.rainAt = s.at; this.offer = ["실내"]; this.log.push({ who: "ai", text: "지금 비가 와요. 다음 장소가 야외인데, 실내로 바꿀까요?" }); }
    return `<section class="talk"><h2>여행 친구와 대화하기</h2><div id="ailog" role="log" tabindex="0" aria-label="AI와 나눈 대화">${this.bubbles()}</div>
      <form id="say"><input id="said" aria-label="AI에게 할 말" maxlength="100" autocomplete="off" placeholder="비 오는데 배도 고파" value="${esc(ui.said)}"><button class="chip"${ui.thinking ? " disabled" : ""}>보내기</button></form>${credit}</section>`;
  },
  reset() { this.log = []; this.offer = this.before = this.rainAt = null; this.turn++; ui.thinking = false; },

  // app.js가 준비된 뒤 채팅을 연결. 화면 구조가 바뀌어 자리를 못 찾으면 원래 화면을 그대로 둠
  attach() {
    if (!this.ready && location.hostname !== "localhost") return;
    const spot = /<section class="talk">[\s\S]*?<\/section>/, trip = screens.trip, depart = actions.depart, draw = render;
    if (!spot.test(String(trip))) return;
    screens.trip = () => trip().replace(spot, (old) => this.box((old.match(/<small class="credit">[\s\S]*?<\/small>/) || [""])[0]));
    actions.depart = (mode) => { this.reset(); depart(mode); };
    window.listen = (text) => this.chat(text);
    window.render = () => { draw(); const log = document.getElementById("ailog"); if (log) log.scrollTop = log.scrollHeight; };
    const css = document.createElement("style");
    css.textContent = `#ailog { display: flex; flex-direction: column; gap: 8px; max-height: 260px; overflow-y: auto; }
      #ailog p { max-width: 86%; padding: 10px 14px; border-radius: 18px; overflow-wrap: anywhere; }
      #ailog .ai { align-self: flex-start; background: var(--deep); border-bottom-left-radius: 4px; }
      #ailog .me { align-self: flex-end; background: var(--mint); color: var(--ink); border-bottom-right-radius: 4px; }
      #ailog .done { box-shadow: inset 0 0 0 2px var(--peach); }`;
    document.head.append(css);
    if (s.screen === "trip") window.render();
  }
};
document.addEventListener("DOMContentLoaded", () => AI.attach());
