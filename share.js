// [팀원 2 전용] 발견 기록을 이미지 한 장(1080x1350)으로 저장
const Share = {
  ready: true,
  W: 1080, H: 1350, INK: "#101010", FOG: "#101010", MINT: "#CFE66E", CORAL: "#CFE66E", PEACH: "#CFE66E",

  // trip = { day, rate, city, from, places: [{ name, note, photo, surprise }] }
  async save(trip) {
    const canvas = await this.paint(trip);
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/png"));
    if (!blob) throw new Error("이미지를 만들지 못함");
    const name = "moreugo.png", file = new File([blob], name, { type: "image/png" });
    const phone = matchMedia("(pointer: coarse)").matches;
    if (phone && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return "이미지를 내보냈어요"; }
      catch (e) { if (e.name === "AbortError") return "이미지로 저장하기"; }
    }
    if (phone) { this.preview(canvas.toDataURL("image/png")); return "이미지 다시 보기"; }
    const a = document.createElement("a"), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return "이미지를 저장했어요";
  },

  // 공유 창이 없는 브라우저(카카오톡 안 등): 이미지를 띄워 길게 눌러 저장
  preview(src) {
    const box = document.createElement("div");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "저장할 이미지");
    box.style.cssText = "position:fixed;inset:0;z-index:10;background:#101010;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px";
    const text = document.createElement("p"); text.textContent = "이미지를 길게 눌러 저장하세요.";
    const img = document.createElement("img"); img.src = src; img.alt = "발견 기록 이미지"; img.style.cssText = "max-width:100%;max-height:74vh;border-radius:16px";
    const close = document.createElement("button"); close.className = "chip"; close.textContent = "닫기"; close.onclick = () => box.remove();
    box.append(text, img, close); document.body.appendChild(box); close.focus();
  },

  async paint(trip) {
    const c = document.createElement("canvas"); c.width = this.W; c.height = this.H;
    const x = c.getContext("2d"), all = "모르는채로세곳을열었어요모르GO0123456789개척률%의외의곳말없이지나온" + trip.city.obj + trip.day + trip.places.map((p) => p.name + p.note).join("");
    if (document.fonts) await Promise.race([Promise.all([document.fonts.load("700 60px 'Pretendard Variable'", all), document.fonts.load("500 32px 'Pretendard Variable'", all)]).catch(() => {}), new Promise((ok) => setTimeout(ok, 2500))]);
    const photos = await Promise.all(trip.places.map((p) => (p.photo ? this.load(p.photo) : null)));
    x.fillStyle = this.FOG; x.fillRect(0, 0, this.W, this.H); x.textBaseline = "alphabetic";

    // 제목
    x.font = "700 40px 'Pretendard Variable', Pretendard, sans-serif"; x.fillStyle = "#fff"; x.fillText("모르", 72, 104);
    const w = x.measureText("모르").width; x.fillStyle = this.PEACH; x.fillText("GO", 72 + w, 104); x.fillStyle = "#fff";
    x.textAlign = "right"; x.fillText(trip.day, this.W - 72, 104); x.textAlign = "left";
    x.font = "700 92px 'Pretendard Variable', Pretendard, sans-serif"; x.fillText("모르는 채로", 72, 216); x.fillText(trip.city.obj + " 열었어요", 72, 318);
    await this.map(x, 350, 424, trip);

    // 장소 세 곳
    trip.places.forEach((p, i) => {
      const y = 806 + i * 160, img = photos[i], right = this.W - 72 - (img ? 164 : 0);
      if (i) { x.strokeStyle = "#4A4A4A"; x.lineWidth = 3; x.setLineDash([3, 9]); x.beginPath(); x.moveTo(72, y - 11); x.lineTo(this.W - 72, y - 11); x.stroke(); x.setLineDash([]); }
      this.dot(x, 100, y + 38, i + 1, 28);
      x.textAlign = "left"; x.fillStyle = "#fff"; x.font = "700 40px 'Pretendard Variable', Pretendard, sans-serif";
      const tagW = p.surprise ? 150 : 0, name = this.lines(x, p.name, right - 150 - tagW, 1)[0]; x.fillText(name, 150, y + 54);
      if (p.surprise) {
        const tx = 150 + x.measureText(name).width + 20; this.round(x, tx, y + 18, 130, 42, 21); x.fillStyle = this.MINT; x.fill();
        x.fillStyle = this.INK; x.font = "700 24px 'Pretendard Variable', Pretendard, sans-serif"; x.textAlign = "center"; x.fillText("의외의 곳", tx + 65, y + 47); x.textAlign = "left";
      }
      x.fillStyle = "#fff"; x.font = "500 31px 'Pretendard Variable', Pretendard, sans-serif";
      this.lines(x, (p.note || "").trim() || "말없이 지나온 곳", right - 150, 2).forEach((t, n) => x.fillText(t, 150, y + 98 + n * 41));
      if (img) {
        const s = Math.min(img.naturalWidth, img.naturalHeight); x.save(); this.round(x, this.W - 72 - 138, y, 138, 138, 22); x.clip();
        x.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, this.W - 72 - 142, y, 142, 142); x.restore();
      }
    });
    x.fillStyle = this.PEACH; x.font = "700 30px 'Pretendard Variable', Pretendard, sans-serif"; x.fillText("개척률 " + trip.rate + "%", 72, 1312);
    return c;
  },

  // 실제 지도(OpenStreetMap) 위에 내가 걸은 길만 안개를 걷어서 그림
  async map(x, top, height, trip) {
    const W = this.W, stops = trip.places.map((p) => PLACES.find((q) => q.name === p.name)).filter(Boolean);
    const rad = Math.PI / 180, gx = (lng) => (lng + 180) / 360, gy = (lat) => (1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2; // 지도 좌표(0~1)
    const home = trip.city.station, all = [home, ...stops], xs = all.map((p) => gx(p.lng)), ys = all.map((p) => gy(p.lat));
    const size = Math.min((W - 260) / Math.max(Math.max(...xs) - Math.min(...xs), 1e-5), (height - 120) / Math.max(Math.max(...ys) - Math.min(...ys), 1e-5), 256 * 2 ** 16); // 세계 전체의 픽셀 너비
    const ox = (Math.max(...xs) + Math.min(...xs)) / 2 * size - W / 2, oy = (Math.max(...ys) + Math.min(...ys)) / 2 * size - height / 2;
    const at = (lat, lng) => [gx(lng) * size - ox, gy(lat) * size - oy];
    const make = () => { const c = document.createElement("canvas"); c.width = W; c.height = height; return c; };

    const base = make(), g = base.getContext("2d"); g.fillStyle = this.MINT; g.fillRect(0, 0, W, height);
    const z = Math.min(18, Math.max(1, Math.ceil(Math.log2(size / 256) - .6))), t = size / 2 ** z, jobs = [];
    for (let i = Math.floor(ox / t); i * t < ox + W; i++) for (let j = Math.floor(oy / t); j * t < oy + height; j++)
      jobs.push(this.tile(z, i, j).then((img) => { if (img) g.drawImage(img, i * t - ox, j * t - oy, t + .6, t + .6); return !!img; }));
    const got = location.protocol.startsWith("http") ? (await Promise.all(jobs)).some(Boolean) : false;
    if (!got) { g.strokeStyle = "#fff"; g.lineWidth = 6; for (let n = 40; n < W; n += 110) { g.beginPath(); g.moveTo(n, 0); g.lineTo(n, height); g.moveTo(0, n); g.lineTo(W, n); g.stroke(); } } // 지도를 못 받으면 격자

    const fog = make(), f = fog.getContext("2d"), r = Math.max(46, 175 / 40075017 * size / Math.cos(37.55 * rad));
    f.fillStyle = "rgba(16,16,16,.92)"; f.fillRect(0, 0, W, height); f.globalCompositeOperation = "destination-out";
    // 출발지(집일 수 있음) 700m 안에서 걸은 길은 이미지에 넣지 않음
    [...World.points.filter(([a, b]) => trip.from.name !== "현위치" || distance({ lat: a, lng: b }, trip.from) > 700), ...all.map((p) => [p.lat, p.lng])].forEach(([lat, lng]) => {
      const [a, b] = at(lat, lng); if (a < -r || b < -r || a > W + r || b > height + r) return;
      const d = f.createRadialGradient(a, b, r * .5, a, b, r); d.addColorStop(0, "#000"); d.addColorStop(1, "rgba(0,0,0,0)"); f.fillStyle = d; f.beginPath(); f.arc(a, b, r, 0, 7); f.fill();
    });
    x.drawImage(base, 0, top); x.drawImage(fog, 0, top);
    const [sx, sy] = at(home.lat, home.lng); x.fillStyle = this.INK; x.strokeStyle = "#fff"; x.lineWidth = 5; x.beginPath(); x.arc(sx, sy + top, 14, 0, 7); x.fill(); x.stroke();
    stops.forEach((p, i) => { const [a, b] = at(p.lat, p.lng); this.dot(x, a, b + top, i + 1, 30); });
    if (got) { x.font = "500 22px 'Pretendard Variable', Pretendard, sans-serif"; const s = "© OpenStreetMap contributors", w = x.measureText(s).width; x.fillStyle = "rgba(255,255,255,.88)"; x.fillRect(W - w - 24, top + height - 36, w + 24, 36); x.fillStyle = this.INK; x.fillText(s, W - w - 12, top + height - 11); }
  },
  tile(z, i, j) {
    return new Promise((ok) => {
      const img = new Image(); img.crossOrigin = "anonymous"; img.referrerPolicy = "strict-origin-when-cross-origin";
      const late = setTimeout(() => ok(null), 4000); img.onload = () => { clearTimeout(late); ok(img); }; img.onerror = () => { clearTimeout(late); ok(null); };
      img.src = "https://tile.openstreetmap.org/" + z + "/" + i + "/" + j + ".png";
    });
  },
  dot(x, a, b, n, r) {
    x.fillStyle = this.CORAL; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill();
    x.fillStyle = this.INK; x.font = "700 " + Math.round(r * 1.05) + "px 'Pretendard Variable', Pretendard, sans-serif"; x.textAlign = "center"; x.fillText(n, a, b + r * .37); x.textAlign = "left";
  },
  round(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); },
  load(src) { return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }); },
  // 띄어쓰기에서 줄을 바꾸고, 넘치면 말줄임표로 줄임
  lines(x, text, max, count) {
    const out = [""]; let cut = false;
    for (const word of text.split(/\s+/)) {
      const now = out[out.length - 1], next = now ? now + " " + word : word;
      if (x.measureText(next).width <= max) { out[out.length - 1] = next; continue; }
      if (now) out.push("");
      for (const ch of word) { if (out[out.length - 1] && x.measureText(out[out.length - 1] + ch).width > max) out.push(""); out[out.length - 1] += ch; }
    }
    if (out.length > count) { out.length = count; cut = true; }
    if (cut) { let t = out[count - 1]; while (t && x.measureText(t + "…").width > max) t = t.slice(0, -1); out[count - 1] = t + "…"; }
    return out;
  }
};
