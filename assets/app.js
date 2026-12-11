/* 땅끝농원 강우원 컨트롤 타워
   data.json 하나만 새로 올리면 화면이 바뀝니다. */
(function () {
  'use strict';

  /* 입장 PIN 1436의 SHA-256 값입니다. */
  var PIN_HASH = '40dd2b010d461c24e48783a18bd6d051d7e24c8b32079bb913a27860f83295e9';

  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  var started = false;
  var DATA = null;
  var currentView = 'home';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    var text = String(url || '');
    return /^https:\/\//i.test(text) ? text : '#';
  }

  /* ───────────── 날짜·시간 ───────────── */

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function parseDay(text) {
    var parts = String(text || '').split('-');
    if (parts.length !== 3) return null;
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function dayDiff(day) {
    var base = startOfDay(new Date());
    return Math.round((startOfDay(day) - base) / 86400000);
  }

  function formatFullDate(date) {
    return date.getFullYear() + '년 ' + (date.getMonth() + 1) + '월 ' + date.getDate() + '일 ' +
      WEEKDAYS[date.getDay()] + '요일';
  }

  function formatMonthDay(date) {
    return (date.getMonth() + 1) + '월 ' + date.getDate() + '일';
  }

  function friendlyDay(text) {
    var day = parseDay(text);
    if (!day) return text || '';
    var diff = dayDiff(day);
    if (diff === 0) return '오늘';
    if (diff === 1) return '내일';
    if (diff === 2) return '모레';
    return formatMonthDay(day) + ' (' + WEEKDAYS[day.getDay()] + ')';
  }

  function friendlyTime(hhmm) {
    var parts = String(hhmm || '').split(':');
    var hour = Number(parts[0]);
    var minute = Number(parts[1] || 0);
    if (isNaN(hour)) return String(hhmm || '');
    var period;
    if (hour < 6) period = '새벽';
    else if (hour < 9) period = '아침';
    else if (hour < 12) period = '오전';
    else if (hour === 12) period = '낮';
    else if (hour < 18) period = '오후';
    else if (hour < 21) period = '저녁';
    else period = '밤';
    var hour12 = hour % 12;
    if (hour12 === 0) hour12 = 12;
    var text = period + ' ' + hour12 + '시';
    if (minute) text += ' ' + minute + '분';
    return text;
  }

  function greeting() {
    var hour = new Date().getHours();
    if (hour < 5) return '늦은 시간입니다';
    if (hour < 11) return '좋은 아침입니다';
    if (hour < 17) return '좋은 오후입니다';
    if (hour < 22) return '좋은 저녁입니다';
    return '오늘도 수고 많으셨습니다';
  }

  function dDayText(due) {
    var day = parseDay(due);
    if (!day) return '';
    var diff = dayDiff(day);
    if (diff === 0) return '오늘';
    if (diff > 0) return 'D-' + diff;
    return Math.abs(diff) + '일 지남';
  }

  /* ───────────── 테마 ───────────── */

  function effectiveDark() {
    var theme = document.documentElement.dataset.theme;
    if (theme === 'dark') return true;
    if (theme === 'light') return false;
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function paintThemeIcon() {
    var icon = $('#theme-ico');
    if (!icon) return;
    icon.textContent = effectiveDark() ? '☀️' : '🌙';
    var button = $('#theme-toggle');
    if (button) button.setAttribute('aria-label', effectiveDark() ? '밝은 화면으로 보기' : '어두운 화면으로 보기');
  }

  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem('ct-theme'); } catch (err) { saved = null; }
    document.documentElement.dataset.theme = saved || 'auto';
    paintThemeIcon();
    var button = $('#theme-toggle');
    if (button) {
      button.addEventListener('click', function () {
        var next = effectiveDark() ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem('ct-theme', next); } catch (err) { /* 저장이 막혀도 화면은 바뀝니다 */ }
        paintThemeIcon();
      });
    }
    if (window.matchMedia) {
      var query = window.matchMedia('(prefers-color-scheme: dark)');
      var listener = function () { if (document.documentElement.dataset.theme === 'auto') paintThemeIcon(); };
      if (query.addEventListener) query.addEventListener('change', listener);
      else if (query.addListener) query.addListener(listener);
    }
  }

  /* ───────────── 잠금 ───────────── */

  function sha256Hex(text) {
    if (!window.crypto || !window.crypto.subtle) return Promise.reject(new Error('no-subtle'));
    var bytes = new TextEncoder().encode(text);
    return window.crypto.subtle.digest('SHA-256', bytes).then(function (buffer) {
      return Array.prototype.map.call(new Uint8Array(buffer), function (byte) {
        return byte.toString(16).padStart(2, '0');
      }).join('');
    });
  }

  function initLock() {
    var screen = $('#lock-screen');
    var app = $('#app');
    var dots = $$('#pin-dots span');
    var message = $('#lock-msg');
    var pin = '';
    var checking = false;

    function paint() {
      dots.forEach(function (dot, index) {
        dot.classList.toggle('on', index < pin.length);
      });
    }

    function unlock() {
      try { sessionStorage.setItem('ct-unlocked', '1'); } catch (err) { /* 저장이 막히면 이번 화면만 엽니다 */ }
      screen.hidden = true;
      app.hidden = false;
      pin = '';
      paint();
      message.textContent = '';
      window.scrollTo(0, 0);
      startApp();
    }

    function lock() {
      try { sessionStorage.removeItem('ct-unlocked'); } catch (err) { /* 무시 */ }
      app.hidden = true;
      screen.hidden = false;
      pin = '';
      paint();
      message.textContent = '';
      window.scrollTo(0, 0);
      var first = $('#keypad button');
      if (first) first.focus({ preventScroll: true });
    }

    function messageForNoCrypto() {
      return '이 화면은 인터넷 주소(https)로 열어 주세요.';
    }

    function check() {
      checking = true;
      sha256Hex(pin).then(function (hash) {
        checking = false;
        if (hash === PIN_HASH) {
          unlock();
        } else {
          message.textContent = '번호가 맞지 않습니다. 다시 눌러 주세요.';
          screen.classList.add('shake');
          window.setTimeout(function () { screen.classList.remove('shake'); }, 450);
          pin = '';
          paint();
        }
      }).catch(function () {
        checking = false;
        message.textContent = messageForNoCrypto();
        pin = '';
        paint();
      });
    }

    $('#keypad').addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (!button || checking) return;
      var key = button.dataset.key;
      if (key === 'del') {
        pin = pin.slice(0, -1);
        paint();
        message.textContent = '';
        return;
      }
      if (!/^\d$/.test(key) || pin.length >= 4) return;
      pin += key;
      message.textContent = '';
      paint();
      if (pin.length === 4) check();
    });

    $('#lock-btn').addEventListener('click', lock);

    var unlocked = false;
    try { unlocked = sessionStorage.getItem('ct-unlocked') === '1'; } catch (err) { unlocked = false; }
    if (unlocked) unlock();
  }

  /* ───────────── 메뉴 ───────────── */

  function showView(name) {
    currentView = name;
    var views = $$('.view');
    views.forEach(function (view) {
      view.hidden = view.dataset.view !== name;
    });
    $$('#tabbar button, .sidebar button').forEach(function (button) {
      if (button.dataset.view === name) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (DATA) renderAll();
  }

  function initNav() {
    $$('#tabbar button, .sidebar button').forEach(function (button) {
      button.addEventListener('click', function () { showView(button.dataset.view); });
    });
    $('#brand').addEventListener('click', function () { showView('home'); });
  }

  /* ───────────── 자료 읽기 ───────────── */

  function loadData() {
    return fetch('./data.json?t=' + Date.now(), { cache: 'no-store' }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    });
  }

  function showLoadError(error) {
    var box = $('#load-error');
    var loading = $('#loading');
    if (loading) loading.hidden = true;
    if (!box) return;
    box.hidden = false;
    box.innerHTML = '최신 자료를 불러오지 못했습니다.<br>' +
      '<span style="font-weight:600">(' + esc(error && error.message ? error.message : '알 수 없는 문제') + ')</span><br>' +
      '<button type="button" class="btn" id="retry-btn" style="margin-top:14px">다시 불러오기</button>';
    var retry = $('#retry-btn');
    if (retry) retry.addEventListener('click', function () { window.location.reload(); });
  }

  /* ───────────── 공통 조각 ───────────── */

  function attributionHtml(weather) {
    var attr = (weather && weather.attribution) || {};
    var weatherLink = '<a href="' + esc(safeUrl(attr.weatherUrl)) + '" target="_blank" rel="noopener noreferrer">' +
      '&#xF8FF; ' + esc(attr.weatherLabel || 'Weather') + '</a>';
    var airLink = '<a href="' + esc(safeUrl(attr.airUrl)) + '" target="_blank" rel="noopener noreferrer">' +
      esc(attr.airLabel || 'AirKorea') + '</a>';
    return '<p class="attribution">날씨 ' + weatherLink + ' · 대기질 ' + airLink + '</p>';
  }

  function weatherCardHtml(weather) {
    if (!weather || !weather.now) return '<div class="empty">날씨 자료가 없습니다.</div>';
    var now = weather.now;
    var today = weather.today || {};
    var air = weather.air || {};
    var rows = [];

    if (today.high != null && today.low != null) {
      rows.push(['오늘 기온', '최고 ' + today.high + '° · 최저 ' + today.low + '°']);
    }
    if (now.feels != null) rows.push(['체감 온도', now.feels + '°']);
    if (now.wind != null) rows.push(['바람', (now.windDir || '') + ' ' + now.wind + 'km/h']);
    if (now.humidity != null) rows.push(['습도', now.humidity + '%']);
    if (today.sunrise && today.sunset) rows.push(['해 뜨는 때 · 지는 때', today.sunrise + ' · ' + today.sunset]);
    if (air.pm10 != null) rows.push(['미세먼지', (air.pm10Grade || '') + ' ' + air.pm10]);
    if (air.pm25 != null) rows.push(['초미세먼지', (air.pm25Grade || '') + ' ' + air.pm25]);

    return '' +
      '<div class="card-head"><span class="ico" aria-hidden="true">🌤️</span><h3>' + esc(weather.place || '해남') + ' 날씨</h3></div>' +
      '<div class="wx-now">' +
        '<span class="wx-icon" aria-hidden="true">' + esc(now.icon || '🌤️') + '</span>' +
        '<div>' +
          '<div class="wx-temp">' + esc(now.temp) + '<sup>°</sup></div>' +
          '<div class="wx-cond">' + esc(now.condition || '') + '</div>' +
        '</div>' +
      '</div>' +
      '<dl class="wx-rows">' +
        rows.map(function (row) {
          return '<div class="wx-row"><dt>' + esc(row[0]) + '</dt><dd>' + esc(row[1]) + '</dd></div>';
        }).join('') +
      '</dl>' +
      (air.station ? '<p class="note">대기질은 ' + esc(air.station) + ' 측정소 기준입니다.</p>' : '') +
      attributionHtml(weather);
  }

  function eventsForDay(dateStr) {
    var items = (DATA && DATA.calendar && DATA.calendar.items) || [];
    return items.filter(function (item) { return item.date === dateStr; });
  }

  function todayKey() {
    var now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  }

  function isRunningNow(item) {
    if (!item || item.date !== todayKey() || !item.start) return false;
    var now = new Date();
    var minutes = now.getHours() * 60 + now.getMinutes();
    var start = item.start.split(':');
    var end = (item.end || item.start).split(':');
    var from = Number(start[0]) * 60 + Number(start[1] || 0);
    var to = Number(end[0]) * 60 + Number(end[1] || 0);
    return minutes >= from && minutes < to;
  }

  function eventHtml(item, options) {
    var opts = options || {};
    var timeText = '';
    if (item.start) {
      timeText = friendlyTime(item.start);
      if (item.end) timeText += ' ~ ' + friendlyTime(item.end);
    } else {
      timeText = '온종일';
    }
    var running = isRunningNow(item);
    return '' +
      '<div class="event' + (running ? ' is-now' : '') + '">' +
        (opts.showDay ? '<div class="ev-when">' + esc(friendlyDay(item.date)) + '</div>' : '') +
        '<div class="ev-when">' + esc(timeText) + (running ? ' · 지금' : '') + '</div>' +
        '<div class="ev-title">' + esc(item.title || '(제목 없음)') + '</div>' +
        (item.note ? '<div class="ev-note">' + esc(item.note) + '</div>' : '') +
      '</div>';
  }

  function todoChip(todo) {
    if (!todo.due) return '';
    var text = dDayText(todo.due);
    if (!text) return '';
    var urgent = dayDiff(parseDay(todo.due)) <= 3;
    return '<span class="chip ' + (urgent ? 'accent' : '') + '">' + esc(text) + '</span>';
  }

  function isTodoDone(id) {
    try { return localStorage.getItem('ct-todo:' + id) === '1'; } catch (err) { return false; }
  }

  function todoHtml(todo, compact) {
    var done = isTodoDone(todo.id);
    if (compact) {
      return '' +
        '<div class="event">' +
          '<div class="ev-title">' + esc(todo.title) + '</div>' +
          (todo.detail ? '<div class="ev-note">' + esc(todo.detail) + '</div>' : '') +
          (todo.due ? '<div class="ev-when">' + esc(dDayText(todo.due)) + '</div>' : '') +
        '</div>';
    }
    return '' +
      '<div class="todo' + (done ? ' done' : '') + '">' +
        '<button type="button" class="todo-check" role="checkbox" aria-checked="' + (done ? 'true' : 'false') + '"' +
          ' data-todo="' + esc(todo.id) + '" aria-label="' + esc(todo.title) + ' 끝냄 표시">' +
          (done ? '✓' : '') +
        '</button>' +
        '<div class="todo-body">' +
          '<div class="todo-title">' + esc(todo.title) + '</div>' +
          (todo.detail ? '<div class="todo-detail">' + esc(todo.detail) + '</div>' : '') +
          '<div class="todo-meta">' + todoChip(todo) +
            (todo.tag ? '<span class="chip">' + esc(todo.tag) + '</span>' : '') +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function docIcon(type) {
    if (type === '폴더') return '📁';
    if (type === '문서') return '📄';
    if (type === '영상') return '🎬';
    return '📊';
  }

  function docHtml(doc) {
    var name = esc(doc.name || '(이름 없음)');
    var meta = [doc.type || '', doc.modifiedLabel ? doc.modifiedLabel + ' 수정' : ''].filter(Boolean).join(' · ');
    return '' +
      '<a class="doc" href="' + esc(safeUrl(doc.url)) + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="doc-ico" aria-hidden="true">' + docIcon(doc.type) + '</span>' +
        '<span class="doc-body">' +
          '<span class="doc-name">' + name + '</span>' +
          '<span class="doc-meta">' + esc(meta) + '</span>' +
        '</span>' +
        '<span class="doc-go" aria-hidden="true">열기 →</span>' +
      '</a>';
  }

  /* ───────────── 화면 그리기 ───────────── */

  function renderHome() {
    var view = $('.view[data-view="home"]');
    var weather = DATA.weather || {};
    var todayItems = eventsForDay(todayKey());
    var todos = (DATA.todos || []).filter(function (todo) { return !isTodoDone(todo.id); });
    var docs = (DATA.drive && DATA.drive.items) || [];
    var now = new Date();

    var scheduleHtml;
    if (todayItems.length) {
      scheduleHtml = todayItems.map(function (item) { return eventHtml(item); }).join('');
    } else {
      var upcoming = ((DATA.calendar && DATA.calendar.items) || []).filter(function (item) {
        var day = parseDay(item.date);
        return day && dayDiff(day) >= 0;
      }).slice(0, 1);
      scheduleHtml = '<div class="empty">오늘은 달력에 적힌 일정이 없습니다.</div>' +
        (upcoming.length ? '<p class="note">다음 일정: ' + esc(friendlyDay(upcoming[0].date)) + ' ' +
          esc(friendlyTime(upcoming[0].start || '')) + ' · ' + esc(upcoming[0].title) + '</p>' : '');
    }

    var quickChips = '';
    if (weather.now) {
      quickChips += '<span class="chip accent">' + esc(weather.now.icon || '') + ' ' +
        esc(weather.now.temp) + '° · ' + esc(weather.now.condition || '') + '</span>';
    }
    if (weather.air && weather.air.pm10Grade) {
      quickChips += '<span class="chip green">미세먼지 ' + esc(weather.air.pm10Grade) + '</span>';
    }
    if (todayItems.length) {
      quickChips += '<span class="chip sky">오늘 일정 ' + todayItems.length + '개</span>';
    }

    view.innerHTML = '' +
      '<div class="hero">' +
        '<h2 class="greet">' + esc(greeting()) + ', ' + esc((DATA.owner && DATA.owner.name) || '') + ' 님</h2>' +
        '<p class="dateline">' + esc(formatFullDate(now)) + '</p>' +
        '<div class="hero-line">' + quickChips + '</div>' +
      '</div>' +

      '<div class="cards two">' +
        '<article class="card">' + weatherCardHtml(weather) + '</article>' +

        '<article class="card">' +
          '<div class="card-head"><span class="ico" aria-hidden="true">📅</span><h3>오늘 일정</h3>' +
            '<a class="card-link" href="#calendar" data-go="calendar">전체 보기</a></div>' +
          scheduleHtml +
        '</article>' +

        '<article class="card">' +
          '<div class="card-head"><span class="ico" aria-hidden="true">✅</span><h3>챙길 일</h3>' +
            '<a class="card-link" href="#farm" data-go="farm">전체 보기</a></div>' +
          (todos.length
            ? todos.slice(0, 3).map(function (todo) { return todoHtml(todo, true); }).join('')
            : '<div class="empty">챙길 일을 모두 마쳤습니다.</div>') +
        '</article>' +

        '<article class="card">' +
          '<div class="card-head"><span class="ico" aria-hidden="true">📄</span><h3>최근 문서·시트</h3>' +
            '<a class="card-link" href="#docs" data-go="docs">전체 보기</a></div>' +
          (docs.length
            ? docs.slice(0, 3).map(docHtml).join('')
            : '<div class="empty">문서 목록이 없습니다.</div>') +
        '</article>' +
      '</div>' +

      '<article class="card" style="margin-top:16px">' +
        '<div class="card-head"><span class="ico" aria-hidden="true">🗓️</span><h3>이번 주 날씨</h3></div>' +
        '<div class="week">' + weekHtml() + '</div>' +
      '</article>';
  }

  function weekHtml() {
    var days = (DATA.weather && DATA.weather.days) || [];
    var today = todayKey();
    return days.slice(0, 7).map(function (day) {
      var isToday = day.date === today;
      return '' +
        '<div class="week-day' + (isToday ? ' today' : '') + '">' +
          '<div class="wd-name">' + esc(day.weekday || '') + (isToday ? ' · 오늘' : '') + '</div>' +
          '<div class="wd-icon" aria-hidden="true">' + esc(day.icon || '') + '</div>' +
          '<div class="wd-temp">' + esc(day.high) + '° <span style="font-weight:600">/ ' + esc(day.low) + '°</span></div>' +
          '<div class="wd-sub">' + esc(day.condition || '') + '</div>' +
        '</div>';
    }).join('');
  }

  function renderCalendar() {
    var view = $('.view[data-view="calendar"]');
    var calendar = DATA.calendar || {};
    var items = (calendar.items || []).slice().sort(function (a, b) {
      return String(a.date + (a.start || '')).localeCompare(String(b.date + (b.start || '')));
    });

    var groups = {};
    var order = [];
    items.forEach(function (item) {
      if (!groups[item.date]) { groups[item.date] = []; order.push(item.date); }
      groups[item.date].push(item);
    });

    var listHtml = order.length
      ? order.map(function (date) {
          var diff = dayDiff(parseDay(date));
          var suffix = diff === 0 ? ' · <span class="today-tag">오늘</span>' : diff === 1 ? ' · 내일' : '';
          return '' +
            '<div class="day-group">' +
              '<div class="day-label">' + esc(friendlyDay(date)) + suffix + '</div>' +
              groups[date].map(function (item) { return eventHtml(item); }).join('') +
            '</div>';
        }).join('')
      : '<div class="empty">이 기간에 달력에 적힌 일정이 없습니다.</div>';

    view.innerHTML = '' +
      '<h2 class="page-title">캘린더</h2>' +
      '<p class="page-desc">앞으로 2주 일정입니다' + (calendar.rangeLabel ? ' (' + esc(calendar.rangeLabel) + ')' : '') + '.</p>' +
      '<article class="card">' + listHtml +
        '<p class="note">해수다 모임은 보통 금요일 저녁 7시입니다. 달력에 없는 날은 아직 등록되지 않은 날입니다.</p>' +
        '<p style="margin-top:14px"><a class="btn" href="https://calendar.google.com/calendar/u/0/r" target="_blank" rel="noopener noreferrer">구글 캘린더 열기</a></p>' +
      '</article>';
  }

  function renderDocs() {
    var view = $('.view[data-view="docs"]');
    var items = (DATA.drive && DATA.drive.items) || [];
    view.innerHTML = '' +
      '<h2 class="page-title">문서·시트</h2>' +
      '<p class="page-desc">구글 로그인이 필요한 링크입니다.</p>' +
      '<article class="card">' +
        (items.length ? items.map(docHtml).join('') : '<div class="empty">문서 목록이 없습니다.</div>') +
        '<p style="margin-top:16px"><a class="btn" href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener noreferrer">구글 드라이브 열기</a></p>' +
      '</article>';
  }

  function renderFarm() {
    var view = $('.view[data-view="farm"]');
    var todos = (DATA.todos || []).slice();
    var groups = {};
    var order = [];
    todos.forEach(function (todo) {
      var name = todo.group || '할 일';
      if (!groups[name]) { groups[name] = []; order.push(name); }
      groups[name].push(todo);
    });

    var body = order.length
      ? order.map(function (name) {
          return '<div class="group-title">' + esc(name) + '</div>' +
            groups[name].map(function (todo) { return todoHtml(todo, false); }).join('');
        }).join('')
      : '<div class="empty">챙길 일이 없습니다.</div>';

    view.innerHTML = '' +
      '<h2 class="page-title">농원·할일</h2>' +
      '<p class="page-desc">' + esc((DATA.owner && DATA.owner.farm) || '') + '에서 챙길 일입니다.</p>' +
      '<article class="card">' + body +
        '<p class="note">체크 표시는 이 기기의 화면에만 남습니다.</p>' +
      '</article>';
  }

  function renderFooter() {
    var footer = $('#footer-inner');
    if (!footer) return;
    var attr = (DATA.weather && DATA.weather.attribution) || {};
    var links = '';
    if (attr.weatherUrl) {
      links += '<a href="' + esc(safeUrl(attr.weatherUrl)) + '" target="_blank" rel="noopener noreferrer">&#xF8FF; Weather</a>';
    }
    if (attr.airUrl) {
      links += (links ? ' · ' : '') + '<a href="' + esc(safeUrl(attr.airUrl)) + '" target="_blank" rel="noopener noreferrer">' +
        esc(attr.airLabel || 'AirKorea') + '</a>';
    }
    footer.innerHTML = '' +
      '<div>마지막 업데이트: ' + esc(DATA.updatedLabel || DATA.updatedAt || '') + '</div>' +
      (links ? '<div>날씨 자료: ' + links + '</div>' : '') +
      '<div>땅끝농원 · 이 화면은 검색에 나오지 않습니다.</div>';
  }

  function renderAll() {
    if (!DATA) return;
    renderHome();
    renderCalendar();
    renderDocs();
    renderFarm();
    renderFooter();
    $$('.view').forEach(function (view) {
      view.hidden = view.dataset.view !== currentView;
    });
    var loading = $('#loading');
    if (loading) loading.hidden = true;
  }

  /* ───────────── 할 일 체크 ───────────── */

  function initTodoToggle() {
    var main = $('#main');
    if (!main) return;
    main.addEventListener('click', function (event) {
      var button = event.target.closest('.todo-check');
      if (!button) return;
      var id = button.dataset.todo;
      var next = button.getAttribute('aria-checked') !== 'true';
      try { localStorage.setItem('ct-todo:' + id, next ? '1' : '0'); } catch (err) { /* 저장이 막혀도 이번 화면은 바뀝니다 */ }
      renderAll();
    });
    document.addEventListener('click', function (event) {
      var link = event.target.closest('[data-go]');
      if (!link) return;
      event.preventDefault();
      showView(link.dataset.go);
    });
  }

  /* ───────────── 시작 ───────────── */

  function startApp() {
    if (started) return;
    started = true;
    initNav();
    initTodoToggle();
    showView('home');
    loadData().then(function (data) {
      DATA = data;
      var error = $('#load-error');
      if (error) error.hidden = true;
      renderAll();
    }).catch(showLoadError);
  }

  initTheme();
  initLock();
})();
