// [팀원 1 전용] 실제 지도, 안개, 위치(GPS), 개척률, 시연 모드
const CLEAR = 130;          // 한 번에 안개가 걷히는 반경(m)
const ARRIVE = 100;         // 목적지에 이만큼 가까워지면 도착(m)
const KOREA = [[33.9, 125.9], [38.5, 129.7]]; // 전국이 보이는 범위
// 도시마다 역과 장소를 모두 담는 네모를 개척률 계산 구역으로 씀
const areaOf = (region) => {
  const all = [region.station, ...PLACES.filter((p) => p.region === region.id)], a = all.map((p) => p.lat), b = all.map((p) => p.lng);
  return { south: Math.min(...a) - .005, north: Math.max(...a) + .005, west: Math.min(...b) - .006, east: Math.max(...b) + .006 };
};
const World = {
  region: REGIONS[0], mode: "gps", pos: null, points: [], zones: {}, walking: false, status: "", watch: null, timer: null, map: null, el: null, onMove: null, onZone: null,

  key() { return "blind-trip-fog-" + this.mode; }, // 시연 기록과 실제 기록을 따로 저장
  load(mode) {
    this.mode = mode; this.points = []; this.zones = {}; this.pos = null; this.status = "";
    try { const d = JSON.parse(localStorage.getItem(this.key())); if (d) { this.points = d.points || []; this.zones = d.zones || {}; } } catch (e) {}
    this.rateCache = null; this.draw();
  },
  save() { try { localStorage.setItem(this.key(), JSON.stringify({ points: this.points, zones: this.zones })); } catch (e) {} },
  clear() { this.points = []; this.zones = {}; this.rateCache = null; this.save(); this.draw(); },

  setRegion(region) { this.region = region; this.rateCache = null; },
  // 도시를 100m 칸으로 나눠, 안개가 걷힌 칸의 비율(%)
  rate() {
    if (this.rateCache !== null && this.rateCache !== undefined) return this.rateCache;
    const A = areaOf(this.region), dLat = 100 / 111195, dLng = dLat / Math.cos(A.south * RAD), rows = Math.ceil((A.north - A.south) / dLat), cols = Math.ceil((A.east - A.west) / dLng), open = new Set();
    this.points.forEach(([a, b]) => {
      const i = Math.round((a - A.south) / dLat), j = Math.round((b - A.west) / dLng);
      for (let y = i - 2; y <= i + 2; y++) for (let x = j - 2; x <= j + 2; x++)
        if (y >= 0 && x >= 0 && y < rows && x < cols && distance({ lat: a, lng: b }, { lat: A.south + y * dLat, lng: A.west + x * dLng }) < CLEAR) open.add(y * cols + x);
    });
    return (this.rateCache = open.size / (rows * cols) * 100);
  },
  // 위치 하나를 받아 안개를 걷고 새 구역을 확인
  visit(p) {
    const last = this.pos; this.pos = p;
    const gap = last ? distance(last, p) : 0, steps = gap < 200 ? Math.max(1, Math.ceil(gap / 40)) : 1;
    for (let i = 1; i <= steps; i++) {
      const q = steps === 1 ? p : { lat: last.lat + (p.lat - last.lat) * i / steps, lng: last.lng + (p.lng - last.lng) * i / steps };
      if (!this.points.some(([a, b]) => distance({ lat: a, lng: b }, q) < 35)) { this.points.push([+q.lat.toFixed(5), +q.lng.toFixed(5)]); this.rateCache = null; }
    }
    ZONES.forEach((z) => { if (!this.zones[z.id] && distance(z, p) < ZONE_RADIUS) { this.zones[z.id] = "open"; if (this.onZone) this.onZone(z); } });
    if (this.map) this.map.setView([p.lat, p.lng], this.map.getZoom(), { animate: false });
    this.draw(); if (this.onMove) this.onMove();
  },
  startGps() {
    this.stop();
    if (!navigator.geolocation) { this.status = "이 브라우저에서는 위치를 쓸 수 없어요."; return; }
    this.status = "내 위치를 찾고 있어요.";
    this.watch = navigator.geolocation.watchPosition((g) => {
      if (g.coords.accuracy > 100) { this.status = "위치가 아직 정확하지 않아요. 실외로 나가면 좋아져요."; if (this.onMove) this.onMove(); return; }
      this.status = ""; this.visit({ lat: g.coords.latitude, lng: g.coords.longitude }); this.save();
    }, (e) => {
      this.status = e.code === 1 ? "위치 권한이 꺼져 있어요. 도착 버튼으로 계속할 수 있어요." : "위치를 찾지 못했어요. 도착 버튼으로 계속할 수 있어요.";
      if (this.onMove) this.onMove();
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  },
  stop() { if (this.watch !== null) navigator.geolocation.clearWatch(this.watch); this.watch = null; clearInterval(this.timer); this.walking = false; },
  // 실제 보행 경로. 한 번 받은 길은 기억해 두고, 못 받으면 직선으로 대신함
  roads: {},
  path(from, to) {
    const id = [from.lat, from.lng, to.lat, to.lng].map((n) => n.toFixed(4)).join(",");
    if (!this.roads[id]) {
      let saved = null; try { saved = JSON.parse(localStorage.getItem("blind-trip-road-" + id)); } catch (e) {}
      this.roads[id] = saved ? Promise.resolve(saved) : this.askRoad(from, to).then((road) => {
        if (road.length > 2) { try { localStorage.setItem("blind-trip-road-" + id, JSON.stringify(road)); } catch (e) {} }
        else delete this.roads[id]; // 실패했으면 다음에 다시 시도
        return road;
      });
    }
    return this.roads[id];
  },
  // FOSSGIS OSRM 서버에 물어봄. 8초까지 기다림
  async askRoad(from, to) {
    const line = [from, { lat: to.lat, lng: to.lng }], stop = new AbortController(), late = setTimeout(() => stop.abort(), 8000);
    try {
      const at = (p) => p.lng.toFixed(5) + "," + p.lat.toFixed(5);
      const res = await fetch("https://routing.openstreetmap.de/routed-foot/route/v1/foot/" + at(from) + ";" + at(to) + "?overview=full&geometries=geojson", { signal: stop.signal });
      const road = (await res.json()).routes[0].geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
      const long = road.reduce((m, p, i) => m + (i ? distance(road[i - 1], p) : 0), 0);
      // 엉뚱하게 먼 길이나 다른 곳이 오면 쓰지 않음
      if (road.length < 2 || !(long < distance(from, to) * 4 + 500) || distance(road[0], from) > 400 || distance(road[road.length - 1], to) > 400) return line;
      return [from, ...road, line[1]];
    } catch (e) { console.warn("길을 받지 못해 직선으로 이동합니다.", e); return line; } finally { clearTimeout(late); }
  },
  // 시연 모드: 도시까지 약 3.5초 동안 이동. 걸은 것이 아니므로 개척률에는 넣지 않음
  ride(from, to, done) {
    if (this.walking) return;
    this.walking = true; const began = performance.now(), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.timer = setInterval(() => {
      const t = calm ? 1 : Math.min(1, (performance.now() - began) / 3500);
      this.pos = { lat: from.lat + (to.lat - from.lat) * t, lng: from.lng + (to.lng - from.lng) * t };
      this.extra.push([this.pos.lat, this.pos.lng]); this.draw();
      if (t >= 1) { clearInterval(this.timer); this.walking = false; done(); }
    }, 40);
  },
  // 시연 모드: 실제 길을 따라 약 5초 동안 걸어가는 것처럼 위치를 옮김
  async walkTo(to, done) {
    if (this.walking) return;
    this.walking = true;
    const road = await this.path(this.pos || this.region.station, to), spots = [];
    if (!this.walking) return; // 길을 받는 동안 여행을 그만둔 경우
    road.forEach((p, i) => {
      if (!i) return;
      const q = road[i - 1], n = Math.max(1, Math.ceil(distance(q, p) / 30));
      for (let k = 1; k <= n; k++) spots.push({ lat: q.lat + (p.lat - q.lat) * k / n, lng: q.lng + (p.lng - q.lng) * k / n });
    });
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, began = performance.now(); let i = 0;
    this.timer = setInterval(() => {
      const goal = calm ? spots.length : Math.min(spots.length, Math.ceil((performance.now() - began) / 5000 * spots.length));
      while (i < goal) this.visit(spots[i++]);
      if (i >= spots.length) { clearInterval(this.timer); this.walking = false; this.save(); done(); }
    }, 40);
  },
  // 목적지 이름 대신 방향과 거리만 알려줌
  compass(to) {
    if (!this.pos) return "";
    // 시연 모드에서는 버튼을 누르기 전에 다음 길을 미리 받아둠
    const next = this.mode === "demo" && !this.walking ? to.lat + "," + to.lng + "," + this.pos.lat : "";
    if (next && next !== this.ready) { this.ready = next; this.path(this.pos, to); }
    const m = distance(this.pos, to), a = Math.atan2((to.lng - this.pos.lng) * Math.cos(to.lat * RAD), to.lat - this.pos.lat) / RAD;
    const dir = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"][Math.round((a + 360) / 45) % 8];
    return dir + "쪽으로 " + (m < 1000 ? Math.round(m / 10) * 10 + "m" : (m / 1000).toFixed(1) + "km");
  },

  // 지도는 한 번만 만들고, 화면이 바뀔 때마다 slot으로 옮겨 붙임
  // view: "" 내 위치 중심, "nation" 전국, "area" 도시 전체(목적지 위치를 숨김), "stops" 장소가 다 보이게
  // clear: 걷지 않았지만 안개를 걷어 보여줄 곳
  // flags: 깃발을 꽂을 곳. count가 있으면 숫자도 씀
  mount(slot, stops, view, clear, flags) {
    if (!this.map) {
      this.el = document.createElement("div"); this.el.className = "world"; slot.appendChild(this.el);
      this.map = L.map(this.el, { zoomControl: false, attributionControl: true, minZoom: 5, zoomSnap: .25, maxZoom: 18 }).setView([START.lat, START.lng], 15);
      this.map.attributionControl.setPrefix(false);
      // 파일을 더블클릭해 열면(file://) 지도 서버가 거절하므로 간단한 배경만 사용
      if (location.protocol.startsWith("http")) L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> | <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">OSRM</a>', referrerPolicy: "strict-origin-when-cross-origin" }).on("tileload", () => { if (!this.tiles) { this.tiles = true; this.draw(); } }).addTo(this.map);
      this.fog = document.createElement("canvas"); this.fog.className = "fog"; this.el.appendChild(this.fog);
      this.marks = L.layerGroup().addTo(this.map);
      this.map.on("move zoom viewreset resize", () => this.draw());
    } else slot.appendChild(this.el);
    this.map.invalidateSize({ animate: false });
    this.nation = view === "nation"; // 전국에서는 땅 모양이 비치게 안개를 옅게
    this.stops = stops; this.flags = flags || []; this.extra = (clear || []).map((p) => [p.lat, p.lng]);
    const A = areaOf(this.region), home = this.region.station;
    if (view === "nation") this.map.fitBounds(KOREA, { animate: false });
    else if (view === "area") this.map.fitBounds([[A.south, A.west], [A.north, A.east]], { animate: false });
    else if (view === "stops" && stops.length) this.map.fitBounds([[home.lat, home.lng], ...stops.map((p) => [p.lat, p.lng])], { padding: [36, 36], animate: false });
    else { const p = this.pos || stops[stops.length - 1] || home; this.map.setView([p.lat, p.lng], 15, { animate: false }); }
    this.draw();
  },
  draw() {
    if (!this.map || !this.el.isConnected) return;
    const size = this.map.getSize(), k = Math.min(2, devicePixelRatio || 1), c = this.fog, x = c.getContext("2d");
    if (c.width !== size.x * k || c.height !== size.y * k) { c.width = size.x * k; c.height = size.y * k; }
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, size.x, size.y);
    x.fillStyle = this.nation ? "rgba(24,52,74,.78)" : "rgba(24,52,74,.95)"; x.fillRect(0, 0, size.x, size.y);
    x.globalCompositeOperation = "destination-out";
    const px = (lat, lng) => this.map.latLngToContainerPoint([lat, lng]);
    const mid = this.map.getCenter(), r = Math.abs(px(mid.lat + CLEAR / 111195, mid.lng).y - px(mid.lat, mid.lng).y) * 1.35 < 26 ? 26 : Math.abs(px(mid.lat + CLEAR / 111195, mid.lng).y - px(mid.lat, mid.lng).y) * 1.35; // 멀리서 봐도 길이 보이게
    this.points.concat(this.extra || []).forEach(([a, b]) => {
      const p = px(a, b); if (p.x < -r || p.y < -r || p.x > size.x + r || p.y > size.y + r) return;
      const g = x.createRadialGradient(p.x, p.y, r * .45, p.x, p.y, r); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.fill();
    });
    if (!this.tiles) { // 지도를 못 불러오면 200m 격자로 대신 표시
      x.globalCompositeOperation = "destination-over"; x.strokeStyle = "#fff"; x.lineWidth = 5; x.beginPath();
      const g = 200 / 111195, h = g / Math.cos(37.55 * RAD), b = this.map.getBounds();
      if (this.map.getZoom() > 12) {
        for (let v = Math.floor(b.getSouth() / g) * g; v < b.getNorth(); v += g) { const y = px(v, mid.lng).y; x.moveTo(0, y); x.lineTo(size.x, y); }
        for (let v = Math.floor(b.getWest() / h) * h; v < b.getEast(); v += h) { const q = px(mid.lat, v).x; x.moveTo(q, 0); x.lineTo(q, size.y); }
      }
      x.stroke(); x.fillStyle = "#CFE6D2"; x.fillRect(0, 0, size.x, size.y);
    }
    x.globalCompositeOperation = "source-over"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "20px 'Do Hyeon', sans-serif";
    (this.stops || []).forEach((s, i) => { const p = px(s.lat, s.lng); x.fillStyle = "#18242E"; x.beginPath(); x.arc(p.x, p.y, 16, 0, 7); x.fill(); x.lineWidth = 2; x.strokeStyle = "#fff"; x.stroke(); x.fillStyle = "#fff"; x.fillText(i + 1, p.x, p.y + 1); });
    (this.flags || []).forEach((f) => {
      const p = px(f.lat, f.lng), h = 34; x.lineJoin = "round"; x.lineCap = "round";
      x.strokeStyle = "#18242E"; x.lineWidth = 3.5; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x, p.y - h); x.stroke();
      x.fillStyle = "#FF7A59"; x.lineWidth = 2; x.beginPath(); x.moveTo(p.x, p.y - h); x.lineTo(p.x + 27, p.y - h + 9.5); x.lineTo(p.x, p.y - h + 19); x.closePath(); x.fill(); x.stroke();
      if (f.count) { x.fillStyle = "#18242E"; x.font = "14px 'Do Hyeon', sans-serif"; x.fillText(f.count, p.x + 9, p.y - h + 10); }
    });
    if (this.extra && this.extra.length && !this.pos && !this.hideMe) { const p = px(...this.extra[0]); x.fillStyle = "#FF7A59"; x.strokeStyle = "#fff"; x.lineWidth = 4; x.beginPath(); x.arc(p.x, p.y, 10, 0, 7); x.fill(); x.stroke(); }
    if (this.pos && !this.hideMe) { const p = px(this.pos.lat, this.pos.lng); x.fillStyle = "#FF7A59"; x.strokeStyle = "#fff"; x.lineWidth = 4; x.beginPath(); x.arc(p.x, p.y, 10, 0, 7); x.fill(); x.stroke(); }
  }
};
