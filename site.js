/* 一花交通 公式サイト — site.js
 * トップ／運行情報／乗り方・運賃／お知らせ／会社案内／バスファン向けページ。
 * 時刻表・乗換案内・走行位置などの本体は app.js にあります（このファイルは app.js より先に読み込み、
 * 関数は app.js の読み込み後に呼ばれます）。
 */
'use strict';

/* ================= 共通 ================= */
const SITE = {
  sections: {
    home: '', timetable: 'bus', rtt: 'bus', stop: 'bus', search: 'bus', live: 'bus', route: 'bus',
    info: 'info', guide: 'guide', news: 'news', company: 'company', fan: 'fan', admin: 'admin',
  },
  busTabs: [['timetable', '停留所時刻表'], ['rtt', '路線時刻表'], ['stop', '停留所・バス接近'], ['search', '乗換案内'], ['live', '走行位置（地図）'], ['route', '走行位置（路線ごと）']],
  fanTabs: [['', 'トップ'], ['cars', '車両一覧'], ['ops', '本日の運用'], ['systems', '系統一覧'], ['depots', '営業所別配置'], ['stats', '車両統計'], ['stops', '停留所一覧'], ['rank', 'ランキング'], ['transfers', '転属記録']],
};
const company = () => Object.assign({ name: `${CFG.companyName}株式会社`, address: '一花市（架空の都市）', founded: '', business: '一般乗合旅客自動車運送事業（路線バス）', contact: '' }, (window.APP_CONFIG || {}).company || {});
const siteDate = () => serviceNow(true).date;
function secTabs(list, cur, base) {
  return `<nav class="secnav" aria-label="ページ内の切り替え">${list.map(([k, n]) => `<a href="#/${base}${k ? (base ? '/' : '') + k : ''}" ${k === cur ? 'aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`;
}
function pageHead(title, lead, crumb) {
  return `<div class="pagehead">${crumb ? `<div class="crumb"><a href="#/">ホーム</a>${crumb}</div>` : ''}<h1>${title}</h1>${lead ? `<p>${lead}</p>` : ''}</div>`;
}
/* 年月日のやさしい書き方（2027-01-01 → 2027年1月1日） */
function dateLong(ds) { const [y, m, d] = ds.split('-').map(Number); return `${y}年${m}月${d}日`; }
function firstDateOf(kind) { let ds = siteDate(); for (let i = 0; i < 14; i++, ds = addDays(ds, 1)) if (dayInfo(ds).wk === kind) return ds; return siteDate(); }

/* ================= 運行状況のまとめ ================= */
function serviceSummary() {
  const sn = serviceNow(); const date = sn.date;
  const act = activeSims(date, sn.t);
  const sd = simDay(date);
  const cancels = [...sd.byTrip.values()].filter((s) => knownCancel(s, date));
  const upcomingCancels = cancels.filter((s) => s.trip.end >= sn.t - 30);
  const byRoute = new Map();
  for (const { sim, pos } of act) {
    const r = sim.trip.sys.route; if (!r) continue;
    const e = byRoute.get(r.id) || { route: r, n: 0, max: 0, sum: 0, acc: 0 };
    e.n++; if (pos.state === 'accident') e.acc++; else { e.max = Math.max(e.max, pos.delay || 0); e.sum += pos.delay || 0; }
    byRoute.set(r.id, e);
  }
  const late = act.filter((a) => (a.pos.delay || 0) >= 10).length;
  const acc = act.filter((a) => a.pos.state === 'accident').length;
  const temps = state.temps.filter((t) => t.date === date).length;
  let level = 'ok', text = 'おおむね平常どおり運行しています。';
  if (!act.length) { level = 'off'; text = sn.t < 270 || sn.t > 1500 ? '運行時間外です。' : '現在走行中のバスはありません。'; }
  else if (acc || upcomingCancels.length) { level = 'bad'; text = acc ? '事故の影響で、一部の便が運休しています。' : '一部の便が運休しています。'; }
  else if (late >= Math.max(3, act.length * 0.15)) { level = 'warn'; text = '道路の混雑により、一部の路線で10分以上の遅れが出ています。'; }
  else if (late) level = 'ok', text = '一部の便に遅れがありますが、おおむね平常どおり運行しています。';
  return { sn, date, act, cancels: upcomingCancels, allCancels: cancels, byRoute: [...byRoute.values()].sort((a, b) => (G.routeOrder.get(a.route.id) ?? 0) - (G.routeOrder.get(b.route.id) ?? 0)), late, acc, temps, level, text };
}
function statusBadge(level) { return { ok: '<span class="st st-ok">平常運行</span>', warn: '<span class="st st-warn">遅れあり</span>', bad: '<span class="st st-bad">運休あり</span>', off: '<span class="st st-off">運行時間外</span>' }[level]; }

/* ================= お知らせ ================= */
const DEFAULT_NEWS = [
  { id: 'renewal', date: '2027-01-01', tag: 'お知らせ', title: '公式サイトをリニューアルしました', body: '時刻表・乗換案内・バスの走行位置をひとつのサイトにまとめ、スマートフォンでも見やすくなりました。バスファンの方向けに、車両一覧や本日の運用などをまとめたページも新しく用意しました。' },
];
function newsItems() {
  const base = (Array.isArray(window.SITE_NEWS) ? window.SITE_NEWS : DEFAULT_NEWS).map((n, i) => ({ id: String(n.id ?? `n${i}`), date: String(n.date || ''), tag: n.tag || 'お知らせ', title: String(n.title || ''), body: String(n.body || ''), link: n.link || '' }));
  const today = siteDate(); const auto = [];
  // 祝日・年末年始のダイヤ（これから2週間の分）
  let ds = today, run = null; const runs = [];
  for (let i = 0; i < 21; i++, ds = addDays(ds, 1)) {
    const inf = dayInfo(ds);
    if (inf.holiday && inf.wk === 'weekend') { if (run && addDays(run.end, 1) === ds) run.end = ds; else { run = { start: ds, end: ds, name: inf.holiday }; runs.push(run); } }
  }
  for (const r of runs) {
    if (r.start > addDays(today, 14)) continue;
    const span = r.start === r.end ? dateJa(r.start) : `${dateJa(r.start)}〜${dateJa(r.end)}`;
    const posted = addDays(r.start, -7) < today ? addDays(r.start, -7) : today;
    auto.push({ id: `holiday-${r.start}`, date: posted, tag: 'ダイヤ', title: `${span}は${weekendName()}ダイヤで運行します`, body: `${span}（${r.name}）は、${weekendName()}ダイヤで運行します。時刻表は日付を選んでご確認ください。`, link: `#/timetable` });
  }
  // 臨時便
  const tg = new Map(); for (const t of state.temps.filter((x) => x.date >= today)) { const k = t.date + '|' + (t.note || '') + '|' + t.sys; if (!tg.has(k)) tg.set(k, []); tg.get(k).push(t); }
  for (const [k, ts] of tg) {
    const t0 = ts[0]; const sys = G.sys[t0.sys]; if (!sys) continue;
    const trips = ts.map(makeTempTrip).filter(Boolean).sort((a, b) => a.dep - b.dep);
    auto.push({ id: `temp-${k}`, date: addDays(t0.date, -3) < today ? addDays(t0.date, -3) : today, tag: '臨時便', title: `${dateJa(t0.date)} ${sys.route?.name || ''}で臨時便を運行します${t0.note ? `（${t0.note}）` : ''}`,
      body: `${dateJa(t0.date)}、${sys.no} ${stopName(sys.stops[trips[0].s].stopId)} → ${stopName(sys.stops[trips[0].e].stopId)} の臨時便を${trips.length}本運行します（${trips.map((x) => fmt(x.dep)).slice(0, 8).join('・')}${trips.length > 8 ? ' ほか' : ''}発）。`, link: `#/timetable/${sys.stops[trips[0].s].stopId}` });
  }
  return base.concat(auto).sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'ja'));
}
function newsList(items) {
  return `<ul class="newslist">${items.map((n) => `<li><a href="#/news/${encodeURIComponent(n.id)}"><time>${esc(n.date.replace(/-/g, '.'))}</time><span class="ntag">${esc(n.tag)}</span><span class="ntitle">${esc(n.title)}</span></a></li>`).join('')}</ul>`;
}
function viewNews(params) {
  const items = newsItems();
  if (params[0]) {
    const n = items.find((x) => x.id === decodeURIComponent(params[0]));
    if (n) {
      app().innerHTML = `${pageHead(esc(n.title), '', '<span>お知らせ</span>')}
        <article class="panel article"><div class="small muted"><time>${esc(dateLong(n.date))}</time>　<span class="ntag">${esc(n.tag)}</span></div>
        ${n.body.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}
        ${n.link ? `<p><a class="btn" href="${esc(n.link)}">関連するページを見る</a></p>` : ''}</article>
        <p><a href="#/news">お知らせ一覧に戻る</a></p>`;
      return;
    }
  }
  app().innerHTML = `${pageHead('お知らせ', 'ダイヤの変更、臨時便、運行に関するお知らせです。', '')}
    <section class="panel">${items.length ? newsList(items) : '<div class="empty">お知らせはありません。</div>'}</section>`;
}

/* ================= トップページ ================= */
const board = { stop: null, loaded: false };
function boardRows(stopId, max = 8) {
  const sn = serviceNow(); const date = sn.date; const sims = simDay(date).byTrip;
  const out = [];
  for (const d of departuresAt(stopId, date)) {
    const sm = sims.get(d.trip.id); const kc = knownCancel(sm, date);
    if (sm && !sm.cancelled && sm.dep[d.idx] != null) { if (sm.dep[d.idx] <= sn.t) continue; }
    else if (d.t < sn.t - (kc ? 2 : 0)) continue;
    const pos = sm && !sm.cancelled ? posAt(sm, sn.t) : null;
    // 走行中ならその遅れ。まだ始発を出ていなくても、時刻を過ぎていればその分は遅れている
    const delay = kc ? 0 : Math.max(pos?.delay || 0, d.t < sn.t ? Math.round(sn.t - d.t) : 0);
    out.push({ d, kc, delay, coming: !!pos, last: lastFor(d.trip, d.idx, date) });
    if (out.length >= max) break;
  }
  return out;
}
function boardHTML(stopId) {
  const rows = boardRows(stopId);
  const st = G.stop[stopId];
  return `<div class="board-head"><div><div class="board-kana">${esc(st.kana || '')}</div><div class="board-name">${esc(st.name)}</div></div><div class="board-clock" aria-hidden="true">${fmt(serviceNow().t)}</div></div>
    ${rows.length ? `<table class="board-tt"><thead><tr><th>発車</th><th>系統</th><th>行先</th><th>状況</th></tr></thead><tbody>${rows.map(({ d, kc, delay, coming, last }) => `<tr data-trip="${esc(d.trip.id)}" data-idx="${d.idx}" tabindex="0">
      <td class="b-time">${fmt(d.t)}</td><td><span class="b-sys" style="--rc:${esc(d.trip.sys.color)}">${esc(d.trip.sys.no.replace(/^[^\d]+/, '') || d.trip.sys.no)}</span></td>
      <td class="b-dest">${esc(tripDestName(d.trip).replace(/行$/, ''))}${last ? ' <span class="b-last">最終</span>' : ''}</td>
      <td class="b-st">${kc ? '<span class="b-bad">運休</span>' : delay >= 1 ? `<span class="b-warn">約${delay}分遅れ</span>` : coming ? '<span class="b-ok">接近中</span>' : '<span class="b-dim">定刻</span>'}</td></tr>`).join('')}</tbody></table>`
      : `<div class="board-empty">本日の運行は終了しました</div>`}`;
}
function viewHome() {
  const pop = popularStops().slice(0, 8);
  if (!board.loaded) { board.stop = LS.get('boardStop', null); board.loaded = true; }
  if (!board.stop || !G.stop[board.stop]) board.stop = pop[0]?.id;
  const routes = G.routesSorted.filter((r) => Object.values(G.sys).some((s) => s.routeId === r.id));
  const sysNos = (rid) => [...new Set(Object.values(G.sys).filter((s) => s.routeId === rid).map((s) => s.no))].sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }));
  const news = newsItems().slice(0, 5);
  app().innerHTML = `
    <section class="hero">
      <div class="hero-board" id="hBoard" aria-live="off"></div>
      <div class="hero-side">
        <div class="hero-stops"><span class="small">発車案内を見る停留所</span><div class="chips">${pop.map((s) => `<button class="chip" data-bs="${esc(s.id)}" aria-pressed="${s.id === board.stop}">${esc(s.name)}</button>`).join('')}</div></div>
        <a class="status-card" href="#/info" id="hStatus"></a>
      </div>
    </section>
    <section class="quick">
      <form class="panel qcard" id="qTT" autocomplete="off"><h2>時刻表を調べる</h2>
        <label class="field picker"><span>停留所名（漢字・ひらがな）</span><input type="search" id="qStop" placeholder="例：一花バスターミナル、はなえ"></label>
        <div class="row"><button class="btn primary grow" type="submit">時刻表を見る</button><button class="btn" type="button" id="qNear">バスの接近</button></div></form>
      <form class="panel qcard" id="qSR" autocomplete="off"><h2>乗換案内</h2>
        <div class="row"><label class="field grow picker"><span>出発</span><input type="search" id="qFrom" placeholder="出発する停留所"></label><label class="field grow picker"><span>到着</span><input type="search" id="qTo" placeholder="到着する停留所"></label></div>
        <button class="btn primary" type="submit">経路を探す</button></form>
    </section>
    <section class="home-news panel"><div class="sechead"><h2>お知らせ</h2><a href="#/news">一覧を見る</a></div>${news.length ? newsList(news) : '<div class="empty">お知らせはありません。</div>'}</section>
    <section class="home-routes"><div class="sechead"><h2>路線時刻表</h2><a href="#/rtt">路線時刻表を開く</a></div><p class="small muted" style="margin:-4px 0 10px">路線を選ぶと、停留所ごとの発車時刻を便ごとに並べた時刻表を見られます（系統番号の若い順）。</p>
      <div class="routegrid">${routes.map((r) => `<a class="routecard" href="#/rtt/${esc(r.id)}" style="--rc:${esc(r.color)}"><b>${esc(r.name)}</b><span>${sysNos(r.id).map(esc).join('・')}</span><em>時刻表</em></a>`).join('')}</div></section>
    <section class="home-links">
      <a class="linkcard" href="#/guide"><b>乗り方・運賃</b><span>バスの乗り方と運賃の調べ方</span></a>
      <a class="linkcard" href="#/live"><b>バスの走行位置</b><span>いまどこを走っているかを地図で</span></a>
      <a class="linkcard" href="#/company"><b>会社案内・営業所</b><span>会社概要と営業所の一覧</span></a>
      <a class="linkcard fan" href="#/fan"><b>バスファンの方へ</b><span>車両一覧・本日の運用・系統一覧など</span></a>
    </section>`;
  const tt = stopPicker($('#qStop'));
  $('#qTT').onsubmit = (e) => { e.preventDefault(); const id = resolveStop($('#qStop')); if (!id) { toast('停留所を候補から選んでください'); $('#qStop').focus(); return; } location.hash = '#/timetable/' + id; };
  $('#qNear').onclick = () => { const id = resolveStop($('#qStop')); if (!id) { toast('停留所を候補から選んでください'); $('#qStop').focus(); return; } location.hash = '#/stop/' + id; };
  const pf = stopPicker($('#qFrom')), pt = stopPicker($('#qTo'));
  if (sr.from) pf.set(sr.from); if (sr.to) pt.set(sr.to); void tt;
  $('#qSR').onsubmit = (e) => {
    e.preventDefault(); const a = resolveStop($('#qFrom')), b = resolveStop($('#qTo'));
    if (!a || !b) { toast('出発と到着の停留所を候補から選んでください'); return; }
    Object.assign(sr, { from: a, to: b, mode: 'dep' }); LS.set('search', sr); location.hash = '#/search';
  };
  $$('[data-bs]').forEach((b) => b.onclick = () => { board.stop = b.dataset.bs; LS.set('boardStop', board.stop); $$('[data-bs]').forEach((x) => x.setAttribute('aria-pressed', x === b)); upd(); });
  const hb = $('#hBoard');
  hb.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-trip]'); if (tr) openTrip(tr.dataset.trip, serviceNow().date, +tr.dataset.idx); });
  hb.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; const tr = e.target.closest('tr[data-trip]'); if (tr) openTrip(tr.dataset.trip, serviceNow().date, +tr.dataset.idx); });
  const upd = () => {
    if (!$('#hBoard')) return;
    const html = boardHTML(board.stop); if (hb._h !== html) { hb._h = html; hb.innerHTML = html; }
    const s = serviceSummary();
    const worst = s.byRoute.filter((r) => r.max >= 5).sort((a, b) => b.max - a.max).slice(0, 4);
    $('#hStatus').innerHTML = `<div class="sc-top"><span class="small">運行情報</span>${statusBadge(s.level)}</div><p>${esc(s.text)}</p>${worst.length ? `<ul class="sc-list">${worst.map((r) => `<li><span class="legend-dot" style="background:${esc(r.route.color)}"></span>${esc(r.route.name)}<b>最大 約${r.max}分</b></li>`).join('')}</ul>` : ''}<div class="sc-meta small">${s.act.length ? `走行中 ${s.act.length}台` : ''}${s.cancels.length ? `・運休 ${s.cancels.length}便` : ''}${s.temps ? `・臨時便 ${s.temps}本` : ''}　${fmt(s.sn.t)}時点　<span class="sc-go">詳しく見る</span></div>`;
  };
  upd(); const iv = setInterval(upd, 15000); onCleanup(() => clearInterval(iv));
}

/* ================= 運行情報 ================= */
function viewInfo() {
  app().innerHTML = `${pageHead('運行情報', 'バスの遅れ・運休・臨時便の情報です。15秒ごとに更新します。', '')}<div id="infoBody"></div>`;
  const upd = () => {
    const box = $('#infoBody'); if (!box) return;
    const s = serviceSummary();
    const html = `<section class="panel infohead lv-${s.level}"><div>${statusBadge(s.level)}</div><p>${esc(s.text)}</p><div class="small muted">${dateJa(s.date)}（${esc(dayInfo(s.date).label)}）${fmt(s.sn.t)}時点</div></section>
      <section class="panel stack"><h2 class="h2">路線ごとの状況</h2>
      ${s.byRoute.length ? `<div class="tablewrap"><table class="data"><thead><tr><th>路線</th><th>走行中</th><th>最大の遅れ</th><th>状況</th></tr></thead><tbody>${s.byRoute.map((r) => {
        const lv = r.acc ? '<span class="st st-bad">事故</span>' : r.max >= 10 ? '<span class="st st-warn">遅れあり</span>' : '<span class="st st-ok">平常</span>';
        return `<tr><td><a href="#/route/${esc(r.route.id)}" style="color:inherit"><span class="legend-dot" style="background:${esc(r.route.color)}"></span>${esc(r.route.name)}</a></td><td class="num">${r.n}台</td><td class="num">${r.max ? `約${r.max}分` : '—'}</td><td>${lv}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="empty">現在走行中のバスはありません。</div>'}</section>
      <section class="panel stack"><h2 class="h2">運休</h2>
      ${s.cancels.length ? `<div class="tablewrap"><table class="data"><thead><tr><th>発車</th><th>系統</th><th>区間</th><th>理由</th></tr></thead><tbody>${s.cancels.sort((a, b) => a.trip.dep - b.trip.dep).map((c) => `<tr data-trip="${esc(c.trip.id)}" style="cursor:pointer"><td>${fmt(c.trip.dep)}</td><td>${routeBadge(c.trip.sys)}</td><td style="white-space:normal">${esc(stopName(c.trip.sys.stops[c.trip.s].stopId))} → ${esc(tripDestName(c.trip))}</td><td style="white-space:normal">${esc(c.cancelled.reason.replace(/（.*）/, ''))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="margin:0">本日これからの便に、運休が決まった便はありません。</p>'}</section>
      ${s.temps ? `<section class="panel stack"><h2 class="h2">本日の臨時便</h2><div class="tablewrap"><table class="data"><thead><tr><th>発車</th><th>系統</th><th>区間</th><th>備考</th></tr></thead><tbody>${state.temps.filter((t) => t.date === s.date).map(makeTempTrip).filter(Boolean).sort((a, b) => a.dep - b.dep).map((t) => `<tr data-trip="${esc(t.id)}" style="cursor:pointer"><td>${fmt(t.dep)}</td><td>${routeBadge(t.sys)}</td><td>${esc(stopName(t.sys.stops[t.s].stopId))} → ${esc(stopName(t.sys.stops[t.e].stopId))}</td><td>${esc(t.note || '')}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
      <p class="note">遅れの時間は目安です。道路の混雑などにより、表示より遅れることがあります。</p>`;
    if (box._h !== html) { box._h = html; box.innerHTML = html; $$('[data-trip]', box).forEach((tr) => tr.onclick = () => openTrip(tr.dataset.trip, s.date, null)); }
  };
  upd(); const iv = setInterval(upd, 15000); onCleanup(() => clearInterval(iv));
}

/* ================= 乗り方・運賃 ================= */
function viewGuide() {
  const types = G.D.fares?.types || [];
  const routes = G.routesSorted.filter((r) => r.lines.some((l) => G.fare[r.id + '|' + l.id]));
  app().innerHTML = `${pageHead('乗り方・運賃', 'はじめて一花交通のバスに乗る方へ。', '')}
    <section class="panel stack"><h2 class="h2">バスの乗り方</h2>
      <ol class="steps">
        <li><b>停留所でバスを待つ</b><span>行先表示と系統番号を確かめてください。時刻表やバスの接近は、このサイトの「停留所・バス接近」で調べられます。</span></li>
        <li><b>後ろの扉から乗る</b><span>乗るときに交通系ICカードを読み取り機にタッチするか、現金の場合は整理券をお取りください。</span></li>
        <li><b>降りる停留所が近づいたら降車ボタンを押す</b><span>車内の運賃表示で、整理券の番号の欄が運賃です。</span></li>
        <li><b>前の扉から降りる</b><span>運賃箱に整理券と運賃を入れるか、ICカードをタッチしてください。両替は停車中にお願いします。</span></li>
      </ol>
      <p class="note">小児（小学生）の運賃は大人の半額（10円未満は切り上げ）です。未就学のお子さまは、運賃をお支払いの大人1人につき2人まで無料です。</p>
    </section>
    <section class="panel stack"><h2 class="h2">運賃を調べる</h2>
      <div class="row">
        <label class="field" style="min-width:200px;flex:1"><span>路線</span><select id="gRoute">${routes.map((r) => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select></label>
        <label class="field" style="min-width:160px" id="gLineW"><span>経路</span><select id="gLine"></select></label>
      </div>
      <div class="row">
        <label class="field grow" style="min-width:200px"><span>乗る停留所</span><select id="gFrom"></select></label>
        <label class="field grow" style="min-width:200px"><span>降りる停留所</span><select id="gTo"></select></label>
      </div>
      <div id="gOut" class="fareout"></div>
      <p class="small muted" style="margin:0">乗り換えがある場合は、<a href="#/search">乗換案内</a>で合計の運賃を確認できます。</p>
    </section>
    ${types.length ? `<section class="panel stack"><h2 class="h2">運賃の区分</h2>
      <p class="small muted" style="margin:0">地域ごとに、初乗り運賃と1kmごとの加算額が決まっています。</p>
      <div class="tablewrap"><table class="data"><thead><tr><th>区分</th><th>初乗り</th><th>以降1kmごと</th></tr></thead><tbody>${types.map((t) => `<tr><td>${esc(t.name)}</td><td>${yen(t.baseFare)}（${esc(t.baseKm)}kmまで）</td><td>${yen(t.ratePerKm)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}`;
  const R = $('#gRoute'), L = $('#gLine'), F = $('#gFrom'), T = $('#gTo');
  const ft = () => G.fare[R.value + '|' + L.value];
  const fillLine = () => { const r = G.route[R.value]; const ls = r.lines.filter((l) => G.fare[r.id + '|' + l.id]); L.innerHTML = ls.map((l) => `<option value="${esc(l.id)}">${esc(l.name)}（${esc(stopName(l.stops[l.stops.length - 1]))}方面）</option>`).join(''); $('#gLineW').hidden = ls.length < 2; fillStops(); };
  const fillStops = () => { const f = ft(); if (!f) return; const o = f.stops.map((s, i) => `<option value="${i}">${esc(stopName(s))}</option>`).join(''); F.innerHTML = o; T.innerHTML = o; T.value = String(f.stops.length - 1); out(); };
  const out = () => {
    const f = ft(); if (!f) return; const i = +F.value, j = +T.value;
    if (i === j) { $('#gOut').innerHTML = '<span class="muted">乗る停留所と降りる停留所を別々に選んでください。</span>'; return; }
    const a = f.adult?.[i]?.[j]; const km = f.cumKm ? Math.abs((f.cumKm[j] ?? 0) - (f.cumKm[i] ?? 0)) : null;
    $('#gOut').innerHTML = a == null ? '<span class="muted">この区間の運賃は登録されていません。</span>' : `<div><span class="small muted">大人</span><b>${yen(a)}</b></div><div><span class="small muted">小児</span><b>${yen(childFare(a))}</b></div>${km != null ? `<div><span class="small muted">営業キロ</span><b>${km.toFixed(1)}km</b></div>` : ''}`;
  };
  R.onchange = fillLine; L.onchange = fillStops; F.onchange = T.onchange = out;
  if (routes.length) fillLine();
}

/* ================= 会社案内 ================= */
function fleetStats() {
  const vs = state.fleet.vehicles.filter((v) => v.status !== '休車'); const y = thisYear();
  return { vehicles: vs.length, drivers: state.fleet.drivers.filter((d) => d.status !== '休職').length, age: vs.length ? (vs.reduce((a, v) => a + (y - (+v.year || y)), 0) / vs.length) : 0 };
}
function depotRoutes(dep) { return sortRouteIds((dep.routes || []).filter((r) => G.route[r] && Object.values(G.sys).some((s) => s.routeId === r))).map((r) => G.route[r]); }
function viewCompany() {
  const c = company(); const fs = fleetStats();
  const routes = G.routesSorted.filter((r) => Object.values(G.sys).some((s) => s.routeId === r.id));
  app().innerHTML = `${pageHead('会社案内', `${esc(CFG.companyName)}は、${esc(c.address)}を中心に路線バスを運行しています。`, '')}
    <section class="figures">
      <div><b>${routes.length}</b><span>路線</span></div><div><b>${Object.keys(G.sys).length ? new Set(Object.values(G.sys).map((s) => s.no)).size : 0}</b><span>系統</span></div>
      <div><b>${G.stopsActive.length}</b><span>停留所</span></div><div><b>${G.depots.length}</b><span>営業所・車庫</span></div>
      <div><b>${fs.vehicles}</b><span>車両</span></div><div><b>${tripsFor(firstDateOf('weekday')).list.length.toLocaleString('ja-JP')}</b><span>平日の運行便数</span></div>
    </section>
    <section class="panel stack"><h2 class="h2">会社概要</h2>
      <dl class="kv kv-lg"><dt>商号</dt><dd>${esc(c.name)}</dd><dt>本社</dt><dd>${esc(c.address)}</dd>${c.founded ? `<dt>設立</dt><dd>${esc(c.founded)}</dd>` : ''}<dt>事業内容</dt><dd>${esc(c.business)}</dd>
      <dt>営業所・車庫</dt><dd>${G.depots.length}か所</dd><dt>車両数</dt><dd>${fs.vehicles}台（平均車齢 ${fs.age.toFixed(1)}年）</dd><dt>乗務員数</dt><dd>${fs.drivers}人</dd>${c.contact ? `<dt>お問い合わせ</dt><dd>${esc(c.contact)}</dd>` : ''}</dl>
    </section>
    <section class="stack"><h2 class="h2" style="margin-top:8px">営業所・車庫</h2>
      <div class="depotgrid">${G.depots.map((d) => { const rs = depotRoutes(d); const nv = state.fleet.vehicles.filter((v) => v.depot === d.id && v.status !== '休車').length; return `<article class="panel depotcard"><h3>${esc(d.name)}</h3><div class="small muted">最寄り停留所：${d.stopId && G.stop[d.stopId] ? `<a href="#/stop/${esc(d.stopId)}">${esc(stopName(d.stopId))}</a>` : '—'}　在籍車両 ${nv}台</div>${rs.length ? `<div class="rtags" style="margin-top:8px">${rs.map((r) => `<a class="rtag" style="--rc:${esc(r.color)};text-decoration:none" href="#/route/${esc(r.id)}">${esc(r.name)}</a>`).join('')}</div>` : '<div class="small muted" style="margin-top:8px">担当する路線はありません</div>'}</article>`; }).join('')}</div>
    </section>
    <section class="panel stack"><h2 class="h2">路線一覧</h2>
      <div class="tablewrap"><table class="data"><thead><tr><th>路線</th><th>系統</th><th>主な区間</th><th></th></tr></thead><tbody>${routes.map((r) => { const ss = Object.values(G.sys).filter((s) => s.routeId === r.id); const nos = [...new Set(ss.map((s) => s.no))].sort((a, b) => a.localeCompare(b, 'ja', { numeric: true })); const l = r.lines[0]; return `<tr><td><a href="#/route/${esc(r.id)}" style="color:inherit"><span class="legend-dot" style="background:${esc(r.color)}"></span><b>${esc(r.name)}</b></a></td><td>${nos.map(esc).join('・')}</td><td style="white-space:normal">${esc(stopName(l.stops[0]))} 〜 ${esc(stopName(l.stops[l.stops.length - 1]))}</td><td><a href="#/rtt/${esc(r.id)}">時刻表</a>　<a href="#/route/${esc(r.id)}">走行位置</a></td></tr>`; }).join('')}</tbody></table></div>
    </section>
    <p class="note">${esc(CFG.companyName)}は架空のバス会社です。実在の事業者・地名・人物とは関係ありません。</p>`;
}

/* ================= バスファン向け ================= */
const fan = { q: '', depot: 'all', size: 'all', sort: 'no', dir: 1, opsDepot: 'all', opsDate: null, sysQ: '' };
const vehicleModelBase = (m) => String(m || '').replace(/[（(].*$/, '').trim() || '—';
function vehicleTodayCount(sd) { const m = new Map(); for (const s of sd.byTrip.values()) if (s.vehicle && !s.cancelled) m.set(s.vehicle.id, (m.get(s.vehicle.id) || 0) + 1); return m; }
function carLink(v) { return v ? `<a class="carno" href="#/fan/car/${encodeURIComponent(v.id)}">${esc(v.no)}</a>` : '—'; }
function viewFan(params) {
  const sub = params[0] || '';
  const fn = { '': fanTop, cars: fanCars, car: fanCar, ops: fanOps, systems: fanSystems, depots: fanDepots, stats: fanStats, stops: fanStops, rank: fanRank, transfers: fanTransfers }[sub] || fanTop;
  app().innerHTML = `${pageHead('バスファンの方へ', '車両・運用・系統など、少し詳しい情報をまとめたページです。', '')}${secTabs(SITE.fanTabs, sub === 'car' ? 'cars' : sub, 'fan')}<div id="fanBody"></div>`;
  fn(params.slice(1));
}
const fanBox = () => $('#fanBody');
function fanTop() {
  const fs = fleetStats(); const date = siteDate(); const sd = simDay(date);
  const run = new Set([...sd.byTrip.values()].filter((s) => s.vehicle && !s.cancelled).map((s) => s.vehicle.id)).size;
  const tr = (state.fleet.transfers || []).filter((x) => x.kind === 'vehicle');
  const newest = state.fleet.vehicles.slice().sort((a, b) => (+b.year || 0) - (+a.year || 0) || b.no.localeCompare(a.no, 'ja', { numeric: true })).slice(0, 5);
  fanBox().innerHTML = `
    <section class="figures"><div><b>${fs.vehicles}</b><span>在籍車両</span></div><div><b>${run}</b><span>本日運用に入る車両</span></div><div><b>${fs.age.toFixed(1)}年</b><span>平均車齢</span></div><div><b>${new Set(Object.values(G.sys).map((s) => s.no)).size}</b><span>系統</span></div><div><b>${blocksFor(date).blocks.length}</b><span>本日の運用</span></div></section>
    <div class="fangrid">
      <a class="linkcard" href="#/fan/cars"><b>車両一覧</b><span>車番・登録番号・車種・年式・所属の一覧。車両を選ぶと、その日にどの便を走るかがわかります。</span></a>
      <a class="linkcard" href="#/fan/ops"><b>本日の運用</b><span>運用ごとに、どの車両が入るかの一覧（日付を変えて先の日も見られます）。</span></a>
      <a class="linkcard" href="#/fan/systems"><b>系統一覧</b><span>系統番号・区間・停留所数・キロ程・平日と土日の本数。</span></a>
      <a class="linkcard" href="#/fan/depots"><b>営業所別配置</b><span>営業所ごとの車種・年式の内訳と担当路線。</span></a>
      <a class="linkcard" href="#/fan/stats"><b>車両統計</b><span>メーカー・車種・年式・ナンバー地域ごとの台数。</span></a>
      <a class="linkcard" href="#/fan/stops"><b>停留所一覧</b><span>全停留所を五十音順に。読み方と乗り入れ路線つき。</span></a>
      <a class="linkcard" href="#/fan/rank"><b>ランキング</b><span>本数の多い系統・停留所、よく走る車両、遅れやすい停留所など。</span></a>
      <a class="linkcard" href="#/fan/transfers"><b>転属記録</b><span>営業所間の車両の転属の記録（${tr.length}件）。</span></a>
    </div>
    <section class="panel stack"><h2 class="h2">年式の新しい車両</h2><div class="tablewrap"><table class="data"><thead><tr><th>車番</th><th>登録番号</th><th>車種</th><th>年式</th><th>所属</th></tr></thead><tbody>${newest.map((v) => `<tr><td>${carLink(v)}</td><td>${esc(v.plate || '—')}</td><td>${esc(v.maker || '')} ${esc(v.model || '')}</td><td class="num">${esc(v.year)}</td><td>${esc(depotShort(v.depot))}</td></tr>`).join('')}</tbody></table></div></section>
    <p class="note">運用や車両の割り当ては、このサイトで再現している架空のものです。日によって入る車両が変わります。</p>`;
}
function fanCars() {
  const date = siteDate(); const cnt = vehicleTodayCount(simDay(date));
  const sizes = [...new Set(state.fleet.vehicles.map((v) => v.type).filter(Boolean))];
  fanBox().innerHTML = `<div class="row" style="margin-bottom:12px">
      <label class="field grow" style="min-width:180px"><span>検索</span><input type="search" id="fcQ" value="${esc(fan.q)}" placeholder="車番・登録番号・車種・年式"></label>
      <label class="field" style="width:200px"><span>所属</span><select id="fcDep"><option value="all">すべて</option>${G.depots.map((d) => `<option value="${esc(d.id)}" ${fan.depot === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>
      <label class="field" style="width:120px"><span>大きさ</span><select id="fcSize"><option value="all">すべて</option>${sizes.map((z) => `<option ${fan.size === z ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></label>
    </div><div id="fcTable"></div>`;
  const draw = () => {
    const q = fan.q.trim().normalize('NFKC');
    let rows = state.fleet.vehicles.filter((v) => (fan.depot === 'all' || v.depot === fan.depot) && (fan.size === 'all' || v.type === fan.size) && (!q || [v.no, v.plate, v.maker, v.model, v.year].join(' ').normalize('NFKC').includes(q)));
    rows = sortRows(rows, fan.sort, fan.dir, { no: (v) => v.no, plate: (v) => v.plate || '', model: (v) => (v.maker || '') + (v.model || ''), year: (v) => +v.year || 0, depot: (v) => depotName(v.depot), cap: (v) => +v.capacity || 0, today: (v) => cnt.get(v.id) || 0 });
    const th = (k, n) => `<th data-sort="${k}" aria-sort="${fan.sort === k ? (fan.dir > 0 ? 'ascending' : 'descending') : 'none'}">${n}${fan.sort === k ? (fan.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    $('#fcTable').innerHTML = rows.length ? `<p class="small muted" style="margin:0 0 6px">${rows.length}台</p><div class="tablewrap"><table class="data"><thead><tr>${th('no', '車番')}${th('plate', '登録番号')}${th('model', '車種')}${th('year', '年式')}${th('depot', '所属')}${th('cap', '定員')}<th>設備</th>${th('today', '本日の運行')}</tr></thead><tbody>${rows.map((v) => `<tr><td>${carLink(v)}${v.status === '休車' ? ' <span class="tag temp">休車</span>' : ''}</td><td>${esc(v.plate || '—')}</td><td>${esc(v.maker || '')} ${esc(v.model || '')} <span class="small muted">${esc(v.type || '')}</span></td><td class="num">${esc(v.year)}</td><td>${esc(depotShort(v.depot))}</td><td class="num">${esc(v.capacity || '—')}</td><td>${esc(v.floor || '—')}</td><td class="num">${cnt.get(v.id) ? `${cnt.get(v.id)}便` : '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="panel empty">条件に合う車両はありません。</div>';
    $$('#fcTable th[data-sort]').forEach((t) => t.onclick = () => { fan.dir = fan.sort === t.dataset.sort ? -fan.dir : 1; fan.sort = t.dataset.sort; draw(); });
  };
  $('#fcQ').oninput = (e) => { fan.q = e.target.value; draw(); };
  $('#fcDep').onchange = (e) => { fan.depot = e.target.value; draw(); };
  $('#fcSize').onchange = (e) => { fan.size = e.target.value; draw(); };
  draw();
}
function fanCar(params) {
  const v = state.fleet.vehicles.find((x) => x.id === decodeURIComponent(params[0] || '') || x.no === decodeURIComponent(params[0] || ''));
  if (!v) { fanBox().innerHTML = '<div class="panel empty">この車両は登録されていません。<a href="#/fan/cars">車両一覧に戻る</a></div>'; return; }
  let date = fan.carDate || siteDate();
  const tr = (state.fleet.transfers || []).filter((x) => x.kind === 'vehicle' && x.id === v.id).slice().reverse();
  fanBox().innerHTML = `<section class="panel cardhead"><div><div class="small muted">${esc(depotName(v.depot))}</div><div class="carbig">${esc(v.no)}</div><div>${esc(v.maker || '')} ${esc(v.model || '')}</div></div><span class="plate"><small>登録番号</small><b style="font-size:17px">${esc(v.plate || '—')}</b></span></section>
    <div class="grid2" style="margin-top:14px">
      <section class="panel"><h2 class="h2">諸元</h2><dl class="kv" style="margin-top:8px"><dt>車番</dt><dd>${esc(v.no)}</dd><dt>登録番号</dt><dd>${esc(v.plate || '—')}</dd><dt>メーカー</dt><dd>${esc(v.maker || '—')}</dd><dt>車種</dt><dd>${esc(v.model || '—')}</dd><dt>大きさ</dt><dd>${esc(v.type || '—')}</dd><dt>年式</dt><dd>${esc(v.year || '—')}年（車齢 ${Math.max(0, thisYear() - (+v.year || thisYear()))}年）</dd><dt>定員</dt><dd>${esc(v.capacity || '—')}人</dd><dt>設備</dt><dd>${esc(v.floor || '—')}</dd><dt>所属</dt><dd>${esc(depotName(v.depot))}</dd><dt>状態</dt><dd>${esc(v.status || '稼働')}</dd></dl></section>
      <section class="panel"><h2 class="h2">転属の記録</h2>${tr.length ? `<ul class="plainlist">${tr.map((x) => `<li>${esc(dateLong(dateStr(new Date(x.at))))}　${esc(depotShort(x.from))} → <b>${esc(depotShort(x.to))}</b></li>`).join('')}</ul>` : '<p class="muted small">転属の記録はありません。</p>'}</section>
    </div>
    <section class="panel stack" style="margin-top:14px"><div class="row" style="justify-content:space-between;align-items:flex-end"><h2 class="h2">この車両が走る便</h2><label class="field" style="width:190px"><span>日付 <span class="muted" id="fcDay" style="font-weight:400"></span></span><input type="date" id="fcDate" value="${date}"></label></div><div id="fcTrips"></div></section>
    <p><a href="#/fan/cars">車両一覧に戻る</a></p>`;
  const draw = () => {
    $('#fcDay').textContent = dayInfo(date).label;
    const sd = simDay(date); const sn = serviceNow();
    const mine = [...sd.byTrip.values()].filter((s) => s.vehicle?.id === v.id && !s.cancelled).sort((a, b) => a.trip.dep - b.trip.dep);
    const blocks = [...new Set(mine.map((s) => `${depotShort(s.block.depot)} ${s.block.no}`))];
    const cur = sn.date === date ? mine.find((s) => posAt(s, sn.t)) : null;
    $('#fcTrips').innerHTML = mine.length ? `<p class="small muted" style="margin:0">運用：${blocks.map(esc).join('、')}　${mine.length}便${cur ? `　<b style="color:var(--ink)">いま ${esc(cur.trip.sys.no)} ${esc(tripDestName(cur.trip))} として走行中</b> <a href="#/live/${encodeURIComponent(cur.trip.id)}">地図で見る</a>` : ''}</p>
      <div class="tablewrap"><table class="data"><thead><tr><th>発車</th><th>系統</th><th>区間</th><th>到着</th><th></th></tr></thead><tbody>${mine.map((s) => `<tr data-trip="${esc(s.trip.id)}" style="cursor:pointer${cur === s ? ';background:color-mix(in srgb,var(--sign) 22%,transparent)' : ''}"><td>${fmt(s.trip.dep)}</td><td>${routeBadge(s.trip.sys)}</td><td style="white-space:normal">${esc(stopName(s.trip.sys.stops[s.trip.s].stopId))} → ${esc(tripDestName(s.trip))}</td><td>${fmt(s.trip.end)}</td><td class="small muted">${s.substitute ? '代走' : ''}${s.accident ? '事故で打ち切り' : ''}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="empty">${v.status === '休車' ? 'この車両は休車中です。' : 'この日は運用に入っていません（車庫で待機）。'}</div>`;
    $$('#fcTrips [data-trip]').forEach((tr) => tr.onclick = () => openTrip(tr.dataset.trip, date, null));
  };
  $('#fcDate').onchange = (e) => { if (e.target.value) { date = fan.carDate = e.target.value; draw(); } };
  draw();
}
function fanOps() {
  fan.opsDate ||= siteDate();
  fanBox().innerHTML = `<div class="row" style="margin-bottom:12px">
      <label class="field" style="width:190px"><span>日付 <span class="muted" id="foDay" style="font-weight:400"></span></span><input type="date" id="foDate" value="${fan.opsDate}"></label>
      <label class="field" style="width:220px"><span>営業所</span><select id="foDep"><option value="all">すべて</option>${G.depots.map((d) => `<option value="${esc(d.id)}" ${fan.opsDepot === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>
    </div><div id="foTable"></div>`;
  const draw = () => {
    const date = fan.opsDate; $('#foDay').textContent = dayInfo(date).label;
    const sd = simDay(date);
    const rows = sd.byBlock.filter((b) => b.block.depot && (fan.opsDepot === 'all' || b.block.depot === fan.opsDepot)).sort((a, b) => a.block.depot.localeCompare(b.block.depot) || String(a.block.no).localeCompare(String(b.block.no), 'ja', { numeric: true }));
    $('#foTable').innerHTML = rows.length ? `<p class="small muted" style="margin:0 0 6px">${rows.length}運用　行を押すと便の一覧が開きます</p><div class="tablewrap"><table class="data"><thead><tr><th>運用</th><th>所属</th><th>車番</th><th>時間</th><th>便数</th><th>主な系統</th><th>状況</th></tr></thead><tbody>${rows.map((b) => {
      const vs = [...new Map(b.sims.filter((s) => s.vehicle && !s.cancelled).map((s) => [s.vehicle.id, s.vehicle])).values()];
      const nos = [...new Set(b.block.trips.map((t) => t.sys.no))].sort((x, y) => x.localeCompare(y, 'ja', { numeric: true }));
      const cn = b.sims.filter((s) => s.cancelled).length;
      return `<tr data-b="${esc(b.block.id)}" style="cursor:pointer"><td><b>${esc(b.block.no)}</b></td><td>${esc(depotShort(b.block.depot))}</td><td>${vs.length ? vs.map(carLink).join(' → ') : '<span class="muted">—</span>'}</td><td>${fmt(b.block.trips[0].dep)}〜${fmt(b.block.trips[b.block.trips.length - 1].end)}</td><td class="num">${b.block.trips.length}</td><td style="white-space:normal">${nos.slice(0, 4).map(esc).join('・')}${nos.length > 4 ? ' ほか' : ''}</td><td>${b.subs.length ? '<span class="tag">代走あり</span> ' : ''}${cn ? `<span class="tag temp">運休${cn}</span>` : ''}</td></tr>`;
    }).join('')}</tbody></table></div>` : '<div class="panel empty">この日の運用はありません。</div>';
    $$('#foTable tr[data-b]').forEach((tr) => tr.onclick = (e) => { if (e.target.closest('a')) return; const b = rows.find((x) => x.block.id === tr.dataset.b); if (b) opsModal(b, date); });
  };
  $('#foDate').onchange = (e) => { if (e.target.value) { fan.opsDate = e.target.value; draw(); } };
  $('#foDep').onchange = (e) => { fan.opsDepot = e.target.value; draw(); };
  draw();
}
function opsModal(b, date) {
  const body = `<p class="small muted" style="margin-top:0">${dateJa(date)}（${esc(dayInfo(date).label)}）　${esc(depotName(b.block.depot))}</p>
    <div class="tablewrap"><table class="data"><thead><tr><th>発車</th><th>系統</th><th>区間</th><th>到着</th><th>車番</th><th></th></tr></thead><tbody>${b.sims.map((s) => `<tr><td>${fmt(s.trip.dep)}</td><td>${routeBadge(s.trip.sys)}${s.trip.temp ? ' <span class="tag temp">臨</span>' : ''}</td><td style="white-space:normal">${esc(stopName(s.trip.sys.stops[s.trip.s].stopId))} → ${esc(tripDestName(s.trip))}</td><td>${fmt(s.trip.end)}</td><td>${s.vehicle ? carLink(s.vehicle) : '—'}</td><td>${s.cancelled ? '<span class="tag stop">運休</span>' : s.substitute ? '<span class="small muted">代走</span>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
  const d = modal(`運用 ${esc(depotShort(b.block.depot))} ${esc(b.block.no)}`, body, { wide: true });
  $$('a.carno', d).forEach((a) => a.addEventListener('click', () => d.close()));
}
function fanSystems() {
  const wd = firstDateOf('weekday'), we = firstDateOf('weekend');
  const cntBy = (ds) => { const m = {}; for (const t of tripsFor(ds).list) { if (t.temp) continue; m[t.sys.id] = (m[t.sys.id] || 0) + 1; } return m; };
  const firstLast = (ds) => { const m = {}; for (const t of tripsFor(ds).list) { if (t.temp) continue; const e = m[t.sys.id] ||= [Infinity, -Infinity]; e[0] = Math.min(e[0], t.dep); e[1] = Math.max(e[1], t.dep); } return m; };
  const cw = cntBy(wd), ce = cntBy(we), fl = firstLast(wd);
  const km = (s) => { const f = s.fareTable; if (!f?.cumKm) return null; const a = s.lineMap[0], b = s.lineMap[s.n - 1]; if (a == null || b == null) return null; return Math.abs((f.cumKm[b] ?? 0) - (f.cumKm[a] ?? 0)); };
  const list = Object.values(G.sys).sort((a, b) => a.no.localeCompare(b.no, 'ja', { numeric: true }) || (a.direction === 'down' ? -1 : 1));
  fanBox().innerHTML = `<div class="row" style="margin-bottom:12px"><label class="field grow" style="min-width:200px"><span>検索</span><input type="search" id="fsQ" value="${esc(fan.sysQ)}" placeholder="系統番号・路線名・停留所名"></label></div><div id="fsTable"></div>`;
  const draw = () => {
    const q = fan.sysQ.trim();
    const rows = list.filter((s) => !q || [s.no, s.code || '', s.route?.name || '', stopName(s.origin), stopName(s.destination), s.via || ''].join(' ').includes(q));
    $('#fsTable').innerHTML = `<p class="small muted" style="margin:0 0 6px">${rows.length}系統（上り・下りを別に数えています）　本数は ${esc(dateJa(wd))}（平日）・${esc(dateJa(we))}（${esc(weekendName())}）の分</p><div class="tablewrap"><table class="data"><thead><tr><th>系統</th><th>路線</th><th>区間</th><th>停留所数</th><th>キロ程</th><th>平日</th><th>${esc(weekendName())}</th><th>始発〜最終（平日）</th></tr></thead><tbody>${rows.map((s) => { const k = km(s); const f = fl[s.id]; return `<tr><td>${routeBadge(s)}${s.code ? `<div class="small muted">${esc(s.code)}</div>` : ''}</td><td><a href="#/route/${esc(s.routeId)}" style="color:inherit">${esc(s.route?.name || '')}</a></td><td style="white-space:normal">${esc(stopName(s.origin))} → ${esc(sysLabel(s))}${s.via ? `<div class="small muted">${esc(s.via)}</div>` : ''}</td><td class="num">${s.stops.filter((x) => !x.pass).length}</td><td class="num">${k != null ? k.toFixed(1) + 'km' : '—'}</td><td class="num">${cw[s.id] || '—'}</td><td class="num">${ce[s.id] || '—'}</td><td>${f ? `${fmt(f[0])}〜${fmt(f[1])}` : '—'}</td></tr>`; }).join('')}</tbody></table></div>`;
  };
  $('#fsQ').oninput = (e) => { fan.sysQ = e.target.value; draw(); };
  draw();
}
function barList(entries, total) {
  const max = Math.max(1, ...entries.map((e) => e[1]));
  return `<ul class="bars">${entries.map(([k, n]) => `<li><span class="bl">${esc(k)}</span><span class="bb"><i style="width:${(n / max * 100).toFixed(1)}%"></i></span><span class="bn">${n}台${total ? `<small>（${Math.round(n / total * 100)}%）</small>` : ''}</span></li>`).join('')}</ul>`;
}
const countBy = (arr, f) => { const m = new Map(); for (const x of arr) { const k = f(x); m.set(k, (m.get(k) || 0) + 1); } return [...m.entries()]; };
function fanDepots() {
  const wd = blocksFor(firstDateOf('weekday')), we = blocksFor(firstDateOf('weekend'));
  fanBox().innerHTML = `<div class="depotgrid">${G.depots.map((d) => {
    const vs = state.fleet.vehicles.filter((v) => v.depot === d.id);
    const models = countBy(vs, (v) => `${v.maker || ''} ${vehicleModelBase(v.model)}`.trim()).sort((a, b) => b[1] - a[1]);
    const ys = vs.map((v) => +v.year).filter(Boolean);
    const rs = depotRoutes(d);
    return `<article class="panel depotcard"><h3>${esc(d.name)}</h3>
      <div class="small muted">在籍 ${vs.length}台${ys.length ? `・年式 ${Math.min(...ys)}〜${Math.max(...ys)}年` : ''}・運用 平日${wd.perDepot[d.id] || 0}／${esc(weekendName())}${we.perDepot[d.id] || 0}　<a href="#/fan/cars" data-dep="${esc(d.id)}">車両を見る</a></div>
      ${vs.length ? barList(models.slice(0, 8), vs.length) : '<p class="small muted">在籍車両はありません。</p>'}
      ${rs.length ? `<div class="rtags" style="margin-top:8px">${rs.map((r) => `<span class="rtag" style="--rc:${esc(r.color)}">${esc(r.name)}</span>`).join('')}</div>` : ''}</article>`;
  }).join('')}</div>`;
  $$('#fanBody [data-dep]').forEach((a) => a.onclick = () => { fan.depot = a.dataset.dep; });
}
function fanStats() {
  const vs = state.fleet.vehicles; const n = vs.length;
  const byMaker = countBy(vs, (v) => v.maker || '—').sort((a, b) => b[1] - a[1]);
  const byModel = countBy(vs, (v) => `${v.maker || ''} ${v.model || ''}`.trim()).sort((a, b) => b[1] - a[1]);
  const bySize = countBy(vs, (v) => v.type || '—').sort((a, b) => b[1] - a[1]);
  const byFloor = countBy(vs, (v) => v.floor || '—').sort((a, b) => b[1] - a[1]);
  const years = vs.map((v) => +v.year).filter(Boolean); const y0 = Math.min(...years), y1 = Math.max(...years);
  const byYear = []; if (years.length) for (let y = y0; y <= y1; y++) byYear.push([String(y), years.filter((x) => x === y).length]);
  const byRegion = countBy(vs, (v) => { const k = plateKey(v.plate); return k && !k.startsWith('raw:') ? k.split('|')[0] + 'ナンバー' : '不明'; }).sort((a, b) => b[1] - a[1]);
  const maxY = Math.max(1, ...byYear.map((x) => x[1]));
  fanBox().innerHTML = `
    <section class="figures"><div><b>${n}</b><span>在籍車両</span></div><div><b>${fleetStats().age.toFixed(1)}年</b><span>平均車齢</span></div><div><b>${years.length ? `${y0}〜${y1}` : '—'}</b><span>年式</span></div><div><b>${byModel.length}</b><span>車種</span></div></section>
    <section class="panel stack"><h2 class="h2">年式別の台数</h2>
      <div class="ychart" role="img" aria-label="年式別の台数">${byYear.map(([y, c]) => `<div class="ycol" title="${y}年：${c}台"><span class="yn">${c || ''}</span><i style="height:${(c / maxY * 100).toFixed(1)}%"></i><span class="yl">${y.slice(2)}</span></div>`).join('')}</div>
      <p class="small muted" style="margin:0">横軸は年式の下2けた（例：25＝2025年）</p></section>
    <div class="grid2">
      <section class="panel stack"><h2 class="h2">メーカー別</h2>${barList(byMaker, n)}</section>
      <section class="panel stack"><h2 class="h2">大きさ別</h2>${barList(bySize, n)}<h2 class="h2">設備別</h2>${barList(byFloor, n)}</section>
    </div>
    <section class="panel stack"><h2 class="h2">車種別</h2>${barList(byModel, n)}</section>
    <section class="panel stack"><h2 class="h2">ナンバーの地域別</h2>${barList(byRegion, n)}</section>`;
}
function fanStops() {
  const rows = ['あ', 'か', 'さ', 'た', 'な', 'は', 'ま', 'や', 'ら', 'わ'];
  const rowOf = (k) => { const c = toHira(k || '').charAt(0); if (!c) return 'その他'; const code = c.charCodeAt(0); const lim = ['か', 'さ', 'た', 'な', 'は', 'ま', 'や', 'ら', 'わ', 'ん'].map((x) => x.charCodeAt(0)); for (let i = 0; i < lim.length; i++) if (code < lim[i]) return rows[i]; return 'わ'; };
  const list = G.stopsActive.slice().sort((a, b) => (a.kana || a.name).localeCompare(b.kana || b.name, 'ja'));
  const groups = new Map(); for (const s of list) { const g = rowOf(s.kana || s.name); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(s); }
  fanBox().innerHTML = `<p class="small muted">${list.length}停留所（運行のある停留所）</p><nav class="kanaidx">${[...groups.keys()].map((g) => `<a href="#fs-${g}" data-k="${g}">${g}</a>`).join('')}</nav>
    ${[...groups.entries()].map(([g, ss]) => `<section class="panel stack" id="fs-${g}"><h2 class="h2">${g}行</h2><div class="stoprows">${ss.map((s) => `<a class="stoprow" href="#/stop/${esc(s.id)}"><span><b>${esc(s.name)}</b> <span class="small muted">${esc(s.kana || '')}</span></span><span class="rtags">${sortRouteIds(s.routes).map((r) => G.route[r]).filter(Boolean).map((r) => `<span class="rtag" style="--rc:${esc(r.color)}">${esc(r.name)}</span>`).join('')}</span></a>`).join('')}</div></section>`).join('')}`;
  $$('.kanaidx a').forEach((a) => a.onclick = (e) => { e.preventDefault(); $('#fs-' + a.dataset.k)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
}
function fanTransfers() {
  const log = (state.fleet.transfers || []).filter((x) => x.kind === 'vehicle').slice().reverse();
  const vmap = new Map(state.fleet.vehicles.map((v) => [v.id, v]));
  fanBox().innerHTML = log.length ? `<section class="panel"><div class="tablewrap"><table class="data"><thead><tr><th>日付</th><th>車番</th><th>車種</th><th>転出元</th><th></th><th>転入先</th></tr></thead><tbody>${log.map((x) => { const v = vmap.get(x.id); return `<tr><td>${esc(dateLong(dateStr(new Date(x.at))))}</td><td>${v ? carLink(v) : esc(x.label)}</td><td>${v ? `${esc(v.maker || '')} ${esc(v.model || '')}` : '<span class="muted">（廃車）</span>'}</td><td>${esc(depotShort(x.from))}</td><td>→</td><td><b>${esc(depotShort(x.to))}</b></td></tr>`; }).join('')}</tbody></table></div></section>` : '<div class="panel empty">転属の記録はまだありません。</div>';
}

/* ================= ランキング ================= */
function sysKmBetween(sys, a, b) { const f = sys.fareTable; if (!f?.cumKm) return null; const x = sys.lineMap[a], y = sys.lineMap[b]; if (x == null || y == null) return null; return Math.abs((f.cumKm[y] ?? 0) - (f.cumKm[x] ?? 0)); }
function rankCard(title, note, rows, opt = {}) {
  const top = rows.slice(0, opt.n || 10);
  const max = Math.max(1e-9, ...top.map((r) => r.v));
  let prev = null, rank = 0;
  return `<section class="panel rankcard"><h3>${esc(title)}</h3>${note ? `<p class="small muted">${note}</p>` : ''}${top.length ? `<ol class="ranklist">${top.map((r, i) => { if (r.v !== prev) { rank = i + 1; prev = r.v; } return `<li class="${rank <= 3 ? 'top' + rank : ''}"><span class="rk">${rank}</span><span class="rl">${r.label}${r.sub ? `<small>${r.sub}</small>` : ''}</span><span class="rv">${esc(r.text ?? String(r.v))}</span><i style="width:${(r.v / max * 100).toFixed(1)}%"></i></li>`; }).join('')}</ol>` : '<p class="small muted">対象がありません。</p>'}</section>`;
}
function fanRank() {
  fan.rankDate ||= siteDate();
  fanBox().innerHTML = `<div class="row" style="margin-bottom:12px;align-items:flex-end">
      <label class="field" style="width:190px"><span>日付 <span class="muted" id="frDay" style="font-weight:400"></span></span><input type="date" id="frDate" value="${fan.rankDate}"></label>
      <p class="small muted grow" style="margin:0 0 6px">本数・運用・遅れは、選んだ日のダイヤと、このサイトで再現した運行のようすで数えています（臨時便を含みます。運休した便は除きます）。</p>
    </div><div id="frBody"></div>`;
  const draw = () => {
    const date = fan.rankDate; $('#frDay').textContent = dayInfo(date).label;
    const trips = tripsFor(date).list; const sd = simDay(date);
    const sims = [...sd.byTrip.values()].filter((x) => !x.cancelled);
    const sysTxt = (sys) => `${routeBadge(sys)} ${esc(stopName(sys.origin))}→${esc(stopName(sys.destination))}`;
    const sysRow = (sys, v, text) => ({ label: sysTxt(sys), sub: esc(sys.route?.name || ''), v, text });
    const stopRow = (id, v, text) => ({ label: `<a href="#/stop/${esc(id)}">${esc(stopName(id))}</a>`, v, text });
    const carRow = (veh, v, text) => ({ label: carLink(veh), sub: `${esc(veh.maker || '')} ${esc(veh.model || '')}・${esc(depotShort(veh.depot))}`, v, text });
    const desc = (a, b) => b.v - a.v;
    // 系統（番号ごと、上り下り合計）
    const bySysNo = new Map(); for (const t of trips) { const k = t.sys.no; const e = bySysNo.get(k) || { sys: t.sys, n: 0 }; e.n++; bySysNo.set(k, e); }
    const sysNoRow = (e, v, text) => ({ label: `${routeBadge(e.sys)} ${esc(e.sys.route?.name || '')}`, v, text });
    const rSysCount = [...bySysNo.values()].map((e) => sysNoRow(e, e.n, `${e.n}本`)).sort(desc);
    // 停留所の発車本数・乗り入れ系統
    const stopDep = new Map(), stopSys = new Map();
    for (const t of trips) for (let j = t.s; j < t.e; j++) { if (!t.times[j]) continue; const id = t.sys.stops[j].stopId; stopDep.set(id, (stopDep.get(id) || 0) + 1); if (!stopSys.has(id)) stopSys.set(id, new Set()); stopSys.get(id).add(t.sys.no); }
    const rStopDep = [...stopDep].map(([id, n]) => stopRow(id, n, `${n}本`)).sort(desc);
    const rStopSys = [...stopSys].map(([id, set]) => stopRow(id, set.size, `${set.size}系統`)).sort(desc);
    const rStopRoutes = G.stopsActive.map((st) => stopRow(st.id, (st.routes || []).length, `${(st.routes || []).length}路線`)).sort(desc);
    // 系統の長さ（方向別）
    // 同じ系統番号は往復で1つとして数える（長いほうの方向の値）
    const byNo = new Map(); for (const sy of Object.values(G.sys)) { if (!byNo.has(sy.no)) byNo.set(sy.no, []); byNo.get(sy.no).push(sy); }
    const pairRow = (list, val, unit) => { let best = null, bv = -Infinity; for (const sy of list.slice().sort((a, b) => (a.direction === 'down' ? -1 : 1))) { const v = val(sy); if (v != null && v > bv) { bv = v; best = sy; } } if (!best) return null;
      return { label: `${routeBadge(best)} ${esc(stopName(best.origin))}${list.length > 1 ? '⇔' : '→'}${esc(stopName(best.destination))}`, sub: esc(best.route?.name || ''), v: bv, text: unit(bv) }; };
    const rSysStops = [...byNo.values()].map((l) => pairRow(l, (sy) => sy.n, (v) => `${v}停留所`)).filter(Boolean).sort(desc);
    const rSysKm = [...byNo.values()].map((l) => pairRow(l, (sy) => sysKmBetween(sy, 0, sy.n - 1), (v) => `${v.toFixed(1)}km`)).filter(Boolean).sort(desc);
    // 便
    const tripRow = (t, v, text) => ({ label: `<a href="javascript:void 0" data-trip="${esc(t.id)}">${fmt(t.dep)}発</a> ${routeBadge(t.sys)} ${esc(stopName(t.sys.stops[t.s].stopId))}→${esc(stopName(t.sys.stops[t.e].stopId))}`, v, text });
    const rLong = trips.map((t) => tripRow(t, t.end - t.dep, `${t.end - t.dep}分`)).sort(desc);
    const firsts = new Map(), lasts = new Map();
    for (const t of trips) { const f = firsts.get(t.sys.no); if (!f || t.dep < f.dep) firsts.set(t.sys.no, t); const l = lasts.get(t.sys.no); if (!l || t.dep > l.dep) lasts.set(t.sys.no, t); }
    const rEarly = [...firsts.values()].map((t) => ({ ...tripRow(t, 0, fmt(t.dep)), v: 1440 - t.dep })).sort(desc);
    const rLate = [...lasts.values()].map((t) => ({ ...tripRow(t, t.dep, fmt(t.dep)) })).sort(desc);
    // 車両
    const vStat = new Map();
    for (const x of sims) { if (!x.vehicle) continue; const e = vStat.get(x.vehicle.id) || { v: x.vehicle, n: 0, km: 0, min: 0 }; e.n++; e.km += sysKmBetween(x.trip.sys, x.trip.s, x.trip.e) || 0; e.min += x.trip.end - x.trip.dep; vStat.set(x.vehicle.id, e); }
    const rVehN = [...vStat.values()].map((e) => carRow(e.v, e.n, `${e.n}便`)).sort(desc);
    const rVehKm = [...vStat.values()].filter((e) => e.km > 0).map((e) => carRow(e.v, e.km, `${e.km.toFixed(1)}km`)).sort(desc);
    const rVehMin = [...vStat.values()].map((e) => carRow(e.v, e.min, `${Math.floor(e.min / 60)}時間${String(e.min % 60).padStart(2, '0')}分`)).sort(desc);
    const thisYear = +siteDate().slice(0, 4);
    const rOld = state.fleet.vehicles.filter((v) => +v.year && v.status !== '廃車').map((v) => carRow(v, thisYear - +v.year, `${v.year}年式`)).sort((a, b) => b.v - a.v);
    // 運用
    const blk = sd.byBlock.filter((b) => b.block.trips.length);
    const blkRow = (b, v, text) => ({ label: `<a href="javascript:void 0" data-b="${esc(b.block.id)}">${esc(depotShort(b.block.depot))} ${esc(b.block.no)}</a>`, sub: `${fmt(b.block.trips[0].dep)}〜${fmt(b.block.trips[b.block.trips.length - 1].end)}`, v, text });
    const rBlkN = blk.map((b) => blkRow(b, b.block.trips.length, `${b.block.trips.length}便`)).sort(desc);
    const rBlkSpan = blk.map((b) => { const m = b.block.trips[b.block.trips.length - 1].end - b.block.trips[0].dep; return blkRow(b, m, `${Math.floor(m / 60)}時間${String(m % 60).padStart(2, '0')}分`); }).sort(desc);
    // 遅れ
    const dStop = new Map(), dSys = new Map();
    for (const x of sims) { if (x.accident) continue; const t = x.trip;
      for (let j = t.s + 1; j <= t.e; j++) { if (!t.times[j] || x.arr[j] == null) continue; const id = t.sys.stops[j].stopId; const e = dStop.get(id) || [0, 0, 0]; const d = Math.max(0, x.arr[j] - t.times[j][0]); e[0] += d; e[1]++; e[2] = Math.max(e[2], d); dStop.set(id, e); }
      const d = x.arr[t.e] != null ? Math.max(0, x.arr[t.e] - t.times[t.e][0]) : null; if (d != null) { const e = dSys.get(t.sys.no) || { sys: t.sys, s: 0, n: 0, mx: 0 }; e.s += d; e.n++; e.mx = Math.max(e.mx, d); dSys.set(t.sys.no, e); } }
    const rDelayStop = [...dStop].filter(([, e]) => e[1] >= 10).map(([id, e]) => ({ ...stopRow(id, e[0] / e[1], `平均${(e[0] / e[1]).toFixed(1)}分`), sub: `最大${Math.round(e[2])}分・${e[1]}本` })).sort(desc);
    const rDelaySys = [...dSys.values()].filter((e) => e.n >= 3).map((e) => ({ ...sysNoRow(e, e.s / e.n, `平均${(e.s / e.n).toFixed(1)}分`), sub: `最大${Math.round(e.mx)}分・${e.n}本` })).sort(desc);
    const rDelayTrip = sims.filter((x) => !x.accident && x.arr[x.trip.e] != null).map((x) => { const d = Math.max(0, x.arr[x.trip.e] - x.trip.times[x.trip.e][0]); return tripRow(x.trip, d, `${Math.round(d)}分`); }).sort(desc);
    const head = (t) => `<h2 class="h2 rankhead">${t}</h2>`;
    $('#frBody').innerHTML = `
      ${head('系統・停留所')}<div class="rankgrid">
        ${rankCard('運行本数の多い系統', '上り・下りの合計', rSysCount)}
        ${rankCard('発車本数の多い停留所', 'その停留所を発車する便の数', rStopDep)}
        ${rankCard('発着する系統の多い停留所', '', rStopSys)}
        ${rankCard('乗り入れ路線の多い停留所', '', rStopRoutes)}
        ${rankCard('停留所数の多い系統', '往復で1系統として数えています（多いほうの方向）', rSysStops)}
        ${rankCard('キロ程の長い系統', '往復で1系統として数えています（長いほうの方向）', rSysKm)}
      </div>
      ${head('便')}<div class="rankgrid">
        ${rankCard('所要時間の長い便', 'ダイヤ上の始発から終点まで', rLong)}
        ${rankCard('始発の早い系統', '系統ごとのいちばん早い便', rEarly)}
        ${rankCard('終車の遅い系統', '系統ごとのいちばん遅い便', rLate)}
      </div>
      ${head('車両・運用')}<div class="rankgrid">
        ${rankCard('よく走る車両（便数）', '', rVehN)}
        ${rankCard('よく走る車両（走行キロ）', '営業運転の分（回送は含みません）', rVehKm)}
        ${rankCard('よく走る車両（乗務時間）', '営業運転の所要時間の合計', rVehMin)}
        ${rankCard('年式の古い車両', '在籍車両', rOld)}
        ${rankCard('便数の多い運用', '', rBlkN)}
        ${rankCard('拘束時間の長い運用', '最初の便の発車から最後の便の到着まで', rBlkSpan)}
      </div>
      ${head('遅れ')}<div class="rankgrid">
        ${rankCard('遅れやすい停留所', '到着時の平均の遅れ（10本以上止まる停留所）', rDelayStop)}
        ${rankCard('遅れやすい系統', '終点に着いたときの平均の遅れ', rDelaySys)}
        ${rankCard('いちばん遅れた便', '終点に着いたときの遅れ', rDelayTrip)}
      </div>
      <p class="note">遅れは、このサイトで再現している架空の運行のようすです。駅前やバスターミナルの周りの市街地は、朝夕のラッシュ時に遅れやすくなっています。</p>`;
    $$('#frBody [data-trip]').forEach((a) => a.onclick = (e) => { e.preventDefault(); openTrip(a.dataset.trip, date, null); });
    $$('#frBody [data-b]').forEach((a) => a.onclick = (e) => { e.preventDefault(); const b = blk.find((x) => x.block.id === a.dataset.b); if (b) opsModal(b, date); });
  };
  $('#frDate').onchange = (e) => { if (e.target.value) { fan.rankDate = e.target.value; draw(); } };
  draw();
}

/* ================= 路線時刻表（停留所×便の一覧） ================= */
const rtt = { route: null, line: null, dir: 'down', date: null, band: null };
const RTT_BANDS = [['all', '全日', 0, 9999], ['e', '始発〜7時', 0, 420], ['m', '7〜9時', 420, 540], ['d1', '9〜12時', 540, 720], ['d2', '12〜16時', 720, 960], ['v', '16〜19時', 960, 1140], ['n', '19時〜終車', 1140, 9999]];
function rttSystems(routeId, lineId, dir) { return Object.values(G.sys).filter((s) => s.routeId === routeId && s.lineId === lineId && s.direction === dir); }
function viewRTT(params) {
  const routes = G.routesSorted.filter((r) => Object.values(G.sys).some((s) => s.routeId === r.id));
  if (params[0] && G.route[params[0]]) { if (rtt.route !== params[0]) { rtt.line = null; rtt.dir = 'down'; } rtt.route = params[0]; }
  if (params[1]) rtt.line = decodeURIComponent(params[1]);
  if (params[2] === 'up' || params[2] === 'down') rtt.dir = params[2];
  if (!rtt.route || !G.route[rtt.route]) rtt.route = routes[0]?.id;
  rtt.date ||= siteDate();
  const route = G.route[rtt.route];
  const lines = route.lines.filter((l) => Object.values(G.sys).some((s) => s.routeId === route.id && s.lineId === l.id));
  if (!lines.some((l) => l.id === rtt.line)) rtt.line = lines[0]?.id;
  const line = lines.find((l) => l.id === rtt.line);
  const dirs = ['down', 'up'].filter((d) => rttSystems(route.id, line.id, d).length);
  if (!dirs.includes(rtt.dir)) rtt.dir = dirs[0];
  const sysAll = rttSystems(route.id, line.id, rtt.dir);
  const dirName = (d) => { const ss = rttSystems(route.id, line.id, d); const s = ss.find((x) => !x.circular) || ss[0]; return s ? (s.circular ? sysLabel(s) : `${stopName(s.destination)}方面`) : ''; };
  const sn = serviceNow(true);
  if (!rtt.band) { const t = sn.t; rtt.band = (RTT_BANDS.slice(1).find((b) => t >= b[2] && t < b[3]) || RTT_BANDS[0])[0]; }
  const href = (r, l, d) => `#/rtt/${encodeURIComponent(r)}/${encodeURIComponent(l)}/${d}`;
  app().innerHTML = `${pageHead('路線時刻表', '路線と方向を選ぶと、各停留所の発車時刻を便ごとに並べて表示します。', '')}
    <section class="panel stack rtt-pick">
      <label class="field"><span>路線</span><select id="rtR">${routes.map((r) => `<option value="${esc(r.id)}" ${r.id === route.id ? 'selected' : ''}>${esc(r.name)}（${esc([...new Set(Object.values(G.sys).filter((s) => s.routeId === r.id).map((s) => s.no))].sort((a, b) => a.localeCompare(b, 'ja', { numeric: true })).join('・'))}）</option>`).join('')}</select></label>
      ${lines.length > 1 ? `<div class="chips" role="group" aria-label="経路">${lines.map((l) => `<a class="chip" href="${href(route.id, l.id, rtt.dir)}" aria-pressed="${l.id === line.id}">${esc(l.name)}（${esc(stopName(l.stops[0]))}〜${esc(stopName(l.stops[l.stops.length - 1]))}）</a>`).join('')}</div>` : ''}
      <div class="row">
        <div class="chips grow" role="group" aria-label="方向">${dirs.map((d) => `<a class="chip dir" href="${href(route.id, line.id, d)}" aria-pressed="${d === rtt.dir}">${d === 'down' ? '下り' : '上り'}　${esc(dirName(d))}</a>`).join('')}</div>
        <label class="field" style="width:200px"><span>日付 <span class="muted" id="rtDay" style="font-weight:400">${esc(dayInfo(rtt.date).label)}</span></span><input type="date" id="rtDate" value="${rtt.date}"></label>
      </div>
      <div class="chips" role="group" aria-label="時間帯">${RTT_BANDS.map((b) => `<button class="chip" data-band="${b[0]}" aria-pressed="${b[0] === rtt.band}">${b[1]}</button>`).join('')}</div>
    </section>
    <div id="rtBody"></div>`;
  $('#rtR').onchange = (e) => { location.hash = `#/rtt/${encodeURIComponent(e.target.value)}`; };
  $('#rtDate').onchange = (e) => { if (e.target.value) { rtt.date = e.target.value; $('#rtDay').textContent = dayInfo(rtt.date).label; draw(); } };
  $$('[data-band]').forEach((b) => b.onclick = () => { rtt.band = b.dataset.band; $$('[data-band]').forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); });
  const L = line.stops.length;
  const rowOf = (sys, i) => { const k = sys.lineMap[i]; if (k == null) return null; return rtt.dir === 'up' ? L - 1 - k : k; };
  const order = rtt.dir === 'up' ? line.stops.slice().reverse() : line.stops;
  const draw = () => {
    const date = rtt.date; const band = RTT_BANDS.find((b) => b[0] === rtt.band) || RTT_BANDS[0];
    const ids = new Set(sysAll.map((s) => s.id));
    const all = tripsFor(date).list.filter((t) => ids.has(t.sys.id));
    const key = (t) => t.times[t.s][1] - t.sys.stops[t.s].dep + (t.sys.stops[0]?.dep || 0);
    all.sort((a, b) => key(a) - key(b) || a.dep - b.dep);
    const trips = all.filter((t) => t.dep >= band[2] && t.dep < band[3]);
    const sims = simDay(date).byTrip; const now = serviceNow(true); const today = now.date === date;
    if (!trips.length) { $('#rtBody').innerHTML = `<div class="panel empty">${all.length ? 'この時間帯に発車する便はありません。ほかの時間帯を選んでください。' : 'この日はこの方向の便はありません。'}</div>`; return; }
    // 列ごとの停留所の時刻
    const cols = trips.map((t) => {
      const cells = new Array(L).fill(null); const sys = t.sys;
      for (let i = 0; i < sys.n; i++) {
        const r = rowOf(sys, i); if (r == null) continue;
        if (i < t.s || i > t.e) { cells[r] ??= { k: 'none' }; continue; }
        if (!t.times[i]) { cells[r] = { k: 'pass' }; continue; }
        cells[r] = { k: 'time', v: i === t.e ? t.times[i][0] : t.times[i][1], arr: i === t.e && i !== t.s };
      }
      return { t, cells, kc: knownCancel(sims.get(t.id), date), past: today && t.end < now.t };
    });
    // どの便も通らない停留所の行は出さない
    const rows = order.map((sid, r) => ({ sid, r })).filter(({ r }) => cols.some((c) => c.cells[r]));
    const head = cols.map((c) => `<th scope="col" class="${c.kc ? 'cx' : ''} ${c.t.notOp === 'weekend' ? 'wk' : ''} ${c.past ? 'past' : ''}"><button data-trip="${esc(c.t.id)}" title="${esc(c.t.sys.no + ' ' + tripDestName(c.t))}"><span class="rt-no" style="--rc:${esc(c.t.sys.color)}">${esc(c.t.sys.no.replace(/^[^\d]+/, '') || c.t.sys.no)}</span><span class="rt-dest">${esc(tripDestName(c.t).replace(/行$/, '').slice(0, 6))}</span>${c.t.temp ? '<span class="rt-mk">臨</span>' : c.kc ? '<span class="rt-mk x">運休</span>' : ''}</button></th>`).join('');
    const body = rows.map(({ sid, r }, n) => `<tr class="${G.stop[sid]?.timeAdjust ? 'adj' : ''}"><th scope="row"><a href="#/stop/${esc(sid)}">${esc(stopName(sid))}</a></th>${cols.map((c) => { const x = c.cells[r]; const cls = `${c.kc ? 'cx' : ''} ${c.t.notOp === 'weekend' ? 'wk' : ''} ${c.past ? 'past' : ''}`; if (!x || x.k === 'none') return `<td class="${cls} na">‥</td>`; if (x.k === 'pass') return `<td class="${cls} na">レ</td>`; return `<td class="${cls}${x.arr ? ' arr' : ''}">${fmt(x.v)}</td>`; }).join('')}</tr>`).join('');
    $('#rtBody').innerHTML = `<div class="rtt-meta"><span>${esc(route.name)}　${rtt.dir === 'down' ? '下り' : '上り'}　${esc(dirName(rtt.dir))}</span><span class="muted">${esc(dateJa(date))}（${esc(dayInfo(date).label)}）・${trips.length}便${band[0] !== 'all' ? `（全日 ${all.length}便）` : ''}</span></div>
      <div class="rtt-wrap"><table class="rtt"><thead><tr><th scope="col" class="corner">停留所 ＼ 系統・行先</th>${head}</tr></thead><tbody>${body}</tbody></table></div>
      <p class="tt-legend rtt-legend"><span>レ＝通過</span><span>‥＝この便は通りません</span><span><b class="lgwk">赤字</b>＝${esc(weekendName())}運休（平日のみ）</span><span><s>取り消し線</s>＝運休</span><span>◆の停留所で時間調整を行います</span><span>上の系統・行先を押すと、その便の停車停留所と運賃を見られます</span></p>`;
    $$('#rtBody [data-trip]').forEach((b) => b.onclick = () => openTrip(b.dataset.trip, date, null));
  };
  draw();
}
