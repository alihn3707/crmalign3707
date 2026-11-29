/* crm-extras.js — مدیریت اعضا + مشخصات آپارتمان + تطبیق خودکار (یک فایل واحد) */

/* مدیریت اعضا (فقط مدیر): ساخت و حذف عضو روی سرور، بدون ذخیره‌ی رمز داخل برنامه */
(function () {
  var MEM = null, LOAD = false, MERR = false;

  function rpc(name, body) {
    return sbReq('/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.text(); })
      .then(function (t) { try { return JSON.parse(t); } catch (e) { return null; } });
  }

  function load() {
    if (LOAD) return;
    LOAD = true;
    rpc('admin_list_members').then(function (a) {
      MEM = Array.isArray(a) ? a : [];
      MERR = !Array.isArray(a);
      LOAD = false;
      if (S.tab === 's') render();
    }).catch(function () {
      MEM = []; MERR = true; LOAD = false;
      if (S.tab === 's') render();
    });
  }

  function card() {
    var link = location.href.replace(/[?#].*$/, '').replace(/[^\/]*$/, '') + 'member.html';
    var rows = (MEM || []).map(function (u) {
      return '<div class="row" style="margin-top:8px"><span dir="ltr">' + esc(u) +
        '</span><button class="btn g" onclick="delMem(\'' + esc(u) + '\')">حذف</button></div>';
    }).join('');
    var old = (S.members || []).map(function (m, i) {
      return '<div class="row" style="margin-top:8px"><span>' + esc(m.u) +
        ' <span class="st r">قدیمی</span></span><button class="btn g" onclick="S.members.splice(' + i + ',1);render()">حذف</button></div>';
    }).join('');
    return '<div class="card"><b>اعضا</b>' +
      (MEM === null ? '<div class="mu" style="margin-top:8px">در حال بارگذاری…</div>'
        : MERR ? '<div class="mu" style="margin-top:8px;color:var(--bad)">ارتباط با سرور برقرار نشد یا setup.sql هنوز اجرا نشده.</div>'
        : (rows || '<div class="mu" style="margin-top:8px">عضوی اضافه نشده.</div>')) +
      old +
      '<div style="margin-top:10px"><button class="btn" onclick="addMem()">افزودن عضو</button></div>' +
      '<div class="note">عضو فقط فایل‌های فعال را می‌بیند: محله، آدرس، مشخصات ساختمان، قیمت و عکس. نام و شماره‌ی مالک، معرف و توضیحات برایش نمایش داده نمی‌شود.</div>' +
      '<div class="note" dir="ltr" style="text-align:left;word-break:break-all">' + esc(link) + '</div></div>';
  }

  var origSet = window.setV;
  window.setV = function () {
    var h = origSet();
    var a = h.indexOf('<div class="card"><b>اعضا</b>');
    var b = h.indexOf('<div class="card"><b>رمز مدیر</b>');
    if (a < 0 || b < 0) return h;
    if (MEM === null) load();
    return h.slice(0, a) + card() + h.slice(b);
  };

  window.addMem = function () {
    form('عضو جدید', [
      { k: 'u', l: 'نام کاربری (حروف انگلیسی کوچک یا عدد)' },
      { k: 'p', l: 'رمز (حداقل ۴ حرف؛ به عضو بدهید)' }
    ], function (v) {
      var u = normD(v.u || '').trim().toLowerCase(), p = normD(v.p || '');
      if (!/^[a-z0-9._-]+$/.test(u) || p.length < 4) {
        alert('نام کاربری باید انگلیسی باشد و رمز حداقل ۴ حرف.');
        return;
      }
      rpc('admin_add_member', { p_u: u, p_p: p }).then(function () {
        MEM = null; render();
        alert('عضو ذخیره شد.');
      }).catch(function () { alert('ساخت عضو انجام نشد؛ setup.sql را اجرا کرده‌ای؟'); });
    });
  };

  /* برنامه‌ی اصلی فقط با رمز مدیر باز می‌شود؛ اعضا فقط از member.html وارد می‌شوند */
  window.doLogin = function () {
    var p = nd(document.querySelector('#lp').value);
    if (p && p === nd(S.pw)) { S.user = 'مدیر'; S.admin = true; render(); }
    else {
      var e = document.querySelector('#le');
      e.textContent = 'رمز درست نیست.';
      e.style.color = 'var(--bad)';
    }
  };

  window.delMem = function (u) {
    form('عضو ' + u + ' حذف شود؟ همه‌ی فایل‌ها، مشتری‌ها و کارهای این عضو هم برای همیشه پاک می‌شود. اگر می‌خواهی اطلاعاتش بماند، به‌جای حذف، در «مرکز مدیریت اعضا» غیرفعالش کن.', [], function () {
      rpc('admin_del_member', { p_u: u }).then(function () { MEM = null; render(); })
        .catch(function () { alert('حذف انجام نشد.'); });
    }, 'بله، حذف شود');
  };
})();

/* مشخصات آپارتمان برای فایل‌های A (آپارتمان فروشی)، B (پیش‌فروش) و I (آپارتمان اجاره) */
(function () {
  var YN = ['دارد', 'ندارد'];
  var F = [
    ['bed', 'تعداد خواب', ['۱', '۲', '۳', '۴', '+۵']],
    ['dir', 'جهت واحد', ['شمالی', 'جنوبی', 'شرقی', 'غربی', 'دونبش']],
    ['floor', 'طبقه (همکف را بنویسید)', null],
    ['floors', 'تعداد کل طبقات ساختمان', null],
    ['park', 'پارکینگ', YN],
    ['stor', 'انباری', YN],
    ['elev', 'آسانسور', YN],
    ['deed', 'نوع سند', ['تک‌برگ', 'قولنامه‌ای', 'سایر']],
    ['occ', 'وضعیت واحد', ['تخلیه', 'مستأجر دارد', 'ساکن مالک']]
  ];
  var isApt = function (c) { return c === 'A' || c === 'B' || c === 'I'; };

  var origAdd = window.addFile;
  window.addFile = function (code) {
    origAdd.apply(this, arguments);
    var ms = document.querySelectorAll('.mo');
    var m = ms[ms.length - 1];
    if (!m) return;
    var o = code ? S.files.find(function (x) { return x.code === code; }) : null;
    var anchor = m.querySelector('[data-k="age"]');
    if (!anchor) return;
    var group = [anchor.parentNode];
    var after = anchor.parentNode;
    F.forEach(function (f) {
      var lab = document.createElement('label');
      var el = f[2]
        ? '<select data-k="' + f[0] + '"><option value="">—</option>' +
          f[2].map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select>'
        : '<input data-k="' + f[0] + '">';
      lab.innerHTML = f[1] + el;
      after.parentNode.insertBefore(lab, after.nextSibling);
      after = lab;
      group.push(lab);
      if (o && o[f[0]]) lab.querySelector('[data-k]').value = o[f[0]];
    });
    var cs = m.querySelector('[data-k="cat"]');
    var tg = function () {
      var c = cs ? cs.value : (o && o.cat);
      group.forEach(function (l) { l.style.display = isApt(c) ? '' : 'none'; });
    };
    if (cs) cs.addEventListener('change', tg);
    tg();
  };

  var origHcmp = window.hcmp;
  window.hcmp = function (f) {
    var base = origHcmp ? origHcmp(f) : '';
    if (!isApt(f.cat)) return base;
    var p = [];
    if (f.bed) p.push(f.bed + ' خواب');
    if (f.dir) p.push('جهت: ' + f.dir);
    if (f.floor) p.push('طبقه ' + f.floor + (f.floors ? ' از ' + f.floors : ''));
    [['park', 'پارکینگ'], ['stor', 'انباری'], ['elev', 'آسانسور']].forEach(function (x) {
      if (f[x[0]] === 'دارد') p.push(x[1]);
    });
    if (f.deed) p.push('سند: ' + f.deed);
    if (f.occ) p.push(f.occ);
    return base + (p.length ? '<div class="mu">' + p.map(esc).join(' · ') + '</div>' : '');
  };
})();

/* مشخصات خواسته‌ی مشتری + پیدا کردن خودکار فایل مناسب (و برعکس) */
(function () {
  var isApt = function (c) { return c === 'A' || c === 'B' || c === 'I'; };
  var bedN = function (s) { return +normD(String(s || '')).replace(/[^0-9]/g, '') || 0; };
  var NEED = ['لازم دارم'];
  var DIRS = ['شمالی', 'جنوبی', 'شرقی', 'غربی', 'دونبش'];
  var BEDS = ['۱', '۲', '۳', '۴', '+۵'];

  /* ---------- منطق تطبیق ---------- */
  function areaHit(c, f) {
    if (c.hood && f.hood) return c.hood === f.hood;
    if (c.hood && !f.hood) {
      var h = (S.hoods || []).find(function (x) { return x.code === c.hood; });
      return !!(h && f.area && String(f.area).indexOf(h.name) >= 0);
    }
    return null;
  }
  function areaTxt(c, f) {
    var toks = String(c.area || '').split(/[،,\/\s]+/).filter(function (t) { return t.length > 1; });
    if (!toks.length || !f.area) return null;
    return toks.some(function (t) { return String(f.area).indexOf(t) >= 0; });
  }
  function match(c, f) {
    if (c.off || f.st !== 'active' || c.cat !== f.cat) return null;
    var bmax = +c.bmax || 0, smin = +c.smin || 0;
    if (bmax && f.price && +f.price > bmax) return null;
    if (smin && f.size && +f.size < smin) return null;
    var cb = bedN(c.bed), fb = bedN(f.bed);
    if (cb && fb && fb < cb) return null;
    var tot = 0, ok = 0, miss = [];
    var ah = areaHit(c, f);
    if (ah === null && !c.hood) ah = areaTxt(c, f);
    if (c.hood || (c.area && String(c.area).trim())) { tot++; if (ah) ok++; else miss.push('محله/منطقه'); }
    if (cb && !fb) { tot++; miss.push('خواب ثبت نشده'); } else if (cb) { tot++; ok++; }
    if (c.dir) { tot++; if (f.dir === c.dir) ok++; else miss.push('جهت'); }
    [['park', 'پارکینگ'], ['stor', 'انباری'], ['elev', 'آسانسور']].forEach(function (x) {
      if (c[x[0]] === NEED[0]) { tot++; if (f[x[0]] === 'دارد') ok++; else miss.push(x[1]); }
    });
    return { sc: tot ? ok / tot : 1, miss: miss };
  }
  function line(main, r) {
    var pct = fa(Math.round(r.sc * 100)) + '٪';
    return '<div class="row" style="padding:5px 0;border-top:1px solid var(--bd);font-size:13px"><span>' + main +
      (r.miss.length ? '<div class="mu" style="font-size:11px">فرق دارد: ' + r.miss.join('، ') + '</div>' : '') +
      '</span><b style="color:var(--ac)">' + pct + '</b></div>';
  }
  function box(title, rows) {
    if (!rows.length) return '';
    rows.sort(function (a, b) { return b.r.sc - a.r.sc; });
    return '<details style="margin-top:8px"><summary class="mu" style="cursor:pointer">🎯 ' + title + ' (' + fa(rows.length) + ')</summary><div style="margin-top:4px">' +
      rows.slice(0, 10).map(function (x) { return line(x.h, x.r); }).join('') + '</div></details>';
  }
  function forCust(code) {
    var c = S.cust.find(function (x) { return x.code === code; });
    if (!c) return '';
    var rows = [];
    S.files.forEach(function (f) {
      var r = match(c, f);
      if (r) rows.push({ r: r, h: tag(f.code) + ' ' + esc(f.area) + ' · ' + fa(f.size) + ' متر · ' + fa(f.price) + ' تومان' });
    });
    return box('فایل‌های مناسب این مشتری', rows);
  }
  function forFile(code) {
    var f = S.files.find(function (x) { return x.code === code; });
    if (!f || f.st !== 'active') return '';
    var rows = [];
    S.cust.forEach(function (c) {
      var r = match(c, f);
      if (r) rows.push({ r: r, h: tag(c.code) + ' ' + esc(c.name) + (+c.bmax ? ' · تا ' + fa(c.bmax) + ' تومان' : '') });
    });
    return box('مشتری‌های مناسب این فایل', rows);
  }

  var origNote = window.noteBlk;
  window.noteBlk = function (k, code, note) {
    var b = origNote(k, code, note);
    if (k === 'm') return b + forCust(code);
    if (k === 'f') return b + forFile(code);
    return b;
  };

  /* ---------- فیلدهای فرم مشتری ---------- */
  function mk(f) {
    var lab = document.createElement('label'), el;
    if (f.t === 'num') el = '<input data-k="' + f.k + '" inputmode="decimal" data-num="1">';
    else {
      var o = f.t === 'hood'
        ? (S.hoods || []).slice().sort(function (a, b) { return (+String(a.code).slice(2) || 0) - (+String(b.code).slice(2) || 0); })
            .map(function (h) { return '<option value="' + h.code + '">' + h.code + ' · ' + esc(h.name) + '</option>'; }).join('')
        : f.o.map(function (x) { return '<option>' + x + '</option>'; }).join('');
      el = '<select data-k="' + f.k + '"><option value="">—</option>' + o + '</select>';
    }
    lab.innerHTML = f.l + el;
    return lab;
  }
  var GEN = [
    { k: 'bmax', l: 'حداکثر بودجه (تومان) — برای پیدا کردن خودکار فایل', t: 'num' },
    { k: 'smin', l: 'حداقل متراژ', t: 'num' },
    { k: 'hood', l: 'محله‌ی دلخواه', t: 'hood' }
  ];
  var APT = [
    { k: 'bed', l: 'حداقل تعداد خواب', o: BEDS },
    { k: 'dir', l: 'جهت دلخواه', o: DIRS },
    { k: 'park', l: 'پارکینگ', o: NEED },
    { k: 'stor', l: 'انباری', o: NEED },
    { k: 'elev', l: 'آسانسور', o: NEED }
  ];
  function inject(code) {
    var ms = document.querySelectorAll('.mo'), m = ms[ms.length - 1];
    if (!m) return;
    var c = code ? S.cust.find(function (x) { return x.code === code; }) : null;
    var anchor = m.querySelector('[data-k="area"]');
    if (!anchor) return;
    var after = anchor.parentNode, apt = [];
    function put(f, isA) {
      var lab = mk(f);
      after.parentNode.insertBefore(lab, after.nextSibling);
      after = lab;
      if (isA) apt.push(lab);
      var e = lab.querySelector('[data-k]');
      if (c && c[f.k]) e.value = f.t === 'num' ? fmtNum(c[f.k]) : c[f.k];
    }
    GEN.forEach(function (f) { put(f, false); });
    APT.forEach(function (f) { put(f, true); });
    var cs = m.querySelector('[data-k="cat"]');
    var tg = function () {
      var cat = cs ? cs.value : (c && c.cat);
      apt.forEach(function (l) { l.style.display = isApt(cat) ? '' : 'none'; });
    };
    if (cs) cs.addEventListener('change', tg);
    tg();
  }
  var oa = window.addCust, oe = window.editCust;
  window.addCust = function () { oa.apply(this, arguments); inject(null); };
  window.editCust = function (code) { oe.apply(this, arguments); inject(code); };
})();

/* ===== ارتباطات: ۱۶ گروه، هر کدام با فیلدهای مخصوص خودش ===== */
(function () {
  var CSL = ['فقط شماره دارم', 'تماس گرفته شده', 'همکاری داریم'];
  var YN = ['دارد', 'ندارد'];
  var SCORE = [];
  for (var i = 1; i <= 10; i++) SCORE.push([String(i), fa(i)]);

  var T = function (k, l) { return { k: k, l: l }; };
  var N = function (k, l) { return { k: k, l: l, t: 'num' }; };
  var D = function (k, l) { return { k: k, l: l, t: 'date' }; };
  var L = function (k, l, o, x) { return { k: k, l: l, t: 'sel', o: o, x: x }; };
  var R = function (k, l) { return { k: k, l: l, t: 'sel', o: SCORE, sc: 1 }; };

  var G = [
    { c: 'A', n: 'مدیر املاک‌ها', f: [T('a_office', 'نام املاک'), T('a_area', 'منطقه‌ی فعالیت یا آدرس املاک'), N('a_years', 'سابقه‌ی فعالیت (سال)'), N('a_staff', 'تعداد افراد فعال در املاک')] },
    { c: 'B', n: 'مشاور املاک‌ها', f: [N('b_years', 'سابقه‌ی کل در کار املاک (سال)'), T('b_cur', 'املاک فعلی')],
      list: { k: 'b_prev', l: 'سوابق قبلی (املاک‌هایی که قبلاً کار کرده)', add: '＋ افزودن سابقه', cols: [{ k: 'n', l: 'نام املاک' }, { k: 'a', l: 'منطقه' }, { k: 'd', l: 'مدت (چند سال یا از چه سالی تا چه سالی)' }] } },
    { c: 'C', n: 'مدیر ساختمان‌ها', f: [T('c_name', 'نام ساختمان'), T('c_addr', 'آدرس ساختمان'), N('c_floors', 'تعداد طبقه'), N('c_units', 'تعداد واحد')] },
    { c: 'D', n: 'مالک‌ها', f: [],
      list: { k: 'd_props', l: 'ملک‌ها (تعداد ملک خودکار حساب می‌شود)', add: '＋ افزودن ملک', cols: [{ k: 'a', l: 'آدرس ملک' }, { k: 't', l: 'نوع ملک', o: ['آپارتمان', 'ویلایی', 'زمین', 'مغازه/تجاری', 'اداری', 'صنعتی', 'کشاورزی'] }] } },
    { c: 'E', n: 'مستأجرها', f: [D('e_start', 'تاریخ قرارداد مستأجری'), D('e_end', 'تاریخ پایان قرارداد'), N('e_family', 'تعداد اعضای خانواده'), N('e_deposit', 'مبلغ رهن (تومان)'), N('e_rent', 'مبلغ اجاره‌ی ماهانه (تومان)')] },
    { c: 'F', n: 'مشتری‌های ثابت', f: [N('f_deals', 'تعداد معاملات انجام‌شده با ما'), L('f_type', 'نوع معامله‌ی قبلی', ['خرید', 'فروش', 'اجاره']), D('f_last', 'تاریخ آخرین معامله'), D('f_birth', 'تاریخ تولد'), N('f_refs', 'تعداد مشتری‌هایی که معرفی کرده')] },
    { c: 'G', n: 'سازنده‌ها و پیمانکارها', f: [T('g_company', 'نام شرکت یا تیم'), L('g_kind', 'نوع کار', ['ساخت', 'بازسازی', 'پیمانکاری']), T('g_spec', 'تخصص (اسکلت، نازک‌کاری، تأسیسات و...)'), N('g_active', 'تعداد فعالیت‌های فعال (پروژه‌های در حال انجام)'), N('g_years', 'سابقه‌ی کار (سال)'), N('g_workers', 'تعداد نیروی کار'), R('g_score', 'امتیاز کیفیت کار (۱ تا ۱۰)')] },
    { c: 'H', n: 'مهندس‌ها', f: [L('h_field', 'رشته‌ی مهندسی', ['عمران', 'معماری', 'تأسیسات', 'برق', 'مکانیک', 'نقشه‌برداری', 'شهرسازی', 'نقشه‌کش', 'سایر'], 1), N('h_years', 'سابقه‌ی کار (سال)'), N('h_active', 'تعداد پروژه‌های فعال')] },
    { c: 'I', n: 'مصالح‌فروش‌ها', f: [T('i_shop', 'نام فروشگاه یا شرکت'), T('i_kind', 'نوع مصالح (آهن، سیمان، سرامیک، لوله و...)'), T('i_addr', 'آدرس فروشگاه'), N('i_years', 'سابقه‌ی کار (سال)'), L('i_deliver', 'امکان حمل و تحویل', YN), L('i_credit', 'امکان خرید اقساطی یا نسیه', YN), T('i_disc', 'تخفیف یا سهم همکاری با ما'), R('i_score', 'امتیاز کیفیت و قیمت (۱ تا ۱۰)')] },
    { c: 'J', n: 'دفتر اسناد رسمی', f: [T('j_office', 'نام دفتر'), T('j_no', 'شماره‌ی دفترخانه (کد دفتر)'), T('j_addr', 'آدرس'), N('j_years', 'سابقه‌ی کار (سال)'), T('j_cert', 'مدرک'), T('j_mgr', 'مدیر دفتر'), N('j_staff', 'تعداد اعضای دفتر'), R('j_speed', 'سرعت و روانی انجام کار (۱ تا ۱۰)'), T('j_coop', 'همکاری و تخفیف با ما')] },
    { c: 'K', n: 'وکیل و مشاور حقوقی', f: [T('k_addr', 'آدرس دفتر'), L('k_field', 'زمینه‌ی فعالیت', ['ملکی و ثبتی', 'خانواده', 'کیفری', 'تجاری', 'اداری', 'سایر'], 1), N('k_years', 'سابقه‌ی کار (سال)'), T('k_fee', 'هزینه‌ی مشاوره یا حق‌الوکاله'), T('k_coop', 'همکاری و تخفیف با ما')] },
    { c: 'L', n: 'کارمندان ادارات', f: [T('l_office', 'نام اداره و واحد کاری'), T('l_post', 'سمت یا عنوان شغلی'), T('l_help', 'نوع کمکی که می‌تواند بکند (استعلام، پیگیری، مجوز)'), N('l_years', 'سابقه‌ی کار (سال)')] },
    { c: 'M', n: 'شوراها و دهیارها', f: [L('m_type', 'نوع', ['شورا', 'دهیار']), T('m_village', 'نام روستا'), N('m_pop', 'جمعیت یا تعداد خانوار روستا'), T('m_help', 'نوع کمکی که می‌تواند بکند (استعلام، مجوز، معرفی مالک)')] },
    { c: 'N', n: 'سرمایه‌گذارها', f: [N('n_budget', 'بودجه‌ی تقریبی سرمایه‌گذاری (تومان)'), L('n_type', 'نوع ملک مورد علاقه', ['آپارتمان', 'زمین', 'ویلا', 'تجاری']), T('n_area', 'منطقه‌ی مورد علاقه'), L('n_kind', 'نوع سرمایه‌گذاری', ['خرید و نگهداری', 'خرید و فروش', 'ساخت‌وساز']), L('n_speed', 'سرعت تصمیم‌گیری', ['سریع', 'متوسط', 'کند']), N('n_deals', 'تعداد معاملات قبلی با ما'), T('n_job', 'شغل یا کسب‌وکار'), T('n_know', 'نحوه‌ی آشنایی')] },
    { c: 'O', n: 'معرف‌های مردمی', f: [T('o_job', 'شغل یا کسب‌وکار'), T('o_area', 'محله یا منطقه‌ای که در آن نفوذ دارد'), T('o_rel', 'نسبت یا نحوه‌ی آشنایی با ما'), D('o_last', 'تاریخ آخرین معرفی'), N('o_cust', 'تعداد مشتری‌هایی که معرفی کرده'), N('o_files', 'تعداد فایل‌هایی که معرفی کرده'), N('o_deals', 'تعداد معاملات بسته‌شده از معرفی‌هایش'), T('o_share', 'سهم یا پاداش معرفی (درصد یا مبلغ)')] },
    { c: 'P', n: 'خدماتی‌ها', f: [L('p_kind', 'نوع خدمت', ['تأسیسات (لوله‌کشی، شوفاژ)', 'برق‌کار', 'نقاش ساختمان', 'کاشی و سرامیک', 'کابینت و نجاری', 'درب و پنجره', 'نظافت', 'اسباب‌کشی و باربری', 'باغبانی و محوطه‌سازی', 'تعمیرات عمومی', 'سایر'], 1), N('p_years', 'سابقه‌ی کار (سال)'), T('p_area', 'منطقه‌ی فعالیت'), R('p_speed', 'سرعت پاسخگویی و در دسترس بودن (۱ تا ۱۰)'), R('p_score', 'امتیاز کیفیت کار (۱ تا ۱۰)'), N('p_workers', 'تعداد کارگر یا نیروی کار'), T('p_coop', 'همکاری و تخفیف با ما'), D('p_last', 'تاریخ آخرین کار مشترک با ما')] }
  ];
  var GM = {};
  G.forEach(function (g) { GM[g.c] = g; });
  var OLD = { A: 'C', B: 'N', C: 'M', D: 'B', E: 'G', F: 'J', G: 'H', H: 'P', I: 'O' };

  /* لیست گروه‌ها (همان RC برنامه) */
  Object.keys(RC).forEach(function (k) { delete RC[k]; });
  G.forEach(function (g) { RC[g.c] = g.n; });

  function newCode(cat) {
    var m = 0, re = new RegExp('^R-' + cat + '(\\d+)$');
    S.cons.forEach(function (c) { var x = re.exec(c.code || ''); if (x) m = Math.max(m, +x[1]); });
    S.cnt = S.cnt || {};
    S.cnt['R' + cat] = m + 1;
    return 'R-' + cat + (m + 1);
  }

  /* انتقال ارتباط‌های قبلی به گروه‌های جدید (هر مورد فقط یک بار) */
  function mig() {
    var ch = false;
    (S.cons || []).forEach(function (c) {
      if (c.g2) return;
      var n = OLD[c.cat];
      if (!n) { c.g2 = 1; ch = true; return; }
      c.cat = n;
      if (c.area) { c.note = (c.note ? c.note + '\n' : '') + 'منطقه: ' + c.area; delete c.area; }
      c.code = newCode(n);
      c.g2 = 1;
      ch = true;
    });
    if (ch) save();
  }

  function selHTML(o) {
    return '<option value="">—</option>' + o.map(function (x) {
      return Array.isArray(x) ? '<option value="' + x[0] + '">' + x[1] + '</option>' : '<option>' + x + '</option>';
    }).join('');
  }
  function ff(f, c) {
    if (f.t === 'num') return { k: f.k, l: f.l, t: 'number' };
    if (f.t === 'date') return { k: f.k, l: f.l, t: 'date', d: c && c[f.k] || undefined };
    if (f.t === 'sel') return { k: f.k, l: f.l, t: 's', o: selHTML(f.o) };
    return { k: f.k, l: f.l };
  }

  /* ردیف‌های قابل افزودن (سوابق مشاور، ملک‌های مالک) */
  function listWidget(modal, spec, initial) {
    var wrap = document.createElement('div');
    wrap.style.cssText = 'margin-bottom:9px';
    wrap.innerHTML = '<div class="mu" style="margin-bottom:4px">' + spec.l + '</div><div data-rows></div><button type="button" class="btn g" data-add style="padding:4px 10px;font-size:12px">' + spec.add + '</button><input type="hidden" data-k="' + spec.k + '">';
    var rows = wrap.querySelector('[data-rows]'), hid = wrap.querySelector('[data-k]');
    function sync() {
      var arr = [].slice.call(rows.children).map(function (r) {
        var o = {};
        [].slice.call(r.querySelectorAll('[data-c]')).forEach(function (e) { o[e.dataset.c] = e.value.trim(); });
        return o;
      }).filter(function (o) { return Object.keys(o).some(function (k) { return o[k]; }); });
      hid.value = JSON.stringify(arr);
    }
    function add(v) {
      var r = document.createElement('div');
      r.style.cssText = 'border:1px solid var(--bd);border-radius:10px;padding:8px;margin-bottom:6px';
      r.innerHTML = spec.cols.map(function (c) {
        return '<label style="margin-bottom:6px">' + c.l + (c.o ? '<select data-c="' + c.k + '"><option value="">—</option>' + c.o.map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select>' : '<input data-c="' + c.k + '">') + '</label>';
      }).join('') + '<button type="button" class="btn g" data-del style="padding:2px 10px;font-size:12px">حذف این ردیف</button>';
      [].slice.call(r.querySelectorAll('[data-c]')).forEach(function (e) {
        if (v && v[e.dataset.c] != null) e.value = v[e.dataset.c];
        e.addEventListener('input', sync);
        e.addEventListener('change', sync);
      });
      r.querySelector('[data-del]').onclick = function () { r.remove(); sync(); };
      rows.appendChild(r);
      sync();
    }
    (initial || []).forEach(add);
    wrap.querySelector('[data-add]').onclick = function () { add(); };
    var anchor = modal.querySelector('[data-k="cs"]');
    anchor.parentNode.parentNode.insertBefore(wrap, anchor.parentNode);
    sync();
  }

  function openCon(code, cat) {
    var o = code ? S.cons.find(function (x) { return x.code === code; }) : null;
    if (code && !o) return;
    cat = o ? o.cat : cat;
    var g = GM[cat];
    if (!g) return;
    var fields = [{ k: 'name', l: 'نام و نام خانوادگی' }, { k: 'phone', l: 'شماره‌ی اول', t: 'tel' }, { k: 'phone2', l: 'شماره‌ی دوم (اختیاری)', t: 'tel' }]
      .concat(g.f.map(function (f) { return ff(f, o); }))
      .concat([
        { k: 'cs', l: 'وضعیت ارتباط', t: 's', o: CSL.map(function (x) { return '<option>' + x + '</option>'; }).join('') },
        { k: 'rd', l: 'تاریخ ثبت', t: 'date', d: (o && o.rd) || iso(new Date()) },
        { k: 'note', l: 'توضیحات', t: 'a' }
      ]);
    form(o ? 'ویرایش ارتباط ' + code + ' — ' + g.n : 'ارتباط جدید — ' + g.n, fields, function (v) {
      var d = {};
      ['name', 'phone', 'phone2', 'cs', 'rd', 'note'].forEach(function (k) { d[k] = v[k] || ''; });
      g.f.forEach(function (f) { d[f.k] = v[f.k] || ''; if (f.x) d[f.k + '_x'] = v[f.k + '_x'] || ''; });
      if (g.list) { var a = []; try { a = JSON.parse(v[g.list.k] || '[]'); } catch (e) {} d[g.list.k] = a; }
      if (!d.rd) d.rd = (o && o.rd) || iso(new Date());
      if (!d.cs) d.cs = CSL[0];
      d.g2 = 1;
      if (o) Object.assign(o, d); else { d.cat = cat; d.code = newCode(cat); S.cons.push(d); }
    }, 'ذخیره');
    var ms = document.querySelectorAll('.mo'), m = ms[ms.length - 1];
    if (!m) return;
    g.f.forEach(function (f) {
      if (!f.x) return;
      var sel = m.querySelector('[data-k="' + f.k + '"]');
      var lab = document.createElement('label');
      lab.innerHTML = 'مورد دلخواه را بنویسید<input data-k="' + f.k + '_x">';
      sel.parentNode.parentNode.insertBefore(lab, sel.parentNode.nextSibling);
      var tg = function () { lab.style.display = sel.value === 'سایر' ? '' : 'none'; };
      sel.addEventListener('change', tg);
      lab.tg = tg;
    });
    if (g.list) listWidget(m, g.list, o && o[g.list.k]);
    if (o) {
      var keys = ['name', 'phone', 'phone2', 'cs', 'note'];
      g.f.forEach(function (f) { if (f.t !== 'date') keys.push(f.k); if (f.x) keys.push(f.k + '_x'); });
      fillF(o, keys);
    }
    g.f.forEach(function (f) { if (f.x) { var sel = m.querySelector('[data-k="' + f.k + '"]'); sel.dispatchEvent(new Event('change')); } });
  }

  window.addCon = function () {
    mig();
    form('ارتباط جدید', [{ k: 'cat', l: 'گروه ارتباط', t: 's', o: opts(RC) }], function (v) {
      if (v.cat && GM[v.cat]) openCon(null, v.cat);
    }, 'ادامه');
    if (GM[S.cat]) fillF({ cat: S.cat }, ['cat']);
  };
  window.editCon = function (code) { mig(); openCon(code); };

  /* نمایش */
  function fv(f, c) {
    var v = c[f.k];
    if (v === undefined || v === null || v === '') return '';
    if (f.t === 'num') return fa(v);
    if (f.t === 'date') return jd(v);
    if (f.sc) return fa(v) + ' از ۱۰';
    if (f.x && v === 'سایر') return esc(c[f.k + '_x'] || 'سایر');
    return esc(v);
  }
  function leaseDays(c) {
    if (c.cat !== 'E' || !c.e_end) return null;
    return Math.round((new Date(c.e_end + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 864e5);
  }
  function leaseText(d) { return d >= 0 ? fa(d) + ' روز تا پایان قرارداد' : 'قرارداد ' + fa(-d) + ' روز پیش تمام شده'; }
  function details(c) {
    var g = GM[c.cat];
    if (!g) return '';
    var pcs = g.f.map(function (f) { var v = fv(f, c); return v ? '<span>' + esc(f.l) + ': <b style="font-weight:600;color:var(--tx)">' + v + '</b></span>' : ''; }).filter(Boolean);
    var out = '';
    if (c.cat === 'D') {
      var pr = c.d_props || [];
      pcs.push('<span>تعداد ملک: <b style="font-weight:600;color:var(--tx)">' + fa(pr.length) + '</b></span>');
      out += pr.map(function (p) { return '<div class="mu" style="font-size:12px">· ' + esc(p.t || 'ملک') + (p.a ? ' — ' + esc(p.a) : '') + '</div>'; }).join('');
    }
    if (c.cat === 'B') {
      var pv = c.b_prev || [];
      if (pv.length) pcs.push('<span>سوابق قبلی: <b style="font-weight:600;color:var(--tx)">' + fa(pv.length) + ' املاک</b></span>');
      out += pv.map(function (p) { return '<div class="mu" style="font-size:12px">· ' + esc(p.n || 'املاک') + (p.a ? ' — ' + esc(p.a) : '') + (p.d ? ' · ' + esc(p.d) : '') + '</div>'; }).join('');
    }
    return (pcs.length ? '<div class="mu" style="display:flex;flex-wrap:wrap;gap:2px 12px;margin-top:4px">' + pcs.join('') + '</div>' : '') + out;
  }

  window.consV = function () {
    mig();
    var cf = S.csf || '*', bs = 'padding:2px 10px;font-size:12px';
    var base = flt(S.cons);
    var cnt = function (x) { return base.filter(function (c) { return (c.cs || CSL[0]) === x; }).length; };
    var list = base.filter(function (c) { return cf === '*' || (c.cs || CSL[0]) === cf; });
    var sc = '<div class="chips">' + [['*', 'همه', base.length]].concat(CSL.map(function (x) { return [x, x, cnt(x)]; })).map(function (x) {
      return '<button class="' + (cf === x[0] ? 'on' : '') + '" onclick="S.csf=\'' + x[0] + '\';render()">' + x[1] + ' (' + fa(x[2]) + ')</button>';
    }).join('') + '</div>';
    var tl = function (p) { return '<a href="tel:' + esc(normD(p)) + '" style="color:var(--ac);font-weight:600">' + esc(p) + '</a>'; };
    var cards = list.map(function (c) {
      var cs = c.cs || CSL[0], ld = leaseDays(c);
      return '<div class="card"><div class="row"><div><b>' + esc(c.name) + '</b><div class="mu">' + esc(RC[c.cat] || '') + '</div>' +
        (S.admin && (c.phone || c.phone2) ? '<div class="mu">تلفن: ' + [c.phone, c.phone2].filter(Boolean).map(tl).join(' · ') + '</div>' : '') +
        details(c) +
        (ld !== null && ld <= 61 && ld >= -30 ? '<div style="margin-top:6px"><span class="st r">' + leaseText(ld) + '</span></div>' : '') +
        '<div class="mu" style="margin-top:4px">ثبت: ' + jd(c.rd) + '</div></div><div style="text-align:left">' + tag(c.code) +
        '<div style="margin-top:6px"><span class="st ' + (cs === CSL[2] ? 'g' : cs === CSL[1] ? 'y' : '') + '">' + cs + '</span></div>' +
        '<div style="margin-top:8px"><button class="btn g" style="' + bs + '" onclick="editCon(\'' + c.code + '\')">ویرایش</button></div>' +
        '<div style="margin-top:6px"><button class="btn g" style="' + bs + '" onclick="delCon(\'' + c.code + '\')">حذف</button></div></div></div>' +
        noteBlk('r', c.code, c.note) + '</div>';
    }).join('');
    return '<h2>ارتباطات <button class="btn" onclick="addCon()">افزودن</button></h2>' + chips(RC, S.cons) + sc +
      '<div class="mu" style="margin-bottom:8px">' + fa(list.length) + ' مورد</div>' + (cards || empty);
  };

  /* یادآوری تمدید قرارداد مستأجرها در داشبورد (از ۲ ماه مانده) */
  var od = window.dash;
  window.dash = function () {
    mig();
    var h = od();
    var items = S.cons.map(function (c) { return { c: c, d: leaseDays(c) }; })
      .filter(function (x) { return x.d !== null && x.d <= 61 && x.d >= -30; })
      .sort(function (a, b) { return a.d - b.d; });
    if (!items.length) return h;
    var card = '<div class="sec">تمدید قرارداد مستأجرها</div><div class="card warn">' + items.map(function (x) {
      return '<div class="mu" style="margin:4px 0">' + tag(x.c.code) + ' ' + esc(x.c.name) + ' · پایان قرارداد: ' + jd(x.c.e_end) + ' · ' + leaseText(x.d) + '</div>';
    }).join('') + '</div>';
    var mk = '<div class="sec">وضعیت دسته‌ها</div>', i = h.indexOf(mk);
    return i < 0 ? h + card : h.slice(0, i) + card + h.slice(i);
  };
})();

/* ===== کارت پشتیبان‌گیری (ظاهر جدید + نمایش آخرین پشتیبان) ===== */
(function () {
  var KEY = 'bk_last';
  function last() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function ago(d) { return Math.round((new Date(today() + 'T12:00:00') - new Date(d + 'T12:00:00')) / 864e5); }
  function card() {
    var l = last(), n = l ? ago(l) : null;
    var badge = !l ? '<span class="st r">هنوز نگرفته‌ای</span>'
      : n > 7 ? '<span class="st y">' + fa(n) + ' روز پیش</span>'
      : '<span class="st g">' + (n <= 0 ? 'امروز' : fa(n) + ' روز پیش') + '</span>';
    return '<div class="card"><div class="row"><b>💾 پشتیبان‌گیری</b>' + badge + '</div>' +
      '<div class="mu" style="margin-top:6px">یک نسخه‌ی مستقل از همه‌ی اطلاعات (فایل‌ها، مشتری‌ها، ارتباطات، معاملات، هزینه‌ها و...) روی گوشی ذخیره می‌شود. پیشنهاد: هفته‌ای یک بار.</div>' +
      (l ? '<div class="mu" style="margin-top:4px">آخرین پشتیبان: ' + jd(l) + '</div>' : '') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<button class="btn" onclick="doBackup()">دریافت فایل پشتیبان</button>' +
      '<label class="btn g" style="display:inline-block;margin:0;cursor:pointer">بازگردانی از پشتیبان<input type="file" accept=".json,application/json" onchange="restore(this)" style="display:none"></label>' +
      '</div>' +
      '<div class="note">بازگردانی، اطلاعات فعلی را با فایل پشتیبان جایگزین می‌کند؛ قبل از تأیید یک پشتیبان تازه بگیر.</div></div>';
  }
  window.doBackup = function () {
    Promise.resolve(backup()).then(function () {
      try { localStorage.setItem(KEY, today()); } catch (e) {}
      render();
    });
  };
  var os = window.setV;
  window.setV = function () {
    var h = os();
    var a = h.indexOf('<div class="card"><b>پشتیبان‌گیری</b>');
    return a < 0 ? h : h.slice(0, a) + card();
  };
})();

/* ===== مرکز مدیریت اعضا و کارها (مدیر) ===== */
(function () {
  var PK = [['main_files', 'فایل‌های دپارتمان'], ['files', 'فایل‌های من (شخصی)'], ['customers', 'مشتری‌های من (شخصی)'], ['tasks', 'کارهای من'], ['calendar', 'تقویم'], ['match', 'فایل مناسب برای مشتری'], ['reports', 'بازدید و گزارش']];
  var TSL = { pending: 'در انتظار انجام', in_progress: 'در حال پیگیری', completed: 'انجام شد' };
  var H = { tab: 'm', members: null, tasks: null, transfers: null, fm: '', fs: '', view: null, vdata: null, vtab: 'files' };
  var cache = { tasks: [], transfers: [], ts: 0, sig: '' };

  function rpc(n, b) {
    return sbReq('/rest/v1/rpc/' + n, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) })
      .then(function (r) { return r.text(); })
      .then(function (t) { try { return JSON.parse(t); } catch (e) { return null; } });
  }
  function dt(ts, time) {
    if (!ts) return '—';
    var d = new Date(ts);
    var s = d.toLocaleDateString('fa-IR-u-ca-persian', { year: 'numeric', month: 'long', day: 'numeric' });
    if (time) s += ' · ' + d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
    return s;
  }
  var late = function (t) { return !!(t.due && t.status !== 'completed' && new Date(t.due) < new Date()); };
  var msg = function (m) { alert(m); };
  function fail() { msg('انجام نشد؛ اینترنت را بررسی کن یا مطمئن شو setup-members-plus.sql اجرا شده است.'); }

  /* ---------- پوسته‌ی مرکز مدیریت ---------- */
  function shell() {
    var el = document.getElementById('hub');
    if (!el) {
      el = document.createElement('div');
      el.id = 'hub';
      el.style.cssText = 'position:fixed;inset:0;z-index:15;background:var(--bg);overflow:auto';
      el.addEventListener('click', onClick);
      document.body.appendChild(el);
    }
    return el;
  }
  function draw() {
    var el = shell();
    var tabs = [['m', 'اعضا'], ['t', 'کارها'], ['p', 'پیشنهادها' + (cache.transfers.length ? ' (' + fa(cache.transfers.length) + ')' : '')]];
    el.innerHTML = '<div style="position:sticky;top:0;z-index:2;background:var(--cd);border-bottom:1px solid var(--bd);padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px"><b>مرکز مدیریت اعضا</b><button class="btn g" data-h="close">بستن</button></div>' +
      '<div style="max-width:760px;margin:0 auto;padding:12px"><div class="chips">' + tabs.map(function (t) { return '<button class="' + (H.tab === t[0] ? 'on' : '') + '" data-h="tab" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="hubc"></div></div>';
    body();
  }
  window.openHub = function (tab) { H.tab = tab || 'm'; H.view = null; shell(); draw(); load(); };
  function load() {
    var c = document.getElementById('hubc');
    if (c && H.members === null && H.tab === 'm') c.innerHTML = '<div class="card mu">در حال بارگذاری…</div>';
    var jobs = [];
    if (H.tab === 'm' || H.members === null) jobs.push(rpc('admin_members_info').then(function (d) { H.members = Array.isArray(d) ? d : []; }));
    if (H.tab === 't') jobs.push(rpc('admin_tasks', { p_member: H.fm, p_status: H.fs }).then(function (d) { H.tasks = Array.isArray(d) ? d : []; }));
    if (H.tab === 'p') jobs.push(rpc('admin_transfers', { p_status: 'pending' }).then(function (d) { H.transfers = Array.isArray(d) ? d : []; cache.transfers = H.transfers; }));
    Promise.all(jobs).then(body).catch(function () { var c2 = document.getElementById('hubc'); if (c2) c2.innerHTML = '<div class="card mu" style="color:var(--bad)">دریافت اطلاعات انجام نشد؛ اینترنت را بررسی کن یا مطمئن شو setup-members-plus.sql اجرا شده است.</div>'; });
  }
  function body() {
    var c = document.getElementById('hubc');
    if (!c) return;
    if (H.view) { c.innerHTML = viewData(); return; }
    c.innerHTML = H.tab === 'm' ? membersHtml() : H.tab === 't' ? tasksHtml() : transfersHtml();
  }

  /* ---------- اعضا ---------- */
  function membersHtml() {
    var l = H.members || [];
    if (!l.length) return '<div class="card mu">هنوز عضوی نساخته‌ای. از تنظیمات، «افزودن عضو» را بزن.</div>';
    return l.map(function (m) {
      return '<div class="card"' + (m.active ? '' : ' style="opacity:.75"') + '><div class="row"><div><b>' + esc(m.u) + '</b>' +
        '<div class="mu">آخرین ورود: ' + dt(m.last_login, 1) + '</div>' +
        '<div class="mu">فایل: ' + fa(m.files) + ' · مشتری: ' + fa(m.cust) + '</div>' +
        '<div class="mu">کارها: ' + fa(m.tasks_pending) + ' در انتظار · ' + fa(m.tasks_progress) + ' در حال پیگیری · ' + fa(m.tasks_done) + ' انجام‌شده' + (m.tasks_late ? ' · <b style="color:var(--bad)">' + fa(m.tasks_late) + ' عقب‌افتاده</b>' : '') + '</div>' +
        (m.proposals ? '<div class="mu">پیشنهاد در انتظار تأیید: ' + fa(m.proposals) + '</div>' : '') +
        '</div><span class="st ' + (m.active ? 'g' : 'r') + '">' + (m.active ? 'فعال' : 'غیرفعال') + '</span></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
        '<button class="btn s" style="padding:2px 10px;font-size:12px" data-h="view" data-v="' + esc(m.u) + '">مشاهده‌ی اطلاعات</button>' +
        '<button class="btn g" style="padding:2px 10px;font-size:12px" data-h="assign" data-v="' + esc(m.u) + '">ارجاع کار</button>' +
        '<button class="btn g" style="padding:2px 10px;font-size:12px" data-h="perms" data-v="' + esc(m.u) + '">دسترسی‌ها</button>' +
        '<button class="btn g" style="padding:2px 10px;font-size:12px" data-h="toggle" data-v="' + esc(m.u) + '">' + (m.active ? 'غیرفعال کن' : 'فعال کن') + '</button></div></div>';
    }).join('');
  }
  function memberBy(u) { return (H.members || []).find(function (x) { return x.u === u; }); }
  function permsDialog(u) {
    var m = memberBy(u);
    if (!m) return;
    var o = {}, keys = [];
    PK.forEach(function (p) { keys.push(p[0]); o[p[0]] = (m.perms && m.perms[p[0]] === false) ? '0' : '1'; });
    form('دسترسی‌های ' + u, PK.map(function (p) { return { k: p[0], l: p[1], t: 's', o: '<option value="1">روشن</option><option value="0">خاموش</option>' }; }), function (v) {
      var np = {};
      keys.forEach(function (k) { np[k] = v[k] !== '0'; });
      rpc('admin_member_set', { p_u: u, p_active: null, p_perms: np }).then(function () { H.members = null; load(); }).catch(fail);
    });
    fillF(o, keys);
  }
  function toggle(u) {
    var m = memberBy(u);
    if (!m) return;
    form((m.active ? 'عضو ' + u + ' غیرفعال شود؟ دیگر نمی‌تواند وارد شود، ولی اطلاعاتش می‌ماند.' : 'عضو ' + u + ' دوباره فعال شود؟'), [], function () {
      rpc('admin_member_set', { p_u: u, p_active: !m.active, p_perms: null }).then(function () { H.members = null; load(); }).catch(fail);
    }, 'بله');
  }

  /* ---------- مشاهده‌ی اطلاعات عضو ---------- */
  function openView(u) {
    H.view = u; H.vdata = null; H.vtab = 'files';
    body();
    rpc('admin_member_data', { p_u: u }).then(function (d) { H.vdata = d || { files: [], cust: [], vis: [], rep: [] }; body(); }).catch(function () { H.vdata = { files: [], cust: [], vis: [], rep: [] }; body(); fail(); });
  }
  function viewData() {
    var d = H.vdata;
    var head = '<div class="row" style="margin-bottom:8px"><b>' + esc(H.view) + '</b><button class="btn g" style="padding:2px 10px;font-size:12px" data-h="back">بازگشت</button></div>';
    if (!d) return head + '<div class="card mu">در حال بارگذاری…</div>';
    var tabs = [['files', 'فایل‌ها (' + fa(d.files.length) + ')'], ['cust', 'مشتری‌ها (' + fa(d.cust.length) + ')'], ['vis', 'بازدیدها (' + fa(d.vis.length) + ')'], ['rep', 'گزارش‌ها (' + fa(d.rep.length) + ')']];
    var chips = '<div class="chips">' + tabs.map(function (t) { return '<button class="' + (H.vtab === t[0] ? 'on' : '') + '" data-h="vtab" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    var l = d[H.vtab] || [], out;
    if (H.vtab === 'files') out = l.map(function (f) {
      return '<div class="card"><div class="row"><div><b>' + esc(f.area) + '</b> · ' + fa(f.size) + ' متر<div class="mu">' + esc(FC[f.cat] || '') + ' · ' + fa(f.price) + ' تومان</div><div class="mu">مالک: ' + esc(f.owner) + (f.phone ? ' · ' + esc(f.phone) : '') + '</div>' + (f.note ? '<div class="mu" style="white-space:pre-wrap">' + esc(f.note) + '</div>' : '') + '</div>' + tag(f.code) + '</div></div>';
    }).join('');
    else if (H.vtab === 'cust') out = l.map(function (c) {
      return '<div class="card"><div class="row"><div><b>' + esc(c.name) + '</b><div class="mu">' + esc(FC[c.cat] || '') + (+c.bmax ? ' · تا ' + fa(c.bmax) + ' تومان' : '') + (c.area ? ' · ' + esc(c.area) : '') + '</div>' + (c.phone ? '<div class="mu">' + esc(c.phone) + '</div>' : '') + (c.next ? '<div class="mu">تماس بعدی: ' + jd(c.next) + '</div>' : '') + (c.note ? '<div class="mu" style="white-space:pre-wrap">' + esc(c.note) + '</div>' : '') + '</div>' + tag(c.code) + '</div></div>';
    }).join('');
    else if (H.vtab === 'vis') out = l.map(function (v) {
      return '<div class="card"><div class="row"><div>' + tag(v.cust) + ' ← ' + tag(v.file) + '<div class="mu" style="margin-top:4px">' + jd(v.date) + (v.note ? ' · ' + esc(v.note) : '') + '</div></div><span class="st">' + esc(v.res || '') + '</span></div></div>';
    }).join('');
    else out = l.map(function (r) {
      return '<div class="card"><div class="row"><b>' + jd(r.date) + '</b><span class="mu">' + (r.calls ? 'تماس: ' + fa(r.calls) + ' ' : '') + (r.visits ? 'بازدید: ' + fa(r.visits) : '') + '</span></div><div style="white-space:pre-wrap">' + esc(r.text) + '</div></div>';
    }).join('');
    return head + chips + (out || '<div class="card mu">موردی ثبت نشده.</div>');
  }

  /* ---------- ارجاع کار ---------- */
  function ensureMembers() { return H.members ? Promise.resolve() : rpc('admin_members_info').then(function (d) { H.members = Array.isArray(d) ? d : []; }); }
  function assignDialog(member, pre) {
    pre = pre || {};
    ensureMembers().then(function () {
      var act = (H.members || []).filter(function (m) { return m.active; });
      if (!act.length) { msg('عضو فعالی وجود ندارد. اول از تنظیمات یک عضو بساز.'); return; }
      form('ارجاع کار به مشاور', [
        { k: 'member', l: 'مشاور', t: 's', o: '<option value="">— انتخاب کن —</option>' + act.map(function (m) { return '<option value="' + esc(m.u) + '">' + esc(m.u) + '</option>'; }).join('') },
        { k: 'title', l: 'عنوان کار' },
        { k: 'desc', l: 'توضیحات و دستورالعمل', t: 'a' },
        { k: 'due', l: 'مهلت انجام', t: 'date' }
      ], function (v) {
        if (!v.member || !v.title) { msg('مشاور و عنوان کار را وارد کن.'); return; }
        var due = v.due ? new Date(v.due + 'T20:00:00').toISOString() : null;
        rpc('admin_task_create', { p_member: v.member, p_title: v.title, p_desc: v.desc || '', p_cust: pre.cust || null, p_file: pre.file || null, p_due: due })
          .then(function () { cache.ts = 0; H.members = null; H.tasks = null; msg('کار ارجاع شد.'); if (document.getElementById('hub')) load(); })
          .catch(fail);
      }, 'ارجاع');
      fillF({ member: member || '', title: pre.title || '', desc: pre.desc || '' }, ['member', 'title', 'desc']);
    }).catch(fail);
  }
  window.assignFrom = function (k, code) {
    if (k === 'f') {
      var f = S.files.find(function (x) { return x.code === code; });
      if (!f) return;
      assignDialog('', { file: code, title: 'پیگیری فایل ' + code, desc: 'فایل ' + code + ' — ' + (FC[f.cat] || '') + '\nمنطقه: ' + (f.area || '') + ' · ' + (f.size || 0) + ' متر · قیمت: ' + fa(f.price) + ' تومان' });
    } else {
      var c = S.cust.find(function (x) { return x.code === code; });
      if (!c) return;
      assignDialog('', { cust: code, title: 'پیگیری مشتری ' + c.name, desc: 'مشتری: ' + c.name + (c.phone ? '\nتلفن: ' + c.phone : '') + '\nدنبال: ' + (FC[c.cat] || '') + (c.budget ? '\nبودجه: ' + c.budget : '') + (c.area ? '\nمنطقه: ' + c.area : '') + (c.other ? '\nنیازها: ' + c.other : '') });
    }
  };

  /* ---------- کارها ---------- */
  function tasksHtml() {
    var ms = H.members || [];
    var f = '<div class="card"><div class="row" style="align-items:flex-end;gap:8px"><label style="flex:1">مشاور<select data-h="fm"><option value="">همه</option>' + ms.map(function (m) { return '<option value="' + esc(m.u) + '"' + (H.fm === m.u ? ' selected' : '') + '>' + esc(m.u) + '</option>'; }).join('') + '</select></label><label style="flex:1">وضعیت<select data-h="fs"><option value="">همه</option>' + Object.keys(TSL).map(function (s) { return '<option value="' + s + '"' + (H.fs === s ? ' selected' : '') + '>' + TSL[s] + '</option>'; }).join('') + '</select></label></div><button class="btn" style="margin-top:4px" data-h="assign" data-v="">＋ ارجاع کار جدید</button></div>';
    var l = H.tasks || [];
    var cards = l.map(function (t) {
      var notes = (t.notes || []).map(function (n) { return '<div style="font-size:13px;margin-top:6px"><b>' + (n.by === 'admin' ? 'مدیر' : esc(n.by)) + '</b> <span class="mu">' + dt(n.at, 1) + '</span><div style="white-space:pre-wrap">' + esc(n.body) + '</div></div>'; }).join('');
      return '<div class="card' + (late(t) ? ' warn' : '') + '"><div class="row"><div><b>' + esc(t.title) + '</b><div class="mu">مشاور: ' + esc(t.member) + (t.due ? ' · مهلت: ' + dt(t.due) : '') + (late(t) ? ' <span class="st r">عقب‌افتاده</span>' : '') + '</div>' + (t.description ? '<div class="mu" style="white-space:pre-wrap">' + esc(t.description) + '</div>' : '') + ((t.cust || t.file) ? '<div class="mu">' + (t.cust ? 'مشتری: ' + tag(t.cust) + ' ' : '') + (t.file ? 'فایل: ' + tag(t.file) : '') + '</div>' : '') +
        (t.report ? '<div style="margin-top:6px"><b style="font-size:13px">گزارش مشاور:</b><div style="white-space:pre-wrap">' + esc(t.report) + '</div></div>' : '') + '</div><span class="st ' + (t.status === 'completed' ? 'g' : t.status === 'in_progress' ? 'y' : '') + '">' + TSL[t.status] + '</span></div>' +
        (notes ? '<div style="border-top:1px dashed var(--bd);margin-top:8px;padding-top:4px">' + notes + '</div>' : '') +
        '<textarea rows="2" id="hn-' + t.id + '" placeholder="یادداشت برای مشاور…" style="margin-top:8px"></textarea>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn g" style="padding:2px 10px;font-size:12px" data-h="tnote" data-v="' + t.id + '">ارسال یادداشت</button>' +
        Object.keys(TSL).filter(function (s) { return s !== t.status; }).map(function (s) { return '<button class="btn g" style="padding:2px 10px;font-size:12px" data-h="tstatus" data-v="' + t.id + '|' + s + '">' + TSL[s] + '</button>'; }).join('') +
        '<button class="btn g" style="padding:2px 10px;font-size:12px" data-h="tdel" data-v="' + t.id + '">حذف</button></div></div>';
    }).join('') || '<div class="card mu">کاری با این فیلتر نیست.</div>';
    return f + cards;
  }
  function tasksReload() { cache.ts = 0; H.members = null; H.tasks = null; load(); }

  /* ---------- پیشنهادها ---------- */
  function transfersHtml() {
    var l = H.transfers || [];
    if (!l.length) return '<div class="card mu">پیشنهاد جدیدی در انتظار نیست.</div>';
    return l.map(function (t) {
      var it = t.item || {};
      var line = t.kind === 'file'
        ? '<b>فایل: ' + esc(it.area) + '</b> · ' + fa(it.size) + ' متر · ' + fa(it.price) + ' تومان<div class="mu">' + esc(FC[it.cat] || '') + ' · مالک: ' + esc(it.owner) + (it.phone ? ' · ' + esc(it.phone) : '') + '</div>'
        : '<b>مشتری: ' + esc(it.name) + '</b><div class="mu">' + esc(FC[it.cat] || '') + (+it.bmax ? ' · تا ' + fa(it.bmax) + ' تومان' : '') + (it.area ? ' · ' + esc(it.area) : '') + (it.phone ? ' · ' + esc(it.phone) : '') + '</div>';
      return '<div class="card"><div class="row"><div>' + line + '<div class="mu">پیشنهاد عضو: ' + esc(t.member) + ' · ' + dt(t.created, 1) + '</div></div></div><div style="display:flex;gap:6px;margin-top:8px"><button class="btn" style="padding:2px 10px;font-size:12px" data-h="tok" data-v="' + t.id + '">تأیید و افزودن به لیست اصلی</button><button class="btn g" style="padding:2px 10px;font-size:12px" data-h="tno" data-v="' + t.id + '">رد کن</button></div></div>';
    }).join('');
  }
  function approve(id) {
    var t = (H.transfers || []).find(function (x) { return x.id === id; });
    if (!t) return;
    rpc('admin_transfer_decide', { p_id: id, p_status: 'approved' }).then(function () {
      var c = Object.assign({}, t.item || {});
      ['code', 'st', 'proposed', 'id', 'off', 'ph'].forEach(function (k) { delete c[k]; });
      c.note = (c.note ? c.note + '\n' : '') + 'ثبت‌شده توسط عضو ' + t.member;
      c.cat = c.cat || 'A';
      if (t.kind === 'file') { c.size = +c.size || 0; c.price = +c.price || 0; addF(c); }
      else { c.budget = c.bmax ? 'تا ' + fa(c.bmax) + ' تومان' : ''; addM(c); }
      cache.ts = 0; H.transfers = (H.transfers || []).filter(function (x) { return x.id !== id; }); cache.transfers = H.transfers;
      render(); draw(); msg('به لیست اصلی اضافه شد.');
    }).catch(fail);
  }
  function reject(id) {
    rpc('admin_transfer_decide', { p_id: id, p_status: 'rejected' }).then(function () {
      cache.ts = 0; H.transfers = (H.transfers || []).filter(function (x) { return x.id !== id; }); cache.transfers = H.transfers; draw();
    }).catch(fail);
  }

  /* ---------- کلیک‌ها ---------- */
  function onClick(e) {
    var b = e.target.closest('[data-h]');
    if (!b) return;
    var a = b.dataset.h, v = b.dataset.v;
    if (b.tagName === 'SELECT') return;
    if (a === 'close') { var el = document.getElementById('hub'); if (el) el.remove(); render(); }
    else if (a === 'tab') { H.tab = v; H.view = null; draw(); load(); }
    else if (a === 'view') openView(v);
    else if (a === 'back') { H.view = null; body(); }
    else if (a === 'vtab') { H.vtab = v; body(); }
    else if (a === 'assign') assignDialog(v);
    else if (a === 'perms') permsDialog(v);
    else if (a === 'toggle') toggle(v);
    else if (a === 'tnote') {
      var ta = document.getElementById('hn-' + v);
      if (!ta || !ta.value.trim()) return;
      rpc('admin_task_note', { p_id: v, p_body: ta.value.trim() }).then(tasksReload).catch(fail);
    }
    else if (a === 'tstatus') { var p = v.split('|'); rpc('admin_task_update', { p_id: p[0], p_status: p[1], p_title: null, p_desc: null, p_due: null }).then(tasksReload).catch(fail); }
    else if (a === 'tdel') form('این کار حذف شود؟', [], function () { rpc('admin_task_delete', { p_id: v }).then(tasksReload).catch(fail); }, 'بله، حذف شود');
    else if (a === 'tok') approve(v);
    else if (a === 'tno') reject(v);
  }
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.dataset || (t.dataset.h !== 'fm' && t.dataset.h !== 'fs')) return;
    if (t.dataset.h === 'fm') H.fm = t.value; else H.fs = t.value;
    H.tasks = null; load();
  });

  /* ---------- ورودی‌ها در برنامه ---------- */
  var on = window.noteBlk;
  window.noteBlk = function (k, code, note) {
    var b = on(k, code, note);
    if (!S.admin || (k !== 'f' && k !== 'm')) return b;
    return b + '<div style="margin-top:8px"><button class="btn g" style="padding:2px 10px;font-size:12px" onclick="assignFrom(\'' + k + '\',\'' + code + '\')">ارجاع به مشاور</button></div>';
  };
  var os = window.setV;
  window.setV = function () {
    var h = os();
    var mk = '<div class="card"><b>رمز مدیر</b>', i = h.indexOf(mk);
    if (i < 0) return h;
    var card = '<div class="card"><b>مرکز مدیریت اعضا و کارها</b><div class="note">آمار و دسترسی هر عضو، دیدن فایل‌ها و مشتری‌هایشان، ارجاع کار و تأیید پیشنهادها.</div><div style="margin-top:10px"><button class="btn" onclick="openHub(\'m\')">باز کردن</button></div></div>';
    return h.slice(0, i) + card + h.slice(i);
  };

  /* ---------- داشبورد: کارهای عقب‌افتاده و پیشنهادها ---------- */
  function refresh() {
    if (Date.now() - cache.ts < 60000) return;
    cache.ts = Date.now();
    Promise.all([rpc('admin_tasks', { p_member: '', p_status: '' }), rpc('admin_transfers', { p_status: 'pending' })]).then(function (r) {
      var a = Array.isArray(r[0]) ? r[0] : [], b = Array.isArray(r[1]) ? r[1] : [];
      var sig = JSON.stringify([a.map(function (x) { return x.id + x.status + x.updated; }), b.map(function (x) { return x.id; })]);
      if (sig !== cache.sig) { cache.tasks = a; cache.transfers = b; cache.sig = sig; if (S.tab === 'dash') render(); }
    }).catch(function () {});
  }
  var od = window.dash;
  window.dash = function () {
    var h = od();
    if (!S.admin) return h;
    refresh();
    var lt = cache.tasks.filter(late), tr = cache.transfers.length;
    if (!lt.length && !tr) return h;
    var card = '<div class="sec">مشاورها</div><div class="card warn">' +
      lt.map(function (t) { return '<div class="mu" style="margin:4px 0">⏰ ' + esc(t.member) + ' · ' + esc(t.title) + ' · مهلت: ' + dt(t.due) + '</div>'; }).join('') +
      (tr ? '<div class="mu" style="margin:4px 0">📥 ' + fa(tr) + ' پیشنهاد فایل یا مشتری در انتظار تأیید توست</div>' : '') +
      '<div style="margin-top:8px"><button class="btn" onclick="openHub(\'' + (lt.length ? 't' : 'p') + '\')">باز کردن مرکز مدیریت</button></div></div>';
    var mk2 = '<div class="sec">وضعیت دسته‌ها</div>', i = h.indexOf(mk2);
    return i < 0 ? h + card : h.slice(0, i) + card + h.slice(i);
  };
})();
