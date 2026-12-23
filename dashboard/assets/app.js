/*
 * Smart Inverter Monitoring dashboard.
 * Vanilla JS, no build step. Two real data sources:
 *   - http      : the ESP32-C6 gateway on your LAN (see firmware/)
 *   - supabase  : your own Supabase project (optional long-term history)
 * With neither configured the dashboard shows a setup message - there is no
 * demo mode and no fabricated data.
 */
(function () {
  'use strict';

  // --------------------------------------------------------------------------
  // Configuration
  // --------------------------------------------------------------------------
  var CFG = Object.assign({
    supabaseUrl: '',
    supabaseAnonKey: '',
    readingsTable: 'readings',
    summaryView: 'daily_summary',
    esp32BaseUrl: '',
    source: 'auto',
    refreshSeconds: 60,
    inverterRatedKw: 5
  }, window.SMART_INVERTER_CONFIG || {});

  // --------------------------------------------------------------------------
  // i18n
  // --------------------------------------------------------------------------
  var I18N = {
    en: {
      'app.name': 'Smart Inverter Monitoring',
      'nav.overview': 'Overview',
      'nav.details': 'Details',

      'flow.pv': 'PV',
      'flow.battery': 'Battery',
      'flow.grid': 'Grid',
      'flow.gridLoad': 'Grid Load',
      'flow.backupLoad': 'Backup Load',
      'flow.inverter': 'Inverter',
      'flow.totalLoad': 'Total Load',
      'flow.pvSub': 'Daily yield',
      'flow.gridSub': 'Imp {imp} · Exp {exp} kWh',
      'flow.gridLoadSub': 'Daily cons.',
      'flow.backupSub': 'Daily cons.',
      'flow.invSub': '{pct}% of {rated} kW',
      'flow.charging': 'Charging',
      'flow.discharging': 'Discharging',
      'flow.idle': 'Idle',
      'flow.importing': 'Importing',
      'flow.exporting': 'Exporting',

      'ops.title': 'Operating Data',
      'period.day': 'Day',
      'period.month': 'Month',
      'period.year': 'Year',
      'period.lifetime': 'Lifetime',

      'stats.pv': 'PV',
      'stats.inverter': 'Inverter',
      'stats.ac': 'AC Coupled',
      'stats.consumption': 'Daily Consumption',
      'stats.gridLoad': 'Daily Grid Load',
      'stats.backup': 'Daily Backup Load',

      'chart.title': 'Power',
      'chart.hint': 'Grid: -Import / +Export',
      'chart.rangeHint': 'Daily energy (kWh)',

      'details.latest': 'Latest reading',
      'details.connection': 'Connection',
      'details.summary': 'Daily summary',

      'state.loading': 'Loading…',
      'state.error': 'Could not load data',
      'state.retry': 'Try again',
      'state.empty': 'No data for this period',
      'state.setupTitle': 'Gateway not configured',
      'state.setupBody': 'Set esp32BaseUrl or supabaseUrl in dashboard/config.js.',
      'empty.title': 'No data for this period',
      'empty.body': 'The inverter has not uploaded readings in this window.',

      'conn.setup': 'Not configured',
      'conn.live': 'Live',
      'conn.loading': 'Connecting…',
      'conn.error': 'Offline',

      'field.ts': 'Time',
      'field.pv_power_w': 'PV power',
      'field.grid_power_w': 'Grid power',
      'field.battery_power_w': 'Battery power',
      'field.load_power_w': 'Grid load power',
      'field.backup_load_w': 'Backup load power',
      'field.inverter_power_w': 'Inverter output',
      'field.battery_soc': 'Battery SOC',
      'field.battery_voltage': 'Battery voltage',
      'field.pv_daily_kwh': 'PV today',
      'field.grid_import_daily_kwh': 'Grid import today',
      'field.grid_export_daily_kwh': 'Grid export today',
      'field.load_daily_kwh': 'Grid load today',
      'field.backup_daily_kwh': 'Backup today',

      'summary.day': 'Day',
      'summary.pv': 'PV',
      'summary.load': 'Grid load',
      'summary.backup': 'Backup',
      'summary.import': 'Import',
      'summary.export': 'Export',

      'details.source': 'Source',
      'details.endpoint': 'Endpoint',
      'details.refresh': 'Refresh',
      'details.updated': 'Last update',

      'time.now': 'just now',
      'time.minAgo': '{n} min ago',
      'time.hourAgo': '{n} h ago',

      'footer.text': 'DIY project · No manufacturer cloud · Your data stays yours',
      'footer.version': 'v1.0'
    },
    bn: {
      'app.name': 'স্মার্ট ইনভার্টার মনিটরিং',
      'nav.overview': 'সারসংক্ষেপ',
      'nav.details': 'বিস্তারিত',

      'flow.pv': 'সোলার',
      'flow.battery': 'ব্যাটারি',
      'flow.grid': 'গ্রিড',
      'flow.gridLoad': 'গ্রিড লোড',
      'flow.backupLoad': 'ব্যাকআপ লোড',
      'flow.inverter': 'ইনভার্টার',
      'flow.totalLoad': 'মোট লোড',
      'flow.pvSub': 'দৈনিক উৎপাদন',
      'flow.gridSub': 'আমদানি {imp} · রপ্তানি {exp} kWh',
      'flow.gridLoadSub': 'দৈনিক ব্যবহার',
      'flow.backupSub': 'দৈনিক ব্যবহার',
      'flow.invSub': '{rated} kW-এর {pct}%',
      'flow.charging': 'চার্জিং',
      'flow.discharging': 'ডিসচার্জিং',
      'flow.idle': 'নিষ্ক্রিয়',
      'flow.importing': 'আমদানি',
      'flow.exporting': 'রপ্তানি',

      'ops.title': 'অপারেটিং ডেটা',
      'period.day': 'দিন',
      'period.month': 'মাস',
      'period.year': 'বছর',
      'period.lifetime': 'সর্বমোট',

      'stats.pv': 'সোলার',
      'stats.inverter': 'ইনভার্টার',
      'stats.ac': 'এসি কাপলড',
      'stats.consumption': 'দৈনিক ব্যবহার',
      'stats.gridLoad': 'দৈনিক গ্রিড লোড',
      'stats.backup': 'দৈনিক ব্যাকআপ লোড',

      'chart.title': 'পাওয়ার',
      'chart.hint': 'গ্রিড: -আমদানি / +রপ্তানি',
      'chart.rangeHint': 'দৈনিক শক্তি (kWh)',

      'details.latest': 'সর্বশেষ রিডিং',
      'details.connection': 'সংযোগ',
      'details.summary': 'দৈনিক সারসংক্ষেপ',

      'state.loading': 'লোড হচ্ছে…',
      'state.error': 'ডেটা লোড করা যায়নি',
      'state.retry': 'আবার চেষ্টা করুন',
      'state.empty': 'এই সময়ের কোনো ডেটা নেই',
      'state.setupTitle': 'গেটওয়ে কনফিগার করা হয়নি',
      'state.setupBody': 'dashboard/config.js-এ esp32BaseUrl বা supabaseUrl সেট করুন।',
      'empty.title': 'এই সময়ের কোনো ডেটা নেই',
      'empty.body': 'এই সময়ে ইনভার্টার থেকে কোনো রিডিং আসেনি।',

      'conn.setup': 'কনফিগার হয়নি',
      'conn.live': 'লাইভ',
      'conn.loading': 'সংযোগ হচ্ছে…',
      'conn.error': 'অফলাইন',

      'field.ts': 'সময়',
      'field.pv_power_w': 'সোলার পাওয়ার',
      'field.grid_power_w': 'গ্রিড পাওয়ার',
      'field.battery_power_w': 'ব্যাটারি পাওয়ার',
      'field.load_power_w': 'গ্রিড লোড পাওয়ার',
      'field.backup_load_w': 'ব্যাকআপ লোড পাওয়ার',
      'field.inverter_power_w': 'ইনভার্টার আউটপুট',
      'field.battery_soc': 'ব্যাটারি চার্জ',
      'field.battery_voltage': 'ব্যাটারি ভোল্টেজ',
      'field.pv_daily_kwh': 'আজকের সোলার',
      'field.grid_import_daily_kwh': 'আজকের আমদানি',
      'field.grid_export_daily_kwh': 'আজকের রপ্তানি',
      'field.load_daily_kwh': 'আজকের গ্রিড লোড',
      'field.backup_daily_kwh': 'আজকের ব্যাকআপ',

      'summary.day': 'দিন',
      'summary.pv': 'সোলার',
      'summary.load': 'গ্রিড লোড',
      'summary.backup': 'ব্যাকআপ',
      'summary.import': 'আমদানি',
      'summary.export': 'রপ্তানি',

      'details.source': 'সোর্স',
      'details.endpoint': 'এন্ডপয়েন্ট',
      'details.refresh': 'রিফ্রেশ',
      'details.updated': 'সর্বশেষ আপডেট',

      'time.now': 'এইমাত্র',
      'time.minAgo': '{n} মিনিট আগে',
      'time.hourAgo': '{n} ঘণ্টা আগে',

      'footer.text': 'ডিআইওয়াই প্রজেক্ট · প্রস্তুতকারকের ক্লাউড নেই · ডেটা আপনারই',
      'footer.version': 'v1.0'
    }
  };

  var lang = 'en';
  try {
    var savedLang = localStorage.getItem('smart-inverter.lang');
    if (savedLang === 'en' || savedLang === 'bn') lang = savedLang;
    else if ((navigator.language || '').toLowerCase().indexOf('bn') === 0) lang = 'bn';
  } catch (e) { /* storage blocked */ }

  function t(key, vars) {
    var dict = I18N[lang] || I18N.en;
    var text = dict[key];
    if (text === undefined) text = I18N.en[key];
    if (text === undefined) return key;
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        text = text.split('{' + k + '}').join(String(vars[k]));
      });
    }
    return text;
  }

  // --------------------------------------------------------------------------
  // Formatting
  // --------------------------------------------------------------------------
  var nfCache = {};
  function locale() { return lang === 'bn' ? 'bn-BD' : 'en-US'; }
  function dateLocale() { return lang === 'bn' ? 'bn-BD' : 'en-GB'; }

  function nf(max, min) {
    var key = max + ':' + min;
    if (!nfCache[key]) {
      nfCache[key] = new Intl.NumberFormat(locale(), {
        maximumFractionDigits: max,
        minimumFractionDigits: min
      });
    }
    return nfCache[key];
  }

  function num(v, max, min) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    return nf(max === undefined ? 1 : max, min || 0).format(v);
  }

  function powerText(watts) {
    var w = Math.abs(watts || 0);
    return num(w / 1000, 2, 2) + ' kW';
  }

  function energyText(kwh) {
    return num(kwh || 0, 1) + ' kWh';
  }

  function fmtDate(d, opts) {
    return new Intl.DateTimeFormat(dateLocale(), opts).format(d);
  }

  function fmtClock(d) {
    return new Intl.DateTimeFormat(dateLocale(), { hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // --------------------------------------------------------------------------
  // Dates
  // --------------------------------------------------------------------------
  function dayStart(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); }
  function addMonths(d, n) { return new Date(d.getFullYear(), d.getMonth() + n, 1); }
  function addYears(d, n) { return new Date(d.getFullYear() + n, 0, 1); }
  function isoDate(d) {
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function periodRange(period, date) {
    var start = dayStart(date);
    if (period === 'day') return { from: start, to: addDays(start, 1) };
    if (period === 'month') return { from: new Date(start.getFullYear(), start.getMonth(), 1), to: new Date(start.getFullYear(), start.getMonth() + 1, 1) };
    if (period === 'year') return { from: new Date(start.getFullYear(), 0, 1), to: new Date(start.getFullYear() + 1, 0, 1) };
    return { from: new Date(2020, 0, 1), to: addDays(start, 1) };
  }

  // --------------------------------------------------------------------------
  // State
  // --------------------------------------------------------------------------
  var S = {
    view: 'overview',
    period: 'day',
    date: new Date(),
    loading: true,
    error: null,
    data: null,
    latest: null,
    lastUpdated: null,
    reqId: 0
  };

  var hiddenSeries = {};

  // --------------------------------------------------------------------------
  // Data sources
  // --------------------------------------------------------------------------
  var READING_FIELDS = [
    'ts', 'pv_power_w', 'grid_power_w', 'battery_power_w', 'load_power_w',
    'backup_load_w', 'inverter_power_w', 'battery_soc', 'battery_voltage',
    'pv_daily_kwh', 'grid_import_daily_kwh', 'grid_export_daily_kwh',
    'load_daily_kwh', 'backup_daily_kwh', 'ac_coupled_daily_kwh'
  ];

  var SUMMARY_FIELDS = [
    'day', 'pv_daily_kwh', 'grid_import_daily_kwh', 'grid_export_daily_kwh',
    'load_daily_kwh', 'backup_daily_kwh', 'ac_coupled_daily_kwh'
  ];

  function sourceName() {
    if (CFG.source === 'http') return 'http';
    if (CFG.source === 'supabase') return 'supabase';
    if (CFG.supabaseUrl) return 'supabase';
    if (CFG.esp32BaseUrl) return 'http';
    return 'unconfigured';
  }

  function zeroStats() {
    return { pv: 0, inverter: 0, ac: 0, consumption: 0, gridLoad: 0, backup: 0 };
  }

  function statsFromLatest(r) {
    if (!r) return zeroStats();
    var pv = r.pv_daily_kwh || 0;
    var ac = r.ac_coupled_daily_kwh || 0;
    var load = r.load_daily_kwh || 0;
    var backup = r.backup_daily_kwh || 0;
    return { pv: pv, inverter: pv + ac, ac: ac, consumption: load + backup, gridLoad: load, backup: backup };
  }

  function statsFromDaily(rows) {
    var stats = zeroStats();
    (rows || []).forEach(function (r) {
      stats.pv += r.pv_daily_kwh || 0;
      stats.ac += r.ac_coupled_daily_kwh || 0;
      stats.gridLoad += r.load_daily_kwh || 0;
      stats.backup += r.backup_daily_kwh || 0;
    });
    stats.inverter = stats.pv + stats.ac;
    stats.consumption = stats.gridLoad + stats.backup;
    return stats;
  }

  function dailyFromReadings(rows) {
    var byDay = {};
    (rows || []).forEach(function (r) {
      var d = dayStart(new Date(r.ts));
      var key = isoDate(d);
      var cur = byDay[key];
      if (!cur) {
        byDay[key] = { day: d, pv_daily_kwh: 0, grid_import_daily_kwh: 0, grid_export_daily_kwh: 0, load_daily_kwh: 0, backup_daily_kwh: 0, ac_coupled_daily_kwh: 0 };
        cur = byDay[key];
      }
      // Daily counters are cumulative: the maximum for the day is the day's total.
      cur.pv_daily_kwh = Math.max(cur.pv_daily_kwh, r.pv_daily_kwh || 0);
      cur.grid_import_daily_kwh = Math.max(cur.grid_import_daily_kwh, r.grid_import_daily_kwh || 0);
      cur.grid_export_daily_kwh = Math.max(cur.grid_export_daily_kwh, r.grid_export_daily_kwh || 0);
      cur.load_daily_kwh = Math.max(cur.load_daily_kwh, r.load_daily_kwh || 0);
      cur.backup_daily_kwh = Math.max(cur.backup_daily_kwh, r.backup_daily_kwh || 0);
      cur.ac_coupled_daily_kwh = Math.max(cur.ac_coupled_daily_kwh, r.ac_coupled_daily_kwh || 0);
    });
    return Object.keys(byDay).sort().map(function (k) { return byDay[k]; });
  }

  // --------------- ESP32 local HTTP source ------------------------------------
  function httpBase() { return (CFG.esp32BaseUrl || '').replace(/\/+$/, ''); }

  function getJson(url) {
    return fetch(url, { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  function httpPeriod(period, date, range) {
    var base = httpBase();
    return Promise.all([
      getJson(base + '/api/history?from=' + encodeURIComponent(range.from.toISOString()) + '&to=' + encodeURIComponent(range.to.toISOString())),
      getJson(base + '/api/telemetry')
    ]).then(function (out) {
      var history = out[0];
      var latest = out[1];
      var rows = Array.isArray(history) ? history : (history.readings || []);
      var daily = dailyFromReadings(rows);
      var stats = period === 'day' && latest ? statsFromLatest(latest) : statsFromDaily(daily);
      return {
        source: 'http', kind: period === 'day' ? 'day' : 'range', range: range,
        readings: rows, daily: daily, stats: stats, latest: latest
      };
    });
  }

  // --------------- Supabase source -------------------------------------------
  function sb(table, params) {
    var base = (CFG.supabaseUrl || '').replace(/\/+$/, '');
    var url = new URL(base + '/rest/v1/' + table);
    Object.keys(params).forEach(function (k) { url.searchParams.set(k, params[k]); });
    return fetch(url.toString(), {
      headers: {
        apikey: CFG.supabaseAnonKey,
        Authorization: 'Bearer ' + CFG.supabaseAnonKey
      },
      cache: 'no-store'
    }).then(function (res) {
      if (!res.ok) throw new Error('Supabase ' + res.status);
      return res.json();
    });
  }

  function supabasePeriod(period, date, range) {
    var readingsQ = sb(CFG.readingsTable, {
      select: READING_FIELDS.join(','),
      and: '(ts.gte.' + range.from.toISOString() + ',ts.lt.' + range.to.toISOString() + ')',
      order: 'ts.asc',
      limit: '3000'
    });
    var latestQ = sb(CFG.readingsTable, {
      select: READING_FIELDS.join(','),
      order: 'ts.desc',
      limit: '1'
    });
    var dailyQ = period === 'day' ? Promise.resolve([]) : sb(CFG.summaryView, {
      select: SUMMARY_FIELDS.join(','),
      and: '(day.gte.' + isoDate(range.from) + ',day.lt.' + isoDate(range.to) + ')',
      order: 'day.asc',
      limit: '800'
    });
    return Promise.all([readingsQ, latestQ, dailyQ]).then(function (out) {
      var rows = out[0] || [];
      var latest = (out[1] || [])[0] || (rows.length ? rows[rows.length - 1] : null);
      var daily = out[2] || [];
      var stats;
      if (period === 'day') stats = statsFromLatest(latest);
      else {
        if (!daily.length) daily = dailyFromReadings(rows);
        stats = statsFromDaily(daily);
      }
      return {
        source: 'supabase', kind: period === 'day' ? 'day' : 'range', range: range,
        readings: rows, daily: daily, stats: stats, latest: latest
      };
    });
  }

  function loadPeriod(period, date) {
    var range = periodRange(period, date);
    var src = sourceName();
    if (src === 'unconfigured') return Promise.reject(new Error(t('state.setupBody')));
    if (src === 'http') return httpPeriod(period, date, range);
    return supabasePeriod(period, date, range);
  }

  // --------------------------------------------------------------------------
  // Flow diagram
  // --------------------------------------------------------------------------
  var ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.6v2.4M12 19v2.4M2.6 12h2.4M19 12h2.4M5.4 5.4l1.7 1.7M16.9 16.9l1.7 1.7M18.6 5.4l-1.7 1.7M7.1 16.9l-1.7 1.7"/>',
    battery: '<rect x="3" y="7.5" width="15" height="9" rx="2"/><path d="M21 10.5v3"/><path d="M6.5 10.5v3M10 10.5v3"/>',
    grid: '<path d="M12 3 5.5 21M12 3l6.5 18M7.6 13.6h8.8M9 8.6h6"/>',
    home: '<path d="M4 11 12 4l8 7"/><path d="M6.4 9.8V20h11.2V9.8"/><path d="M10 20v-5h4v5"/>',
    inverter: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 14.2c1.6 0 1.6-4.4 3.2-4.4s1.6 4.4 3.2 4.4"/>'
  };

  function svgIcon(name, size) {
    return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function alpha(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function flowModel(r) {
    if (!r) return null;
    var load = r.load_power_w || 0;
    var backup = r.backup_load_w || 0;
    return {
      pvW: r.pv_power_w || 0,
      gridW: r.grid_power_w || 0,
      batteryW: r.battery_power_w || 0,
      loadW: load,
      backupW: backup,
      inverterW: r.inverter_power_w || (load + backup),
      soc: r.battery_soc,
      batteryV: r.battery_voltage,
      pvDaily: r.pv_daily_kwh || 0,
      gridImp: r.grid_import_daily_kwh || 0,
      gridExp: r.grid_export_daily_kwh || 0,
      loadDaily: r.load_daily_kwh || 0,
      backupDaily: r.backup_daily_kwh || 0,
      ratedKw: CFG.inverterRatedKw
    };
  }

  function renderFlow(host, m) {
    if (!m) {
      host.innerHTML = stateHTML('empty');
      return;
    }
    if (window.innerWidth < 700) host.innerHTML = flowStack(m);
    else host.innerHTML = flowWide(m);
  }

  function batteryState(m) {
    if (Math.abs(m.batteryW) < 20) return t('flow.idle');
    return m.batteryW > 0 ? t('flow.charging') : t('flow.discharging');
  }

  function pctOfRated(m) {
    if (!m.ratedKw) return 0;
    return Math.max(0, Math.round((m.inverterW / (m.ratedKw * 1000)) * 100));
  }

  function flowStack(m) {
    function item(color, iconName, label, value, sub) {
      return '<div class="flow-item" style="--node:' + color + '">' +
        '<span class="flow-ico">' + svgIcon(iconName, 20) + '</span>' +
        '<span class="flow-name">' + esc(label) + '</span>' +
        '<span class="flow-val">' + esc(value) + '</span>' +
        '<span class="flow-sub">' + esc(sub) + '</span>' +
        '</div>';
    }
    var solar = cssVar('--solar'), grid = cssVar('--grid'), battery = cssVar('--battery'), backup = cssVar('--backup'), load = cssVar('--load');
    return '<div class="flow-stack">' +
      '<div class="flow-group">' +
        item(solar, 'sun', t('flow.pv'), powerText(m.pvW), t('flow.pvSub') + ' ' + energyText(m.pvDaily)) +
        item(battery, 'battery', t('flow.battery'), powerText(m.batteryW), batteryState(m) + (m.batteryV ? ' · ' + num(m.batteryV, 1) + ' V · ' + num(m.soc, 0) + '%' : '')) +
      '</div>' +
      '<div class="flow-arrow" aria-hidden="true">↓</div>' +
      '<div class="flow-group">' +
        item(solar, 'inverter', t('flow.inverter'), powerText(m.inverterW), t('flow.invSub', { pct: num(pctOfRated(m), 0), rated: num(m.ratedKw, 0) })) +
      '</div>' +
      '<div class="flow-arrow" aria-hidden="true">↓</div>' +
      '<div class="flow-group">' +
        item(grid, 'grid', t('flow.grid'), powerText(m.gridW), t('flow.gridSub', { imp: num(m.gridImp, 1), exp: num(m.gridExp, 1) })) +
        item(load, 'home', t('flow.gridLoad'), powerText(m.loadW), t('flow.gridLoadSub') + ' ' + energyText(m.loadDaily)) +
        item(backup, 'home', t('flow.backupLoad'), powerText(m.backupW), t('flow.backupSub') + ' ' + energyText(m.backupDaily)) +
      '</div>' +
      '</div>';
  }

  function flowWide(m) {
    var solar = cssVar('--solar'), grid = cssVar('--grid'), battery = cssVar('--battery'), backup = cssVar('--backup'), load = cssVar('--load');
    var W = 920, H = 400;
    var nodes = {
      pv: { x: 220, y: 102, color: solar, icon: 'sun', label: t('flow.pv'), sub: t('flow.pvSub') + ' ' + energyText(m.pvDaily), value: powerText(m.pvW), side: 'left' },
      battery: { x: 220, y: 298, color: battery, icon: 'battery', label: t('flow.battery'), sub: m.batteryV ? num(m.batteryV, 1) + ' V · ' + num(m.soc, 0) + '%' : batteryState(m), value: powerText(m.batteryW), side: 'left' },
      inverter: { x: 435, y: 200, color: solar, icon: 'inverter', label: t('flow.inverter'), sub: t('flow.invSub', { pct: num(pctOfRated(m), 0), rated: num(m.ratedKw, 0) }), value: powerText(m.inverterW), side: 'below' },
      grid: { x: 650, y: 88, color: grid, icon: 'grid', label: t('flow.grid'), sub: t('flow.gridSub', { imp: num(m.gridImp, 1), exp: num(m.gridExp, 1) }), value: powerText(m.gridW), side: 'right' },
      gridLoad: { x: 650, y: 200, color: load, icon: 'home', label: t('flow.gridLoad'), sub: t('flow.gridLoadSub') + ' ' + energyText(m.loadDaily), value: powerText(m.loadW), side: 'right' },
      backupLoad: { x: 650, y: 312, color: backup, icon: 'home', label: t('flow.backupLoad'), sub: t('flow.backupSub') + ' ' + energyText(m.backupDaily), value: powerText(m.backupW), side: 'right' }
    };

    function link(a, b, color, active, reverse) {
      var dx = b.x - a.x, dy = b.y - a.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / len, uy = dy / len;
      var r = 50;
      var x1 = a.x + ux * (r + 8), y1 = a.y + uy * (r + 8);
      var x2 = b.x - ux * (r + 8), y2 = b.y - uy * (r + 8);
      var mx = (x1 + x2) / 2;
      var d = 'M ' + x1 + ' ' + y1 + ' C ' + mx + ' ' + y1 + ', ' + mx + ' ' + y2 + ', ' + x2 + ' ' + y2;
      return '<path class="edge' + (active ? ' is-active' : '') + (reverse ? ' is-reverse' : '') + '" d="' + d + '" stroke="' + color + '"' +
        (active ? ' marker-end="url(#arrow-' + color.replace('#', '') + ')"' : '') + '/>';
    }

    var edges = [
      link(nodes.pv, nodes.inverter, solar, m.pvW > 20, false),
      link(nodes.battery, nodes.inverter, battery, Math.abs(m.batteryW) > 20, m.batteryW > 0),
      m.gridW >= 0
        ? link(nodes.inverter, nodes.grid, grid, Math.abs(m.gridW) > 20, false)
        : link(nodes.grid, nodes.inverter, grid, Math.abs(m.gridW) > 20, false),
      link(nodes.inverter, nodes.gridLoad, load, m.loadW > 20, false),
      link(nodes.inverter, nodes.backupLoad, backup, m.backupW > 20, false)
    ].join('');

    function node(n) {
      var labelX = n.side === 'left' ? n.x - 64 : n.x + 64;
      var anchor = n.side === 'left' ? 'end' : 'start';
      var labelY = n.y - 6;
      var text = '';
      if (n.side === 'below') {
        text = '<text x="' + n.x + '" y="' + (n.y + 78) + '" text-anchor="middle" class="inv-caption">' + esc(n.sub) + '</text>';
      } else {
        text = '<text x="' + labelX + '" y="' + labelY + '" text-anchor="' + anchor + '" class="node-label">' + esc(n.label) + '</text>' +
          '<text x="' + labelX + '" y="' + (labelY + 20) + '" text-anchor="' + anchor + '" class="node-sub">' + esc(n.sub) + '</text>';
      }
      return '<g>' +
        '<circle cx="' + n.x + '" cy="' + n.y + '" r="50" fill="' + alpha(n.color, 0.1) + '" stroke="' + n.color + '" stroke-opacity="0.55" stroke-width="1.4"/>' +
        '<g transform="translate(' + (n.x - 12) + ',' + (n.y - 30) + ')" color="' + n.color + '">' + svgIcon(n.icon, 24) + '</g>' +
        '<text x="' + n.x + '" y="' + (n.y + 24) + '" text-anchor="middle" class="node-value" style="fill:' + n.color + '">' + esc(n.value) + '</text>' +
        text +
        '</g>';
    }

    var markers = [solar, grid, battery, backup, load].map(function (c) {
      var id = c.replace('#', '');
      return '<marker id="arrow-' + id + '" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">' +
        '<path d="M 0 0 L 10 5 L 0 10 z" fill="' + c + '"/></marker>';
    }).join('');

    return '<svg class="flow-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(t('flow.inverter')) + '">' +
      '<defs>' + markers + '</defs>' + edges +
      node(nodes.pv) + node(nodes.battery) + node(nodes.inverter) +
      node(nodes.grid) + node(nodes.gridLoad) + node(nodes.backupLoad) +
      '</svg>';
  }

  // --------------------------------------------------------------------------
  // Stats
  // --------------------------------------------------------------------------
  function renderStats(host) {
    if (S.loading && !S.data) {
      host.innerHTML = new Array(6).fill('<div class="skeleton sk-stat"></div>').join('');
      return;
    }
    if (S.error && !S.data) {
      host.innerHTML = '<div style="grid-column:1/-1">' + errorHTML() + '</div>';
      return;
    }
    var stats = S.data ? S.data.stats : zeroStats();
    var items = [
      { key: 'stats.pv', v: stats.pv, cls: 'stat--solar' },
      { key: 'stats.inverter', v: stats.inverter, cls: '' },
      { key: 'stats.ac', v: stats.ac, cls: '' },
      { key: 'stats.consumption', v: stats.consumption, cls: '' },
      { key: 'stats.gridLoad', v: stats.gridLoad, cls: 'stat--grid' },
      { key: 'stats.backup', v: stats.backup, cls: 'stat--backup' }
    ];
    host.innerHTML = items.map(function (it) {
      return '<div class="stat ' + it.cls + '">' +
        '<dt class="stat-label">' + esc(t(it.key)) + '</dt>' +
        '<dd class="stat-value"><span class="stat-num">' + num(it.v, 1) + '</span><span class="stat-unit">kWh</span></dd>' +
        '</div>';
    }).join('');
  }

  // --------------------------------------------------------------------------
  // Chart
  // --------------------------------------------------------------------------
  function niceNum(range, round) {
    var exp = Math.floor(Math.log(range) / Math.LN10);
    var f = range / Math.pow(10, exp);
    var nf;
    if (round) nf = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
    else nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
    return nf * Math.pow(10, exp);
  }

  function niceTicks(lo, hi, count) {
    if (hi <= lo) hi = lo + 1;
    var range = niceNum(hi - lo, false);
    var step = niceNum(range / (count - 1), true);
    var start = Math.floor(lo / step) * step;
    var end = Math.ceil(hi / step) * step;
    var ticks = [];
    for (var v = start; v <= end + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
    return ticks;
  }

  function bucketReadings(rows, range, buckets) {
    var out = [];
    var span = range.to.getTime() - range.from.getTime();
    for (var i = 0; i < buckets; i++) out.push({ n: 0, pv: 0, grid: 0, battery: 0, load: 0 });
    (rows || []).forEach(function (r) {
      var ts = new Date(r.ts).getTime();
      var idx = Math.floor(((ts - range.from.getTime()) / span) * buckets);
      if (idx < 0 || idx >= buckets) return;
      var b = out[idx];
      b.n++;
      b.pv += r.pv_power_w || 0;
      b.grid += r.grid_power_w || 0;
      b.battery += r.battery_power_w || 0;
      b.load += (r.load_power_w || 0) + (r.backup_load_w || 0);
    });
    var rowsOut = [];
    out.forEach(function (b, i) {
      if (!b.n) return;
      rowsOut.push({
        t: new Date(range.from.getTime() + (i + 0.5) * span / buckets),
        pv: b.pv / b.n,
        grid: b.grid / b.n,
        battery: b.battery / b.n,
        load: b.load / b.n
      });
    });
    return rowsOut;
  }

  function chartModel(data) {
    if (!data) return null;
    if (data.kind === 'day') {
      var rows = bucketReadings(data.readings, data.range, 96);
      return {
        rows: rows,
        unit: 'W',
        mode: 'time',
        series: [
          { key: 'pv', label: t('flow.pv'), color: cssVar('--solar') },
          { key: 'grid', label: t('flow.grid'), color: cssVar('--grid') },
          { key: 'battery', label: t('flow.battery'), color: cssVar('--battery') },
          { key: 'load', label: t('flow.totalLoad'), color: cssVar('--backup') }
        ]
      };
    }
    var dailyRows = (data.daily || []).map(function (d) {
      return {
        t: new Date(d.day),
        pv: d.pv_daily_kwh || 0,
        grid: (d.grid_export_daily_kwh || 0) - (d.grid_import_daily_kwh || 0),
        load: d.load_daily_kwh || 0,
        backup: d.backup_daily_kwh || 0
      };
    });
    return {
      rows: dailyRows,
      unit: 'kWh',
      mode: 'day',
      series: [
        { key: 'pv', label: t('flow.pv'), color: cssVar('--solar') },
        { key: 'grid', label: t('flow.grid'), color: cssVar('--grid') },
        { key: 'load', label: t('flow.gridLoad'), color: cssVar('--load') },
        { key: 'backup', label: t('flow.backupLoad'), color: cssVar('--backup') }
      ]
    };
  }

  function axisText(v) {
    return num(v, Math.abs(v) >= 100 ? 0 : 1);
  }

  function renderChart(host, legendHost, model) {
    if (!model || !model.rows.length) {
      host.innerHTML = stateHTML('empty');
      legendHost.innerHTML = '';
      return;
    }
    var rows = model.rows;
    var series = model.series;
    var width = Math.max(300, host.clientWidth || 640);
    var height = width < 520 ? 210 : 270;
    var pad = { t: 12, r: 12, b: 26, l: 46 };
    var iw = width - pad.l - pad.r;
    var ih = height - pad.t - pad.b;

    var visible = series.filter(function (s) { return !hiddenSeries[s.key]; });
    var values = [];
    rows.forEach(function (r) {
      visible.forEach(function (s) {
        var v = r[s.key];
        if (typeof v === 'number' && isFinite(v)) values.push(v);
      });
    });
    if (!values.length) {
      host.innerHTML = stateHTML('empty');
      legendHost.innerHTML = '';
      return;
    }
    var lo = Math.min(0, Math.min.apply(null, values));
    var hi = Math.max(0, Math.max.apply(null, values));
    if (hi - lo < 1) hi = lo + 1;
    var ticks = niceTicks(lo, hi, 4);
    lo = ticks[0];
    hi = ticks[ticks.length - 1];

    function X(i) { return pad.l + (rows.length <= 1 ? iw / 2 : (i / (rows.length - 1)) * iw); }
    function Y(v) { return pad.t + ih - ((v - lo) / (hi - lo)) * ih; }

    var svg = '<svg viewBox="0 0 ' + width + ' ' + height + '" width="' + width + '" height="' + height + '" role="img" aria-label="' + esc(t('chart.title')) + '">';

    ticks.forEach(function (v) {
      var y = Y(v);
      svg += '<line class="grid-line" x1="' + pad.l + '" x2="' + (width - pad.r) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>';
      svg += '<text class="axis-text" x="' + (pad.l - 8) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end">' + esc(axisText(v)) + '</text>';
    });
    if (lo < 0 && hi > 0) {
      svg += '<line class="zero-line" x1="' + pad.l + '" x2="' + (width - pad.r) + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '"/>';
    }

    var step = Math.max(1, Math.ceil(rows.length / 6));
    rows.forEach(function (r, i) {
      if (i % step !== 0) return;
      var label = model.mode === 'time' ? fmtClock(r.t) : fmtDate(r.t, { day: 'numeric', month: 'short' });
      var anchor = i === 0 ? 'start' : 'middle';
      var x = X(i);
      if (i === 0) x = pad.l;
      svg += '<text class="axis-text" x="' + x.toFixed(1) + '" y="' + (height - 6) + '" text-anchor="' + anchor + '">' + esc(label) + '</text>';
    });

    visible.forEach(function (s) {
      var d = '';
      rows.forEach(function (r, i) {
        var v = r[s.key];
        if (typeof v !== 'number' || !isFinite(v)) return;
        d += (d ? ' L ' : 'M ') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1);
      });
      if (!d) return;
      svg += '<path class="series-line" d="' + d + '" stroke="' + s.color + '"/>';
    });

    svg += '<line id="chart-guide" class="guide-line" x1="0" x2="0" y1="' + pad.t + '" y2="' + (pad.t + ih) + '" visibility="hidden"/>';
    svg += '</svg><div class="chart-tip" hidden></div>';
    host.innerHTML = svg;

    legendHost.innerHTML = series.map(function (s) {
      var off = !!hiddenSeries[s.key];
      return '<button type="button" class="legend-item' + (off ? ' is-off' : '') + '" data-key="' + esc(s.key) + '" aria-pressed="' + (!off) + '">' +
        '<span class="legend-dot" style="background:' + s.color + '"></span>' + esc(s.label) + '</button>';
    }).join('');

    legendHost.querySelectorAll('.legend-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-key');
        hiddenSeries[key] = !hiddenSeries[key];
        renderChart(host, legendHost, model);
      });
    });

    var svgEl = host.querySelector('svg');
    var tip = host.querySelector('.chart-tip');
    var guide = host.querySelector('#chart-guide');

    svgEl.addEventListener('pointermove', function (e) {
      var rect = svgEl.getBoundingClientRect();
      var px = (e.clientX - rect.left) * (width / rect.width);
      var i = Math.round(((px - pad.l) / iw) * (rows.length - 1));
      i = Math.max(0, Math.min(rows.length - 1, i));
      var row = rows[i];
      var gx = X(i);
      guide.setAttribute('x1', gx);
      guide.setAttribute('x2', gx);
      guide.setAttribute('visibility', 'visible');

      var timeLabel = model.mode === 'time'
        ? fmtClock(row.t)
        : fmtDate(row.t, { day: 'numeric', month: 'short', year: 'numeric' });
      var html = '<div class="tip-time">' + esc(timeLabel) + '</div>';
      visible.forEach(function (s) {
        var v = row[s.key];
        if (typeof v !== 'number' || !isFinite(v)) return;
        var val = model.unit === 'W' ? num(v, 0) + ' W' : num(v, 1) + ' kWh';
        html += '<div class="tip-row"><span class="tip-dot" style="background:' + s.color + '"></span>' + esc(s.label) + '<b>' + esc(val) + '</b></div>';
      });
      tip.innerHTML = html;
      tip.hidden = false;
      var hostWidth = host.clientWidth || width;
      var left = gx * (hostWidth / width) + 12;
      if (left + 170 > hostWidth) left = gx * (hostWidth / width) - 182;
      tip.style.left = Math.max(0, left) + 'px';
    });

    svgEl.addEventListener('pointerleave', function () {
      tip.hidden = true;
      guide.setAttribute('visibility', 'hidden');
    });
  }

  // --------------------------------------------------------------------------
  // Details view
  // --------------------------------------------------------------------------
  var FIELD_ORDER = [
    'ts', 'pv_power_w', 'grid_power_w', 'battery_power_w', 'load_power_w',
    'backup_load_w', 'inverter_power_w', 'battery_soc', 'battery_voltage',
    'pv_daily_kwh', 'grid_import_daily_kwh', 'grid_export_daily_kwh',
    'load_daily_kwh', 'backup_daily_kwh'
  ];

  function fieldValue(key, r) {
    var v = r[key];
    if (v === null || v === undefined) return '—';
    if (key === 'ts') return fmtDate(new Date(v), { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + fmtClock(new Date(v));
    if (/_(w)$/.test(key)) return num(v, 0) + ' W';
    if (/_(kwh)$/.test(key)) return num(v, 1) + ' kWh';
    if (key === 'battery_soc') return num(v, 0) + '%';
    if (key === 'battery_voltage') return num(v, 1) + ' V';
    return String(v);
  }

  function renderDetails() {
    var latest = (S.data && S.data.latest) || S.latest;
    var latestTable = document.getElementById('latest-table');
    if (!latest) {
      latestTable.innerHTML = '<tr><td colspan="2">' + stateHTML('empty') + '</td></tr>';
    } else {
      latestTable.innerHTML = FIELD_ORDER.map(function (key) {
        return '<tr><th scope="row">' + esc(t('field.' + key)) + '</th><td>' + esc(fieldValue(key, latest)) + '</td></tr>';
      }).join('');
    }

    var connList = document.getElementById('conn-list');
    var src = sourceName();
    var endpoint = src === 'supabase' ? (CFG.supabaseUrl || '') : src === 'http' ? httpBase() : '';
    var updated = S.lastUpdated ? fmtClock(S.lastUpdated) : '—';
    connList.innerHTML = [
      [t('details.source'), src === 'unconfigured' ? t('conn.setup') : src],
      [t('details.endpoint'), endpoint || '—'],
      [t('details.refresh'), num(CFG.refreshSeconds, 0) + ' s'],
      [t('details.updated'), updated]
    ].map(function (pair) {
      return '<div class="conn-row"><dt>' + esc(pair[0]) + '</dt><dd>' + esc(pair[1]) + '</dd></div>';
    }).join('');

    var summaryTable = document.getElementById('summary-table');
    var daily = (S.data && S.data.daily) || [];
    if (!daily.length && latest) daily = [latest];
    if (!daily.length) {
      summaryTable.innerHTML = '<tr><td>' + stateHTML('empty') + '</td></tr>';
    } else {
      var head = '<thead><tr><th>' + esc(t('summary.day')) + '</th><th>' + esc(t('summary.pv')) + '</th><th>' + esc(t('summary.load')) + '</th><th>' + esc(t('summary.backup')) + '</th><th>' + esc(t('summary.import')) + '</th><th>' + esc(t('summary.export')) + '</th></tr></thead>';
      var body = daily.slice(-31).reverse().map(function (r) {
        var day = r.day ? new Date(r.day) : (r.ts ? new Date(r.ts) : null);
        return '<tr>' +
          '<th scope="row">' + (day ? esc(fmtDate(day, { day: 'numeric', month: 'short' })) : '—') + '</th>' +
          '<td>' + num(r.pv_daily_kwh, 1) + '</td>' +
          '<td>' + num(r.load_daily_kwh, 1) + '</td>' +
          '<td>' + num(r.backup_daily_kwh, 1) + '</td>' +
          '<td>' + num(r.grid_import_daily_kwh, 1) + '</td>' +
          '<td>' + num(r.grid_export_daily_kwh, 1) + '</td>' +
          '</tr>';
      }).join('');
      summaryTable.innerHTML = head + '<tbody>' + body + '</tbody>';
    }
  }

  // --------------------------------------------------------------------------
  // Shared state HTML
  // --------------------------------------------------------------------------
  function stateHTML(kind) {
    if (kind === 'empty') {
      return '<div class="state">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 7h16M4 12h16M4 17h10"/></svg>' +
        '<div class="state-title">' + esc(t('empty.title')) + '</div>' +
        '<div>' + esc(t('empty.body')) + '</div>' +
        '</div>';
    }
    return '';
  }

  function errorHTML() {
    var unconfigured = sourceName() === 'unconfigured';
    return '<div class="state">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 3 2.5 20h19L12 3z"/><path d="M12 9v5M12 17.2v.3"/></svg>' +
      '<div class="state-title">' + esc(unconfigured ? t('state.setupTitle') : t('state.error')) + '</div>' +
      '<div>' + esc(unconfigured ? t('state.setupBody') : (S.error && S.error.message ? S.error.message : '')) + '</div>' +
      (unconfigured ? '' : '<button type="button" class="btn btn--primary" data-retry>' + esc(t('state.retry')) + '</button>') +
      '</div>';
  }

  // --------------------------------------------------------------------------
  // Render
  // --------------------------------------------------------------------------
  function applyI18n() {
    document.documentElement.lang = lang;
    document.documentElement.setAttribute('data-lang', lang);
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.getElementById('lang-label').textContent = lang === 'bn' ? 'বাংলা' : 'EN';
    document.title = t('app.name');
    document.getElementById('footer-meta').textContent = t('footer.version');
  }

  function renderTop() {
    var conn = document.getElementById('conn');
    var label = document.getElementById('conn-label');
    var src = sourceName();
    if (S.loading && !S.data) {
      conn.setAttribute('data-state', 'loading');
      label.textContent = t('conn.loading');
    } else if (src === 'unconfigured') {
      conn.setAttribute('data-state', 'setup');
      label.textContent = t('conn.setup');
    } else if (S.error) {
      conn.setAttribute('data-state', 'error');
      label.textContent = t('conn.error');
    } else {
      conn.setAttribute('data-state', 'live');
      label.textContent = t('conn.live');
    }
    document.querySelectorAll('#view-tabs button').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-view') === S.view);
      b.setAttribute('aria-selected', String(b.getAttribute('data-view') === S.view));
    });
  }

  function renderDateLabel() {
    var el = document.getElementById('date-label');
    var d = S.date;
    if (S.period === 'day') el.textContent = fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' });
    else if (S.period === 'month') el.textContent = fmtDate(d, { month: 'long', year: 'numeric' });
    else if (S.period === 'year') el.textContent = fmtDate(d, { year: 'numeric' });
    else el.textContent = t('period.lifetime');

    document.getElementById('date-prev').disabled = S.period === 'lifetime';
    document.getElementById('date-next').disabled = S.period === 'lifetime';
    document.getElementById('date-btn').disabled = S.period === 'lifetime';
    document.getElementById('date-input').value = isoDate(d);
  }

  function renderOverview() {
    renderDateLabel();
    document.querySelectorAll('#period-seg button').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-period') === S.period);
    });
    document.querySelector('.hint').textContent = S.period === 'day' ? t('chart.hint') : t('chart.rangeHint');

    var flowHost = document.getElementById('flow');
    if (sourceName() === 'unconfigured') flowHost.innerHTML = errorHTML();
    else renderFlow(flowHost, flowModel(S.latest || (S.data && S.data.latest)));

    renderStats(document.getElementById('stats'));

    var chartHost = document.getElementById('chart');
    var legendHost = document.getElementById('legend');
    if (S.loading && !S.data) {
      chartHost.innerHTML = '<div class="skeleton sk-chart"></div>';
      legendHost.innerHTML = '';
    } else if (S.error && !S.data) {
      chartHost.innerHTML = errorHTML();
      legendHost.innerHTML = '';
    } else {
      renderChart(chartHost, legendHost, chartModel(S.data));
    }
  }

  function render() {
    renderTop();
    if (S.view === 'overview') {
      document.getElementById('view-overview').hidden = false;
      document.getElementById('view-details').hidden = true;
      renderOverview();
    } else {
      document.getElementById('view-overview').hidden = true;
      document.getElementById('view-details').hidden = false;
      renderDetails();
    }
    applyI18n();
  }

  // --------------------------------------------------------------------------
  // Loading
  // --------------------------------------------------------------------------
  function refresh(showSkeleton) {
    var id = ++S.reqId;
    if (showSkeleton) {
      S.loading = true;
      S.error = null;
      render();
    }
    return loadPeriod(S.period, S.date).then(function (data) {
      if (id !== S.reqId) return;
      S.data = data;
      S.latest = data.latest;
      S.error = null;
      S.loading = false;
      S.lastUpdated = new Date();
      render();
    }).catch(function (err) {
      if (id !== S.reqId) return;
      S.error = err;
      S.loading = false;
      render();
    });
  }

  // --------------------------------------------------------------------------
  // Events
  // --------------------------------------------------------------------------
  function bind() {
    document.getElementById('view-tabs').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-view]');
      if (!btn) return;
      S.view = btn.getAttribute('data-view');
      render();
    });

    document.getElementById('lang-btn').addEventListener('click', function () {
      lang = lang === 'bn' ? 'en' : 'bn';
      try { localStorage.setItem('smart-inverter.lang', lang); } catch (e) { /* ignore */ }
      nfCache = {};
      render();
    });

    document.getElementById('period-seg').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-period]');
      if (!btn) return;
      S.period = btn.getAttribute('data-period');
      refresh(true);
    });

    document.getElementById('date-prev').addEventListener('click', function () { shiftDate(-1); });
    document.getElementById('date-next').addEventListener('click', function () { shiftDate(1); });
    document.getElementById('date-btn').addEventListener('click', function () {
      var input = document.getElementById('date-input');
      if (input.showPicker) input.showPicker();
      else input.click();
    });
    document.getElementById('date-input').addEventListener('change', function (e) {
      if (!e.target.value) return;
      var parts = e.target.value.split('-').map(Number);
      S.date = new Date(parts[0], parts[1] - 1, parts[2], 12);
      refresh(true);
    });

    document.getElementById('main').addEventListener('click', function (e) {
      if (e.target.closest('[data-retry]')) refresh(true);
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { render(); }, 160);
    });

    setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      if (S.view !== 'overview') return;
      refresh(false);
    }, Math.max(10, CFG.refreshSeconds) * 1000);
  }

  function shiftDate(dir) {
    if (S.period === 'lifetime') return;
    if (S.period === 'day') S.date = addDays(S.date, dir);
    else if (S.period === 'month') S.date = addMonths(S.date, dir);
    else S.date = addYears(S.date, dir);
    refresh(true);
  }

  // --------------------------------------------------------------------------
  // Boot
  // --------------------------------------------------------------------------
  applyI18n();
  bind();
  refresh(true);
})();
