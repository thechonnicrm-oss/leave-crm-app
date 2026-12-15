/* ลางาน CRM · หน้า "ภาพรวมบริษัท" (ยอดขาย การโทร และ KPI ของทีม CRM)
   app.js เรียก CompanyOverview.mount(ctx) เมื่อเปิดแท็บ ภาพรวม
   ข้อมูลมาจาก api('companyOverview', ตัวกรอง) ดูรูปแบบข้อมูลใน docs/company-overview-api.md */
(function () {
  'use strict';
  var MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  var MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var SERIES = 6; // สีชุดข้อมูล --s1 … --s6 ใน style.css เรียงตามลำดับเสมอ ไม่วนสี

  var ctx = null, F = null, D = null, busy = 0;

  /* ---------- ตัวช่วย ---------- */
  function esc(s) { return ctx.esc(s); }
  function n0(v) { return v == null || isNaN(v) ? '–' : Math.round(v).toLocaleString('en-US'); }
  function n1(v) { return v == null || isNaN(v) ? '–' : (Math.round(v * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function pct(a, b) { return b ? a / b * 100 : null; }
  function pctTxt(v) { return v == null ? '–' : n1(v) + '%'; }
  function monthLabel(k) { return MONTHS[+k.slice(5) - 1] + ' ' + (+k.slice(0, 4) + 543); }
  function monthShort(k) { return MON[+k.slice(5) - 1] + ' ' + String(+k.slice(0, 4) + 543).slice(-2); }
  function dayShort(d) { return (+d.slice(8)) + ' ' + MON[+d.slice(5, 7) - 1] + ' ' + String(+d.slice(0, 4) + 543).slice(-2); }
  function dayNum(d) { return (+d.slice(8)) + ' ' + MON[+d.slice(5, 7) - 1]; }
  function delta(cur, prev) {
    var v = prev ? (cur - prev) / prev * 100 : null;
    if (v == null) return '<span class="muted">ไม่มีช่วงก่อนหน้า</span>';
    return '<span class="' + (v >= 0 ? 'up' : 'down') + '">' + (v >= 0 ? '▲ ' : '▼ ') + n1(Math.abs(v)) + '%</span>';
  }
  function niceMax(v) {
    if (!(v > 0)) return 1;
    var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)), m = v / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  function axisTxt(v) { return v >= 1e6 ? (v / 1e6).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'M' : v >= 1e3 ? (v / 1e3).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'K' : String(v); }
  function sColor(i) { return 'var(--s' + (i % SERIES + 1) + ')'; }
  // สีผูกกับตัวตน (ลำดับใน options) ไม่ใช่ลำดับที่เหลือหลังกรอง กรองแล้วสีไม่เปลี่ยน
  function teamColor(name) { return sColor(Math.max(0, D.options.teams.indexOf(name))); }
  function unitColor(code) { return sColor(Math.max(0, D.options.units.map(function (u) { return u.code; }).indexOf(code))); }

  /* ---------- โหลดข้อมูล ---------- */
  function load() {
    var my = ++busy, el = document.getElementById('ovBody');
    if (el) el.classList.add('dim');
    return ctx.api('companyOverview', F).then(function (d) {
      if (my !== busy) return;
      D = d;
      if (!F.months.length && !F.from) F.months = [d.period.monthKeys[0]];
      draw();
    }).catch(function (e) {
      if (my !== busy) return;
      if (el) el.classList.remove('dim');
      var root = document.getElementById('page-overview');
      root.innerHTML = '<div class="notice bad">' + esc(e.message) + '</div>';
    });
  }

  /* ---------- วาดทั้งหน้า ---------- */
  function draw() {
    var root = document.getElementById('page-overview');
    // กว้างของกราฟตามจอจริง ตัวหนังสือบนแกนจะได้ไม่เล็กเกินบนมือถือ
    W = Math.max(320, Math.min(900, (document.getElementById('main').clientWidth || 400) - 60));
    root.innerHTML =
      '<div class="card ov-head"><div class="card-h"><div><h2>ภาพรวมบริษัท</h2><div class="muted">ยอดขาย การโทร และคาดการณ์สิ้นเดือนของทีม CRM ทุก Unit ที่คุณดูแล</div></div>' +
      '<div class="ov-actions"><button class="chip" data-ov="print">พิมพ์ / PDF</button><button class="chip" data-ov="reload" aria-label="โหลดใหม่">↻</button></div></div>' +
      filters() + '</div>' +
      '<div id="ovBody" class="page">' + body() + '</div>';
  }

  function filters() {
    var o = D.options, tm = F.team, un = F.unit;
    var units = o.units.filter(function (u) { return !tm || u.team === tm; });
    var staff = o.staff.filter(function (s) { return (!un || s.unit === un) && (!tm || units.some(function (u) { return u.code === s.unit; })); });
    function sel(id, label, all, list, cur) {
      return '<div class="field ov-f"><label for="' + id + '">' + label + '</label><select id="' + id + '"><option value="">' + all + '</option>' +
        list.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === cur ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></div>';
    }
    var useRange = !!(F.from || F.to);
    return '<div class="ov-filters">' +
      '<div class="field"><label>เดือน <span class="muted">(เลือกได้หลายเดือน)</span></label><div class="chips">' +
      o.months.map(function (m) { return '<button class="chip' + (!useRange && F.months.indexOf(m) >= 0 ? ' on' : '') + '" data-ovm="' + m + '" aria-pressed="' + (F.months.indexOf(m) >= 0) + '">' + monthShort(m) + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label>Week <span class="muted">(เลือกหลาย Week เพื่อเทียบกัน)</span></label><div class="chips">' +
      '<button class="chip' + (!F.weeks.length ? ' on' : '') + '" data-ovw="">ทั้งเดือน</button>' +
      [1, 2, 3, 4, 5].map(function (w) { return '<button class="chip' + (F.weeks.indexOf(w) >= 0 ? ' on' : '') + '" data-ovw="' + w + '">W' + w + '</button>'; }).join('') + '</div></div>' +
      '<div class="ov-grid">' +
      '<div class="field ov-f"><label for="ovFrom">วันที่เริ่มต้น</label><input type="date" id="ovFrom" value="' + esc(F.from) + '"></div>' +
      '<div class="field ov-f"><label for="ovTo">วันที่สิ้นสุด</label><input type="date" id="ovTo" value="' + esc(F.to) + '"></div>' +
      sel('ovTeam', 'ทีม', 'ทุกทีม', o.teams.map(function (t) { return [t, t]; }), tm) +
      sel('ovUnit', 'Unit', 'ทุก Unit', units.map(function (u) { return [u.code, u.code + ' · ' + u.name]; }), un) +
      sel('ovStaff', 'พนักงาน', 'ทุกคน', staff.map(function (s) { return [s.id, s.nick + ' · ' + s.unit]; }), F.staff) +
      (useRange ? '<div class="field ov-f ov-clear"><button class="chip" data-ov="clearRange">ล้างช่วงวันที่</button></div>' : '') +
      '</div></div>';
  }

  function body() {
    var p = D.period, k = D.kpi, r = D.rules;
    var answer = pct(k.answered, k.calls), callsPD = k.callDays ? k.calls / k.callDays : null, talkPD = k.talkDays ? k.talkMin / k.talkDays : null, reorder = pct(k.reorderClosed, k.reorderTotal);
    function tile(label, val, sub, cls) { return '<div class="kpi"><div class="kpi-l">' + label + '</div><div class="kpi-v' + (cls ? ' ' + cls : '') + '">' + val + '</div><div class="kpi-s">' + sub + '</div></div>'; }
    function rule(v, min) { return v == null ? '' : v >= min ? 'good' : 'bad'; }
    var hit = pct(k.sales, k.target);
    return '<div class="ov-note muted">ช่วงรายงาน <b>' + dayShort(p.from) + ' – ' + dayShort(p.to) + '</b> · เทียบกับ ' + dayShort(p.prevFrom) + ' – ' + dayShort(p.prevTo) +
      ' · ข้อมูลถึง ' + dayShort(p.asOf) + '<br>ยอดขาย = ออเดอร์ตามวันที่ออเดอร์ ไม่รวมยกเลิกและตีคืน · โทรออก = สายโทรออก · Talk Time = นาทีที่หัวหน้าบันทึก</div>' +
      '<div class="kpis">' +
      tile('เป้าหมาย', n0(k.target), 'รวมเฉพาะเป้าที่บันทึก') +
      tile('ยอดขาย', n0(k.sales), delta(k.sales, k.salesPrev) + ' จากช่วงก่อนหน้า') +
      tile('% ถึงเป้า', pctTxt(hit), 'เทียบเป้าเต็มเดือน', hit == null ? '' : hit >= 100 ? 'good' : '') +
      tile('ออเดอร์', n0(k.orders), 'ช่วงก่อนหน้า ' + n0(k.ordersPrev)) +
      tile('บิลเฉลี่ย', n0(k.orders ? k.sales / k.orders : null), 'บาทต่อออเดอร์') +
      tile('โทรออก', n0(k.calls), delta(k.calls, k.callsPrev) + ' จากช่วงก่อนหน้า') +
      tile('รับสายรวม', pctTxt(answer), 'เกณฑ์ ' + r.answerRate + '%', rule(answer, r.answerRate)) +
      tile('Talk Time รวม', n0(k.talkMin), 'นาที · บันทึกแล้ว ' + n0(k.talkDays) + ' คน-วัน') +
      tile('โทรเฉลี่ย/คน/วัน', n1(callsPD), 'เกณฑ์ ' + r.callsPerDay + ' สาย', rule(callsPD, r.callsPerDay)) +
      tile('Talk Time เฉลี่ย/คน/วัน', n1(talkPD), 'เกณฑ์ ' + r.talkPerDay + ' นาที', rule(talkPD, r.talkPerDay)) +
      tile('ปิด Reorder', pctTxt(reorder), 'เกณฑ์ ' + r.reorderRate + '%', rule(reorder, r.reorderRate)) +
      tile('พนักงานที่มีข้อมูล', n0(k.staffCount), n0(k.callDays) + ' คน-วันที่โทรออก') +
      '</div>' +
      monthlyCard() + unitCard() + forecastCard() + dailyCard() + callsCard();
  }

  /* ---------- กราฟ: ยอดขายรายเดือน 12 เดือน (แท่ง) + เป้า (เส้นประ) ---------- */
  var W = 640, H = 220, PL = 44, PR = 8, PT = 12, PB = 26;
  function frame(max, ticks) {
    var g = '';
    for (var i = 0; i <= ticks; i++) {
      var v = max / ticks * i, y = PT + (H - PT - PB) * (1 - i / ticks);
      g += '<line class="grid" x1="' + PL + '" x2="' + (W - PR) + '" y1="' + y + '" y2="' + y + '"/><text class="ax" x="' + (PL - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + axisTxt(v) + '</text>';
    }
    return g;
  }
  function yOf(v, max) { return PT + (H - PT - PB) * (1 - v / max); }
  function svg(inner, label) { return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '">' + inner + '</svg>'; }
  function tipLine(id) { return '<div class="tipline muted" id="' + id + '">แตะกราฟเพื่อดูตัวเลข</div>'; }
  function tableView(head, rows) {
    return '<details class="tv"><summary>ดูตัวเลขทั้งหมด</summary><div class="tbl"><table class="stats"><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></details>';
  }

  function monthlyCard() {
    var m = D.monthly, max = niceMax(Math.max.apply(null, m.map(function (x) { return Math.max(x.sales, x.target || 0); }))), n = m.length;
    var bw = (W - PL - PR) / n, g = frame(max, 4), tl = '';
    m.forEach(function (x, i) {
      var x0 = PL + bw * i, w = Math.max(4, bw - 10), cx = x0 + bw / 2, y = yOf(x.sales, max), tip = monthLabel(x.key) + (x.partial ? ' (ยังไม่จบ)' : '') + ' · ยอดขาย ' + n0(x.sales) + ' · เป้า ' + n0(x.target);
      g += '<g class="hit" data-tip="' + esc(tip) + '" data-tl="tlMon"><rect class="hitbox" x="' + x0 + '" y="' + PT + '" width="' + bw + '" height="' + (H - PT - PB) + '"/>' +
        '<path class="bar' + (x.partial ? ' partial' : '') + '" d="' + barPath(cx - w / 2, y, w, yOf(0, max) - y) + '"/><title>' + esc(tip) + '</title></g>';
      if (x.target) tl += (tl ? 'L' : 'M') + (x0 + 3) + ' ' + yOf(x.target, max) + ' L' + (x0 + bw - 3) + ' ' + yOf(x.target, max);
      if (i % 2 === 0 || i === n - 1) g += '<text class="ax" x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle">' + monthShort(x.key) + (x.partial ? '*' : '') + '</text>';
    });
    if (tl) g += '<path class="target" d="' + tl + '"/>';
    return '<div class="card"><h2>ยอดขายรวมรายเดือน</h2><div class="muted">ย้อนหลัง 12 เดือน ตามทีม Unit และพนักงานที่กรองไว้ (ไม่ขึ้นกับเดือนที่เลือก) · * = เดือนที่ยังไม่จบ</div>' +
      '<div class="legend"><span><i style="background:var(--accent)"></i>ยอดขาย</span><span><i class="dash"></i>เป้าหมาย</span></div>' +
      svg(g, 'ยอดขายรายเดือนย้อนหลัง 12 เดือน') + tipLine('tlMon') +
      tableView(['เดือน', 'ยอดขาย', 'เป้าหมาย', '% ถึงเป้า'], m.map(function (x) { return [monthLabel(x.key) + (x.partial ? ' *' : ''), n0(x.sales), n0(x.target), pctTxt(pct(x.sales, x.target))]; })) + '</div>';
  }
  // แท่งมุมบนโค้ง 4px ฐานตรงติดแกน
  function barPath(x, y, w, h) {
    if (h <= 0) return '';
    var r = Math.min(4, w / 2, h);
    return 'M' + x + ' ' + (y + h) + 'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) + 'V' + (y + h) + 'Z';
  }

  /* ---------- ตาราง: ยอดขายแยก Unit ---------- */
  function unitCard() {
    var rows = D.byUnit.slice().sort(function (a, b) { return b.sales - a.sales; }), total = rows.reduce(function (s, x) { return s + x.sales; }, 0);
    return '<div class="card"><h2>ยอดขายแยก Unit</h2><div class="muted">ช่วงที่เลือก เรียงยอดขายมากไปน้อย · แตะรหัส Unit เพื่อกรองเฉพาะ Unit นั้น</div><div class="tbl"><table class="stats ov-t"><thead><tr>' +
      '<th>Unit</th><th>ทีม</th><th>เป้าหมาย</th><th>ยอดขาย</th><th>สัดส่วน</th><th>% ถึงเป้า</th><th>เทียบช่วงก่อน</th><th>ออเดอร์</th><th>โทรออก</th></tr></thead><tbody>' +
      rows.map(function (u) {
        var share = pct(u.sales, total) || 0;
        return '<tr><td><button class="linkish" data-ovunit="' + esc(u.unit) + '"><b>' + esc(u.unit) + '</b></button><div class="muted">' + esc(u.name) + '</div></td><td>' + esc(u.team) + '</td><td>' + n0(u.target || null) + '</td><td><b>' + n0(u.sales) + '</b></td>' +
          '<td><div class="share"><span>' + n1(share) + '%</span><div class="bar"><i style="width:' + share + '%"></i></div></div></td><td>' + pctTxt(u.target ? pct(u.sales, u.target) : null) + '</td><td>' + delta(u.sales, u.salesPrev) + '</td><td>' + n0(u.orders) + '</td><td>' + n0(u.calls) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  /* ---------- คาดการณ์สิ้นเดือน ---------- */
  function forecastCard() {
    var f = D.forecast, perDay = f.daysPassed ? f.curSales / f.daysPassed : 0, fc = perDay * f.daysInMonth, hit = pct(fc, f.target);
    return '<div class="card"><h2>ยอดขายและคาดการณ์สิ้นเดือน</h2><div class="muted">คาดการณ์ = ยอดเฉลี่ยต่อวันปฏิทิน × จำนวนวันทั้งเดือน · คิดจากเดือนปัจจุบันเสมอ ไม่ขึ้นกับเดือนที่เลือก</div>' +
      '<div class="kpis three"><div class="kpi"><div class="kpi-l">ยอดขายเดือนที่แล้ว</div><div class="kpi-v">' + n0(f.lastSales) + '</div><div class="kpi-s">' + monthLabel(f.lastKey) + '</div></div>' +
      '<div class="kpi"><div class="kpi-l">ยอดขายปัจจุบัน</div><div class="kpi-v">' + n0(f.curSales) + '</div><div class="kpi-s">' + monthLabel(f.curKey) + ' · ผ่านมา ' + f.daysPassed + ' จาก ' + f.daysInMonth + ' วัน</div></div>' +
      '<div class="kpi"><div class="kpi-l">ยอดคาดการณ์สิ้นเดือน</div><div class="kpi-v' + (hit == null ? '' : hit >= 100 ? ' good' : ' bad') + '">' + n0(fc) + '</div><div class="kpi-s">' + pctTxt(hit) + ' ของเป้า ' + n0(f.target) + '</div></div></div>' +
      '<div class="tbl"><table class="stats ov-t"><thead><tr><th>ทีม</th><th>Unit</th><th>เป้ายอดขาย</th><th>ยอดที่ทำได้</th><th>เฉลี่ยต่อวัน</th><th>คาดการณ์สิ้นเดือน</th><th>คาดการณ์เทียบเป้า</th></tr></thead><tbody>' +
      f.teams.map(function (t) {
        var pd = f.daysPassed ? t.sales / f.daysPassed : 0, tf = pd * f.daysInMonth, th = pct(tf, t.target);
        return '<tr><td><b>' + esc(t.team) + '</b></td><td>' + esc(t.units.join(' · ')) + '</td><td>' + n0(t.target || null) + '</td><td>' + n0(t.sales) + '</td><td>' + n0(pd) + '</td><td><b>' + n0(tf) + '</b></td><td class="' + (th == null ? '' : th >= 100 ? 'good' : 'bad') + '">' + pctTxt(th) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  /* ---------- กราฟ: ยอดขายรายวันแยกทีม (แท่งซ้อน) ---------- */
  function dailyCard() {
    var d = D.dailyByTeam, n = d.days.length, totals = d.days.map(function (_, i) { return d.teams.reduce(function (s, t) { return s + (t.values[i] || 0); }, 0); });
    var max = niceMax(Math.max.apply(null, totals.concat([1]))), bw = (W - PL - PR) / Math.max(1, n), g = frame(max, 4), step = Math.ceil(n / 8);
    d.days.forEach(function (day, i) {
      var x0 = PL + bw * i, w = Math.max(3, bw - (bw > 14 ? 6 : 2)), x = x0 + (bw - w) / 2, base = yOf(0, max), segs = '', acc = 0;
      var tip = dayNum(day) + ' · รวม ' + n0(totals[i]) + d.teams.map(function (t) { return ' · ' + t.name + ' ' + n0(t.values[i]); }).join('');
      d.teams.forEach(function (t, ti) {
        var v = t.values[i] || 0; if (!v) return;
        var y1 = yOf(acc + v, max), y0 = yOf(acc, max), top = ti === lastNonZero(d.teams, i);
        segs += top ? '<path fill="' + teamColor(t.name) + '" d="' + barPath(x, y1, w, y0 - y1 - (acc ? 2 : 0)) + '"/>' : '<rect fill="' + teamColor(t.name) + '" x="' + x + '" y="' + y1 + '" width="' + w + '" height="' + Math.max(0, y0 - y1 - (acc ? 2 : 0)) + '"/>';
        acc += v;
      });
      g += '<g class="hit" data-tip="' + esc(tip) + '" data-tl="tlDay"><rect class="hitbox" x="' + x0 + '" y="' + PT + '" width="' + bw + '" height="' + (base - PT) + '"/>' + segs + '<title>' + esc(tip) + '</title></g>';
      if (i % step === 0 || i === n - 1) g += '<text class="ax" x="' + (x0 + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + dayNum(day) + '</text>';
    });
    return '<div class="card"><h2>ยอดขายรายทีมรายวัน</h2><div class="muted">ช่วงที่เลือก · แท่งซ้อนกันเป็นยอดรวมของวัน</div>' + legend(d.teams.map(function (t) { return [t.name, teamColor(t.name)]; })) +
      svg(g, 'ยอดขายรายวันแยกทีม') + tipLine('tlDay') +
      tableView(['วันที่'].concat(d.teams.map(function (t) { return t.name; })).concat(['รวม']), d.days.map(function (day, i) { return [dayNum(day)].concat(d.teams.map(function (t) { return n0(t.values[i]); })).concat([n0(totals[i])]); })) + '</div>';
  }
  function lastNonZero(teams, i) { for (var t = teams.length - 1; t >= 0; t--) if (teams[t].values[i]) return t; return -1; }
  function legend(items) { return '<div class="legend">' + items.map(function (x) { return '<span><i style="background:' + x[1] + '"></i>' + esc(x[0]) + '</span>'; }).join('') + '</div>'; }

  /* ---------- กราฟ: โทรออกรายเดือนแยก Unit (เส้น) ---------- */
  function callsCard() {
    var c = D.callsByUnit, n = c.months.length, all = [];
    c.units.forEach(function (u) { u.values.forEach(function (v) { if (v != null) all.push(v); }); });
    var max = niceMax(Math.max.apply(null, all.concat([1]))), bw = (W - PL - PR) / Math.max(1, n), g = frame(max, 4);
    function xOf(i) { return PL + bw * i + bw / 2; }
    c.units.forEach(function (u, ui) {
      var path = '', open = false;
      u.values.forEach(function (v, i) { if (v == null) { open = false; return; } path += (open ? 'L' : 'M') + xOf(i) + ' ' + yOf(v, max); open = true; });
      g += '<path class="line" stroke="' + unitColor(u.unit) + '" d="' + path + '"/>';
      u.values.forEach(function (v, i) { if (v != null) g += '<circle class="dot" cx="' + xOf(i) + '" cy="' + yOf(v, max) + '" r="4" fill="' + unitColor(u.unit) + '"/>'; });
    });
    c.months.forEach(function (k, i) {
      var tip = monthLabel(k) + c.units.map(function (u) { return ' · ' + u.unit + ' ' + (u.values[i] == null ? '–' : n0(u.values[i])); }).join('');
      g += '<g class="hit" data-tip="' + esc(tip) + '" data-tl="tlCall"><rect class="hitbox" x="' + (PL + bw * i) + '" y="' + PT + '" width="' + bw + '" height="' + (H - PT - PB) + '"/><title>' + esc(tip) + '</title></g>';
      if (i % 2 === 0 || i === n - 1) g += '<text class="ax" x="' + xOf(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + monthShort(k) + '</text>';
    });
    return '<div class="card"><h2>แนวโน้มโทรออกแยก Unit</h2><div class="muted">จำนวนสายโทรออกรายเดือนของแต่ละ Unit · เดือนที่ไม่มีสายจะเว้นไว้</div>' + legend(c.units.map(function (u) { return [u.unit, unitColor(u.unit)]; })) +
      svg(g, 'จำนวนโทรออกรายเดือนแยก Unit') + tipLine('tlCall') +
      tableView(['เดือน'].concat(c.units.map(function (u) { return u.unit; })), c.months.map(function (k, i) { return [monthLabel(k)].concat(c.units.map(function (u) { return u.values[i] == null ? '–' : n0(u.values[i]); })); })) + '</div>';
  }

  /* ---------- เหตุการณ์ ---------- */
  function onClick(t) {
    var hit = t.closest('[data-tip]');
    if (hit) {
      var line = document.getElementById(hit.dataset.tl);
      Array.prototype.forEach.call(hit.parentNode.querySelectorAll('.hit.on'), function (x) { x.classList.remove('on'); });
      hit.classList.add('on');
      if (line) { line.textContent = hit.dataset.tip; line.classList.remove('muted'); }
      return true;
    }
    var b = t.closest('button');
    if (!b) return false;
    if (b.dataset.ovm) {
      var m = b.dataset.ovm, i = F.months.indexOf(m);
      if (F.from || F.to) { F.from = ''; F.to = ''; F.months = []; i = -1; }
      if (i >= 0) { if (F.months.length > 1) F.months.splice(i, 1); } else F.months.push(m);
      F.months.sort(); load(); return true;
    }
    if (b.dataset.ovw !== undefined) {
      var w = +b.dataset.ovw, j = F.weeks.indexOf(w);
      if (!w) F.weeks = []; else if (j >= 0) F.weeks.splice(j, 1); else F.weeks.push(w);
      F.weeks.sort(); load(); return true;
    }
    if (b.dataset.ovunit) { F.unit = b.dataset.ovunit; F.staff = ''; load(); window.scrollTo(0, 0); return true; }
    if (b.dataset.ov === 'print') { window.print(); return true; }
    if (b.dataset.ov === 'reload') { load(); return true; }
    if (b.dataset.ov === 'clearRange') { F.from = ''; F.to = ''; F.months = []; load(); return true; }
    return false;
  }
  function onChange(t) {
    var id = t.id;
    if (id === 'ovTeam') { F.team = t.value; F.unit = ''; F.staff = ''; }
    else if (id === 'ovUnit') { F.unit = t.value; F.staff = ''; }
    else if (id === 'ovStaff') F.staff = t.value;
    else if (id === 'ovFrom' || id === 'ovTo') {
      F[id === 'ovFrom' ? 'from' : 'to'] = t.value;
      if (!(F.from && F.to)) return true; // รอให้ครบทั้งสองช่อง
      if (F.to < F.from) { var x = F.from; F.from = F.to; F.to = x; }
      F.weeks = [];
    }
    else return false;
    load(); return true;
  }

  window.CompanyOverview = {
    mount: function (c) {
      ctx = c;
      if (!F) F = { months: [], weeks: [], from: '', to: '', team: '', unit: '', staff: '' };
      if (D) draw(); else document.getElementById('page-overview').innerHTML = '<div class="loading"><div class="spin"></div><span>กำลังโหลด…</span></div>';
      return load();
    },
    click: function (t) { return ctx ? onClick(t) : false; },
    change: function (t) { return ctx ? onChange(t) : false; },

    /* ข้อมูลตัวอย่างสำหรับ ?demo=1 สุ่มแบบคงที่ (seed) เลขเหมือนเดิมทุกครั้งที่เปิด */
    demo: function (a, today) {
      var seed = 7;
      function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
      function P(s) { var x = s.split('-'); return Date.UTC(+x[0], +x[1] - 1, +x[2]); }
      function Fd(t) { return new Date(t).toISOString().slice(0, 10); }
      function addM(k, n) { var y = +k.slice(0, 4), m = +k.slice(5) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + ('0' + (m + 1)).slice(-2); }
      function dim(k) { return new Date(Date.UTC(+k.slice(0, 4), +k.slice(5), 0)).getUTCDate(); }
      var units = [{ code: 'U2', name: 'ครีมสมุนไพร', team: 'ทีมบีเวอร์', w: 1.0 }, { code: 'U3', name: 'กาแฟสุขภาพ', team: 'ทีมบีเวอร์', w: 1.1 }, { code: 'U4', name: 'ครีมบำรุงผิว', team: 'ทีมบีเวอร์', w: .75 },
        { code: 'U7', name: 'เซรั่มหน้าใส', team: 'ทีมแตงโม', w: 1.0 }, { code: 'U10', name: 'ผักผงรวม', team: 'ทีมแตงโม', w: 1.08 }, { code: 'U21', name: 'คอลลาเจนผง', team: 'ทีมแตงโม', w: .7 }];
      var nicks = ['น้อยหน่า', 'แจน', 'ปลื้ม', 'บิว', 'ทราย', 'จู', 'โมเม', 'มิ้นท์', 'ก้อย', 'จอย'];
      var staff = []; units.forEach(function (u, ui) { for (var i = 0; i < 10; i++) staff.push({ id: u.code + '-' + i, nick: nicks[(i + ui * 3) % nicks.length] + (ui ? ui : ''), unit: u.code }); });
      var curKey = today.slice(0, 7);
      // ยอดขายรายวันต่อ Unit ตั้งแต่ 13 เดือนก่อนจนถึงวันนี้
      var start = addM(curKey, -12) + '-01', daily = {};
      for (var t = P(start); t <= P(today); t += 864e5) {
        var d = Fd(t), wd = new Date(t).getUTCDay();
        daily[d] = units.map(function (u) { var base = 28000 * u.w * (wd === 0 ? .55 : 1) * (.75 + rnd() * .5); return { sales: Math.round(base), orders: Math.round(base / 2350), calls: Math.round(60 * u.w * (.8 + rnd() * .4) * (wd === 0 ? .4 : 1)), ans: 0, talk: 0 }; });
        daily[d].forEach(function (x) { x.ans = Math.round(x.calls * (.55 + rnd() * .1)); x.talk = Math.round(x.calls * 12 * (.8 + rnd() * .4)); });
      }
      var keepUnits = units.filter(function (u) { return (!a.team || u.team === a.team) && (!a.unit || u.code === a.unit) && (!a.staff || a.staff.split('-')[0] === u.code); });
      var share = a.staff ? .1 : 1;
      var idx = keepUnits.map(function (u) { return units.indexOf(u); });
      function sumRange(from, to, ui) {
        var o = { sales: 0, orders: 0, calls: 0, ans: 0, talk: 0, days: 0 };
        for (var t2 = P(from); t2 <= P(to); t2 += 864e5) { var r = daily[Fd(t2)]; if (!r) continue; o.days++; ['sales', 'orders', 'calls', 'ans', 'talk'].forEach(function (k) { o[k] += r[ui][k] * share; }); }
        return o;
      }
      // ช่วงรายงาน
      var months = (a.months && a.months.length ? a.months : [curKey]).slice().sort(), from, to;
      if (a.from && a.to) { from = a.from; to = a.to; }
      else { from = months[0] + '-01'; to = months[months.length - 1] + '-' + dim(months[months.length - 1]); }
      if (!(a.from && a.to) && a.weeks && a.weeks.length) {
        var ws = a.weeks.slice().sort(); from = months[0] + '-' + ('0' + ((ws[0] - 1) * 7 + 1)).slice(-2);
        var le = Math.min(ws[ws.length - 1] * 7, dim(months[months.length - 1])); to = months[months.length - 1] + '-' + ('0' + le).slice(-2);
      }
      if (to > today) to = today;
      if (from > to) from = to;
      var span = Math.round((P(to) - P(from)) / 864e5), pFrom = addM(from.slice(0, 7), -months.length) + from.slice(7), pTo = Fd(P(pFrom) + span * 864e5);
      var targets = { U2: 880000, U3: 1000000, U4: 700000, U7: 900000, U10: 950000, U21: 0 };
      var cur = { sales: 0, orders: 0, calls: 0, ans: 0, talk: 0 }, prev = { sales: 0, orders: 0, calls: 0 }, byUnit = [], target = 0, days = 0;
      idx.forEach(function (ui) {
        var u = units[ui], c = sumRange(from, to, ui), p = sumRange(pFrom, pTo, ui), tg = (targets[u.code] || 0) * months.length * share;
        days = c.days; target += tg;
        ['sales', 'orders', 'calls', 'ans', 'talk'].forEach(function (k) { cur[k] += c[k]; }); prev.sales += p.sales; prev.orders += p.orders; prev.calls += p.calls;
        byUnit.push({ unit: u.code, name: u.name, team: u.team, target: Math.round(tg), sales: Math.round(c.sales), salesPrev: Math.round(p.sales), orders: Math.round(c.orders), calls: Math.round(c.calls) });
      });
      var heads = (a.staff ? 1 : 10) * idx.length, workDays = Math.round(days * 6 / 7);
      var monthly = [];
      for (var mi = -11; mi <= 0; mi++) {
        var mk = addM(curKey, mi), ms = 0, mt = 0, me = mi === 0 ? today : mk + '-' + dim(mk);
        idx.forEach(function (ui) { ms += sumRange(mk + '-01', me, ui).sales; mt += (targets[units[ui].code] || 0) * share; });
        monthly.push({ key: mk, sales: Math.round(ms), target: Math.round(mt), partial: mi === 0 });
      }
      var dList = []; for (var t3 = P(from); t3 <= P(to); t3 += 864e5) dList.push(Fd(t3));
      var teamNames = []; keepUnits.forEach(function (u) { if (teamNames.indexOf(u.team) < 0) teamNames.push(u.team); });
      var lastKey = addM(curKey, -1), fTeams = teamNames.map(function (tn) {
        var us = keepUnits.filter(function (u) { return u.team === tn; });
        return { team: tn, units: us.map(function (u) { return u.code; }), target: Math.round(us.reduce(function (s, u) { return s + (targets[u.code] || 0) * share; }, 0)),
          sales: Math.round(us.reduce(function (s, u) { return s + sumRange(curKey + '-01', today, units.indexOf(u)).sales; }, 0)) };
      });
      var out = {
        options: { months: [0, -1, -2, -3, -4, -5].map(function (n) { return addM(curKey, n); }).reverse(), teams: ['ทีมบีเวอร์', 'ทีมแตงโม'],
          units: units.map(function (u) { return { code: u.code, name: u.name, team: u.team }; }), staff: staff },
        period: { from: from, to: to, prevFrom: pFrom, prevTo: pTo, asOf: today, monthKeys: [curKey] },
        rules: { answerRate: 60, callsPerDay: 110, talkPerDay: 120, reorderRate: 30 },
        kpi: { target: Math.round(target), sales: Math.round(cur.sales), salesPrev: Math.round(prev.sales), orders: Math.round(cur.orders), ordersPrev: Math.round(prev.orders),
          calls: Math.round(cur.calls * 9), callsPrev: Math.round(prev.calls * 9), answered: Math.round(cur.ans * 9), talkMin: Math.round(cur.talk), talkDays: heads * workDays, callDays: heads * workDays,
          reorderClosed: Math.round(cur.orders * .297), reorderTotal: Math.round(cur.orders), staffCount: heads },
        monthly: monthly,
        byUnit: byUnit.map(function (u) { u.calls *= 9; return u; }),
        forecast: { lastKey: lastKey, lastSales: Math.round(idx.reduce(function (s, ui) { return s + sumRange(lastKey + '-01', lastKey + '-' + dim(lastKey), ui).sales; }, 0)),
          curKey: curKey, curSales: fTeams.reduce(function (s, x) { return s + x.sales; }, 0), daysPassed: +today.slice(8), daysInMonth: dim(curKey),
          target: fTeams.reduce(function (s, x) { return s + x.target; }, 0), teams: fTeams },
        dailyByTeam: { days: dList, teams: teamNames.map(function (tn) { return { name: tn, values: dList.map(function (d) { var r = daily[d]; return r ? Math.round(keepUnits.filter(function (u) { return u.team === tn; }).reduce(function (s, u) { return s + r[units.indexOf(u)].sales * share; }, 0)) : 0; }) }; }) },
        callsByUnit: { months: monthly.map(function (m) { return m.key; }), units: keepUnits.map(function (u) { var ui = units.indexOf(u); return { unit: u.code, values: monthly.map(function (m) { var e = m.partial ? today : m.key + '-' + dim(m.key); return Math.round(sumRange(m.key + '-01', e, ui).calls * 9); }) }; }) }
      };
      return out;
    }
  };
})();
