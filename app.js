/* ลางาน CRM · เว็บแอปบน LIFF (เปิดจาก LINE) */
(function () {
  'use strict';
  var CFG = window.APP_CONFIG || {};
  var DEMO = /[?&]demo=1/.test(location.search);
  var DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  var MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var SHORT = { 'หยุด': 'หยุด', 'หยุดสลับ': 'สลับ', 'นักขัต': 'นักขัต', 'พักร้อน': 'พักร้อน', 'ลาป่วย': 'ป่วย', 'ป่วยครึ่งเช้า': 'ป่วย½เช้า', 'ป่วยครึ่งบ่าย': 'ป่วย½บ่าย',
    'ลากิจ': 'กิจ', 'กิจครึ่งเช้า': 'กิจ½เช้า', 'กิจครึ่งบ่าย': 'กิจ½บ่าย', 'ขาดงาน': 'ขาดงาน', 'ขาดงานครึ่งเช้า': 'ขาด½เช้า', 'ขาดงานครึ่งบ่าย': 'ขาด½บ่าย', 'ทำงาน': '' };
  var idToken = null, ME = null, state = { calCycle: 'cur', leave: { type: 'SICK', part: 'full' }, gridUnit: null, gridCycle: 'cur', grid: null };
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- วันที่ ---------- */
  function P(s) { var a = s.split('-'); return Date.UTC(+a[0], +a[1] - 1, +a[2]); }
  function F(t) { var d = new Date(t); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
  function add(s, n) { return F(P(s) + n * 864e5); }
  function dow(s) { return new Date(P(s)).getUTCDay(); }
  function range(a, b) { var o = []; for (var d = a; d <= b; d = add(d, 1)) o.push(d); return o; }
  function th(s) { var p = s.split('-'); return DOW[dow(s)] + ' ' + (+p[2]) + ' ' + MON[+p[1] - 1]; }
  function rangeTh(a, b) { return a === b ? th(a) : th(a) + ' – ' + th(b); }

  /* ---------- API ---------- */
  function api(name, args) {
    if (DEMO) return DemoAPI(name, args || {});
    return fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ api: name, idToken: idToken, args: args || {} }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) { var e = new Error(j.error || 'เกิดข้อผิดพลาด'); e.code = j.code; throw e; } return j.data; });
  }

  /* ---------- UI helpers ---------- */
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2600); }
  function openSheet(html) { $('sheetBody').innerHTML = html; $('sheet').hidden = false; $('sheetBg').hidden = false; }
  function closeSheet() { $('sheet').hidden = true; $('sheetBg').hidden = true; }
  function loading(on) { $('loading').hidden = !on; }
  function pillCls(st) { return st === 'อนุมัติ' ? 'p-ok' : st === 'ไม่อนุมัติ' ? 'p-no' : st === 'ยกเลิก' ? 'p-x' : 'p-wait'; }
  function show(page) {
    ['home', 'cal', 'leave', 'grid'].forEach(function (p) { $('page-' + p).hidden = p !== page; });
    Array.prototype.forEach.call(document.querySelectorAll('.tabs button'), function (b) { b.classList.toggle('on', b.dataset.page === page); });
    try { localStorage.setItem('tab', page); } catch (e) { }
    ({ home: renderHome, cal: renderCal, leave: renderLeave, grid: renderGrid })[page]();
  }

  /* ---------- หน้า ของฉัน ---------- */
  function quotaBlock(label, q, scope) {
    var left = q.total - q.used, pct = q.total ? Math.min(100, q.used / q.total * 100) : 100, empty = left <= 0;
    return '<div class="q' + (empty ? ' empty' : '') + '"><div class="q-row"><span>' + label + ' <span class="muted">(' + scope + ')</span></span><b>' +
      (empty ? 'หมดโควต้า' : 'เหลือ ' + left + ' / ' + q.total + ' วัน') + '</b></div><div class="bar"><i style="width:' + pct + '%"></i></div>' +
      (empty ? '<div><span class="unpaid">ลาเพิ่มจะเป็น ขาดงานไม่รับค่าจ้าง</span></div>' : '') +
      (q.pending ? '<div class="muted">รออนุมัติ ' + q.pending + ' วัน</div>' : '') + '</div>';
  }
  function renderHome() {
    var m = ME, el = $('page-home'), sc = m.statsCycle, sy = m.statsYear;
    el.innerHTML = (m.isHead ? '<div class="card"><div class="card-h"><h2>📋 ยอดประจำการวันนี้</h2><button class="chip" id="hcCopy">คัดลอก</button></div><pre class="hc" id="hcText">กำลังโหลด…</pre></div>' : '') +
      '<div class="card"><div class="card-h"><h2>โควต้าการลา</h2><span class="muted">รอบ ' + esc(m.cycle.name) + '</span></div>' +
      quotaBlock('ลาป่วย', m.quota.SICK, 'รอบนี้') + quotaBlock('ลาพักร้อน', m.quota.ANNUAL, 'ปีนี้') + quotaBlock('ลากิจ', m.quota.PERSONAL, 'ปีนี้') +
      '<div class="q-row"><span>หยุดประจำรอบนี้</span><b>' + m.offThisCycle + ' / ' + m.offTarget + ' วัน</b></div>' +
      (m.unpaidCycle ? '<div class="q-row"><span>ขาดงานไม่รับค่าจ้าง (รอบนี้)</span><b style="color:var(--bad)">' + m.unpaidCycle + ' วัน</b></div>' : '') +
      (m.certsPending.length ? '<div class="notice bad">🩺 ใบรับรองแพทย์ค้างส่ง: ' + m.certsPending.join(', ') + ' · ส่งรูปในแชท ลางาน CRM</div>' : '') + '</div>' +
      '<div class="card"><h2>📈 สถิติการลา</h2><table class="stats"><thead><tr><th></th><th>รอบนี้</th><th>ปี ' + m.yearBE + '</th></tr></thead><tbody>' +
      [['ลาป่วย', 'sl'], ['ลากิจ', 'pl'], ['ลาพักร้อน', 'al'], ['ขาดงาน', 'un']].map(function (x) {
        return '<tr' + (x[1] === 'un' && sy.un ? ' class="bad"' : '') + '><td>' + x[0] + '</td><td>' + sc[x[1]] + ' วัน</td><td>' + sy[x[1]] + ' วัน</td></tr>';
      }).join('') +
      '<tr><td><b>ลารวม</b></td><td><b>' + sc.total + ' วัน</b> <span class="muted">(' + sc.times + ' ครั้ง)</span></td><td><b>' + sy.total + ' วัน</b> <span class="muted">(' + sy.times + ' ครั้ง)</span></td></tr></tbody></table></div>' +
      '<div class="card"><h2>คำขอของฉัน</h2><div id="reqList"><div class="muted">กำลังโหลด…</div></div></div>';
    if (m.isHead) api('headcount').then(function (h) { $('hcText').textContent = h.text; }).catch(function (e) { $('hcText').textContent = e.message; });
    api('myRequests').then(function (list) {
      $('reqList').innerHTML = list.length ? list.map(function (r) {
        return '<div class="req"><div><div class="t">' + esc(r.type) + (r.part && r.part !== 'เต็มวัน' ? ' ' + esc(r.part) : '') + ' <span class="muted">' + esc(r.no) + '</span></div>' +
          '<div class="d">' + (r.from ? rangeTh(r.from, r.to || r.from) : '') + (r.unpaid ? ' · <span style="color:var(--bad)">ขาดงานไม่รับค่าจ้าง ' + r.unpaid + ' วัน</span>' : '') + '</div></div>' +
          '<span class="pill ' + pillCls(r.status) + '">' + esc(r.status) + '</span>' +
          (r.canCancel ? '<span></span><button class="linkbtn" data-cancel="' + esc(r.no) + '">ยกเลิกคำขอ</button>' : '') + '</div>';
      }).join('') : '<div class="muted">ยังไม่มีคำขอ</div>';
    }).catch(fail);
  }

  /* ---------- หน้า วันหยุด (ปฏิทินของฉัน + ใครหยุดวันนั้น) ---------- */
  function renderCal() {
    var c = state.calCycle === 'cur' ? ME.cycle : ME.next, el = $('page-cal');
    el.innerHTML = '<div class="seg" role="tablist"><button data-cc="cur" class="' + (state.calCycle === 'cur' ? 'on' : '') + '">รอบ ' + esc(ME.cycle.name) + '</button>' +
      '<button data-cc="next" class="' + (state.calCycle === 'next' ? 'on' : '') + '">รอบ ' + esc(ME.next.name) + '</button></div>' +
      '<div class="card"><div class="cal" id="cal"><div class="muted">กำลังโหลด…</div></div>' +
      '<div class="legend"><span><i class="st-หยุด"></i>หยุดประจำ</span><span><i class="st-นักขัต"></i>นักขัตฤกษ์</span><span><i class="st-พักร้อน"></i>พักร้อน</span>' +
      '<span><i class="st-ลาป่วย"></i>ลาป่วย</span><span><i class="st-ลากิจ"></i>ลากิจ</span><span><i class="st-ขาดงาน"></i>ขาดงาน</span></div>' +
      '<div class="muted">แตะวันที่ เพื่อดูว่าวันนั้นใครหยุดบ้าง</div></div>';
    api('mySchedule', { from: c.start, to: c.end }).then(function (days) {
      var pad = dow(c.start), html = DOW.map(function (d) { return '<div class="dow">' + d + '</div>'; }).join('');
      for (var i = 0; i < pad; i++) html += '<div class="day blank"></div>';
      days.forEach(function (x) {
        var st = x.st === 'ทำงาน' ? '' : x.st;
        html += '<button class="day' + (st ? ' st-' + st : '') + (x.hol ? ' hol' : '') + (x.d === ME.today ? ' today' : '') + '" data-day="' + x.d + '" aria-label="' + th(x.d) + (st ? ' ' + st : '') + '">' +
          '<span class="n">' + (+x.d.slice(8)) + '</span><span class="s">' + esc(SHORT[st] || st || '') + '</span></button>';
      });
      $('cal').innerHTML = html;
    }).catch(fail);
  }
  function showWho(d) {
    openSheet('<h2>' + th(d) + '</h2><div class="muted">กำลังโหลด…</div>');
    api('whoOff', { date: d }).then(function (r) {
      var by = {};
      r.list.forEach(function (x) { (by[x.unit] = by[x.unit] || []).push(x); });
      var html = '<h2>' + th(d) + '</h2>' + (r.holiday ? '<div class="notice info">🎌 ' + esc(r.holiday) + '</div>' : '');
      if (!r.list.length) html += '<div class="muted" style="margin-top:8px">วันนี้ไม่มีใครหยุดหรือลา</div>';
      Object.keys(by).forEach(function (u) {
        html += '<div class="who-u">' + esc(u) + ' · ' + by[u].length + ' คน</div>' + by[u].map(function (x) {
          return '<div class="who-row' + (x.me ? ' me' : '') + '"><span>' + esc(x.nick) + (x.me ? ' (คุณ)' : '') + '</span><span class="pill st-' + esc(x.st) + '">' + esc(x.st) + '</span></div>';
        }).join('');
      });
      $('sheetBody').innerHTML = html;
    }).catch(function (e) { $('sheetBody').innerHTML = '<div class="notice bad">' + esc(e.message) + '</div>'; });
  }

  /* ---------- หน้า ขอลา ---------- */
  function renderLeave() {
    var L = state.leave, el = $('page-leave'), notice = L.type === 'SICK' ? 0 : ME.notice[L.type];
    var min = L.type === 'SICK' ? add(ME.today, -7) : add(ME.today, notice);
    if (!L.from || L.from < min) L.from = L.type === 'SICK' ? ME.today : min;
    if (!L.to || L.to < L.from) L.to = L.from;
    if (L.type === 'ANNUAL') L.part = 'full';
    el.innerHTML =
      '<div class="card"><div class="field"><label>ประเภทการลา</label><div class="seg">' +
      [['SICK', 'ลาป่วย'], ['PERSONAL', 'ลากิจ'], ['ANNUAL', 'ลาพักร้อน']].map(function (x) { return '<button data-type="' + x[0] + '" class="' + (L.type === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
      (L.type !== 'ANNUAL' ? '<div class="field"><label>ช่วงเวลา</label><div class="seg">' +
        [['full', 'เต็มวัน'], ['am', 'ครึ่งเช้า'], ['pm', 'ครึ่งบ่าย']].map(function (x) { return '<button data-part="' + x[0] + '" class="' + (L.part === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></div>' : '') +
      '<div class="field"><label for="f-from">' + (L.part === 'full' ? 'วันที่เริ่มลา' : 'วันที่ลา') + '</label><input type="date" id="f-from" min="' + min + '" value="' + L.from + '">' +
      (notice ? '<div class="hint warn">ต้องแจ้งล่วงหน้าอย่างน้อย ' + notice + ' วัน · เลือกได้ตั้งแต่ ' + th(min) + '<br>ถ้าเร่งด่วน ติดต่อหัวหน้าให้ลงลาให้</div>' : '<div class="hint">ลาป่วยย้อนหลังได้ไม่เกิน 7 วัน</div>') + '</div>' +
      (L.part === 'full' ? '<div class="field"><label for="f-to">ถึงวันที่</label><input type="date" id="f-to" min="' + L.from + '" value="' + L.to + '"></div>' : '') +
      '<div class="field"><label for="f-reason">เหตุผล' + (L.type === 'SICK' ? '' : ' <span class="muted">(บังคับ · เห็นเฉพาะหัวหน้า)</span>') + '</label>' +
      '<textarea id="f-reason" placeholder="' + (L.type === 'SICK' ? 'เช่น ไม่สบาย มีไข้' : 'เช่น ติดต่อธนาคาร') + '">' + esc(L.reason || '') + '</textarea>' +
      (L.type === 'SICK' ? '<div class="hint">ลาป่วยจะแสดงในกลุ่มลางาน ให้หัวหน้ากดอนุมัติ</div>' : '<div class="hint">ส่งตรงถึงหัวหน้าที่มีสิทธิ์อนุมัติทางแชทส่วนตัว ไม่แสดงในกลุ่ม</div>') + '</div>' +
      quotaHint(L.type) +
      '<button class="btn" id="f-send">ส่งคำขอลา</button><div id="f-out"></div></div>';
  }
  function quotaHint(type) {
    var q = ME.quota[type], left = q.total - q.used - q.pending;
    if (left > 0) return '<div class="hint">โควต้าคงเหลือ ' + left + ' / ' + q.total + ' วัน</div>';
    return '<div class="notice bad">หมดโควต้า' + ({ SICK: 'ลาป่วย', PERSONAL: 'ลากิจ', ANNUAL: 'ลาพักร้อน' })[type] + 'แล้ว คำขอนี้จะบันทึกเป็น <b>ขาดงานไม่รับค่าจ้าง</b></div>';
  }
  function sendLeave() {
    var L = state.leave, btn = $('f-send');
    L.from = $('f-from').value; L.to = L.part === 'full' && $('f-to') ? $('f-to').value : L.from; L.reason = $('f-reason').value.trim();
    if (L.type !== 'SICK' && !L.reason) { $('f-out').innerHTML = '<div class="notice bad">กรุณาใส่เหตุผล</div>'; return; }
    btn.disabled = true; btn.textContent = 'กำลังส่ง…';
    api('requestLeave', { type: L.type, part: L.part, from: L.from, to: L.to, reason: L.reason }).then(function (r) {
      $('f-out').innerHTML = '<div class="notice ok">✅ ส่งคำขอ ' + esc(r.no) + ' แล้ว รอหัวหน้าอนุมัติ' +
        (r.unpaid ? '<br>⚠️ เกินโควต้า: ขาดงานไม่รับค่าจ้าง ' + r.unpaid + ' วัน' : '') +
        (r.needCert ? '<br>🩺 ส่งรูปใบรับรองแพทย์ในแชท ลางาน CRM ด้วย' : '') + '</div>';
      state.leave.reason = ''; btn.textContent = 'ส่งแล้ว';
      return api('me').then(function (m) { ME = m; });
    }).catch(function (e) { btn.disabled = false; btn.textContent = 'ส่งคำขอลา'; $('f-out').innerHTML = '<div class="notice bad">' + esc(e.message) + '</div>'; });
  }

  /* ---------- หน้า ตาราง Unit (หัวหน้า) ---------- */
  function renderGrid() {
    var el = $('page-grid');
    if (!state.gridUnit) { try { state.gridUnit = localStorage.getItem('gridUnit'); } catch (e) { } }
    if (ME.editUnits.indexOf(state.gridUnit) < 0) state.gridUnit = ME.editUnits[0];
    var c = state.gridCycle === 'cur' ? ME.cycle : ME.next;
    el.innerHTML = '<div class="chips">' + ME.editUnits.map(function (u) { return '<button class="chip' + (u === state.gridUnit ? ' on' : '') + '" data-unit="' + esc(u) + '">' + esc(u) + '</button>'; }).join('') + '</div>' +
      '<div class="seg"><button data-gc="cur" class="' + (state.gridCycle === 'cur' ? 'on' : '') + '">รอบ ' + esc(ME.cycle.name) + '</button><button data-gc="next" class="' + (state.gridCycle === 'next' ? 'on' : '') + '">รอบ ' + esc(ME.next.name) + '</button></div>' +
      '<div class="muted">แตะช่องเพื่อเปลี่ยนสถานะ บันทึกทันที · แถวล่างคือจำนวนคนทำงาน (สีแดง = ต่ำกว่าขั้นต่ำ)</div>' +
      '<div class="gridwrap" id="gw"><div class="loading"><div class="spin"></div>กำลังโหลด…</div></div>';
    api('grid', { unit: state.gridUnit, cycle: c.key }).then(function (g) { state.grid = g; drawGrid(); }).catch(fail);
  }
  function drawGrid() {
    var g = state.grid;
    var head = '<thead><tr><th class="nm">ชื่อ</th>' + g.days.map(function (x) { return '<th class="' + (x.hol ? 'hol' : '') + '">' + (+x.d.slice(8)) + '<br>' + DOW[dow(x.d)] + '</th>'; }).join('') + '</tr></thead>';
    var body = '<tbody>' + g.rows.map(function (r, ri) {
      return '<tr><td class="nm" title="' + esc(r.name) + '">' + esc(r.nick) + '</td>' + r.cells.map(function (st, ci) {
        var s = st === 'ทำงาน' ? '' : st;
        return '<td class="c' + (s ? ' st-' + s : '') + '" data-r="' + ri + '" data-c="' + ci + '">' + esc(SHORT[s] || s) + '</td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody>';
    var foot = '<tfoot><tr><td class="nm">ทำงาน</td>' + g.days.map(function (x, ci) {
      var n = g.rows.filter(function (r) { var s = r.cells[ci]; return !s || s === 'ทำงาน' || /ครึ่ง/.test(s); }).length;
      return '<td class="' + (g.min && n > 0 && n < g.min && !x.hol ? 'short' : '') + '">' + n + '</td>';
    }).join('') + '</tr></tfoot>';
    $('gw').innerHTML = '<table class="g">' + head + body + foot + '</table>';
  }
  function pickCell(ri, ci) {
    var g = state.grid, r = g.rows[ri], d = g.days[ci].d, opts = [''].concat(g.statuses.filter(function (s) { return s !== 'ทำงาน'; }));
    openSheet('<h2>' + esc(r.nick) + ' · ' + th(d) + '</h2><div class="muted" style="margin-bottom:10px">ตอนนี้: ' + esc(r.cells[ci] && r.cells[ci] !== 'ทำงาน' ? r.cells[ci] : 'ทำงาน') + '</div><div class="pick">' +
      opts.map(function (s) { return '<button class="' + (s ? 'st-' + s : '') + '" data-set="' + esc(s) + '" data-r="' + ri + '" data-c="' + ci + '">' + (s || 'ทำงาน') + '</button>'; }).join('') + '</div>');
  }
  function setCell(ri, ci, st) {
    var g = state.grid, r = g.rows[ri], d = g.days[ci].d, old = r.cells[ci];
    closeSheet(); r.cells[ci] = st; drawGrid();
    api('setCell', { id: r.id, date: d, st: st }).then(function () { toast('บันทึกแล้ว: ' + r.nick + ' ' + th(d) + ' → ' + (st || 'ทำงาน')); })
      .catch(function (e) { r.cells[ci] = old; drawGrid(); toast(e.message); });
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('button, td.c');
    if (!t) return;
    if (t.dataset.page) return show(t.dataset.page);
    if (t.dataset.cc) { state.calCycle = t.dataset.cc; return renderCal(); }
    if (t.dataset.day) return showWho(t.dataset.day);
    if (t.dataset.type) { state.leave.type = t.dataset.type; return renderLeave(); }
    if (t.dataset.part) { state.leave.part = t.dataset.part; return renderLeave(); }
    if (t.id === 'f-send') return sendLeave();
    if (t.id === 'hcCopy') {
      var txt = $('hcText').textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast('คัดลอกแล้ว วางในแชทได้เลย'); }, function () { selectText($('hcText')); });
      else selectText($('hcText'));
      return;
    }
    if (t.dataset.cancel) {
      if (t.dataset.confirm !== '1') { t.dataset.confirm = '1'; t.textContent = 'แตะอีกครั้งเพื่อยืนยันยกเลิก'; return; }
      return api('cancel', { no: t.dataset.cancel }).then(function () { toast('ยกเลิกแล้ว'); return api('me'); }).then(function (m) { ME = m; renderHome(); }).catch(fail);
    }
    if (t.dataset.unit) { state.gridUnit = t.dataset.unit; try { localStorage.setItem('gridUnit', t.dataset.unit); } catch (e) { } return renderGrid(); }
    if (t.dataset.gc) { state.gridCycle = t.dataset.gc; return renderGrid(); }
    if (t.dataset.set !== undefined) return setCell(+t.dataset.r, +t.dataset.c, t.dataset.set);
    if (t.matches('td.c')) return pickCell(+t.dataset.r, +t.dataset.c);
  });
  document.addEventListener('change', function (ev) {
    if (ev.target.id === 'f-from') { state.leave.from = ev.target.value; if (state.leave.part === 'full' && $('f-to')) { $('f-to').min = ev.target.value; if ($('f-to').value < ev.target.value) $('f-to').value = ev.target.value; } }
    if (ev.target.id === 'f-to') state.leave.to = ev.target.value;
  });
  document.addEventListener('input', function (ev) { if (ev.target.id === 'f-reason') state.leave.reason = ev.target.value; });
  $('sheetBg').addEventListener('click', closeSheet);

  function selectText(el) { var r = document.createRange(); r.selectNodeContents(el); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); toast('เลือกข้อความแล้ว กดคัดลอกได้เลย'); }
  function fail(e) {
    loading(false);
    if (e && e.code === 'NOT_REGISTERED') {
      $('page-home').hidden = false;
      $('page-home').innerHTML = '<div class="card"><h2>ยังไม่ได้ลงทะเบียน</h2><p class="muted">พิมพ์ <b>ลงทะเบียน รหัสพนักงาน</b> ในแชท ลางาน CRM ก่อน แล้วเปิดแอปนี้ใหม่</p></div>';
      return;
    }
    toast((e && e.message) || 'เกิดข้อผิดพลาด');
  }

  /* ---------- start ---------- */
  function boot() {
    api('me').then(function (m) {
      ME = m; loading(false);
      $('who').textContent = m.nick + ' · ' + m.unit + (m.isHead ? ' · ' + m.role : '');
      $('cyclePill').textContent = 'รอบ ' + m.cycle.name;
      $('tabGrid').hidden = !m.isHead;
      var tab = 'home'; try { tab = localStorage.getItem('tab') || 'home'; } catch (e) { }
      if (tab === 'grid' && !m.isHead) tab = 'home';
      show(tab);
    }).catch(fail);
  }
  if (DEMO) { $('demoBar').hidden = false; boot(); return; }
  if (!window.liff || !CFG.LIFF_ID) { loading(false); toast('ยังไม่ได้ตั้งค่า LIFF_ID ใน config.js'); return; }
  liff.init({ liffId: CFG.LIFF_ID }).then(function () {
    if (!liff.isLoggedIn()) { liff.login({ redirectUri: location.href }); return; }
    idToken = liff.getIDToken();
    if (!idToken) { loading(false); toast('ไม่ได้รับสิทธิ์ openid ตรวจการตั้งค่า LIFF (Scope: openid)'); return; }
    boot();
  }).catch(function (e) { loading(false); toast('เปิดผ่าน LINE ไม่สำเร็จ: ' + e.message); });

  /* ---------- โหมดตัวอย่าง (?demo=1) สำหรับดูหน้าตา ไม่เรียกข้อมูลจริง ---------- */
  function DemoAPI(name, a) {
    var today = '2027-01-07', cur = { key: '2027-01', name: 'มกราคม 2570', start: '2026-12-26', end: '2027-01-25' }, nxt = { key: '2027-02', name: 'กุมภาพันธ์ 2570', start: '2027-01-26', end: '2027-02-25' };
    var offs = { '2026-12-30': 'หยุด', '2026-12-31': 'นักขัต', '2027-01-01': 'นักขัต', '2027-01-08': 'หยุด', '2027-01-15': 'หยุด', '2027-01-22': 'หยุด', '2027-01-13': 'กิจครึ่งเช้า', '2027-01-29': 'หยุด', '2027-02-06': 'หยุด', '2027-02-13': 'หยุด', '2027-02-20': 'หยุด' };
    var team = ['น้อยหน่า', 'แจน', 'ปลื้ม', 'บิว', 'ทราย', 'จู', 'โมเม', 'มิ้นท์'];
    var data = {
      me: { id: '69048', name: 'ตัวอย่าง พนักงาน', nick: 'น้อยหน่า', unit: 'U7', role: 'หัวหน้า Unit', today: today, cycle: cur, next: nxt,
        quota: { SICK: { total: 3, used: 0.5, pending: 0 }, ANNUAL: { total: 6, used: 2, pending: 0 }, PERSONAL: { total: 3, used: 3, pending: 0 } },
        offTarget: 4, offThisCycle: 4, statsCycle: { sl: 0.5, pl: 0.5, al: 0, un: 0, total: 1, times: 2 }, statsYear: { sl: 2.5, pl: 3, al: 2, un: 1, total: 8.5, times: 6 }, yearBE: 2570,
        unpaidCycle: 0, certsPending: [], notice: { ANNUAL: 7, PERSONAL: 3 }, editUnits: ['U7', 'U21', 'U10'], isHead: true },
      myRequests: [{ no: 'R0012', type: 'ลาพักร้อน', part: 'เต็มวัน', from: '2027-01-20', to: '2027-01-21', status: 'รออนุมัติ', canCancel: true },
        { no: 'R0009', type: 'ลากิจ', part: 'ครึ่งเช้า', from: '2027-01-13', to: '2027-01-13', status: 'อนุมัติ' },
        { no: 'R0004', type: 'ลาป่วย', part: 'เต็มวัน', from: '2026-12-28', to: '2026-12-28', status: 'ไม่อนุมัติ' }]
    };
    var out;
    if (name === 'me' || name === 'myRequests') out = data[name];
    else if (name === 'mySchedule') out = range(a.from, a.to).map(function (d) { return { d: d, st: offs[d] || '', hol: d === '2026-12-31' ? 'วันสิ้นปี' : d === '2027-01-01' ? 'วันขึ้นปีใหม่' : '' }; });
    else if (name === 'whoOff') out = { date: a.date, holiday: '', list: [{ nick: 'น้อยหน่า', unit: 'U7', st: offs[a.date] || 'หยุด', me: true }, { nick: 'บิว', unit: 'U7', st: 'หยุด' }, { nick: 'ทราย', unit: 'U7', st: 'ลาป่วย' }] };
    else if (name === 'grid') {
      var c = a.cycle === nxt.key ? nxt : cur, days = range(c.start, c.end);
      out = { unit: a.unit, cycle: c, min: 6, statuses: ['ทำงาน', 'หยุด', 'นักขัต', 'หยุดสลับ', 'พักร้อน', 'ลาป่วย', 'ป่วยครึ่งเช้า', 'ป่วยครึ่งบ่าย', 'ลากิจ', 'กิจครึ่งเช้า', 'กิจครึ่งบ่าย', 'ขาดงาน'],
        days: days.map(function (d) { return { d: d, hol: d === '2026-12-31' || d === '2027-01-01' ? 'x' : '' }; }),
        rows: team.map(function (n, i) { return { id: 'D' + i, nick: n, name: n, cells: days.map(function (d) { return d === '2026-12-30' ? 'หยุด' : d === '2026-12-31' || d === '2027-01-01' ? 'นักขัต' : dow(d) === (i % 7) && d > '2027-01-02' ? 'หยุด' : (i === 4 && d === '2027-01-07' ? 'ลาป่วย' : ''); }) }; }) };
    }
    else if (name === 'headcount') out = { text: '📋 ยอดประจำการ พฤ. 7 ม.ค. 2570\n\nU7 ประชากร 19 คน\nหยุดประจำ 3 คน\nลาป่วย 1 คน\nเหลือประจำการ 15 คน\n\nU10 ประชากร 16 คน\nหยุดประจำ 2 คน\nเหลือประจำการ 14 คน\n\nU21 ประชากร 7 คน\nหยุดประจำ 1 คน\nลากิจ 1 คน\nเหลือประจำการ 5 คน' };
    else if (name === 'requestLeave') out = { no: 'R0013', needCert: a.type === 'SICK' && a.part === 'full', warn: [], unpaid: a.type === 'PERSONAL' ? 1 : 0 };
    else out = {};
    return new Promise(function (res) { setTimeout(function () { res(JSON.parse(JSON.stringify(out))); }, 150); });
  }
})();
