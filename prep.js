// [팀원 2 전용] 여행 준비: 예산안과 떠나기 전 확인
// 금액은 모두 한 사람 기준 어림값입니다. 계산 기준은 draw.js의 costs()에 있습니다.
const Prep = {
  // 도시와 장소 이름을 드러내지 않아서 티켓이 비밀일 때도 보여줄 수 있음
  budget(c, route) {
    const x = costs(c, regionOf(route)), spots = route.reduce((n, p) => n + p.cost, 0), night = c.time === "1박 2일";
    const rows = [["왕복 교통비", x.fare], ["현지 교통비", x.local], ["찾아갈 곳 3곳의 식사와 이용료", spots], [night ? "그 밖의 식사 3끼" : "그 밖의 식사 1끼", x.meals], ["숙소 1박", x.lodging]].filter((r) => r[1]);
    if (!spots) rows.splice(2, 0, ["찾아갈 곳 3곳", "무료"]);
    const total = x.fare + x.local + spots + x.meals + x.lodging, left = BUDGETS[c.budget] - total;
    return `<section class="bill"><h2>예산안, 한 사람 어림값</h2><table><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v === "무료" ? v : won(v)}</td></tr>`).join("")}</tbody>
      <tfoot><tr><th scope="row">예상 합계</th><td>${won(total)}</td></tr><tr><th scope="row">${left < 0 ? "예산에서 넘는 돈" : "남는 비상금"}</th><td>${won(Math.abs(left))}</td></tr></tfoot></table></section>`;
  },
  // 도시를 연 뒤에만 보임. 앱이 빈자리를 아는 것은 아니므로 직접 확인하고 표시하게 함
  checks(c, route, done) {
    const r = regionOf(route), st = r.station, near = distance(c.from, st) < 30000, find = (w) => "https://map.kakao.com/link/search/" + encodeURIComponent(w);
    const list = [
      near ? ["go", "가는 길", "대중교통 길찾기", "https://map.kakao.com/link/to/" + encodeURIComponent(st.name) + "," + st.lat + "," + st.lng]
        : ["go", "왕복 기차표", "코레일에서 " + st.name + " 자리 보기", "https://www.korail.com"],
      ...(c.time === "1박 2일" ? [["stay", "숙소", r.name + " 숙소 찾아보기", find(st.name + " 숙소")]] : []),
      ["eat", "식당", st.name + " 근처 식당 보기", find(st.name + " 식당")]
    ];
    return `<section class="prep"><h2>떠나기 전에 확인</h2>${list.map(([id, name, label, url]) => `<div><p><b>${name}</b><a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a></p><button class="chip" aria-pressed="${done.includes(id)}" aria-label="${name} 확인함" data-do="prep" data-value="${id}">${done.includes(id) ? "확인함" : "확인 전"}</button></div>`).join("")}
      <small>${list.every((x) => done.includes(x[0])) ? "모두 확인했어요. 이제 떠나면 돼요!" : "빈자리와 영업 여부는 앱이 알 수 없어요. 열어서 확인한 뒤 표시해 주세요."}</small></section>`;
  }
};
