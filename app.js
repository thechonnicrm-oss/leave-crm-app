/* ลางาน CRM · เว็บแอปบน LIFF (เปิดจาก LINE) */
(function () {
  'use strict';
  var CFG = window.APP_CONFIG || {};
  var DEMO = /[?&]demo=1/.test(location.search);
  var DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  var MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var SHORT = { 'หยุด': 'หยุด', 'หยุดสลับ': 'สลับ', 'นักขัต': 'นักขัต', 'พักร้อน': 'พักร้อน', 'ลาป่วย': 'ป่วย', 'ป่วยครึ่งเช้า': 'ป่วย½เช้า', 'ป่วยครึ่งบ่าย': 'ป่วย½บ่าย',
    'ลากิจ': 'กิจ', 'กิจครึ่งเช้า': 'กิจ½เช้า', 'กิจครึ่งบ่าย': 'กิจ½บ่าย', 'ขาดงาน': 'ขาดงาน', 'ขาดงานครึ่งเช้า': 'ขาด½เช้า', 'ขาดงานครึ่งบ่าย': 'ขาด½บ่าย', 'OT': 'OT', 'ทำงาน': '' };
  var idToken = null, ME = null, state = { calCycle: 'cur', leave: { type: 'SICK', part: 'full' }, gridUnit: null, gridCycle: 'cur', grid: null, boss: 'grid', draft: null, dirty: {}, rep: { period: '', unit: '' }, repData: null, ot: null };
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
    ['home', 'cal', 'leave', 'approve', 'boss'].forEach(function (p) { $('page-' + p).hidden = p !== page; });
    Array.prototype.forEach.call(document.querySelectorAll('.tabs button'), function (b) { b.classList.toggle('on', b.dataset.page === page); });
    try { localStorage.setItem('tab', page); } catch (e) { }
    ({ home: renderHome, cal: renderCal, leave: renderLeave, approve: renderApprove, boss: renderBoss })[page]();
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
      var hd = r.heads || [];
      html += '<div class="who-u">👔 หัวหน้า' + (hd.length ? 'ไม่อยู่ · ' + hd.length + ' คน' : 'อยู่ครบ') + '</div>' + hd.map(function (x) {
        return '<div class="who-row' + (x.me ? ' me' : '') + '"><span>' + esc(x.nick) + ' <span class="muted">' + esc(x.label) + '</span></span><span class="pill st-' + esc(x.st) + '">' + esc(x.st) + '</span></div>';
      }).join('');
      if (!r.list.length) html += '<div class="muted" style="margin-top:8px">ในทีมไม่มีใครหยุดหรือลา</div>';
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

  /* ---------- หน้า อนุมัติ (หัวหน้า) ---------- */
  function setBadge(n) { var b = $('pendBadge'); b.textContent = n; b.hidden = !n; }
  function renderApprove() {
    var el = $('page-approve');
    el.innerHTML = '<div class="loading"><div class="spin"></div>กำลังโหลด…</div>';
    api('pending').then(function (list) {
      state.pending = list; setBadge(list.length);
      if (!list.length) { el.innerHTML = '<div class="card"><h2>ไม่มีคำขอรออนุมัติ 🎉</h2><div class="muted">คำขอใหม่จะขึ้นที่นี่ และแจ้งเตือนทาง LINE ด้วย</div></div>'; return; }
      el.innerHTML = '<div class="muted">รออนุมัติ ' + list.length + ' รายการ · เหตุผลในหน้านี้เห็นเฉพาะผู้อนุมัติ</div>' + list.map(apCard).join('');
    }).catch(fail);
  }
  function apCard(r) {
    var dates = r.type === 'SWAP' ? th(r.from) + ' ↔ ' + th(r.to) : r.type === 'MOVE' ? th(r.from) + ' → ' + th(r.to) : rangeTh(r.from, r.to) + ' (' + r.days + ' วัน)';
    if (r.type === 'OT') return '<div class="card ap" id="ap-' + esc(r.no) + '"><div class="ap-h"><b>💪 OT ทั้งทีม · ' + esc(r.unit) + '</b><span class="muted">' + esc(r.no) + '</span></div><dl class="kv">' +
      '<dt>ผู้ขอ</dt><dd>' + esc(r.nick) + '</dd><dt>วันที่</dt><dd>' + dates + '</dd>' +
      '<dt>จำนวนคน</dt><dd>' + (r.members || []).length + ' คน</dd><dt>รายชื่อ</dt><dd>' + esc((r.members || []).join(', ')) + '</dd>' +
      '<dt>เหตุผล</dt><dd>' + esc(r.reason || '-') + '</dd></dl>' +
      '<div class="out"></div><div class="row2"><button class="btn small" data-ap="' + esc(r.no) + '">อนุมัติ</button><button class="btn small no" data-rj="' + esc(r.no) + '">ไม่อนุมัติ</button></div></div>';
    return '<div class="card ap" id="ap-' + esc(r.no) + '"><div class="ap-h"><b>' + esc(r.nick) + ' · ' + esc(r.unit) + '</b><span class="muted">' + esc(r.no) + '</span></div><dl class="kv">' +
      '<dt>ประเภท</dt><dd>' + esc(r.typeLabel) + (r.part && r.part !== 'เต็มวัน' ? ' ' + esc(r.part) : '') + '</dd>' +
      '<dt>วันที่</dt><dd>' + dates + '</dd>' +
      (r.partner ? '<dt>สลับกับ</dt><dd>' + esc(r.partner) + '</dd>' : '') +
      (r.swapCount ? '<dt>ขอสลับ/ย้ายรอบนี้</dt><dd' + (/เกิน/.test(r.swapCount) ? ' style="color:var(--bad);font-weight:700"' : '') + '>' + esc(r.swapCount) + '</dd>' : '') +
      '<dt>เหตุผล</dt><dd>' + esc(r.reason || '-') + '</dd>' +
      (r.quota ? '<dt>โควต้า</dt><dd>ใช้ ' + r.quota.used + ' / ' + r.quota.total + ' วัน (' + r.quota.scope + ')</dd>' : '') +
      (r.unpaid ? '<dt>ไม่รับค่าจ้าง</dt><dd style="color:var(--bad);font-weight:700">' + r.unpaid + ' วัน (หมดโควต้า)</dd>' : '') +
      (r.cert ? '<dt>ใบรับรองแพทย์</dt><dd>' + esc(r.cert) + '</dd>' : '') +
      (r.note ? '<dt>หมายเหตุ</dt><dd style="color:var(--warn)">' + esc(r.note) + '</dd>' : '') + '</dl>' +
      '<div class="out"></div><div class="row2"><button class="btn small" data-ap="' + esc(r.no) + '">อนุมัติ</button><button class="btn small no" data-rj="' + esc(r.no) + '">ไม่อนุมัติ</button></div></div>';
  }
  function decide(no, ok, force, comment) {
    var card = $('ap-' + no), out = card.querySelector('.out');
    Array.prototype.forEach.call(card.querySelectorAll('button'), function (b) { b.disabled = true; });
    api('decide', { no: no, ok: ok, force: !!force, comment: comment || '' }).then(function (r) {
      if (r.blocked) {
        out.innerHTML = '<div class="notice bad">ติดเงื่อนไข:<br>• ' + r.blocked.map(esc).join('<br>• ') + '</div><button class="btn small ghost" data-force="' + esc(no) + '">อนุมัติข้ามเงื่อนไข</button>';
        Array.prototype.forEach.call(card.querySelectorAll('button'), function (b) { b.disabled = false; });
        return;
      }
      card.remove(); state.pending = state.pending.filter(function (x) { return x.no !== no; }); setBadge(state.pending.length);
      toast((ok ? '✅ อนุมัติ ' : '❌ ไม่อนุมัติ ') + no + ' แล้ว · แจ้งน้องทาง LINE แล้ว');
      if (!state.pending.length) renderApprove();
    }).catch(function (e) { Array.prototype.forEach.call(card.querySelectorAll('button'), function (b) { b.disabled = false; }); out.innerHTML = '<div class="notice bad">' + esc(e.message) + '</div>'; });
  }
  function askReject(no) {
    openSheet('<h2>ไม่อนุมัติ ' + esc(no) + '</h2><div class="field" style="margin-top:10px"><label for="rjc">เหตุผล (ไม่บังคับ · ส่งให้น้องทาง LINE)</label><textarea id="rjc" placeholder="เช่น วันนั้นคนไม่พอ"></textarea></div>' +
      '<div class="row2" style="margin-top:12px"><button class="btn ghost" data-close="1">ย้อนกลับ</button><button class="btn no" data-rjok="' + esc(no) + '">ยืนยันไม่อนุมัติ</button></div>');
  }

  /* ---------- หน้า หัวหน้า: ตาราง Unit · จัดวันหยุด · รายงาน ---------- */
  function renderBoss() {
    var el = $('page-boss');
    el.innerHTML = '<div class="seg">' + [['grid', 'ตาราง'], ['draft', 'จัดวันหยุด'], ['ot', 'ขอ OT'], ['report', 'รายงาน']].map(function (x) {
      return '<button data-bs="' + x[0] + '" class="' + (state.boss === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
    }).join('') + '</div><div id="bossBody" class="page"></div>';
    ({ grid: renderGrid, draft: renderDraft, ot: renderOT, report: renderReport })[state.boss]();
  }
  function unitChips(attr) {
    if (!state.gridUnit) { try { state.gridUnit = localStorage.getItem('gridUnit'); } catch (e) { } }
    if (ME.editUnits.indexOf(state.gridUnit) < 0) state.gridUnit = ME.editUnits[0];
    return '<div class="chips">' + ME.editUnits.map(function (u) { return '<button class="chip' + (u === state.gridUnit ? ' on' : '') + '" data-' + attr + '="' + esc(u) + '">' + esc(u) + '</button>'; }).join('') + '</div>';
  }
  function renderGrid() {
    var c = state.gridCycle === 'cur' ? ME.cycle : ME.next;
    $('bossBody').innerHTML = unitChips('unit') +
      '<div class="seg"><button data-gc="cur" class="' + (state.gridCycle === 'cur' ? 'on' : '') + '">รอบ ' + esc(ME.cycle.name) + '</button><button data-gc="next" class="' + (state.gridCycle === 'next' ? 'on' : '') + '">รอบ ' + esc(ME.next.name) + '</button></div>' +
      '<div class="muted">แตะช่องเพื่อเปลี่ยนสถานะ บันทึกทันที · แถวล่างคือจำนวนคนทำงาน (สีแดง = ต่ำกว่าขั้นต่ำ)</div>' +
      '<div class="gridwrap" id="gw"><div class="loading"><div class="spin"></div>กำลังโหลด…</div></div>';
    api('grid', { unit: state.gridUnit, cycle: c.key }).then(function (g) { state.grid = g; drawGrid(g, 'live'); }).catch(fail);
  }
  function drawGrid(g, mode) {
    var draft = mode === 'draft';
    var head = '<thead><tr><th class="nm">ชื่อ</th>' + g.days.map(function (x) { return '<th class="' + (x.hol ? 'hol' : '') + (x.black ? ' black' : '') + '">' + (+x.d.slice(8)) + '<br>' + DOW[dow(x.d)] + '</th>'; }).join('') +
      (draft ? '<th>หยุด</th>' : '') + '</tr></thead>';
    var body = '<tbody>' + g.rows.map(function (r, ri) {
      var off = r.cells.filter(function (s) { return s === 'หยุด' || s === 'หยุดสลับ'; }).length;
      return '<tr><td class="nm" title="' + esc(r.name) + '">' + esc(r.nick) + (draft && r.notes.length ? ' ⚠️' : '') + '</td>' + r.cells.map(function (st, ci) {
        var s = st === 'ทำงาน' ? '' : st, dirty = draft && state.dirty[ri + ':' + ci];
        return '<td class="c' + (s ? ' st-' + s : '') + (dirty ? ' dirty' : '') + '" data-r="' + ri + '" data-c="' + ci + '" data-m="' + mode + '">' + esc(SHORT[s] || s) + '</td>';
      }).join('') + (draft ? '<td class="' + (off !== g.offTarget ? 'flag' : '') + '"><b>' + off + '</b></td>' : '') + '</tr>';
    }).join('') + '</tbody>';
    var foot = '<tfoot><tr><td class="nm">ทำงาน</td>' + g.days.map(function (x, ci) {
      var n = g.rows.filter(function (r) { var s = r.cells[ci]; return !s || s === 'ทำงาน' || s === 'OT' || /ครึ่ง/.test(s); }).length;
      return '<td class="' + (g.min && n > 0 && n < g.min && !x.hol ? 'short' : '') + '">' + n + '</td>';
    }).join('') + (draft ? '<td></td>' : '') + '</tr></tfoot>';
    var box = $(draft ? 'dw' : 'gw'); if (!box) return;  // ผู้ใช้เปลี่ยนหน้าไปก่อนโหลดเสร็จ
    box.innerHTML = '<table class="g">' + head + body + foot + '</table>';
  }
  function pickCell(ri, ci, mode) {
    var g = mode === 'draft' ? state.draft : state.grid, r = g.rows[ri], d = g.days[ci].d, opts = [''].concat(g.statuses.filter(function (s) { return s !== 'ทำงาน'; }));
    openSheet('<h2>' + esc(r.nick) + ' · ' + th(d) + '</h2><div class="muted" style="margin-bottom:10px">ตอนนี้: ' + esc(r.cells[ci] && r.cells[ci] !== 'ทำงาน' ? r.cells[ci] : 'ทำงาน') + (mode === 'draft' ? ' · แก้ในร่าง ยังไม่บันทึก' : '') + '</div><div class="pick">' +
      opts.map(function (s) { return '<button class="' + (s ? 'st-' + s : '') + '" data-set="' + esc(s) + '" data-r="' + ri + '" data-c="' + ci + '" data-m="' + mode + '">' + (s || 'ทำงาน') + '</button>'; }).join('') + '</div>' +
      '<button class="btn ghost" data-close="1" style="margin-top:12px">ปิด</button>');
  }
  function setCell(ri, ci, st, mode) {
    closeSheet();
    if (mode === 'draft') { state.draft.rows[ri].cells[ci] = st; state.dirty[ri + ':' + ci] = 1; drawGrid(state.draft, 'draft'); $('draftSave').disabled = false; return; }
    var g = state.grid, r = g.rows[ri], d = g.days[ci].d, old = r.cells[ci];
    r.cells[ci] = st; drawGrid(g, 'live');
    api('setCell', { id: r.id, date: d, st: st }).then(function () { toast('บันทึกแล้ว: ' + r.nick + ' ' + th(d) + ' → ' + (st || 'ทำงาน')); })
      .catch(function (e) { r.cells[ci] = old; drawGrid(g, 'live'); toast(e.message); });
  }

  function renderDraft() {
    $('bossBody').innerHTML = unitChips('dunit') +
      '<div class="card"><h2>จัดวันหยุดรอบ ' + esc(ME.next.name) + '</h2><div class="muted">ระบบจัดคิวต่อจากรอบนี้ (เลื่อน 1 วัน เริ่มสัปดาห์ที่ 2) ใช้วันนักขัตฤกษ์และกฎในชีต · ช่องที่ลงไว้แล้ว เช่น ลาที่อนุมัติ จะคงไว้</div>' +
      '<button class="btn" id="draftMake">สร้างร่าง ' + esc(state.gridUnit) + '</button></div><div id="draftOut"></div>';
  }
  function makeDraft() {
    state.dirty = {};
    $('draftOut').innerHTML = '<div class="loading"><div class="spin"></div>กำลังจัดวันหยุด…</div>';
    api('draft', { unit: state.gridUnit, cycle: ME.next.key }).then(function (g) {
      state.draft = g;
      var flagged = g.rows.filter(function (r) { return r.notes.length; });
      $('draftOut').innerHTML =
        '<div class="muted">แตะช่องเพื่อแก้ในร่าง · คอลัมน์ "หยุด" สีส้ม = ไม่ครบ ' + g.offTarget + ' วัน · แถวล่างสีแดง = คนไม่ถึงขั้นต่ำ ' + (g.min || '-') + '</div>' +
        '<div class="gridwrap" id="dw"></div>' +
        (flagged.length ? '<div class="card"><h2>⚠️ ต้องตรวจ ' + flagged.length + ' คน</h2><ul class="notes">' + flagged.map(function (r) { return '<li><b>' + esc(r.nick) + '</b> · ' + r.notes.map(esc).join(' · ') + '</li>'; }).join('') + '</ul></div>' : '<div class="notice ok">ไม่มีรายการต้องตรวจ ✅</div>') +
        '<button class="btn" id="draftSave">ยืนยันและบันทึกตาราง ' + esc(g.unit) + '</button><div id="draftMsg"></div>';
      drawGrid(g, 'draft');
    }).catch(function (e) { $('draftOut').innerHTML = '<div class="notice bad">' + esc(e.message) + '</div>'; });
  }
  function saveDraft(btn) {
    if (btn.dataset.confirm !== '1') { btn.dataset.confirm = '1'; btn.textContent = 'แตะอีกครั้งเพื่อยืนยันบันทึก'; return; }
    btn.disabled = true; btn.textContent = 'กำลังบันทึก…';
    api('saveDraft', { unit: state.draft.unit, cycle: state.draft.cycle.key, rows: state.draft.rows.map(function (r) { return { id: r.id, cells: r.cells }; }) }).then(function (r) {
      state.dirty = {}; btn.textContent = 'บันทึกแล้ว';
      $('draftMsg').innerHTML = '<div class="notice ok">✅ บันทึกตาราง ' + esc(state.draft.unit) + ' รอบ ' + esc(state.draft.cycle.name) + ' แล้ว (เปลี่ยน ' + r.changed + ' ช่อง) · น้องดูได้ในแอปและ LINE ทันที</div>';
    }).catch(function (e) { btn.disabled = false; btn.dataset.confirm = ''; btn.textContent = 'ยืนยันและบันทึกตาราง'; $('draftMsg').innerHTML = '<div class="notice bad">' + esc(e.message) + '</div>'; });
  }

  /* ---------- ขอ OT ทั้งทีม ---------- */
  function renderOT() {
    var t = ME.today;
    var chips = unitChips('otunit');
    if (ME.isBoss) chips = chips.replace('</div>', '<button class="chip' + (state.otAll ? ' on' : '') + '" data-otall="1">ทุก Unit</button></div>');
    if (state.otAll) chips = chips.replace(/ chip on"/g, ' chip"').replace('chip" data-otall', 'chip on" data-otall');
    var label = state.otAll ? 'ทุก Unit' : state.gridUnit;
    $('bossBody').innerHTML = chips +
      '<div class="card"><h2>💪 ขอ OT ทั้งทีม · ' + esc(label) + '</h2>' +
      '<div class="muted">' + (ME.isBoss ? 'หัวหน้าฝ่าย/แอดมินขอ = ลง OT ทันที' : 'ส่งให้หัวหน้าฝ่ายอนุมัติ อนุมัติแล้วระบบลง "OT" ในตารางให้เอง') + ' · ไม่รวมคนที่ลา หรือหยุดประจำในวันนั้น</div>' +
      '<div class="row2"><div class="field"><label for="ot-from">ตั้งแต่</label><input type="date" id="ot-from" class="sel" min="' + t + '" value="' + t + '"></div>' +
      '<div class="field"><label for="ot-to">ถึง</label><input type="date" id="ot-to" class="sel" min="' + t + '" value="' + t + '"></div></div>' +
      '<div class="field"><label for="ot-reason">เหตุผล</label><input id="ot-reason" class="sel" placeholder="เช่น งานเร่งยอดสิ้นปี"></div>' +
      '<button class="btn ghost" id="otLoad">ดูรายชื่อทีม</button></div><div id="otOut"></div>';
  }
  function loadOT() {
    var from = $('ot-from').value, to = $('ot-to').value || from;
    if (!from) return toast('เลือกวันที่ก่อน');
    if (to < from) return toast('วันสิ้นสุดต้องไม่ก่อนวันเริ่ม');
    $('otOut').innerHTML = '<div class="loading"><div class="spin"></div>กำลังโหลด…</div>';
    api('otCandidates', { unit: otUnit(), from: from, to: to }).then(function (d) {
      state.ot = d;
      $('otOut').innerHTML = '<div class="card"><div class="card-h"><h2>เลือกคนที่ทำ OT</h2><span class="muted" id="otCount"></span></div>' +
        '<div class="muted">' + rangeTh(from, to) + ' · ติ๊กออกคนที่ไม่มา</div>' +
        d.list.map(function (x) {
          var sts = x.sts.filter(function (s) { return s && s !== 'ทำงาน'; });
          var tag = x.leave ? '<span class="pill st-ลาป่วย">ลาอยู่</span>' : x.skip ? '<span class="pill st-หยุด">หยุดประจำ</span>' : '';
          return '<label class="who-row"' + (x.skip ? ' style="opacity:.55"' : '') + '><span><input type="checkbox" class="otc" value="' + esc(x.id) + '"' + (x.skip ? ' disabled' : ' checked') + '> ' + esc(x.nick) +
            (state.otAll ? ' <span class="muted">' + esc(x.unit) + '</span>' : '') +
            (sts.length && !x.skip ? ' <span class="muted">(' + esc(sts.join(', ')) + ' · วันนั้นไม่ลง)</span>' : '') + '</span>' + tag + '</label>';
        }).join('') +
        '<button class="btn" id="otSend" style="margin-top:12px">' + (ME.isBoss ? 'ลง OT' : 'ส่งขอ OT') + '</button><div id="otMsg"></div></div>';
      otCount();
    }).catch(function (e) { $('otOut').innerHTML = '<div class="notice bad">' + esc(e.message) + '</div>'; });
  }
  function otUnit() { return state.otAll ? 'ทุกUnit' : state.gridUnit; }
  function otIds() { return Array.prototype.filter.call(document.querySelectorAll('.otc'), function (c) { return c.checked; }).map(function (c) { return c.value; }); }
  function otCount() { var n = otIds().length, el = $('otCount'); if (el) el.textContent = n + ' คน'; }
  function sendOT(btn) {
    var ids = otIds(); if (!ids.length) return toast('ยังไม่ได้เลือกใคร');
    btn.disabled = true; btn.textContent = 'กำลังส่ง…';
    api('requestOT', { unit: otUnit(), from: $('ot-from').value, to: $('ot-to').value || $('ot-from').value, ids: ids, reason: $('ot-reason').value.trim() }).then(function (r) {
      btn.textContent = 'ส่งแล้ว';
      $('otMsg').innerHTML = '<div class="notice ok">' + (r.auto ? '✅ ลง OT ' + r.count + ' คนแล้ว (' + esc(r.no) + ') ดูได้ในแท็บตาราง' : '📨 ส่งคำขอ ' + esc(r.no) + ' (' + r.count + ' คน) ให้หัวหน้าฝ่ายแล้ว') + '</div>';
    }).catch(function (e) { btn.disabled = false; btn.textContent = ME.isBoss ? 'ลง OT' : 'ส่งขอ OT'; $('otMsg').innerHTML = '<div class="notice bad">' + esc(e.message) + '</div>'; });
  }

  function prevCycleKey(k) { var y = +k.slice(0, 4), m = +k.slice(5); m--; if (!m) { m = 12; y--; } return y + '-' + ('0' + m).slice(-2); }
  function cycleLabel(k) { var y = +k.slice(0, 4), m = +k.slice(5); return 'รอบ ' + ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'][m - 1] + ' ' + (y + 543); }
  function renderReport() {
    var R = state.rep, cur = ME.cycle.key, opts = [cur, prevCycleKey(cur), prevCycleKey(prevCycleKey(cur))].map(function (k) { return [k, cycleLabel(k)]; });
    var y = +ME.today.slice(0, 4); opts.push([String(y), 'ทั้งปี ' + (y + 543)]); opts.push([String(y - 1), 'ทั้งปี ' + (y + 542)]);
    if (!R.period) R.period = cur;
    var units = ME.isBoss ? null : ME.editUnits;
    $('bossBody').innerHTML = '<div class="card"><div class="field"><label for="rp-period">ช่วงเวลา</label><select class="sel" id="rp-period">' +
      opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === R.period ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="rp-unit">Unit</label><select class="sel" id="rp-unit"><option value="">ทุก Unit ที่ดูแล</option>' +
      ME.editUnits.map(function (u) { return '<option' + (u === R.unit ? ' selected' : '') + '>' + esc(u) + '</option>'; }).join('') + '</select></div>' +
      '<button class="btn" id="rpLoad">ดูรายงาน</button></div><div id="rpOut"></div>';
  }
  function loadReport() {
    state.rep.period = $('rp-period').value; state.rep.unit = $('rp-unit').value;
    $('rpOut').innerHTML = '<div class="loading"><div class="spin"></div>กำลังสร้างรายงาน…</div>';
    api('report', { period: state.rep.period, unit: state.rep.unit }).then(function (d) {
      state.repData = d;
      var head = d.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('');
      var body = d.rows.map(function (r) { return '<tr>' + r.map(function (v, i) { return '<td class="' + (i === 10 && v ? 'un' : '') + '">' + esc(v === '' ? '' : v) + '</td>'; }).join('') + '</tr>'; }).join('');
      $('rpOut').innerHTML = '<div class="card-h"><h2>' + esc(d.title) + (state.rep.unit ? ' · ' + esc(state.rep.unit) : '') + '</h2><span class="muted">' + d.rows.length + ' คน</span></div>' +
        '<button class="btn" id="rpDl">⬇ ดาวน์โหลด Excel (.xlsx)</button><div class="hint">ถ้ากดในแอป LINE แล้วไม่ดาวน์โหลด ให้กด ⋮ มุมขวาบน → เปิดในเบราว์เซอร์ แล้วกดอีกครั้ง</div>' +
        '<div class="gridwrap" style="max-height:60vh;overflow:auto"><table class="rep"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>';
    }).catch(function (e) { $('rpOut').innerHTML = '<div class="notice bad">' + esc(e.message) + '</div>'; });
  }
  function loadXLSX() {
    if (window.XLSX) return Promise.resolve();
    return new Promise(function (ok, bad) { var sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; sc.onload = ok; sc.onerror = function () { bad(new Error('โหลดตัวสร้าง Excel ไม่สำเร็จ')); }; document.head.appendChild(sc); });
  }
  function downloadXLSX() {
    var d = state.repData; if (!d) return;
    loadXLSX().then(function () {
      var aoa = [[d.title + (state.rep.unit ? ' ' + state.rep.unit : '') + ' (' + d.from + ' ถึง ' + d.to + ')'], d.head].concat(d.rows);
      var ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = d.head.map(function (h, i) { return { wch: i === 2 ? 26 : Math.max(8, h.length + 2) }; });
      var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'สรุปการลา');
      XLSX.writeFile(wb, 'รายงานลา_' + (state.rep.unit || 'ทุกUnit') + '_' + state.rep.period + '.xlsx');
      toast('สร้างไฟล์ Excel แล้ว');
    }).catch(function (e) { toast(e.message); });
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
    if (t.dataset.otall) { state.otAll = true; return renderOT(); }
    if (t.dataset.otunit) { state.otAll = false; state.gridUnit = t.dataset.otunit; try { localStorage.setItem('gridUnit', t.dataset.otunit); } catch (e) { } return renderOT(); }
    if (t.id === 'otLoad') return loadOT();
    if (t.id === 'otSend') return sendOT(t);
    if (t.dataset.dunit) { state.gridUnit = t.dataset.dunit; try { localStorage.setItem('gridUnit', t.dataset.dunit); } catch (e) { } return renderDraft(); }
    if (t.dataset.gc) { state.gridCycle = t.dataset.gc; return renderGrid(); }
    if (t.dataset.bs) { state.boss = t.dataset.bs; return renderBoss(); }
    if (t.dataset.ap) return decide(t.dataset.ap, true, false);
    if (t.dataset.force) return decide(t.dataset.force, true, true);
    if (t.dataset.rj) return askReject(t.dataset.rj);
    if (t.dataset.rjok) { var cm = $('rjc').value.trim(); closeSheet(); return decide(t.dataset.rjok, false, false, cm); }
    if (t.dataset.close) return closeSheet();
    if (t.id === 'draftMake') return makeDraft();
    if (t.id === 'draftSave') return saveDraft(t);
    if (t.id === 'rpLoad') return loadReport();
    if (t.id === 'rpDl') return downloadXLSX();
    if (t.dataset.set !== undefined) return setCell(+t.dataset.r, +t.dataset.c, t.dataset.set, t.dataset.m);
    if (t.matches('td.c')) return pickCell(+t.dataset.r, +t.dataset.c, t.dataset.m);
  });
  document.addEventListener('change', function (ev) {
    if (ev.target.id === 'f-from') { state.leave.from = ev.target.value; if (state.leave.part === 'full' && $('f-to')) { $('f-to').min = ev.target.value; if ($('f-to').value < ev.target.value) $('f-to').value = ev.target.value; } }
    if (ev.target.id === 'f-to') state.leave.to = ev.target.value;
  });
  document.addEventListener('input', function (ev) { if (ev.target.id === 'f-reason') state.leave.reason = ev.target.value; });
  $('sheetBg').addEventListener('click', closeSheet);
  document.addEventListener('change', function (ev) { if (ev.target.classList && ev.target.classList.contains('otc')) otCount(); });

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
      $('tabApprove').hidden = !m.isHead; $('tabBoss').hidden = !m.isHead; setBadge(m.pendingCount || 0);
      var tab = 'home'; try { tab = localStorage.getItem('tab') || 'home'; } catch (e) { }
      if (['home', 'cal', 'leave', 'approve', 'boss'].indexOf(tab) < 0 || ((tab === 'approve' || tab === 'boss') && !m.isHead)) tab = 'home';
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
        unpaidCycle: 0, certsPending: [], notice: { ANNUAL: 7, PERSONAL: 3 }, editUnits: ['U7', 'U21', 'U10'], isHead: true, isBoss: false, pendingCount: 3 },
      myRequests: [{ no: 'R0012', type: 'ลาพักร้อน', part: 'เต็มวัน', from: '2027-01-20', to: '2027-01-21', status: 'รออนุมัติ', canCancel: true },
        { no: 'R0009', type: 'ลากิจ', part: 'ครึ่งเช้า', from: '2027-01-13', to: '2027-01-13', status: 'อนุมัติ' },
        { no: 'R0004', type: 'ลาป่วย', part: 'เต็มวัน', from: '2026-12-28', to: '2026-12-28', status: 'ไม่อนุมัติ' }]
    };
    var out;
    if (name === 'me' || name === 'myRequests') out = data[name];
    else if (name === 'mySchedule') out = range(a.from, a.to).map(function (d) { return { d: d, st: offs[d] || '', hol: d === '2026-12-31' ? 'วันสิ้นปี' : d === '2027-01-01' ? 'วันขึ้นปีใหม่' : '' }; });
    else if (name === 'whoOff') out = { date: a.date, holiday: '', list: [{ nick: 'น้อยหน่า', unit: 'U7', st: offs[a.date] || 'หยุด', me: true }, { nick: 'บิว', unit: 'U7', st: 'หยุด' }, { nick: 'ทราย', unit: 'U7', st: 'ลาป่วย' }], heads: [{ nick: 'เมย์', label: 'หัวหน้า U7/U25/U10', st: 'หยุด' }] };
    else if (name === 'grid') {
      var c = a.cycle === nxt.key ? nxt : cur, days = range(c.start, c.end);
      out = { unit: a.unit, cycle: c, min: 6, statuses: ['ทำงาน', 'หยุด', 'นักขัต', 'หยุดสลับ', 'พักร้อน', 'ลาป่วย', 'ป่วยครึ่งเช้า', 'ป่วยครึ่งบ่าย', 'ลากิจ', 'กิจครึ่งเช้า', 'กิจครึ่งบ่าย', 'ขาดงาน'],
        days: days.map(function (d) { return { d: d, hol: d === '2026-12-31' || d === '2027-01-01' ? 'x' : '' }; }),
        rows: team.map(function (n, i) { return { id: 'D' + i, nick: n, name: n, cells: days.map(function (d) { return d === '2026-12-30' ? 'หยุด' : d === '2026-12-31' || d === '2027-01-01' ? 'นักขัต' : dow(d) === (i % 7) && d > '2027-01-02' ? 'หยุด' : (i === 4 && d === '2027-01-07' ? 'ลาป่วย' : ''); }) }; }) };
    }
    else if (name === 'headcount') out = { text: '📋 ยอดประจำการ พฤ. 7 ม.ค. 2570\n\nU7 ประชากร 19 คน\nหยุดประจำ 3 คน\nลาป่วย 1 คน\nเหลือประจำการ 15 คน\n\nU10 ประชากร 16 คน\nหยุดประจำ 2 คน\nเหลือประจำการ 14 คน\n\nU21 ประชากร 7 คน\nหยุดประจำ 1 คน\nลากิจ 1 คน\nเหลือประจำการ 5 คน' };
    else if (name === 'pending') out = [
      { no: 'R0021', nick: 'ทราย', unit: 'U7', type: 'PERSONAL', typeLabel: 'ลากิจ', part: 'เต็มวัน', from: '2027-01-14', to: '2027-01-14', days: 1, reason: 'พาแม่ไปโรงพยาบาล', quota: { used: 1, total: 3, scope: 'ปีนี้' }, unpaid: 0, note: '' },
      { no: 'R0022', nick: 'จู', unit: 'U7', type: 'ANNUAL', typeLabel: 'ลาพักร้อน', part: 'เต็มวัน', from: '2027-01-20', to: '2027-01-22', days: 3, reason: 'กลับบ้านต่างจังหวัด', quota: { used: 5, total: 6, scope: 'ปีนี้' }, unpaid: 2, note: '⚠️ คนไม่พอ: 21/1 เหลือ 13 คน (ขั้นต่ำ 14)' },
      { no: 'R0023', nick: 'บิว', unit: 'U7', type: 'SWAP', typeLabel: 'สลับวันหยุด', from: '2027-01-15', to: '2027-01-17', days: 0, partner: 'โมเม', reason: 'ไปงานบวช', swapCount: 'ครั้งที่ 2 จาก 2' },
      { no: 'R0024', nick: 'เมย์', unit: 'U7', type: 'OT', typeLabel: 'OT ทั้งทีม', from: '2027-01-24', to: '2027-01-24', days: 1, reason: 'งานเร่งยอดสิ้นเดือน', members: team.slice(0, 7) }];
    else if (name === 'decide') out = a.no === 'R0022' && !a.force && a.ok ? { blocked: ['21/1 คนใน U7 ต่ำกว่าขั้นต่ำ'] } : { no: a.no, status: a.ok ? 'อนุมัติ' : 'ไม่อนุมัติ' };
    else if (name === 'draft') {
      var dd = range(nxt.start, nxt.end);
      out = { unit: a.unit, cycle: nxt, min: 6, offTarget: 4, statuses: ['ทำงาน', 'หยุด', 'นักขัต', 'หยุดสลับ', 'พักร้อน', 'ลาป่วย', 'ลากิจ', 'ขาดงาน'],
        days: dd.map(function (d) { return { d: d, hol: '', black: false }; }),
        rows: team.map(function (n, i) { var q = i % 7, nq = (q + 1) % 7; return { id: 'D' + i, nick: n, name: n, q: '', nq: '', notes: i === 2 ? ['ทำงานติดกัน 7 วัน'] : [],
          cells: dd.map(function (d) { return dow(d) === (d < '2027-02-07' ? q : nq) ? 'หยุด' : ''; }) }; }) };
    }
    else if (name === 'saveDraft') out = { changed: 34 };
    else if (name === 'otCandidates') out = { unit: a.unit, days: range(a.from, a.to), list: team.map(function (n, i) { return { id: 'D' + i, nick: n, name: n, unit: 'U7', sts: range(a.from, a.to).map(function () { return i === 4 ? 'ลาป่วย' : i === 2 ? 'หยุด' : ''; }), leave: i === 4, skip: i === 4 || i === 2 }; }) };
    else if (name === 'requestOT') out = { no: 'R0031', count: a.ids.length, auto: false };
    else if (name === 'report') out = { title: a.period.length === 4 ? 'ปี ' + (+a.period + 543) : cycleLabel(a.period), from: cur.start, to: cur.end,
      head: ['Unit', 'รหัส', 'ชื่อ-นามสกุล', 'ชื่อเล่น', 'หยุดประจำ', 'หยุดสลับ', 'นักขัตฤกษ์', 'พักร้อน', 'ลาป่วย', 'ลากิจ', 'ขาดงานไม่รับค่าจ้าง', 'พักร้อนคงเหลือ (ปี)', 'ลากิจคงเหลือ (ปี)', 'ใบรับรองแพทย์ค้าง'],
      rows: team.map(function (n, i) { return ['U7', '6700' + i, 'ตัวอย่าง ' + n, n, 4, i % 3 ? 0 : 1, 2, i === 1 ? 2 : 0, i === 4 ? 1.5 : 0, i === 2 ? 1 : 0, i === 5 ? 1 : 0, 6 - (i % 3), 3 - (i % 2), '']; }) };
    else if (name === 'requestLeave') out = { no: 'R0013', needCert: a.type === 'SICK' && a.part === 'full', warn: [], unpaid: a.type === 'PERSONAL' ? 1 : 0 };
    else out = {};
    return new Promise(function (res) { setTimeout(function () { res(JSON.parse(JSON.stringify(out))); }, 150); });
  }
})();
