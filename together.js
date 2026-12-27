// [팀원 5 전용] 친구와 같은 여행 하기
const Together = {
  ready: true,

  tripUrl(trip) {
    const { date, start, time, budget, pace } = trip.c;
    const data = { ids: trip.ids, c: { date, start, time, budget, pace } };
    const url = new URL(location.href);
    url.hash = "trip=" + encodeURIComponent(JSON.stringify(data));
    return url;
  },

  async send(trip) {
    const url = this.tripUrl(trip);
    if (navigator.share) {
      try {
        await navigator.share({ title: "모르GO", url: url.href });
        return "여행 링크를 공유했어요.";
      } catch (error) {
        if (error.name === "AbortError") return "공유를 취소했어요.";
      }
    }
    try {
      await navigator.clipboard.writeText(url.href);
      return "여행 링크를 복사했어요.";
    } catch {
      return "링크를 복사하지 못했어요.";
    }
  },

  read() {
    return this.parseTrip(location.hash);
  },

  parseTrip(hash) {
    if (!hash.startsWith("#trip=") || hash.length > 1200) return null;
    try {
      const trip = JSON.parse(decodeURIComponent(hash.slice(6)));
      if (!Array.isArray(trip.ids) || trip.ids.length !== 3 ||
          new Set(trip.ids).size !== 3 || !trip.ids.every(Number.isSafeInteger)) return null;
      const { date, start, time, budget, pace } = trip.c;
      if (![date, start, time, budget, pace].every(value => typeof value === "string")) return null;
      return { ids: trip.ids, c: { date, start, time, budget, pace } };
    } catch {
      return null;
    }
  },

  approved: false,

  nearby(friends) {
    if (!this.approved) return [];
    return friends.filter(friend => friend.approved === true &&
      (friend.joined || (friend.meters >= 0 && friend.meters <= 1000)))
      .sort((a, b) => (a.meters ?? Infinity) - (b.meters ?? Infinity));
  },

  distance(a, b) {
    const rad = Math.PI / 180;
    const lat = (a.lat + b.lat) * rad / 2;
    return 6371000 * Math.hypot((a.lat - b.lat) * rad, (a.lng - b.lng) * rad * Math.cos(lat));
  },

  distanceLabel(meters, close) {
    if (close) return "가까이 있어요";
    const bands = [10, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
    const band = bands.reduce((best, value) =>
      Math.abs(value - meters) < Math.abs(best - meters) ? value : best);
    return "약 " + band + "m";
  },

  endpoint: "/api/nearby",

  async request(payload, keepalive = false) {
    const response = await fetch(this.endpoint, {
      method: "POST", headers: { "Content-Type": "application/json" },
      cache: "no-store", body: JSON.stringify(payload), keepalive,
      signal: keepalive ? undefined : AbortSignal.timeout(8000)
    });
    if (!response.ok) throw Error("nearby");
    return response.json();
  },

  open() {
    const existing = document.querySelector("#nearby-title");
    if (existing) {
      const dialog = existing.closest("dialog");
      if (!dialog.open) dialog.showModal();
      return;
    }
    const sheet = document.createElement("dialog");
    sheet.setAttribute("aria-labelledby", "nearby-title");
    sheet.style.cssText = "width:min(430px,94vw);max-height:90dvh;margin:auto auto 0;border:0;border-radius:24px 24px 0 0;padding:24px;background:var(--deep);color:white";
    sheet.style.minHeight = "min(340px, 90dvh)";
    // 팝업 안의 글자와 배경은 앱 테마가 바뀌어도 충분한 대비를 유지한다.
    sheet.style.setProperty("--deep", "var(--bg, #10273a)");
    sheet.style.setProperty("--fog", "#223344");
    sheet.style.setProperty("--line", "#b3c2d0");
    sheet.style.setProperty("--mint", "var(--lime, #cfe6d2)");
    sheet.style.setProperty("--peach", "#ffd3a6");
    sheet.style.setProperty("--ink", "#18242e");
    sheet.style.background = "var(--bg, #10273a)";
    sheet.innerHTML = `
      <section style="display:grid;gap:12px">
        <h1 class="small" id="nearby-title" style="margin:0">
          <button type="button" data-toggle role="switch" aria-checked="false" style="width:100%;display:flex;align-items:center;justify-content:space-between;min-height:48px;background:none;border:0;padding:0;font:inherit;color:white">주변 친구 찾기</button>
        </h1>
        <div data-setup>
          <p>검색을 켜면 1km 안에서 검색을 켠 사람끼리 별명과 대략적인 거리를 볼 수 있어요. 위치는 거리 계산을 위해 서버로 전송돼요.</p>
          <label for="nearby-nickname" style="color:inherit">내 별명</label>
          <div style="display:flex;gap:8px;align-items:center;margin-top:6px">
            <input id="nearby-nickname" type="text" inputmode="text" data-nickname maxlength="16" placeholder="여행자" autocomplete="off" style="flex:1">
            <button type="button" class="main" data-save-name style="display:none;width:auto;min-height:48px;padding:0 18px;white-space:nowrap">완료</button>
          </div>
          <p data-name-error role="alert"></p>
        </div>
        <p role="status"></p>
        <div data-list style="display:grid;gap:8px"></div>
        <section data-history hidden>
          <h2>저장된 대화</h2>
          <div data-records></div>
          <p data-storage-error role="alert"></p>
        </section>
        <div data-profile hidden>
          <h2 data-name></h2>
          <div data-chat role="log" style="max-height:25dvh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere"></div>
          <div data-invitation hidden>
            <p>함께 여행하자는 초대가 왔어요</p>
            <p data-invite-text style="background:white;color:var(--ink);padding:14px 16px;border-radius:14px;overflow-wrap:anywhere;white-space:pre-wrap;margin:10px 0"></p>
            <div class="two">
              <button type="button" class="main" data-yes>수락</button>
              <button type="button" class="chip" data-no>거부</button>
            </div>
          </div>
          <div data-compose style="display:flex;gap:8px;align-items:center;margin-top:12px">
            <input aria-label="메시지" data-message maxlength="100" placeholder="초대와 함께 보낼 메시지" autocomplete="off" style="margin:0;flex:1">
            <button type="button" class="main" data-invite style="width:auto;min-height:48px;padding:0 18px;white-space:nowrap">초대</button>
          </div>
        </div>
        <button type="button" class="link center" data-close>닫기</button>
      </section>`;
    const get = selector => sheet.querySelector(selector);
    const status = get("[role=status]");
    const list = get("[data-list]");
    const toggle = get("[data-toggle]");
    const field = get("[data-message]");
    const nickname = get("[data-nickname]");
    const saveName = get("[data-save-name]");
    const nameKey = "blind-trip-nearby-nickname";
    let savedName = "";
    try { savedName = (localStorage.getItem(nameKey) || "").trim().slice(0, 16); } catch {}
    nickname.value = savedName;
    const updateNameButton = () => {
      saveName.style.display = nickname.value.trim() === savedName ? "none" : "flex";
      get("[data-name-error]").textContent = "";
    };
    nickname.oninput = updateNameButton;
    saveName.onclick = () => {
      const name = nickname.value.trim();
      try { localStorage.setItem(nameKey, name); }
      catch {
        get("[data-name-error]").textContent = "별명을 저장하지 못했어요. 브라우저 저장 설정을 확인해 주세요.";
        return;
      }
      savedName = nickname.value = name;
      updateNameButton();
      nickname.blur();
      poll();
    };
    nickname.onkeydown = event => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        if (nickname.value.trim() !== savedName) saveName.click();
      }
    };
    let session = null;
    let watch = null;
    let chatting = false;
    let locationVersion = 0;
    let timer = null;
    let locationFix = null;
    let selected = null;
    let friends = [];
    let busy = false;
    let stopped = false;
    const profiles = new Map();
    const showName = (element, name, detail = "") => {
      const strong = document.createElement("strong");
      strong.style.fontWeight = "700";
      strong.textContent = name;
      element.replaceChildren(strong, detail);
    };
    const showMessages = (element, text) => {
      const rows = text.split("\n").map(line => {
        const row = document.createElement("div");
        const separator = line.indexOf(" · ");
        if (separator > 0 && separator <= 16) {
          showName(row, line.slice(0, separator), line.slice(separator));
        } else {
          row.textContent = line;
        }
        return row;
      });
      element.replaceChildren(...rows);
    };
    const historyKey = "blind-trip-nearby-chats";
    const identityKey = "blind-trip-nearby-identity";
    let identity = crypto.randomUUID();
    try {
      identity = localStorage.getItem(identityKey) || identity;
      localStorage.setItem(identityKey, identity);
    } catch {}
    let history = [];
    let historyChanged = false;
    const hasContact = id => /^[a-f0-9]{64}$/.test(id);
    try {
      const data = JSON.parse(localStorage.getItem(historyKey) || "[]");
      if (Array.isArray(data)) {
        const valid = data.filter(item => item && typeof item.id === "string" &&
          typeof item.name === "string" && typeof item.text === "string");
        const byName = new Map();
        for (const item of valid) {
          const name = item.name.trim().normalize();
          if (!byName.has(name)) byName.set(name, { legacy: item.id, contacts: new Set() });
          if (hasContact(item.id)) byName.get(name).contacts.add(item.id);
        }
        const rooms = new Map();
        for (const item of valid) {
          const group = byName.get(item.name.trim().normalize());
          const id = hasContact(item.id) || group.contacts.size > 1 ? item.id :
            group.contacts.values().next().value || group.legacy;
          const newest = rooms.get(id);
          if (!newest) rooms.set(id, { ...item, id });
          else if (!newest.text.includes(item.text)) newest.text = [item.text, newest.text].filter(Boolean).join("\n");
        }
        history = [...rooms.values()].slice(0, 20);
        historyChanged = history.length !== data.length;
      }
    } catch {}
    const saveHistory = (next = history) => {
      try {
        localStorage.setItem(historyKey, JSON.stringify(next));
        history = next;
        get("[data-storage-error]").textContent = "";
        return true;
      } catch {
        get("[data-storage-error]").textContent = "이 브라우저에 대화를 저장하지 못했어요.";
        return false;
      }
    };
    const roomKey = friend => friend.contact || friend.id;
    if (historyChanged) saveHistory();
    const resetRoomDraft = (id, text = "") => {
      for (const friend of friends.filter(person => roomKey(person) === id)) {
        const profile = profiles.get(friend.id);
        if (!profile) continue;
        profile.previous = text;
        if (!profile.joined) continue;
        profile.inviteText = "";
        profile.lines = [];
      }
    };
    const mergeLegacyRoom = (item, target) => {
      const newer = history.indexOf(item) < history.indexOf(target) ? item : target;
      const older = newer === item ? target : item;
      const text = newer.text.includes(older.text) ? newer.text :
        [older.text, newer.text].filter(Boolean).join("\n");
      const merged = { ...target, text, date: newer.date };
      if (saveHistory(history.filter(room => room !== item).map(room => room === target ? merged : room))) {
        resetRoomDraft(target.id, text);
        render();
      }
    };
    const archive = (id, profile) => {
      if (!profile.joined) return;
      const person = friends.find(friend => friend.id === id);
      if (!person) return;
      const room = person.contact || id;
      const text = [profile.previous, profile.inviteText, ...profile.lines].filter(Boolean)
        .join("\n").split("\n").slice(-200).join("\n");
      if (!text) return;
      if (history.some(item => item.id === room && item.text === text && item.name === person.name)) return;
      history = [{ id: room, name: person.name, text, date: new Date().toLocaleString("ko-KR") },
        ...history.filter(item => item.id !== room)].slice(0, 20);
      saveHistory();
    };
    let renderedHistory = "";
    const renderHistory = () => {
      const key = JSON.stringify([history, friends.map(friend => [friend.id, roomKey(friend)])]);
      if (key === renderedHistory) return;
      renderedHistory = key;
      const records = get("[data-records]");
      const expanded = new Set(Array.from(records.querySelectorAll("details[open]"),
        details => details.dataset.room));
      records.replaceChildren();
      for (const item of history) {
        const details = document.createElement("details");
        details.dataset.room = item.id;
        details.open = expanded.has(item.id);
        const title = document.createElement("summary");
        showName(title, item.name);
        title.style.cssText = "cursor:pointer;padding:12px 36px 12px 0";
        const remove = document.createElement("button");
        remove.type = "button";
        remove.setAttribute("aria-label", item.name + " 대화 삭제");
        remove.style.cssText = "position:absolute;top:2px;right:0;width:36px;height:40px;display:grid;place-items:center;padding:0;border:0;background:transparent";
        const minus = document.createElement("span");
        minus.setAttribute("aria-hidden", "true");
        minus.textContent = "−";
        minus.style.cssText = "display:grid;place-items:center;width:20px;height:20px;border:1px solid #000;border-radius:50%;background:#fff;color:#000;font-size:15px;font-weight:700;line-height:1";
        remove.append(minus);
        remove.onclick = () => {
          if (!window.confirm(item.name + "님의 저장된 대화를 이 브라우저에서 삭제할까요?")) return;
          if (saveHistory(history.filter(room => room.id !== item.id))) {
            resetRoomDraft(item.id);
            render();
          }
        };
        const date = document.createElement("p");
        date.textContent = item.date;
        date.style.cssText = "font-size:13px;color:var(--line);margin:0 0 8px";
        const content = document.createElement("div");
        content.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere;background:white;color:#18242e;padding:14px;border-radius:14px";
        showMessages(content, item.text);
        details.append(title, date, content);
        const friend = friends.find(person => (person.contact || person.id) === item.id);
        if (friend) {
          const openChat = document.createElement("button");
          openChat.type = "button";
          openChat.className = "chip";
          openChat.textContent = "이어서 대화하기";
          openChat.onclick = () => selectFriend(friend.id);
          details.append(openChat);
        }
        // 예전 임시 ID 기록은 이름만으로 자동 병합하지 않는다.
        const candidates = hasContact(item.id) ? [] :
          history.filter(room => room !== item && room.name === item.name);
        if (candidates.length) {
          const target = document.createElement("select");
          target.setAttribute("aria-label", "합칠 대화방");
          candidates.forEach((room, index) => {
            const option = document.createElement("option");
            option.value = String(index);
            option.textContent = room.name + " · " + room.date;
            target.append(option);
          });
          const merge = document.createElement("button");
          merge.type = "button";
          merge.className = "chip";
          merge.textContent = "같은 사람의 대화 합치기";
          merge.onclick = () => {
            const room = candidates[Number(target.value)];
            if (room && window.confirm("선택한 두 기록을 같은 대화방으로 합칠까요?")) mergeLegacyRoom(item, room);
          };
          details.append(target, merge);
        }
        const wrapper = document.createElement("div");
        wrapper.style.position = "relative";
        wrapper.append(details, remove);
        records.append(wrapper);
      }
    };
    const render = () => {
      const current = friends.find(f => f.id === selected);
      if (!current) selected = null;
      const showHistory = !current && (history.length > 0 || !!get("[data-storage-error]").textContent);
      get("[data-history]").hidden = !showHistory;
      if (!current) renderHistory();
      get("[data-profile]").hidden = !current;
      const setup = get("[data-setup]");
      setup.hidden = !!current;
      setup.style.color = this.approved ? "var(--mint)" : "var(--line)";
      setup.style.transition = "color .2s ease";
      nickname.style.background = "var(--fog)";
      nickname.style.color = "white";
      nickname.style.border = "1px solid var(--line)";
      status.style.color = this.approved ? "var(--peach)" : "var(--line)";
      if (toggle.getAttribute("aria-checked") !== String(this.approved) || !toggle.firstElementChild) this.setSwitch(toggle);
      list.replaceChildren();
      if (current) {
        const profile = profiles.get(current.id);
        showName(get("[data-name]"), current.name, profile.incoming || profile.joined ? "" :
          " · " + this.distanceLabel(current.meters, current.close));
        const chat = get("[data-chat]");
        const text = [profile.previous, ...profile.lines].filter(Boolean).join("\n");
        if (chat.dataset.messages !== text) {
          chat.dataset.messages = text;
          showMessages(chat, text);
          chat.scrollTop = chat.scrollHeight;
        }
        get("[data-invitation]").hidden = !profile.incoming;
        const note = get("[data-invite-text]");
        note.textContent = profile.inviteText || "";
        note.hidden = !note.textContent;
        get("[data-compose]").style.display = profile.incoming ? "none" : "flex";
        const invite = get("[data-invite]");
        invite.disabled = profile.incoming || profile.outgoing;
        invite.textContent = profile.joined ? "전송" : profile.outgoing ? "대기 중" : "초대";
        field.placeholder = profile.joined ? "답장 입력" : "초대와 함께 보낼 메시지";
        return;
      }
      for (const friend of friends) {
        if (history.some(item => item.id === (friend.contact || friend.id))) continue;
        const row = document.createElement("button");
        row.type = "button";
        row.className = "chip";
        row.style.cssText = "background:var(--mint);color:var(--ink);text-align:left;overflow-wrap:anywhere";
        const profile = profiles.get(friend.id);
        row.style.display = "block";
        showName(row, friend.name, " · " + (profile.joined ? "대화 중" : this.distanceLabel(friend.meters, friend.close)) +
          (profile.incoming ? " · 초대 도착" : profile.unread ? " · 새 메시지" : ""));
        row.onclick = () => selectFriend(friend.id);
        list.append(row);
      }
    };
    const selectFriend = id => {
      const profile = profiles.get(id);
      if (!profile) return;
      field.value = "";
      selected = id;
      profile.unread = false;
      if (profile.joined) pauseLocation();
      render();
    };
    const clearLocation = () => {
      locationVersion++;
      if (watch !== null) navigator.geolocation.clearWatch(watch);
      watch = locationFix = null;
    };
    const pauseLocation = () => {
      if (chatting) return;
      chatting = true;
      clearLocation();
      status.textContent = "";
      poll();
    };
    const stop = message => {
      for (const [id, profile] of profiles) archive(id, profile);
      this.approved = false;
      chatting = false;
      clearLocation();
      clearInterval(timer);
      watch = timer = locationFix = selected = null;
      friends = [];
      profiles.clear();
      field.value = "";
      get("[data-chat]").textContent = "";
      delete get("[data-chat]").dataset.messages;
      if (session) this.request({ action: "leave", session }, true).catch(() => {});
      session = null;
      busy = false;
      status.textContent = message || "";
      render();
    };
    const update = data => {
      friends = this.nearby(data.friends);
      for (const id of profiles.keys()) if (!friends.some(f => f.id === id)) profiles.delete(id);
      for (const f of friends) {
        if (!profiles.has(f.id)) profiles.set(f.id, {
          lines: [], previous: history.find(item => item.id === (f.contact || f.id))?.text,
          incoming: false, outgoing: false, joined: false
        });
        const profile = profiles.get(f.id);
        profile.incoming = f.incoming;
        profile.outgoing = f.outgoing;
        profile.joined = f.joined;
      }
      for (const event of data.events) {
        const profile = profiles.get(event.id);
        const friend = friends.find(f => f.id === event.id);
        if (!profile || !friend) continue;
        const labels = { invite: "여행에 초대했어요.", accept: "초대를 수락했어요.", decline: "초대를 거절했어요." };
        if (event.action !== "invite") {
          profile.lines.push(friend.name + " · " + (event.message || labels[event.action]));
        }
        profile.lines = profile.lines.slice(-50);
        profile.unread = selected !== event.id;
        if (event.action === "invite") {
          profile.inviteText = event.message || "";
          selected = event.id;
          field.value = "";
          if (!sheet.open) sheet.showModal();
          if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            sheet.animate([{ transform: "translateY(100%)" }, { transform: "translateY(0)" }],
              { duration: 280, easing: "ease-out" });
          }
        }
      }
      if (selected && profiles.get(selected)?.joined && sheet.open) pauseLocation();
      for (const [id, profile] of profiles) archive(id, profile);
      if (chatting && !profiles.get(selected)?.joined) {
        chatting = false;
        startLocation();
      }
      status.textContent = friends.length ? "" : "지금 1km 안에 검색을 켠 사람이 없어요.";
      render();
    };
    const poll = async () => {
      if (!session || busy || (!chatting && !locationFix)) return;
      if (!chatting && Date.now() - locationFix.time > 60000) {
        locationFix = null;
        friends = [];
        status.textContent = "현재 위치를 다시 확인하고 있어요.";
        render();
        const version = locationVersion;
        navigator.geolocation.getCurrentPosition(
          position => { if (version === locationVersion) receivePosition(position); },
          () => { if (version === locationVersion) locationError(); },
          { maximumAge: 0, timeout: 20000 }
        );
        return;
      }
      const active = session;
      const inChat = chatting;
      busy = true;
      try {
        const data = await this.request(inChat ? { action: "chat", session: active } :
          { action: "search", session: active, identity, ...locationFix, name: savedName || "여행자" });
        if (active === session && chatting === inChat && (inChat || locationFix)) update(data);
      } catch {
        if (active === session && inChat) status.textContent = "연결을 다시 확인하고 있어요.";
        else if (active === session && !chatting) stop("주변 검색 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.");
      } finally {
        if (active === session) busy = false;
      }
    };
    const receivePosition = ({ coords, timestamp }) => {
      if (!this.approved || !session || chatting) return;
      if (coords.accuracy > 100) {
        locationFix = null;
        friends = [];
        status.textContent = "정확한 위치를 찾고 있어요. 실외에서 다시 확인해 주세요.";
        render();
        return;
      }
      locationFix = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy, time: timestamp };
      poll();
    };
    const locationError = () => {
      if (session) stop("브라우저의 위치 권한을 확인해 주세요.");
    };
    const startLocation = () => {
      const version = ++locationVersion;
      status.textContent = "내 위치를 확인하고 있어요.";
      watch = navigator.geolocation.watchPosition(position => {
        if (version === locationVersion) receivePosition(position);
      }, () => {
        if (version === locationVersion) locationError();
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    };
    toggle.onclick = () => {
      if (this.approved) return stop("검색을 껐어요.");
      if (!navigator.geolocation || !window.isSecureContext) {
        status.textContent = "위치 기능은 HTTPS 주소에서 사용할 수 있어요.";
        return;
      }
      this.approved = true;
      session = crypto.randomUUID();
      startLocation();
      render();
      timer = setInterval(poll, 2500);
    };
    const act = async action => {
      const target = selected;
      const profile = profiles.get(target);
      const message = field.value.trim();
      if (!profile || profile.sending || (action === "message" && !message)) return;
      const active = session;
      profile.sending = true;
      try {
        const withMessage = action === "message" || action === "invite";
        const data = await this.request({ session: active, target, action, message: withMessage ? message : "" });
        if (active !== session || profiles.get(target) !== profile) return;
        if (!data.ok) {
          status.textContent = "친구가 검색을 껐거나 범위를 벗어났어요.";
          return;
        }
        const labels = { invite: "여행 초대를 보냈어요.", accept: "초대를 수락했어요.", decline: "초대를 거절했어요." };
        const text = action === "invite" && message ? labels.invite + "\n" + message :
          action === "message" ? message : labels[action];
        profile.lines.push("나 · " + text);
        if (withMessage && selected === target && field.value.trim() === message) field.value = "";
        if (action === "invite") profile.outgoing = true;
        if (action === "accept" || action === "decline") {
          profile.incoming = false;
          profile.joined = action === "accept";
          if (profile.joined && selected === target && sheet.open) pauseLocation();
        }
        archive(target, profile);
        render();
      } catch {
        if (active === session) status.textContent = "전송하지 못했어요. 다시 시도해 주세요.";
      } finally {
        profile.sending = false;
      }
    };
    get("[data-invite]").onclick = () => act(profiles.get(selected)?.joined ? "message" : "invite");
    get("[data-yes]").onclick = () => act("accept");
    get("[data-no]").onclick = () => act("decline");
    field.onkeydown = event => {
      if (event.key === "Enter" && !event.isComposing) get("[data-invite]").click();
    };
    const destroy = () => {
      if (stopped) return;
      stopped = true;
      stop();
      window.removeEventListener("pagehide", destroy);
      sheet.remove();
    };
    get("[data-close]").onclick = () => sheet.close();
    sheet.onclose = () => {
      if (!this.approved) return destroy();
      selected = null;
      field.value = "";
      if (chatting) {
        chatting = false;
        startLocation();
      }
      render();
    };
    window.addEventListener("pagehide", destroy);
    document.body.append(sheet);
    render();
    sheet.showModal();
  },

  setSwitch(button) {
    button.setAttribute("aria-checked", String(this.approved));
    button.setAttribute("aria-label", "주변 친구 찾기");
    button.innerHTML = `주변 친구 찾기 <span aria-hidden="true" style="display:inline-flex;align-items:center;justify-content:${this.approved ? "flex-end" : "flex-start"};background:${this.approved ? "var(--mint)" : "var(--line)"};width:40px;height:24px;border-radius:20px;padding:3px;vertical-align:middle"><span style="width:18px;height:18px;border-radius:50%;background:var(--deep)"></span></span>`;
  },

  connect() {
    const app = document.getElementById("app");
    const insert = () => {
      const departure = app.querySelector('[data-do="depart"][data-value="gps"]');
      const target = departure?.closest(".dock") || departure || app.querySelector(".trip .place small, .trip .next h2");
      if (!target || app.querySelector("[data-nearby]")) return;
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.nearby = "";
      button.style.cssText = "justify-self:end;width:fit-content;min-height:44px;padding:6px 0 6px 10px;border:0;background:none;color:var(--lime,var(--mint,#cfe6d2));font-size:14px;font-weight:700;display:inline-flex;align-items:center;gap:6px";
      button.textContent = "주변 친구 찾기";
      button.onclick = () => this.open();
      if (target.matches("small, h2")) {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px";
        target.replaceWith(row);
        row.append(target, button);
      } else {
        target.before(button);
      }
    };
    new MutationObserver(insert).observe(app, { childList: true });
    insert();
  }
};

// 단일 Node 프로세스로 앱과 검색 API를 같은 주소에서 제공한다.
// 공개 배포 시 BLIND_TRIP_ORIGIN에 앱의 HTTPS 출처를 지정한다.
function startNearbyServer() {
  const http = require("node:http");
  const fs = require("node:fs");
  const { randomUUID, createHash } = require("node:crypto");
  const sessions = new Map();
  const people = new Map();
  const port = Number(process.env.PORT || process.env.BLIND_TRIP_PORT || 8013);
  const origin = process.env.BLIND_TRIP_ORIGIN || "http://127.0.0.1:" + port;
  const host = process.env.PORT && origin.startsWith("https://") ? "0.0.0.0" : "127.0.0.1";
  const files = new Set(["index.html", "app.js", "draw.js", "places.js", "world.js", "map.js",
    "leaflet.js", "leaflet.css", "style.css", "together.js", "ai.js", "photo.js", "share.js", "weather.js",
    "home.js", "prep.js"]);

  function remove(person) {
    sessions.delete(person.session);
    people.delete(person.id);
    for (const other of people.values()) {
      other.links.delete(person.id);
      other.events = other.events.filter(event => event.id !== person.id);
    }
  }
  function expire() {
    for (const person of people.values()) {
      if (Date.now() - person.seen > 15000) remove(person);
    }
  }
  setInterval(expire, 3000);
  function search(body, me) {
    const { session, lat, lng, name, time } = body;
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180 ||
        !Number.isFinite(time) || Math.abs(Date.now() - time) > 60000 ||
        typeof name !== "string" || !name.trim() || name.length > 16) return null;
    if (!me) {
      const identity = typeof body.identity === "string" && /^[a-f0-9-]{36}$/.test(body.identity)
        ? body.identity : randomUUID();
      const contact = createHash("sha256").update(identity).digest("hex");
      me = { session, id: randomUUID(), contact, name, events: [], links: new Map() };
      sessions.set(session, me);
      people.set(me.id, me);
    }
    const accuracy = Number.isFinite(body.accuracy) && body.accuracy >= 0 && body.accuracy <= 100 ? body.accuracy : null;
    Object.assign(me, { lat, lng, accuracy, name: name.trim(), seen: Date.now(), chatting: false });
    return results(me);
  }
  function results(me) {
    const friends = [];
    for (const other of people.values()) {
      if (other === me || other.contact === me.contact) continue;
      const link = me.links.get(other.id);
      if (link !== "joined" && (me.chatting || other.chatting)) continue;
      const meters = link === "joined" ? null : Together.distance(me, other);
      if (meters > 1000) {
        me.links.delete(other.id);
        other.links.delete(me.id);
        continue;
      }
      friends.push({ id: other.id, contact: other.contact, name: other.name, approved: true,
        meters,
        close: meters !== null && me.accuracy !== null && other.accuracy !== null &&
          meters <= me.accuracy + other.accuracy,
        incoming: link === "incoming", outgoing: link === "outgoing", joined: link === "joined" });
    }
    const events = me.events.splice(0);
    return { friends, events };
  }
  function handle(body) {
    expire();
    const { session, action, target, message } = body;
    if (typeof session !== "string" || !/^[a-f0-9-]{36}$/.test(session)) return null;
    const me = sessions.get(session);
    if (action === "search") return search(body, me);
    if (action === "chat") {
      if (!me) return { friends: [], events: [] };
      me.chatting = true;
      me.seen = Date.now();
      return results(me);
    }
    if (action === "leave") {
      if (me) remove(me);
      return { ok: true };
    }
    const other = people.get(target);
    if (!me || !other || me === other) return { ok: false };
    const joined = me.links.get(target) === "joined";
    if (!joined && (me.chatting || other.chatting || Together.distance(me, other) > 1000)) return { ok: false };
    const event = { id: me.id, action };
    if (action === "message" || action === "invite") {
      const text = message ?? "";
      if (typeof text !== "string" || text.length > 100 || (action === "message" && !text.trim())) return null;
      if (text.trim()) event.message = text.trim();
    }
    if (action === "invite" && !me.links.has(target)) {
      me.links.set(target, "outgoing");
      other.links.set(me.id, "incoming");
    } else if (["accept", "decline"].includes(action) && me.links.get(target) === "incoming") {
      if (action === "accept") {
        me.links.set(target, "joined");
        other.links.set(me.id, "joined");
      } else {
        me.links.delete(target);
        other.links.delete(me.id);
      }
    } else if (action !== "message") return { ok: false };
    other.events.push(event);
    if (other.events.length > 50) other.events.shift();
    return { ok: true };
  }
  http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "POST" && req.url === "/api/nearby") {
      if (req.headers.origin !== origin || req.headers["content-type"] !== "application/json") {
        res.writeHead(403).end();
        return;
      }
      try {
        let body = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 2048) throw Error();
        }
        const result = handle(JSON.parse(body));
        if (!result) throw Error();
        res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result));
      } catch {
        res.writeHead(400).end();
      }
      return;
    }
    const path = req.url.split("?")[0];
    const file = path === "/" ? "index.html" : path.slice(1);
    if (req.method !== "GET" || !files.has(file)) return res.writeHead(404).end();
    try {
      let data = fs.readFileSync(require("node:path").join(__dirname, file), "utf8");
      if (file === "index.html" && !data.includes('src="together.js"')) {
        data = data.replace('<script src="app.js">', '<script src="together.js"></script><script src="app.js">');
      }
      const type = file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html";
      res.writeHead(200, { "Content-Type": type + "; charset=utf-8" }).end(data);
    } catch {
      res.writeHead(404).end();
    }
  }).listen(port, host);
}

if (typeof document === "undefined") {
  startNearbyServer();
} else if (Together.ready) {
  Together.connect();
}
