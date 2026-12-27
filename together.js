// [팀원 5 전용] 친구와 같은 여행 하기
const Together = {
  ready: false,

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
        await navigator.share({ title: "BLIND TRIP", url: url.href });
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
    return friends.filter(friend => friend.approved === true && friend.meters >= 0 && friend.meters <= 1000)
      .sort((a, b) => a.meters - b.meters);
  },

  distance(a, b) {
    const rad = Math.PI / 180;
    const lat = (a.lat + b.lat) * rad / 2;
    return 6371000 * Math.hypot((a.lat - b.lat) * rad, (a.lng - b.lng) * rad * Math.cos(lat));
  },

  async makeCode(pc, description) {
    await pc.setLocalDescription(description);
    if (pc.iceGatheringState !== "complete") {
      await new Promise(resolve => {
        const done = () => {
          clearTimeout(timer);
          pc.removeEventListener("icegatheringstatechange", check);
          resolve();
        };
        const check = () => { if (pc.iceGatheringState === "complete") done(); };
        const timer = setTimeout(done, 8000);
        pc.addEventListener("icegatheringstatechange", check);
        check();
      });
    }
    const { type, sdp } = pc.localDescription;
    return "BT1." + btoa(JSON.stringify({ type, sdp }));
  },

  parseCode(value) {
    if (!value.startsWith("BT1.") || value.length > 24000) throw Error();
    const { type, sdp } = JSON.parse(atob(value.slice(4)));
    if (!["offer", "answer"].includes(type) || typeof sdp !== "string" ||
        !sdp.startsWith("v=0") || !sdp.includes("m=application ") ||
        /m=(audio|video) /i.test(sdp)) throw Error();
    return { type, sdp };
  },

  open() {
    const current = document.querySelector("#nearby-title");
    if (current) {
      const dialog = current.closest("dialog");
      if (!dialog.open) dialog.showModal();
      return;
    }
    const sheet = document.createElement("dialog");
    sheet.setAttribute("aria-labelledby", "nearby-title");
    sheet.style.cssText = "width:min(430px,94vw);max-height:90dvh;margin:auto auto 0;border:0;border-radius:24px 24px 0 0;padding:24px;background:var(--deep);color:white";
    sheet.innerHTML = `
      <section style="display:grid;gap:12px">
        <h1 class="small" id="nearby-title">주변 친구 찾기</h1>
        <div data-profile hidden>
          <h2 data-name></h2>
          <div data-chat role="log" style="max-height:25dvh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere"></div>
          <a class="link center" data-ticket hidden>친구의 여행 티켓 보기</a>
          <div data-invitation hidden>
            <p>함께 여행하자는 초대가 왔어요.</p>
            <div class="two">
              <button class="main" type="button" data-yes>수락</button>
              <button class="chip" type="button" data-no>거절</button>
            </div>
          </div>
          <label>메시지<input data-message maxlength="100" placeholder="짧은 메시지 보내기" autocomplete="off"></label>
          <div class="two">
            <button class="chip" type="button" data-send>보내기</button>
            <button class="main" type="button" data-invite>여행 초대</button>
          </div>
          <button class="link center" type="button" data-back>친구 목록으로</button>
        </div>
        <div data-list style="display:grid;gap:12px">
        <div data-setup>
        <p>친구와 코드를 주고받고 둘 다 승인하면 1km 안의 친구가 보여요. 승인한 친구에게 내 위치가 전송돼요.</p>
        <label>내 별명<input data-nickname maxlength="16" placeholder="여행자" autocomplete="off"></label>
        <p>한 명은 초대 코드를 만들고, 다른 한 명은 받은 코드를 붙여넣어 주세요.</p>
        <button class="chip" type="button" data-create>초대 코드 만들기</button>
        <div data-output hidden>
          <label>친구에게 보낼 코드<input readonly></label>
          <button class="link center" type="button" data-copy>코드 복사</button>
        </div>
        <label>받은 초대·응답 코드<input data-code autocomplete="off" placeholder="여기에 붙여넣기"></label>
        <button class="chip" type="button" data-accept>받은 코드 연결하기</button>
        </div>
        <div aria-live="polite" style="display:grid;gap:8px"></div>
        <p role="status"></p>
        <button class="main" type="button" data-toggle disabled>승인하고 친구 찾기</button>
        </div>
        <button class="link center" type="button" data-hide hidden>여행 화면으로 · 위치 공유 유지</button>
        <button class="link center" type="button" data-close>닫고 위치 공유 종료</button>
      </section>`;
    const get = selector => sheet.querySelector(selector);
    const list = get("[aria-live]");
    const status = get("[role=status]");
    const toggle = get("[data-toggle]");
    const input = get("[data-code]");
    const output = get("[data-output] input");
    const peers = new Set();
    let selected = null;
    let pending = null;
    let watch = null;
    let here = null;
    let stopped = false;
    let busy = false;
    const tell = text => { status.textContent = text; };
    const send = (peer, data) => {
      if (peer.channel?.readyState !== "open") return false;
      try { peer.channel.send(JSON.stringify(data)); return true; } catch { peer.channel.close(); return false; }
    };
    const fresh = point => point && Date.now() - point.time < 45000;
    const broadcast = () => {
      if (!this.approved || !fresh(here)) return;
      for (const peer of peers) {
        if (peer.approved) send(peer, { point: { lat: here.lat, lng: here.lng, age: Date.now() - here.time } });
      }
    };
    const visiblePeers = () => this.nearby([...peers]
      .filter(peer => peer.channel?.readyState === "open" && fresh(here) && fresh(peer.point))
      .map(peer => ({ peer, name: peer.name, approved: peer.approved, meters: this.distance(here, peer.point) })));
    const showProfile = peer => {
      if (selected !== peer) get("[data-message]").value = "";
      selected = peer;
      if (peer) peer.unread = false;
      render();
    };
    const addLine = (peer, text) => {
      peer.lines.push(text);
      if (peer.lines.length > 50) peer.lines.shift();
      if (selected !== peer || !sheet.open) peer.unread = true;
      render();
    };
    const render = () => {
      const connected = [...peers].filter(peer => peer.channel?.readyState === "open");
      const friends = visiblePeers();
      if (selected && !friends.some(friend => friend.peer === selected)) {
        get("[data-message]").value = "";
        selected = null;
      }
      get("[data-profile]").hidden = !selected;
      get("[data-list]").style.display = selected ? "none" : "grid";
      get("[data-setup]").hidden = this.approved;
      get("[data-hide]").hidden = !this.approved;
      if (selected) {
        get("[data-name]").textContent = selected.name;
        const chat = get("[data-chat]");
        const text = selected.lines.join("\n");
        if (chat.textContent !== text) {
          chat.textContent = text;
          chat.scrollTop = chat.scrollHeight;
        }
        get("[data-invitation]").hidden = !selected.incoming;
        const ticket = get("[data-ticket]");
        ticket.hidden = !selected.ticket;
        ticket.textContent = sSafeTicketLabel();
        if (selected.ticket) ticket.href = this.tripUrl(selected.ticket).href;
        else ticket.removeAttribute("href");
        const invite = get("[data-invite]");
        invite.disabled = !!(selected.incoming || selected.outgoing || selected.joined);
        invite.textContent = selected.joined ? "함께 여행" : selected.outgoing ? "응답 대기 중" : "여행 초대";
      }
      toggle.disabled = !connected.length;
      toggle.textContent = this.approved ? "승인 취소하고 숨기기" : "승인하고 친구 찾기";
      list.replaceChildren();
      if (!this.approved) return;
      if (!friends.length) {
        list.textContent = !connected.some(peer => peer.approved) ? "친구의 승인을 기다리고 있어요." :
          !fresh(here) || !connected.some(peer => fresh(peer.point)) ? "두 휴대폰의 위치를 확인하고 있어요." :
          "1km 안에 승인한 친구가 없어요.";
      }
      for (const friend of friends) {
        const row = document.createElement("button");
        row.type = "button";
        row.style.cssText = "background:var(--mint);color:var(--ink);padding:14px 18px;border-radius:16px;font-weight:700";
        row.textContent = friend.name + " · 약 " + Math.max(10, Math.round(friend.meters / 10) * 10) + "m" +
          (friend.peer.incoming ? " · 초대 도착" : friend.peer.unread ? " · 새 메시지" : "");
        row.onclick = () => showProfile(friend.peer);
        list.append(row);
      }
    };
    const sSafeTicketLabel = () => typeof s !== "undefined" && s.started ? "친구의 티켓 링크 복사" : "친구의 여행 티켓 보기";
    get("[data-back]").onclick = () => showProfile(null);
    get("[data-ticket]").onclick = event => {
      event.preventDefault();
      if (!selected?.ticket || !visiblePeers().some(f => f.peer === selected)) return;
      if (s.started) {
        const peer = selected;
        navigator.clipboard.writeText(this.tripUrl(peer.ticket).href)
          .then(() => addLine(peer, "링크를 복사했어요."))
          .catch(() => addLine(peer, "링크를 복사하지 못했어요."));
        return;
      }
      const trip = selected.ticket;
      if (!trip.ids.every(id => PLACES.some(place => place.id === id)) ||
          !Object.hasOwn(HOURS, trip.c.time) || !Object.hasOwn(BUDGETS, trip.c.budget) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(trip.c.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(trip.c.start) ||
          !["느긋하게", "부지런하게"].includes(trip.c.pace)) {
        addLine(selected, "친구의 티켓 정보를 확인할 수 없어요.");
        return;
      }
      if (!window.confirm("지금 티켓을 친구의 티켓으로 바꿀까요?")) return;
      s.ids = trip.ids;
      Object.assign(s.c, trip.c);
      s.at = -1;
      go("ticket");
      sheet.close();
    };
    get("[data-send]").onclick = () => {
      const field = get("[data-message]");
      const text = field.value.trim();
      if (selected && text && visiblePeers().some(f => f.peer === selected) && send(selected, { message: text })) {
        addLine(selected, "나 · " + text);
        field.value = "";
      }
    };
    get("[data-message]").onkeydown = event => {
      if (event.key === "Enter" && !event.isComposing) get("[data-send]").click();
    };
    get("[data-invite]").onclick = () => {
      if (!selected || selected.incoming || selected.outgoing || selected.joined ||
          !visiblePeers().some(f => f.peer === selected)) return;
      if (send(selected, { invitation: "invite" })) {
        selected.outgoing = true;
        addLine(selected, "여행 초대를 보냈어요.");
      }
    };
    const respond = accepted => {
      if (!selected?.incoming || !visiblePeers().some(f => f.peer === selected)) return;
      if (!send(selected, { invitation: accepted ? "accept" : "decline" })) return;
      selected.incoming = false;
      selected.joined = accepted;
      addLine(selected, accepted ? "초대를 수락했어요." : "초대를 거절했어요.");
    };
    get("[data-yes]").onclick = () => respond(true);
    get("[data-no]").onclick = () => respond(false);
    const resetProfile = peer => {
      peer.lines = [];
      peer.ticket = null;
      peer.incoming = peer.outgoing = peer.joined = peer.unread = false;
      if (selected === peer) selected = null;
    };
    const revoke = () => {
      this.approved = false;
      if (watch !== null) navigator.geolocation.clearWatch(watch);
      watch = null;
      here = null;
      for (const peer of peers) {
        peer.point = null;
        resetProfile(peer);
        send(peer, { approved: false });
      }
      render();
    };
    const sync = () => {
      const active = [...peers].filter(peer => peer.approved && peer.channel?.readyState === "open");
      if (!this.approved || !active.length) {
        if (watch !== null) navigator.geolocation.clearWatch(watch);
        watch = null;
        here = null;
      } else if (watch === null) {
        if (!navigator.geolocation) {
          revoke();
          tell("위치 기능을 사용할 수 없어요. HTTPS 주소에서 열어 주세요.");
          return;
        }
        watch = navigator.geolocation.watchPosition(({ coords }) => {
          if (!this.approved || watch === null) return;
          if (coords.accuracy > 100) {
            here = null;
            tell("위치가 정확하지 않아요. 실외에서 다시 확인해 주세요.");
          } else {
            here = { lat: coords.latitude, lng: coords.longitude, time: Date.now() };
            tell("서로 승인한 친구와 위치를 공유 중이에요.");
          }
          broadcast();
          render();
        }, () => {
          if (watch === null) return;
          revoke();
          tell("위치를 확인하지 못했어요. 브라우저의 위치 권한을 확인해 주세요.");
        }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
      }
      broadcast();
      render();
    };
    const disconnect = peer => {
      if (!peers.delete(peer)) return;
      if (pending === peer) pending = null;
      if (peer === codeOwner) {
        output.value = "";
        get("[data-output]").hidden = true;
        codeOwner = null;
      }
      peer.pc.close();
      if (!stopped) {
        if (![...peers].some(p => p.channel?.readyState === "open")) revoke();
        tell("친구와의 연결이 종료됐어요. 새 코드를 만들어 다시 연결해 주세요.");
        sync();
      }
    };
    const bind = (peer, channel) => {
      peer.channel = channel;
      channel.onopen = () => {
        if (pending === peer) pending = null;
        if (peer === codeOwner) {
          output.value = "";
          get("[data-output]").hidden = true;
          codeOwner = null;
        }
        tell("친구와 연결됐어요. 두 사람 모두 승인해 주세요.");
        render();
      };
      channel.onclose = () => disconnect(peer);
      channel.onmessage = event => {
        if (typeof event.data !== "string" || event.data.length > 1500) return;
        let data;
        try { data = JSON.parse(event.data); } catch { return; }
        if (!data || typeof data !== "object") return;
        if (typeof data.approved === "boolean") {
          peer.approved = data.approved;
          if (!peer.approved) resetProfile(peer);
          peer.name = typeof data.name === "string" ? data.name.slice(0, 16) : "여행자";
          peer.point = null;
          sync();
        } else if (this.approved && peer.approved && data.point) {
          const { lat, lng, age } = data.point;
          if (Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180 &&
              Number.isFinite(age) && age >= 0 && age < 45000) {
            peer.point = { lat, lng, time: Date.now() - age };
            render();
          }
        } else if (visiblePeers().some(f => f.peer === peer)) {
          if (typeof data.message === "string" && data.message.trim() && data.message.length <= 100) {
            addLine(peer, peer.name + " · " + data.message);
          } else if (data.invitation === "invite" && peer.outgoing) {
            peer.outgoing = false;
            peer.joined = true;
            addLine(peer, "서로 초대했어요. 함께 여행해요!");
          } else if (data.invitation === "invite" && !peer.incoming && !peer.joined) {
            peer.incoming = true;
            addLine(peer, peer.name + " 님이 여행에 초대했어요.");
            if (!sheet.open) sheet.showModal();
            showProfile(peer);
          } else if (peer.joined && typeof data.ticket === "string") {
            peer.ticket = this.parseTrip(data.ticket);
            render();
          } else if (peer.outgoing && ["accept", "decline"].includes(data.invitation)) {
            peer.outgoing = false;
            peer.joined = data.invitation === "accept";
            if (peer.joined && typeof s !== "undefined" && s.ids.length === 3) {
              send(peer, { ticket: this.tripUrl(s).hash });
            }
            addLine(peer, peer.name + (peer.joined ? " 님이 초대를 수락했어요." : " 님이 초대를 거절했어요."));
          }
        }
      };
    };
    let codeOwner = null;
    const exchange = async create => {
      if (busy || stopped) return;
      busy = true;
      let peer;
      try {
        const code = create ? null : this.parseCode(input.value.trim());
        if (code?.type === "answer") {
          if (!pending) throw Error();
          await pending.pc.setRemoteDescription(code);
          tell("연결 중이에요. 두 휴대폰에서 이 창을 열어 두세요.");
        } else {
          if (pending || this.approved || [...peers].some(p => p.channel?.readyState !== "open")) {
            tell("현재 연결을 마치거나 승인을 취소한 후 새 친구를 추가해 주세요.");
            return;
          }
          const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
          peer = { pc, approved: false, lines: [] };
          peers.add(peer);
          pc.onconnectionstatechange = () => {
            if (["failed", "closed", "disconnected"].includes(pc.connectionState)) disconnect(peer);
          };
          tell("연결 코드를 만들고 있어요.");
          if (create) {
            pending = peer;
            bind(peer, pc.createDataChannel("blind-trip"));
          } else {
            pc.ondatachannel = event => bind(peer, event.channel);
            await pc.setRemoteDescription(code);
          }
          const result = await this.makeCode(pc, create ? await pc.createOffer() : await pc.createAnswer());
          if (stopped || !peers.has(peer)) return;
          codeOwner = peer;
          output.value = result;
          get("[data-output]").hidden = false;
          tell(create ? "초대 코드를 친구에게 보내고 받은 응답 코드를 아래에 붙여넣어 주세요." :
            "응답 코드를 초대한 친구에게 보내 주세요.");
        }
        input.value = "";
      } catch {
        if (peer) disconnect(peer);
        tell("연결에 실패했어요. 코드를 확인하거나 창을 닫고 다시 시작해 주세요.");
      } finally {
        busy = false;
      }
    };
    get("[data-create]").onclick = () => exchange(true);
    get("[data-accept]").onclick = () => exchange(false);
    get("[data-copy]").onclick = async () => {
      try {
        await navigator.clipboard.writeText(output.value);
        tell("코드를 복사했어요. 함께 여행할 친구에게만 보내 주세요.");
      } catch {
        output.select();
        tell("선택된 코드를 직접 복사해 주세요.");
      }
    };
    toggle.onclick = () => {
      if (this.approved) {
        revoke();
        tell("위치 공유를 중단했어요.");
        return;
      }
      this.approved = true;
      const name = get("[data-nickname]").value.trim() || "여행자";
      for (const peer of peers) send(peer, { approved: true, name });
      sync();
    };
    const timer = setInterval(() => {
      if (here && !fresh(here)) here = null;
      for (const peer of peers) if (!fresh(peer.point)) peer.point = null;
      broadcast();
      render();
    }, 3000);
    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      revoke();
      for (const peer of peers) disconnect(peer);
      window.removeEventListener("pagehide", stop);
      sheet.remove();
    };
    window.addEventListener("pagehide", stop);
    get("[data-hide]").onclick = () => sheet.close();
    get("[data-close]").onclick = () => { stop(); sheet.close(); };
    sheet.onclose = () => { if (!this.approved) stop(); };
    document.body.append(sheet);
    sheet.showModal();
  },

  connect() {
    const app = document.getElementById("app");
    const insert = () => {
      const target = app.querySelector('footer [data-do="depart"][data-value="gps"], .trip .place small, .trip .next h2');
      if (!target || app.querySelector("[data-nearby]")) return;
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.nearby = "";
      button.style.cssText = "justify-self:end;width:fit-content;min-height:44px;padding:6px 0 6px 10px;border:0;background:none;color:var(--mint);font-size:14px;font-weight:700;display:inline-flex;align-items:center;gap:6px";
      button.innerHTML = `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
        <circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 5 0 0 1 14 0v1M16 5a3.5 3.5 0 0 1 0 7m2 3q4 1 4 5"/>
      </svg>주변 친구 찾기`;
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

// 팀 검증용 주소에서만 미완성 기능을 켠다.
if (Together.ready || location.origin === "http://127.0.0.1:8012" ||
    new URLSearchParams(location.search).get("nearby") === "test") {
  Together.connect();
}
