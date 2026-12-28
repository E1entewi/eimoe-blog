/**
 * EiMoe 1995 爆米花风看番影院 2.0 (/cinema/)
 * - 123 云盘官方 WebDAV 302 直链（零博客服务器带宽消耗）
 * - Bangumi 自动刮削高清 2:3 动漫海报墙、评分、年份、总集数与简介（本地永久缓存 + 手动修正重刮）
 * - 智能字幕组文件名清洗 + 集数卡片 + 观看进度细条记忆 + 一键外呼 PotPlayer / VLC / IINA
 */
(function () {
  var CFG_KEY = 'eimoe_pan123_cinema_cfg';
  var META_CACHE_KEY = 'eimoe_cinema_bgm_meta_v1';
  var PROG_PREFIX = 'eimoe_cinema_prog_v2_';

  var DEMO_LIBRARY = [
    {
      id: 'demo-psg',
      rawName: '吊带袜天使',
      name: '吊带袜天使 Panty & Stocking',
      sub: '全 13 话 · 演示番剧',
      res: '1080P',
      tag: 'DEMO',
      bg: 'linear-gradient(135deg, #241046 0%, #9b2c87 52%, #ff2a85 100%)',
      episodes: [
        { raw: '[Demo] Panty & Stocking - 01 [1080p].mp4', url: '' },
        { raw: '[Demo] Panty & Stocking - 02 [1080p].mp4', url: '' },
        { raw: '[Demo] Panty & Stocking - 03 [1080p].mp4', url: '' }
      ]
    },
    {
      id: 'demo-edgerunners',
      rawName: '赛博朋克 边缘行者',
      name: '赛博朋克：边缘行者',
      sub: '全 10 话 · 演示番剧',
      res: '4K HDR',
      tag: 'DEMO',
      bg: 'linear-gradient(135deg, #1b0b28 0%, #c026d3 55%, #ffbe0b 100%)',
      episodes: [
        { raw: 'Edgerunners - 01 [4K].mkv', url: '' },
        { raw: 'Edgerunners - 02 [4K].mkv', url: '' },
        { raw: 'Edgerunners - 10 [4K].mkv', url: '' }
      ]
    },
    {
      id: 'demo-touhou',
      rawName: '幻想万华镜',
      name: '幻想万华镜 // 东方同人',
      sub: '全 18 话 · 演示番剧',
      res: '1080P',
      tag: 'TOUHOU',
      bg: 'linear-gradient(135deg, #100926 0%, #5b21b6 55%, #00f5d4 100%)',
      episodes: [
        { raw: '幻想万华镜 01 春雪异变之章.mp4', url: '' },
        { raw: '幻想万华镜 02 红雾异变之章.mp4', url: '' }
      ]
    },
    {
      id: 'demo-bebop',
      rawName: '星际牛仔',
      name: '星际牛仔 Cowboy Bebop',
      sub: '全 26 话 · 演示番剧',
      res: 'BD 1080P',
      tag: '90s',
      bg: 'linear-gradient(135deg, #0f172a 0%, #4338ca 55%, #ec4899 100%)',
      episodes: [
        { raw: 'Cowboy Bebop EP01 [BD 1080p].mkv', url: '' },
        { raw: 'Cowboy Bebop EP05 [BD 1080p].mkv', url: '' }
      ]
    }
  ];

  var POSTER_GRADS = [
    'linear-gradient(135deg, #241046 0%, #9b2c87 55%, #ff2a85 100%)',
    'linear-gradient(135deg, #0f172a 0%, #4f46e5 55%, #00f5d4 100%)',
    'linear-gradient(135deg, #2d0a31 0%, #db2777 52%, #ffbe0b 100%)',
    'linear-gradient(135deg, #130b2c 0%, #7c3aed 55%, #38bdf8 100%)'
  ];

  function loadJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || '') || fallback; } catch (e) { return fallback; }
  }

  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function isVideoFile(name) {
    return /\.(mp4|mkv|webm|m4v|mov|flv|ts|avi)$/i.test(name || '');
  }

  function isSubFile(name) {
    return /\.(vtt|srt|ass|ssa)$/i.test(name || '');
  }

  /** 将 .srt / .ass / .ssa 文本实时转为浏览器原生 WebVTT */
  function convertToVtt(text, filename) {
    var raw = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    if (/^WEBVTT/i.test(raw.trim())) return raw;

    // 1. ASS / SSA 解析
    if (/\.(ass|ssa)$/i.test(filename || '') || raw.indexOf('[Events]') !== -1) {
      var lines = raw.split('\n');
      var out = ['WEBVTT', ''];
      var formatCols = null;
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (/^Format:/i.test(line) && !formatCols) {
          formatCols = line.slice(7).split(',').map(function (c) { return c.trim().toLowerCase(); });
          continue;
        }
        if (!/^Dialogue:/i.test(line)) continue;
        var cols = formatCols || ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
        var body = line.slice(9);
        var parts = [];
        var rest = body;
        for (var k = 0; k < cols.length - 1; k++) {
          var comma = rest.indexOf(',');
          if (comma === -1) break;
          parts.push(rest.slice(0, comma).trim());
          rest = rest.slice(comma + 1);
        }
        parts.push(rest.trim());
        var si = cols.indexOf('start');
        var ei = cols.indexOf('end');
        var ti = cols.indexOf('text');
        if (si === -1 || ei === -1 || ti === -1 || !parts[si] || !parts[ei]) continue;
        var toVttTime = function (t) {
          var m = t.match(/(\d+):(\d{1,2}):(\d{1,2})[.,](\d{1,3})/);
          if (!m) return null;
          var hh = m[1].padStart(2, '0');
          var mm = m[2].padStart(2, '0');
          var ss = m[3].padStart(2, '0');
          var ms = m[4].length === 2 ? m[4] + '0' : m[4].padEnd(3, '0').slice(0, 3);
          return hh + ':' + mm + ':' + ss + '.' + ms;
        };
        var st = toVttTime(parts[si]);
        var et = toVttTime(parts[ei]);
        var txt = (parts[ti] || '')
          .replace(/\{[^}]*\}/g, '')
          .replace(/\\[Nn]/g, '\n')
          .replace(/\\h/g, ' ')
          .trim();
        if (st && et && txt) {
          out.push(st + ' --> ' + et);
          out.push(txt);
          out.push('');
        }
      }
      return out.join('\n');
    }

    // 2. SRT 解析
    var srt = raw.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    return 'WEBVTT\n\n' + srt;
  }

  /** 为某集视频从同目录字幕列表里自动匹配最佳外挂字幕 */
  function matchSubtitlesForVideo(videoFilename, allSubs, fallbackIdx) {
    if (!allSubs || allSubs.length === 0) return [];
    var vBase = videoFilename.replace(/\.[^.]+$/, '').toLowerCase();
    var vEp = parseEpisodeInfo(videoFilename, fallbackIdx).label;
    var matched = [];
    var others = [];
    for (var i = 0; i < allSubs.length; i++) {
      var s = allSubs[i];
      var sBase = s.filename.replace(/\.[^.]+$/, '').toLowerCase();
      var sEp = parseEpisodeInfo(s.filename, -999).label;
      if (sBase === vBase || sBase.indexOf(vBase) === 0 || vBase.indexOf(sBase) === 0 || (sEp === vEp && sEp.indexOf('第 ') === 0)) {
        matched.push(s);
      } else {
        others.push(s);
      }
    }
    return matched.concat(others);
  }

  function naturalSort(a, b) {
    return String(a).localeCompare(String(b), 'zh-CN', { numeric: true, sensitivity: 'base' });
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  /** 智能清洗字幕组/网盘番剧文件夹名，提高 Bangumi 刮削命中率 */
  function cleanAnimeTitle(raw) {
    var s = String(raw || '').replace(/\.[^.]+$/, '');
    s = s.replace(/\[[^\]]*\]/g, ' ');
    s = s.replace(/【[^】]*】/g, ' ');
    s = s.replace(/\((?:19|20)\d{2}[^)]*\)/g, ' ');
    s = s.replace(/（[^）]*）/g, ' ');
    s = s.replace(/\b(?:1080p|2160p|720p|4k|hdr|bdrip|webrip|web-dl|bd|hevc|x265|x264|10bit|8bit|flac|aac|mp4|mkv|chs|cht|jpn|sub|ova|sp)\b/gi, ' ');
    s = s.replace(/(?:全\s*\d+\s*[集话]|第\s*\d+\s*季|S\d{1,2}|Season\s*\d+|简繁|双语|内封|外挂|合集|无修|完结|国语|日语)/gi, ' ');
    s = s.replace(/[._\-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return s || String(raw || '').trim();
  }

  /** 从冗长的字幕组视频文件名提取简洁集数标签 + 格式/分辨率角标 */
  function parseEpisodeInfo(filename, fallbackIdx) {
    var raw = String(filename || '');
    var extMatch = raw.match(/\.([a-z0-9]{2,4})$/i);
    var ext = extMatch ? extMatch[1].toUpperCase() : 'VID';
    var resMatch = raw.match(/(4K|2160P|1080P|720P)/i);
    var res = resMatch ? resMatch[1].toUpperCase() : ext;

    var noExt = raw.replace(/\.[^.]+$/, '');
    var epLabel = '';
    var m1 = noExt.match(/第\s*(\d{1,3}(?:\.\d)?)\s*[话話集]/);
    var m2 = noExt.match(/(?:EP|E|S\d+E)\s*(\d{1,3}(?:\.\d)?)/i);
    var m3 = noExt.match(/(?:[\s\-_\[【])(\d{1,3}(?:\.\d)?)(?:[\s\-_\]】vV]|$)/);
    if (m1) epLabel = '第 ' + m1[1].padStart(2, '0') + ' 话';
    else if (m2) epLabel = '第 ' + m2[1].padStart(2, '0') + ' 话';
    else if (m3) epLabel = '第 ' + m3[1].padStart(2, '0') + ' 话';
    else epLabel = '第 ' + String(fallbackIdx + 1).padStart(2, '0') + ' 集';

    return { label: epLabel, badge: res, ext: ext, raw: raw };
  }

  function getProgress(key) {
    return loadJson(PROG_PREFIX + key, null);
  }

  function saveProgress(key, time, duration) {
    if (!key || !isFinite(time) || time < 3) return;
    saveJson(PROG_PREFIX + key, {
      time: Math.floor(time),
      duration: Math.floor(duration || 0),
      ratio: duration > 0 ? Math.min(1, time / duration) : 0
    });
  }

  function initCinema() {
    var shell = document.querySelector('.vw-cinema-shell');
    if (!shell || shell.dataset.bound === '1') return;
    shell.dataset.bound = '1';

    var modeLabel = shell.querySelector('#vw-cinema-mode-label');
    var searchInput = shell.querySelector('#vw-cinema-search');
    var cfgPanel = shell.querySelector('#vw-pan-config');
    var cfgBtn = shell.querySelector('#vw-btn-pan-cfg');
    var rescrapeAllBtn = shell.querySelector('#vw-btn-rescrape');
    var quickBtn = shell.querySelector('#vw-btn-quick-play');
    var cfgClose = shell.querySelector('#vw-pan-cfg-close');
    var epInput = shell.querySelector('#vw-pan-endpoint');
    var passInput = shell.querySelector('#vw-pan-pass');
    var rootInput = shell.querySelector('#vw-pan-root');
    var saveBtn = shell.querySelector('#vw-pan-save');
    var demoBtn = shell.querySelector('#vw-pan-demo');
    var directInput = shell.querySelector('#vw-direct-url');
    var directGo = shell.querySelector('#vw-direct-go');

    var theaterView = shell.querySelector('#vw-theater-view');
    var thTitle = shell.querySelector('#vw-th-title');
    var thEpName = shell.querySelector('#vw-th-ep-name');
    var thClose = shell.querySelector('#vw-th-close');
    var thRescrapeBtn = shell.querySelector('#vw-th-rescrape');
    var metaBanner = shell.querySelector('#vw-meta-banner');
    var metaPoster = shell.querySelector('#vw-meta-poster');
    var metaCn = shell.querySelector('#vw-meta-cn');
    var metaScore = shell.querySelector('#vw-meta-score');
    var metaSub = shell.querySelector('#vw-meta-sub');
    var metaTags = shell.querySelector('#vw-meta-tags');
    var metaSummary = shell.querySelector('#vw-meta-summary');

    var videoEl = shell.querySelector('#vw-video');
    var subSelect = shell.querySelector('#vw-sub-select');
    var subFileInput = shell.querySelector('#vw-sub-file');
    var phBox = shell.querySelector('#vw-video-placeholder');
    var phMsg = shell.querySelector('#vw-ph-msg');
    var epGrid = shell.querySelector('#vw-ep-grid');
    var posterGrid = shell.querySelector('#vw-poster-grid');
    var crumbBox = shell.querySelector('#vw-cinema-crumb');
    var crumbPathEl = shell.querySelector('#vw-crumb-path');
    var crumbUpBtn = shell.querySelector('#vw-crumb-up');

    var items = DEMO_LIBRARY.slice();
    var metaCache = loadJson(META_CACHE_KEY, {});
    var currentPlayUrl = '';
    var currentPlayKey = '';
    var currentSeriesItem = null;
    var currentSeriesEps = [];
    var currentDirPath = '/';
    var currentSubBlobUrl = null;
    var scrapeGeneration = 0;
    var cfg = loadJson(CFG_KEY, {});

    function clearVideoTracks() {
      videoEl.querySelectorAll('track').forEach(function (t) { t.remove(); });
      if (currentSubBlobUrl) {
        URL.revokeObjectURL(currentSubBlobUrl);
        currentSubBlobUrl = null;
      }
    }

    function attachVttText(vttText, label) {
      clearVideoTracks();
      var blob = new Blob([vttText], { type: 'text/vtt; charset=utf-8' });
      currentSubBlobUrl = URL.createObjectURL(blob);
      var track = document.createElement('track');
      track.kind = 'subtitles';
      track.label = label || '中文字幕';
      track.srclang = 'zh';
      track.src = currentSubBlobUrl;
      track.default = true;
      videoEl.appendChild(track);
      setTimeout(function () {
        if (videoEl.textTracks && videoEl.textTracks[0]) {
          videoEl.textTracks[0].mode = 'showing';
        }
      }, 120);
    }

    async function loadRemoteSubtitle(subPath, filename) {
      if (!subPath || !cfg.endpoint) {
        clearVideoTracks();
        return;
      }
      var ep = (cfg.endpoint || '').replace(/\/+$/, '');
      var url = ep + '/api/sub?path=' + encodeURIComponent(subPath) + '&pass=' + encodeURIComponent(cfg.pass || '');
      try {
        var res = await fetch(url, { headers: { 'X-Cinema-Pass': cfg.pass || '' } });
        if (!res.ok) return;
        var text = await res.text();
        var vtt = convertToVtt(text, filename);
        attachVttText(vtt, filename);
      } catch (e) {}
    }

    function populateSubSelector(subs) {
      if (!subSelect) return;
      if (!subs || subs.length === 0) {
        subSelect.innerHTML = '<option value="">无同目录外挂字幕</option>';
        clearVideoTracks();
        return;
      }
      subSelect.innerHTML =
        '<option value="">关闭外挂字幕</option>' +
        subs.map(function (s) {
          return '<option value="' + escapeHtml(s.path) + '" data-name="' + escapeHtml(s.filename) + '">' + escapeHtml(s.filename) + '</option>';
        }).join('');
      // 默认自动挂载匹配度第一条字幕
      subSelect.value = subs[0].path;
      loadRemoteSubtitle(subs[0].path, subs[0].filename);
    }

    if (subSelect) {
      subSelect.addEventListener('change', function () {
        var val = subSelect.value;
        var opt = subSelect.options[subSelect.selectedIndex];
        if (!val) clearVideoTracks();
        else loadRemoteSubtitle(val, opt ? opt.getAttribute('data-name') : val);
      });
    }

    if (subFileInput) {
      subFileInput.addEventListener('change', function () {
        var file = subFileInput.files && subFileInput.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          var vtt = convertToVtt(reader.result, file.name);
          attachVttText(vtt, file.name);
          if (subSelect) {
            var opt = document.createElement('option');
            opt.value = '__local__';
            opt.textContent = '本地: ' + file.name;
            subSelect.appendChild(opt);
            subSelect.value = '__local__';
          }
        };
        reader.readAsText(file, 'utf-8');
        subFileInput.value = '';
      });
    }

    if (cfg.endpoint) epInput.value = cfg.endpoint;
    if (cfg.pass) passInput.value = cfg.pass;
    if (cfg.rootPath) rootInput.value = cfg.rootPath;

    videoEl.addEventListener('timeupdate', function () {
      if (!currentPlayKey || !videoEl.currentTime || videoEl.currentTime < 5) return;
      if (Math.floor(videoEl.currentTime) % 5 === 0) {
        saveProgress(currentPlayKey, videoEl.currentTime, videoEl.duration);
      }
    });

    videoEl.addEventListener('error', function () {
      if (!currentPlayUrl) return;
      phBox.classList.remove('is-hidden');
      phMsg.innerHTML =
        '浏览器暂不支持该封装或音视频编码（常见于 <strong>MKV / H.265 / FLAC / ASS 特效字幕</strong>）。<br>直接点下方 <strong>▶ PotPlayer / VLC</strong> 按钮调用本地播放器硬解秒播！';
    });

    /** 调用 Worker /api/scrape 刮削 Bangumi 番剧元数据 */
    async function scrapeItemMeta(item, customKeyword, force) {
      if (!cfg.endpoint) return null;
      var cacheKey = item.path || item.id;
      if (!force && metaCache[cacheKey] !== undefined) {
        return metaCache[cacheKey];
      }
      var query = (customKeyword || cleanAnimeTitle(item.rawName || item.name)).trim();
      if (!query) return null;

      var ep = (cfg.endpoint || '').replace(/\/+$/, '');
      var url = ep + '/api/scrape?q=' + encodeURIComponent(query);
      try {
        var res = await fetch(url, { headers: { 'X-Cinema-Pass': cfg.pass || '' } });
        if (!res.ok) return null;
        var json = await res.json();
        var meta = json && json.meta ? json.meta : null;
        metaCache[cacheKey] = meta;
        saveJson(META_CACHE_KEY, metaCache);
        return meta;
      } catch (e) {
        return null;
      }
    }

    /** 后台 3 并发队列自动刮削当前目录海报墙 */
    async function runScrapeQueue(list, force) {
      if (!cfg.endpoint) return;
      var myGen = ++scrapeGeneration;
      var pending = list.filter(function (it) {
        var k = it.path || it.id;
        return force || metaCache[k] === undefined;
      });
      if (pending.length === 0) return;

      var done = 0;
      var cursor = 0;
      var total = pending.length;

      async function worker() {
        while (cursor < pending.length && myGen === scrapeGeneration) {
          var item = pending[cursor++];
          var meta = await scrapeItemMeta(item, null, force);
          done++;
          if (myGen !== scrapeGeneration) return;
          if (meta) {
            applyMetaToItem(item, meta);
            patchCardDom(item);
          }
          modeLabel.textContent = '123 WebDAV 302 // 正在自动刮削海报 (' + done + '/' + total + ')...';
        }
      }

      var workers = [];
      for (var w = 0; w < Math.min(3, pending.length); w++) workers.push(worker());
      await Promise.all(workers);
      if (myGen === scrapeGeneration) {
        modeLabel.textContent = '123 WebDAV 302 已连接 // 共 ' + items.length + ' 部番剧（海报刮削完成）';
      }
    }

    function applyMetaToItem(item, meta) {
      if (!meta) return;
      item.meta = meta;
      if (meta.title) item.displayName = meta.title;
      if (meta.cover) item.cover = meta.cover;
      if (meta.score) item.score = meta.score;
      var parts = [];
      if (meta.year) parts.push(meta.year);
      if (meta.eps) parts.push('全 ' + meta.eps + ' 话');
      if (parts.length > 0) item.sub = parts.join(' · ');
    }

    function patchCardDom(item) {
      var idx = items.indexOf(item);
      if (idx === -1) return;
      var card = posterGrid.querySelector('.vw-poster-card[data-item-idx="' + idx + '"]');
      if (!card) return;
      var art = card.querySelector('.vw-poster-art');
      if (item.cover && art) {
        var existingImg = art.querySelector('.vw-poster-img');
        if (existingImg) {
          existingImg.src = item.cover;
        } else {
          var img = document.createElement('img');
          img.className = 'vw-poster-img';
          img.referrerPolicy = 'no-referrer';
          img.alt = item.displayName || item.name;
          img.src = item.cover;
          img.onerror = function () { this.remove(); };
          art.insertBefore(img, art.firstChild);
        }
      }
      var nameEl = card.querySelector('.vw-poster-name');
      if (nameEl && item.displayName) nameEl.textContent = item.displayName;
      var subEl = card.querySelector('.vw-poster-sub');
      if (subEl && item.sub) subEl.textContent = item.sub;
      var resBadge = card.querySelector('.vw-res-badge');
      if (resBadge && item.score) resBadge.textContent = '★ ' + item.score;
    }

    function renderMetaBanner(item, localEpCount) {
      var m = item && item.meta;
      if (!m) {
        metaBanner.style.display = 'none';
        return;
      }
      metaBanner.style.display = 'flex';
      if (m.cover) {
        metaPoster.style.display = 'block';
        metaPoster.src = m.cover;
      } else {
        metaPoster.style.display = 'none';
      }
      metaCn.textContent = m.title || item.name;
      metaScore.style.display = m.score ? 'inline-block' : 'none';
      metaScore.textContent = m.score ? '★ ' + m.score : '';

      var infoBits = [];
      if (m.originalTitle && m.originalTitle !== m.title) infoBits.push(m.originalTitle);
      if (m.year) infoBits.push(m.year);
      if (localEpCount > 0) {
        infoBits.push('网盘已存 ' + localEpCount + ' 集' + (m.eps ? ' / 全 ' + m.eps + ' 话' : ''));
      } else if (m.eps) {
        infoBits.push('全 ' + m.eps + ' 话');
      }
      metaSub.textContent = infoBits.join(' · ');

      metaTags.innerHTML = (m.tags || []).map(function (t) { return '<span>' + escapeHtml(t) + '</span>'; }).join('');
      metaSummary.textContent = m.summary || '暂无简介';
    }

    async function manualRescrape(item) {
      if (!cfg.endpoint) {
        alert('请先连接你的 123 云盘 Worker 后再使用 Bangumi 自动刮削哦～');
        return;
      }
      var def = cleanAnimeTitle(item.rawName || item.name);
      var kw = prompt('请输入准确的番剧名称进行 Bangumi 重新刮削：', def);
      if (!kw || !kw.trim()) return;
      modeLabel.textContent = '正在重新刮削：' + kw.trim() + '...';
      var meta = await scrapeItemMeta(item, kw.trim(), true);
      if (meta) {
        applyMetaToItem(item, meta);
        patchCardDom(item);
        if (currentSeriesItem === item) {
          thTitle.textContent = item.displayName || item.name;
          renderMetaBanner(item, epGrid.querySelectorAll('.vw-ep-btn').length);
        }
        modeLabel.textContent = '刮削成功：' + meta.title + (meta.score ? ' (★ ' + meta.score + ')' : '');
      } else {
        modeLabel.textContent = '未在 Bangumi 搜到「' + kw.trim() + '」，可换简称再试';
      }
    }

    function playStream(title, epInfo, url, playKey, subs) {
      currentPlayUrl = url || '';
      currentPlayKey = playKey || '';
      theaterView.classList.add('is-open');
      thTitle.textContent = title;
      thEpName.textContent = epInfo.label + ' · ' + epInfo.raw + (url ? ' // 302 直链就绪' : ' // 演示占位');

      if (!url) {
        clearVideoTracks();
        populateSubSelector([]);
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
        phBox.classList.remove('is-hidden');
        phMsg.innerHTML =
          '当前为演示番剧卡片。点击右上角 <strong>⚙ 连接 123 云盘</strong> 接入你的 WebDAV 302 接口，或点击 <strong>▶ 直链速播</strong> 粘贴视频链接即刻开播！';
        return;
      }

      phBox.classList.add('is-hidden');
      videoEl.src = url;
      populateSubSelector(subs || []);
      var saved = getProgress(playKey);
      videoEl.onloadedmetadata = function () {
        if (saved && saved.time > 5 && saved.time < (videoEl.duration || 0) - 10) {
          videoEl.currentTime = saved.time;
        }
      };
      videoEl.play().catch(function () {});
    }

    function renderEpisodes(seriesItem, eps) {
      currentSeriesEps = eps || [];
      var seriesTitle = seriesItem.displayName || seriesItem.name;
      renderMetaBanner(seriesItem, eps.length);

      epGrid.innerHTML = eps.map(function (ep, idx) {
        var info = parseEpisodeInfo(ep.raw || ep.name, idx);
        var pKey = (seriesItem.path || seriesItem.id) + '_' + info.raw;
        var prog = getProgress(pKey);
        var pct = prog ? Math.round((prog.ratio || 0) * 100) : 0;
        var hasSubTag = ep.subs && ep.subs.length > 0 ? ' · SUB' : '';
        return (
          '<button class="vw-ep-btn" data-ep-idx="' + idx + '" title="' + escapeHtml(info.raw) + '">' +
            '<span class="vw-ep-top"><span>' + escapeHtml(info.label) + '</span><span class="vw-ep-badge">' + escapeHtml(info.badge + hasSubTag) + '</span></span>' +
            '<span class="vw-ep-prog"><i style="width:' + pct + '%"></i></span>' +
          '</button>'
        );
      }).join('');

      epGrid.querySelectorAll('.vw-ep-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var i = Number(btn.getAttribute('data-ep-idx'));
          var ep = eps[i];
          var info = parseEpisodeInfo(ep.raw || ep.name, i);
          epGrid.querySelectorAll('.vw-ep-btn').forEach(function (b) { b.classList.remove('is-active'); });
          btn.classList.add('is-active');
          playStream(seriesTitle, info, ep.url, (seriesItem.path || seriesItem.id) + '_' + info.raw, ep.subs);
        });
      });

      if (eps.length > 0) {
        var first = epGrid.querySelector('.vw-ep-btn');
        if (first) first.click();
      }
    }

    async function openSeries(item) {
      currentSeriesItem = item;

      if (item.remote && item.isFolder) {
        modeLabel.textContent = '正在读取 123 云盘目录: ' + (item.displayName || item.name) + '...';
        try {
          var list = await fetchPanList(item.path);
          var videos = list.filter(function (f) { return f.type === 0 && isVideoFile(f.filename); });
          var subs = list.filter(function (f) { return f.type === 0 && isSubFile(f.filename); });
          var folders = list.filter(function (f) { return f.type === 1; });
          videos.sort(function (a, b) { return naturalSort(a.filename, b.filename); });
          subs.sort(function (a, b) { return naturalSort(a.filename, b.filename); });

          if (videos.length === 0 && folders.length > 0) {
            currentDirPath = item.path;
            applyRemoteFiles(list, item.path);
            return;
          }

          theaterView.classList.add('is-open');
          theaterView.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (videos.length === 0) {
            thTitle.textContent = item.displayName || item.name;
            thEpName.textContent = '该目录下暂无视频文件';
            renderMetaBanner(item, 0);
            epGrid.innerHTML = '';
            return;
          }

          var eps = videos.map(function (v, idx) {
            return {
              raw: v.filename,
              url: buildPlayUrl(v.path),
              subs: matchSubtitlesForVideo(v.filename, subs, idx)
            };
          });
          modeLabel.textContent = '123 WebDAV 302 // ' + (item.displayName || item.name) + '（已存 ' + eps.length + ' 集' + (subs.length ? ' · ' + subs.length + ' 字幕' : '') + '）';
          renderEpisodes(item, eps);
        } catch (err) {
          theaterView.classList.add('is-open');
          thTitle.textContent = item.displayName || item.name;
          thEpName.textContent = '拉取失败：' + err.message;
        }
        return;
      }

      theaterView.classList.add('is-open');
      theaterView.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (item.remote && !item.isFolder) {
        renderEpisodes(item, [{ raw: item.rawName || item.name, url: buildPlayUrl(item.path) }]);
        return;
      }

      renderEpisodes(item, item.episodes || []);
    }

    function renderGrid(filterText) {
      var q = (filterText || '').trim().toLowerCase();
      var shown = items.filter(function (it) {
        var n1 = (it.displayName || it.name || '').toLowerCase();
        var n2 = (it.rawName || '').toLowerCase();
        return !q || n1.indexOf(q) !== -1 || n2.indexOf(q) !== -1;
      });
      if (shown.length === 0) {
        posterGrid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:30px;opacity:0.75;">未找到匹配的番剧信号～</div>';
        return;
      }
      posterGrid.innerHTML = shown.map(function (it, idx) {
        var realIdx = items.indexOf(it);
        var bgStyle = 'background:' + (it.bg || POSTER_GRADS[idx % POSTER_GRADS.length]) + ';';
        var imgHtml = it.cover
          ? '<img class="vw-poster-img" referrerpolicy="no-referrer" src="' + escapeHtml(it.cover) + '" alt="' + escapeHtml(it.displayName || it.name) + '" onerror="this.remove()">'
          : '';
        var badgeRight = it.score ? '★ ' + it.score : (it.res || '302');
        return (
          '<div class="vw-poster-card" data-item-idx="' + realIdx + '">' +
            '<div class="vw-poster-art" style="' + bgStyle + '">' +
              imgHtml +
              '<button class="vw-poster-edit" data-edit-idx="' + realIdx + '" title="手动输入番名重新刮削海报">✎</button>' +
              '<div class="vw-poster-badges">' +
                '<span>' + escapeHtml(it.tag || '123PAN') + '</span>' +
                '<span class="vw-res-badge">' + escapeHtml(badgeRight) + '</span>' +
              '</div>' +
              '<div class="vw-poster-bottom">' +
                '<div class="vw-poster-name">' + escapeHtml(it.displayName || it.name) + '</div>' +
                '<div class="vw-poster-sub">' + escapeHtml(it.sub || '点击选集播放') + '</div>' +
              '</div>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      posterGrid.querySelectorAll('.vw-poster-card').forEach(function (card) {
        card.addEventListener('click', function (e) {
          var editBtn = e.target.closest('.vw-poster-edit');
          if (editBtn) {
            e.stopPropagation();
            manualRescrape(items[Number(editBtn.getAttribute('data-edit-idx'))]);
            return;
          }
          openSeries(items[Number(card.getAttribute('data-item-idx'))]);
        });
      });
    }

    function buildPlayUrl(filePath) {
      var ep = (cfg.endpoint || '').replace(/\/+$/, '');
      return ep + '/api/play?path=' + encodeURIComponent(filePath) + '&pass=' + encodeURIComponent(cfg.pass || '');
    }

    async function fetchPanList(dirPath) {
      var ep = (cfg.endpoint || '').replace(/\/+$/, '');
      var url = ep + '/api/list?path=' + encodeURIComponent(dirPath || '/');
      var res = await fetch(url, { headers: { 'X-Cinema-Pass': cfg.pass || '' } });
      if (!res.ok) throw new Error('HTTP ' + res.status + '（请检查 Worker 地址与访问密码）');
      var json = await res.json();
      if (json.code && json.code !== 0) throw new Error(json.message || '接口返回错误');
      return json.files || [];
    }

    function applyRemoteFiles(files, dirPath) {
      var list = files.filter(function (f) { return f.type === 1 || isVideoFile(f.filename); });
      list.sort(function (a, b) {
        if (a.type !== b.type) return b.type - a.type;
        return naturalSort(a.filename, b.filename);
      });
      items = list.map(function (f, i) {
        var cleanName = f.filename.replace(/\.[^.]+$/, '');
        var item = {
          id: 'pan-' + i + '-' + f.filename,
          path: f.path,
          isFolder: f.type === 1,
          remote: true,
          rawName: f.filename,
          name: cleanName,
          displayName: cleanName,
          sub: f.type === 1 ? '番剧目录 · 点击选集' : '单集视频 · 302 直链',
          tag: f.type === 1 ? 'SERIES' : 'VIDEO',
          res: '123 302',
          bg: POSTER_GRADS[i % POSTER_GRADS.length]
        };
        if (metaCache[item.path]) {
          applyMetaToItem(item, metaCache[item.path]);
        }
        return item;
      });

      var root = cfg.rootPath || '/';
      if (crumbBox) {
        crumbBox.style.display = dirPath !== root ? 'flex' : 'none';
        crumbPathEl.textContent = 'DIR // ' + dirPath;
      }
      modeLabel.textContent = '123 WebDAV 302 已连接 // 共 ' + items.length + ' 项';
      renderGrid(searchInput.value);
      runScrapeQueue(items, false);
    }

    async function loadRemoteLibrary(targetPath) {
      if (!cfg.endpoint) {
        items = DEMO_LIBRARY.slice();
        if (crumbBox) crumbBox.style.display = 'none';
        modeLabel.textContent = '演示片库模式 // 待连接 123 云盘 WebDAV 302';
        renderGrid(searchInput.value);
        return;
      }
      var dir = targetPath || cfg.rootPath || '/';
      currentDirPath = dir;
      modeLabel.textContent = '正在连接 123 云盘 WebDAV 302...';
      try {
        var files = await fetchPanList(dir);
        applyRemoteFiles(files, dir);
      } catch (err) {
        modeLabel.textContent = '连接失败: ' + err.message;
        items = DEMO_LIBRARY.slice();
        renderGrid(searchInput.value);
      }
    }

    if (crumbUpBtn) {
      crumbUpBtn.addEventListener('click', function () {
        var root = (cfg.rootPath || '/').replace(/\/+$/, '') || '/';
        var parts = currentDirPath.split('/').filter(Boolean);
        parts.pop();
        var parent = '/' + parts.join('/');
        if (parent.length < root.length) parent = root;
        loadRemoteLibrary(parent);
      });
    }

    cfgBtn.addEventListener('click', function () { cfgPanel.classList.toggle('is-open'); });
    rescrapeAllBtn.addEventListener('click', function () {
      if (!cfg.endpoint) { alert('请先连接 123 云盘后再刮削海报哦～'); return; }
      items.forEach(function (it) { delete metaCache[it.path || it.id]; });
      saveJson(META_CACHE_KEY, metaCache);
      runScrapeQueue(items, true);
    });
    thRescrapeBtn.addEventListener('click', function () {
      if (currentSeriesItem) manualRescrape(currentSeriesItem);
    });

    quickBtn.addEventListener('click', function () {
      cfgPanel.classList.add('is-open');
      directInput.focus();
    });
    cfgClose.addEventListener('click', function () { cfgPanel.classList.remove('is-open'); });
    thClose.addEventListener('click', function () {
      videoEl.pause();
      theaterView.classList.remove('is-open');
    });

    saveBtn.addEventListener('click', function () {
      var epRaw = (epInput.value || '').trim().replace(/\/+$/, '');
      if (epRaw && !/^https?:\/\//i.test(epRaw)) epRaw = 'https://' + epRaw;
      epInput.value = epRaw;
      var rp = (rootInput.value || '/').trim() || '/';
      if (rp[0] !== '/') rp = '/' + rp;
      cfg = { endpoint: epRaw, pass: (passInput.value || '').trim(), rootPath: rp };
      saveJson(CFG_KEY, cfg);
      cfgPanel.classList.remove('is-open');
      loadRemoteLibrary(rp);
    });

    demoBtn.addEventListener('click', function () {
      cfg = {};
      saveJson(CFG_KEY, cfg);
      epInput.value = '';
      passInput.value = '';
      rootInput.value = '';
      cfgPanel.classList.remove('is-open');
      loadRemoteLibrary();
    });

    directGo.addEventListener('click', function () {
      var u = (directInput.value || '').trim();
      if (!u) return;
      cfgPanel.classList.remove('is-open');
      var tmp = { id: 'direct', name: '直链速播频道' };
      currentSeriesItem = tmp;
      renderEpisodes(tmp, [{ raw: '自定义视频直链.mp4', url: u }]);
    });

    searchInput.addEventListener('input', function () { renderGrid(searchInput.value); });

    function launchExternal(prefix, btnEl, appName) {
      if (!currentPlayUrl) { alert('请先选择一部真实 123 云盘剧集或粘贴视频直链～'); return; }
      if (navigator.clipboard) {
        navigator.clipboard.writeText(currentPlayUrl).catch(function () {});
      }
      var old = btnEl.textContent;
      btnEl.textContent = '已尝试唤起并复制直链';
      setTimeout(function () { btnEl.textContent = old; }, 2200);
      modeLabel.textContent = '已尝试唤起 ' + appName + '（若未安装或未注册协议，可装 PotPlayer 后按 Ctrl+U 粘贴刚复制的 302 直链）';
      window.location.href = prefix + currentPlayUrl;
    }

    shell.querySelector('#vw-ext-pot').addEventListener('click', function () { launchExternal('potplayer://', this, 'PotPlayer'); });
    shell.querySelector('#vw-ext-vlc').addEventListener('click', function () { launchExternal('vlc://', this, 'VLC'); });
    shell.querySelector('#vw-ext-m3u').addEventListener('click', function () {
      var valid = (currentSeriesEps || []).filter(function (e) { return !!e.url; });
      if (valid.length === 0) { alert('请先点开一部真实 123 云盘番剧再导出播放列表～'); return; }
      var title = (currentSeriesItem && (currentSeriesItem.displayName || currentSeriesItem.name)) || 'EiMoe_Playlist';
      var lines = ['#EXTM3U'];
      valid.forEach(function (ep, idx) {
        var info = parseEpisodeInfo(ep.raw || ep.name, idx);
        lines.push('#EXTINF:-1,' + title + ' - ' + info.label);
        lines.push(ep.url);
      });
      var blob = new Blob([lines.join('\n')], { type: 'audio/x-mpegurl; charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = title.replace(/[\\/:*?"<>|]/g, '_') + '.m3u';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });
    shell.querySelector('#vw-ext-copy').addEventListener('click', function () {
      if (!currentPlayUrl) { alert('当前为演示占位，还没有真实 302 直链哦～'); return; }
      if (navigator.clipboard) {
        navigator.clipboard.writeText(currentPlayUrl).then(function () {
          var b = shell.querySelector('#vw-ext-copy');
          b.textContent = '✓ 已复制 302 直链！';
          setTimeout(function () { b.textContent = '⧉ 复制 302 直链'; }, 1800);
        });
      }
    });

    loadRemoteLibrary();
  }

  document.addEventListener('DOMContentLoaded', initCinema);
  document.addEventListener('pjax:complete', initCinema);
  if (document.readyState !== 'loading') initCinema();
})();
