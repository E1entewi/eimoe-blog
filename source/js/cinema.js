/**
 * EiMoe 1995 爆米花风看番影院前端引擎 (/cinema/)
 * - 仿网易爆米花海报墙 + 剧集选集 + 自动记忆播放进度
 * - 支持对接 Cloudflare Worker 123 云盘 302 边缘接口（0 博客带宽消耗）
 * - 支持一键唤起 PotPlayer / VLC / IINA 本地播放器硬解 MKV & ASS 特效字幕
 */
(function () {
  var CFG_KEY = 'eimoe_pan123_cinema_cfg';
  var PROG_PREFIX = 'eimoe_cinema_prog_';

  var DEMO_LIBRARY = [
    {
      id: 'demo-psg',
      name: '吊带袜天使 Panty & Stocking',
      sub: '全 13 话 · 演示番剧',
      res: '1080P',
      tag: 'DEMO',
      bg: 'linear-gradient(135deg, #241046 0%, #9b2c87 52%, #ff2a85 100%)',
      episodes: [
        { name: '第 01 话', url: '' },
        { name: '第 02 话', url: '' },
        { name: '第 03 话', url: '' },
        { name: '第 04 话', url: '' }
      ]
    },
    {
      id: 'demo-edgerunners',
      name: '赛博朋克：边缘行者',
      sub: '全 10 话 · 演示番剧',
      res: '4K HDR',
      tag: 'DEMO',
      bg: 'linear-gradient(135deg, #1b0b28 0%, #c026d3 55%, #ffbe0b 100%)',
      episodes: [
        { name: 'EP 01 Let You Down', url: '' },
        { name: 'EP 02 Like A Boy', url: '' },
        { name: 'EP 10 My Moon My Man', url: '' }
      ]
    },
    {
      id: 'demo-touhou',
      name: '幻想万华镜 // 东方同人',
      sub: '全 18 话 · 演示番剧',
      res: '1080P',
      tag: 'TOUHOU',
      bg: 'linear-gradient(135deg, #100926 0%, #5b21b6 55%, #00f5d4 100%)',
      episodes: [
        { name: '春雪异变之章', url: '' },
        { name: '红雾异变之章', url: '' },
        { name: '永夜异变之章', url: '' }
      ]
    },
    {
      id: 'demo-bebop',
      name: '星际牛仔 Cowboy Bebop',
      sub: '全 26 话 · 演示番剧',
      res: 'BD 1080P',
      tag: '90s',
      bg: 'linear-gradient(135deg, #0f172a 0%, #4338ca 55%, #ec4899 100%)',
      episodes: [
        { name: 'Session #1', url: '' },
        { name: 'Session #5', url: '' }
      ]
    }
  ];

  var POSTER_GRADS = [
    'linear-gradient(135deg, #241046 0%, #9b2c87 55%, #ff2a85 100%)',
    'linear-gradient(135deg, #0f172a 0%, #4f46e5 55%, #00f5d4 100%)',
    'linear-gradient(135deg, #2d0a31 0%, #db2777 52%, #ffbe0b 100%)',
    'linear-gradient(135deg, #130b2c 0%, #7c3aed 55%, #38bdf8 100%)'
  ];

  function loadCfg() {
    try {
      return JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
    } catch (e) {
      return {};
    }
  }

  function saveCfg(cfg) {
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  }

  function isVideoFile(name) {
    return /\.(mp4|mkv|webm|m4v|mov|flv|ts|avi)$/i.test(name || '');
  }

  function naturalSort(a, b) {
    return String(a).localeCompare(String(b), 'zh-CN', { numeric: true, sensitivity: 'base' });
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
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
    var videoEl = shell.querySelector('#vw-video');
    var phBox = shell.querySelector('#vw-video-placeholder');
    var phMsg = shell.querySelector('#vw-ph-msg');
    var epGrid = shell.querySelector('#vw-ep-grid');
    var posterGrid = shell.querySelector('#vw-poster-grid');
    var crumbBox = shell.querySelector('#vw-cinema-crumb');
    var crumbPathEl = shell.querySelector('#vw-crumb-path');
    var crumbUpBtn = shell.querySelector('#vw-crumb-up');

    var items = DEMO_LIBRARY.slice();
    var currentPlayUrl = '';
    var currentPlayKey = '';
    var currentDirPath = '/';
    var cfg = loadCfg();

    if (cfg.endpoint) epInput.value = cfg.endpoint;
    if (cfg.pass) passInput.value = cfg.pass;
    if (cfg.rootPath) rootInput.value = cfg.rootPath;

    // 播放进度记忆
    videoEl.addEventListener('timeupdate', function () {
      if (!currentPlayKey || !videoEl.currentTime || videoEl.currentTime < 5) return;
      if (Math.floor(videoEl.currentTime) % 5 === 0) {
        localStorage.setItem(PROG_PREFIX + currentPlayKey, String(Math.floor(videoEl.currentTime)));
      }
    });

    videoEl.addEventListener('error', function () {
      if (!currentPlayUrl) return;
      phBox.classList.remove('is-hidden');
      phMsg.innerHTML =
        '浏览器原生暂不支持此编码（常见于 <strong>MKV / H.265 / FLAC</strong> 番剧）或直链已过期。<br>请直接点下方 <strong>▶ PotPlayer / VLC</strong> 按钮调用本地播放器硬解秒播！';
    });

    function playStream(title, epName, url, playKey) {
      currentPlayUrl = url || '';
      currentPlayKey = playKey || '';
      theaterView.classList.add('is-open');
      thTitle.textContent = title;
      thEpName.textContent = epName + (url ? ' // 302 直链就绪' : ' // 演示占位');

      if (!url) {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
        phBox.classList.remove('is-hidden');
        phMsg.innerHTML =
          '当前为演示番剧卡片。点击右上角 <strong>⚙ 连接 123 云盘</strong> 接入你的 Cloudflare Worker 302 接口，或直接粘贴任意 MP4 直链即可开播！';
        return;
      }

      phBox.classList.add('is-hidden');
      videoEl.src = url;
      var savedSec = Number(localStorage.getItem(PROG_PREFIX + playKey) || 0);
      videoEl.onloadedmetadata = function () {
        if (savedSec > 5 && savedSec < (videoEl.duration || 0) - 10) {
          videoEl.currentTime = savedSec;
        }
      };
      videoEl.play().catch(function () {});
    }

    function renderEpisodes(seriesTitle, eps) {
      epGrid.innerHTML = eps.map(function (ep, idx) {
        return '<button class="vw-ep-btn" data-ep-idx="' + idx + '" title="' + escapeHtml(ep.name) + '">' + escapeHtml(ep.name) + '</button>';
      }).join('');

      epGrid.querySelectorAll('.vw-ep-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var i = Number(btn.getAttribute('data-ep-idx'));
          var ep = eps[i];
          epGrid.querySelectorAll('.vw-ep-btn').forEach(function (b) { b.classList.remove('is-active'); });
          btn.classList.add('is-active');
          playStream(seriesTitle, ep.name, ep.url, seriesTitle + '_' + ep.name);
        });
      });

      if (eps.length > 0) {
        var first = epGrid.querySelector('.vw-ep-btn');
        if (first) first.click();
      }
    }

    async function openSeries(item) {
      // 如果来自远程 123 云盘 WebDAV 文件夹：先检查里面是视频剧集还是还有子目录
      if (item.remote && item.isFolder) {
        modeLabel.textContent = '正在读取 123 云盘目录: ' + item.name + '...';
        try {
          var list = await fetchPanList(item.path);
          var videos = list.filter(function (f) { return f.type === 0 && isVideoFile(f.filename); });
          var folders = list.filter(function (f) { return f.type === 1; });
          videos.sort(function (a, b) { return naturalSort(a.filename, b.filename); });

          // 如果该文件夹下主要是子目录且还没有直接视频，则进入下一层海报墙浏览
          if (videos.length === 0 && folders.length > 0) {
            currentDirPath = item.path;
            applyRemoteFiles(list, item.path);
            return;
          }

          theaterView.classList.add('is-open');
          theaterView.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (videos.length === 0) {
            thTitle.textContent = item.name;
            thEpName.textContent = '该目录下暂无视频文件';
            epGrid.innerHTML = '';
            return;
          }
          var eps = videos.map(function (v) {
            return {
              name: v.filename.replace(/\.[^.]+$/, ''),
              url: buildPlayUrl(v.path)
            };
          });
          modeLabel.textContent = '123 WebDAV 302 已连接 // ' + item.name + ' (' + eps.length + ' 集)';
          renderEpisodes(item.name, eps);
        } catch (err) {
          theaterView.classList.add('is-open');
          thTitle.textContent = item.name;
          thEpName.textContent = '拉取失败：' + err.message;
        }
        return;
      }

      theaterView.classList.add('is-open');
      theaterView.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (item.remote && !item.isFolder) {
        renderEpisodes(item.name, [{ name: item.name, url: buildPlayUrl(item.path) }]);
        return;
      }

      renderEpisodes(item.name, item.episodes || []);
    }

    function renderGrid(filterText) {
      var q = (filterText || '').trim().toLowerCase();
      var shown = items.filter(function (it) {
        return !q || it.name.toLowerCase().indexOf(q) !== -1;
      });
      if (shown.length === 0) {
        posterGrid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:30px;opacity:0.75;">未找到匹配的番剧信号～</div>';
        return;
      }
      posterGrid.innerHTML = shown.map(function (it, idx) {
        var style = it.cover
          ? 'background-image:url(' + escapeHtml(it.cover) + ');'
          : 'background:' + (it.bg || POSTER_GRADS[idx % POSTER_GRADS.length]) + ';';
        return (
          '<div class="vw-poster-card" data-item-idx="' + items.indexOf(it) + '">' +
            '<div class="vw-poster-art" style="' + style + '">' +
              '<div class="vw-poster-badges">' +
                '<span>' + escapeHtml(it.tag || '123PAN') + '</span>' +
                '<span class="vw-res-badge">' + escapeHtml(it.res || '302') + '</span>' +
              '</div>' +
              '<div class="vw-poster-bottom">' +
                '<div class="vw-poster-name">' + escapeHtml(it.name) + '</div>' +
                '<div class="vw-poster-sub">' + escapeHtml(it.sub || '点击选集播放') + '</div>' +
              '</div>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      posterGrid.querySelectorAll('.vw-poster-card').forEach(function (card) {
        card.addEventListener('click', function () {
          var idx = Number(card.getAttribute('data-item-idx'));
          openSeries(items[idx]);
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
      var res = await fetch(url, {
        headers: { 'X-Cinema-Pass': cfg.pass || '' }
      });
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
        return {
          id: 'pan-' + i + '-' + f.filename,
          path: f.path,
          isFolder: f.type === 1,
          remote: true,
          name: f.filename.replace(/\.[^.]+$/, ''),
          sub: f.type === 1 ? '番剧目录 · 点击进入' : '单集视频 · 302 直链',
          tag: f.type === 1 ? 'SERIES' : 'VIDEO',
          res: '123 302',
          bg: POSTER_GRADS[i % POSTER_GRADS.length]
        };
      });
      var root = cfg.rootPath || '/';
      if (crumbBox) {
        crumbBox.style.display = dirPath !== root ? 'flex' : 'none';
        crumbPathEl.textContent = 'DIR // ' + dirPath;
      }
      modeLabel.textContent = '123 WebDAV 302 已连接 // 共 ' + items.length + ' 项';
      renderGrid(searchInput.value);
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

    // 按钮交互
    cfgBtn.addEventListener('click', function () { cfgPanel.classList.toggle('is-open'); });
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
      cfg = {
        endpoint: epRaw,
        pass: (passInput.value || '').trim(),
        rootPath: rp
      };
      saveCfg(cfg);
      cfgPanel.classList.remove('is-open');
      loadRemoteLibrary(rp);
    });

    demoBtn.addEventListener('click', function () {
      cfg = {};
      saveCfg(cfg);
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
      renderEpisodes('直链速播频道', [{ name: '自定义视频直链', url: u }]);
    });

    searchInput.addEventListener('input', function () { renderGrid(searchInput.value); });

    // 外呼本地播放器按钮（解决 MKV / H.265 / ASS 特效字幕）
    function launchExternal(prefix) {
      if (!currentPlayUrl) {
        alert('请先选择一部真实 123 云盘剧集或粘贴视频直链～');
        return;
      }
      window.location.href = prefix + currentPlayUrl;
    }

    shell.querySelector('#vw-ext-pot').addEventListener('click', function () { launchExternal('potplayer://'); });
    shell.querySelector('#vw-ext-vlc').addEventListener('click', function () { launchExternal('vlc://'); });
    shell.querySelector('#vw-ext-iina').addEventListener('click', function () { launchExternal('iina://weblink?url='); });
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
