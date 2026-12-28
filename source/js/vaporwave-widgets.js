/**
 * EiMoe 1995 蒸汽波赛博乐园核心交互引擎
 * - 90s 电视切台遥控器（3 频道换肤 + 切台雪花 + CRT 扫描线 + 像素星尘开关）
 * - 纯 Web Audio API 像素双滚轮磁带机（3 频道合成声景 + 16 柱实时音频频谱，Pjax 切页不断音）
 * - 文章底部霓虹点赞与分享条 + VHS 藏馆分类筛选（全面兼容 Pjax）
 */
(function () {
  if (window.__EIMOE_VW_INIT__) return;
  window.__EIMOE_VW_INIT__ = true;

  var STORAGE_CH = 'eimoe_vw_channel';
  var STORAGE_CRT = 'eimoe_vw_crt';
  var STORAGE_STARS = 'eimoe_vw_stars';

  /* ================================================================
   * 1. 像素星尘轻画布（极低开销，支持随时开关）
   * ================================================================ */
  var starCanvas = null;
  var starCtx = null;
  var starRaf = null;
  var stars = [];
  var starsEnabled = localStorage.getItem(STORAGE_STARS) !== 'off';

  function initStars() {
    if (!starCanvas) {
      starCanvas = document.createElement('canvas');
      starCanvas.id = 'vw-starfield-canvas';
      document.body.insertBefore(starCanvas, document.body.firstChild);
      starCtx = starCanvas.getContext('2d');
      window.addEventListener('resize', resizeStars);
    }
    resizeStars();
    stars = [];
    for (var i = 0; i < 38; i++) {
      stars.push({
        x: Math.random() * starCanvas.width,
        y: Math.random() * starCanvas.height,
        size: Math.random() < 0.65 ? 2 : 3,
        vy: 0.25 + Math.random() * 0.65,
        vx: (Math.random() - 0.5) * 0.22,
        phase: Math.random() * Math.PI * 2,
        colorIdx: i % 3
      });
    }
  }

  function resizeStars() {
    if (!starCanvas) return;
    starCanvas.width = window.innerWidth;
    starCanvas.height = window.innerHeight;
  }

  function getStarPalette() {
    var ch = document.documentElement.getAttribute('data-vw-channel') || 'neon';
    if (ch === 'sunset') return ['#ffbe5c', '#ff5e9c', '#c77dff'];
    if (ch === 'matrix') return ['#00ff88', '#66ffb2', '#00cc66'];
    return ['#00f5d4', '#ff2a85', '#ffbe0b'];
  }

  function loopStars() {
    if (!starsEnabled || !starCtx || !starCanvas) return;
    starCtx.clearRect(0, 0, starCanvas.width, starCanvas.height);
    var palette = getStarPalette();
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      s.y += s.vy;
      s.x += s.vx;
      s.phase += 0.03;
      if (s.y > starCanvas.height + 6) {
        s.y = -6;
        s.x = Math.random() * starCanvas.width;
      }
      if (s.x < -6) s.x = starCanvas.width + 6;
      if (s.x > starCanvas.width + 6) s.x = -6;
      var alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(s.phase));
      starCtx.fillStyle = palette[s.colorIdx];
      starCtx.globalAlpha = alpha;
      starCtx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
    }
    starCtx.globalAlpha = 1;
    starRaf = requestAnimationFrame(loopStars);
  }

  function setStarsState(on) {
    starsEnabled = !!on;
    localStorage.setItem(STORAGE_STARS, starsEnabled ? 'on' : 'off');
    if (starsEnabled) {
      initStars();
      starCanvas.style.display = 'block';
      if (!starRaf) loopStars();
    } else {
      if (starRaf) {
        cancelAnimationFrame(starRaf);
        starRaf = null;
      }
      if (starCanvas) starCanvas.style.display = 'none';
    }
  }

  /* ================================================================
   * 2. 纯 Web Audio API 像素双滚轮磁带机（3 频道合成 + 实时频谱）
   * ================================================================ */
  var TAPE_TRACKS = [
    { id: 'vapor', name: 'SIDE A // 午夜合成波和弦', mode: 'vapor' },
    { id: 'rain', name: 'SIDE B // 深夜窗边雨声', mode: 'rain' },
    { id: 'chip', name: 'SIDE C // 8-BIT 星空八音盒', mode: 'chip' }
  ];

  var audioCtx = null;
  var masterGain = null;
  var analyser = null;
  var isPlaying = false;
  var currentTrackIdx = 0;
  var stepTimer = null;
  var activeNodes = [];
  var vizRaf = null;
  var volumeValue = 0.35;

  function ensureAudio() {
    if (!audioCtx) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = volumeValue;
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.8;
      masterGain.connect(analyser);
      analyser.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function stopTrackAudio() {
    if (stepTimer) {
      clearInterval(stepTimer);
      stepTimer = null;
    }
    for (var i = 0; i < activeNodes.length; i++) {
      try {
        if (activeNodes[i].stop) activeNodes[i].stop();
        if (activeNodes[i].disconnect) activeNodes[i].disconnect();
      } catch (e) {}
    }
    activeNodes = [];
  }

  /** 频道 A：经典 Vaporwave / CityPop 温暖合成器慢七和弦 */
  function startVaporChords() {
    var chords = [
      [174.61, 207.65, 261.63, 311.13, 392.0], // Fm9
      [138.59, 174.61, 207.65, 261.63, 349.23], // DbMaj7
      [116.54, 174.61, 207.65, 261.63, 311.13], // Bbm9
      [130.81, 174.61, 233.08, 293.66, 349.23]  // C7sus4
    ];
    var step = 0;

    function playChord() {
      if (!audioCtx || !isPlaying) return;
      var notes = chords[step % chords.length];
      var now = audioCtx.currentTime;
      var dur = 3.6;

      var filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.linearRampToValueAtTime(1180, now + 1.4);
      filter.frequency.linearRampToValueAtTime(520, now + dur);

      var env = audioCtx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.18, now + 0.75);
      env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      filter.connect(env);
      env.connect(masterGain);

      notes.forEach(function (freq, idx) {
        var osc = audioCtx.createOscillator();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime((idx - 2) * 5.5, now);

        var noteGain = audioCtx.createGain();
        noteGain.gain.value = idx % 2 === 0 ? 0.24 : 0.08;

        osc.connect(noteGain);
        noteGain.connect(filter);
        osc.start(now + idx * 0.04);
        osc.stop(now + dur + 0.08);
      });
      step++;
    }

    playChord();
    stepTimer = setInterval(playChord, 3400);
  }

  /** 频道 B：治愈深夜窗边雨声 + 轻磁带底噪 */
  function startMidnightRain() {
    var bufferSize = audioCtx.sampleRate * 3;
    var buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var i = 0; i < bufferSize; i++) {
      var white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }

    var src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    var lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1150;

    var hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 180;

    var g = audioCtx.createGain();
    g.gain.value = 0.85;

    src.connect(lp);
    lp.connect(hp);
    hp.connect(g);
    g.connect(masterGain);
    src.start();
    activeNodes.push(src, lp, hp, g);
  }

  /** 频道 C：8-Bit 像素星空慢八音盒 */
  function startChiptuneLullaby() {
    var melody = [
      523.25, 659.25, 783.99, 987.77, 783.99, 659.25,
      440.00, 523.25, 659.25, 783.99, 659.25, 523.25,
      349.23, 440.00, 523.25, 659.25, 523.25, 440.00,
      392.00, 493.88, 587.33, 783.99, 587.33, 493.88
    ];
    var idx = 0;

    function tickNote() {
      if (!audioCtx || !isPlaying) return;
      var now = audioCtx.currentTime;
      var freq = melody[idx % melody.length];

      var osc = audioCtx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);

      var filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1800;

      var env = audioCtx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.11, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0008, now + 0.48);

      osc.connect(filter);
      filter.connect(env);
      env.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.52);

      // 每 6 拍补一个柔和三角波低音
      if (idx % 6 === 0) {
        var bass = audioCtx.createOscillator();
        bass.type = 'triangle';
        bass.frequency.setValueAtTime(freq / 4, now);
        var bEnv = audioCtx.createGain();
        bEnv.gain.setValueAtTime(0.0001, now);
        bEnv.gain.linearRampToValueAtTime(0.22, now + 0.08);
        bEnv.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
        bass.connect(bEnv);
        bEnv.connect(masterGain);
        bass.start(now);
        bass.stop(now + 2.25);
      }

      idx++;
    }

    tickNote();
    stepTimer = setInterval(tickNote, 380);
  }

  function startCurrentTrack() {
    ensureAudio();
    stopTrackAudio();
    isPlaying = true;
    var mode = TAPE_TRACKS[currentTrackIdx].mode;
    if (mode === 'vapor') startVaporChords();
    else if (mode === 'rain') startMidnightRain();
    else startChiptuneLullaby();
    updateTapeUI();
    startViz();
  }

  function pauseCurrentTrack() {
    isPlaying = false;
    stopTrackAudio();
    updateTapeUI();
  }

  function startViz() {
    if (vizRaf) return;
    var canvas = document.getElementById('vw-audio-viz');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var bins = new Uint8Array(analyser ? analyser.frequencyBinCount : 32);

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var bars = 16;
      var gap = 3;
      var barW = (canvas.width - gap * (bars + 1)) / bars;

      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(bins);
      }

      for (var i = 0; i < bars; i++) {
        var val = isPlaying && analyser ? bins[i + 1] || 0 : 8;
        var norm = Math.min(1, (val / 210) + (isPlaying ? 0.08 : 0));
        var h = Math.max(3, Math.round(norm * (canvas.height - 6)));
        var x = gap + i * (barW + gap);
        var y = canvas.height - h - 2;

        var grad = ctx.createLinearGradient(0, canvas.height, 0, 0);
        grad.addColorStop(0, '#00f5d4');
        grad.addColorStop(0.55, '#9b5de5');
        grad.addColorStop(1, '#ff2a85');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, barW, h);
      }

      if (isPlaying) {
        vizRaf = requestAnimationFrame(draw);
      } else {
        vizRaf = null;
      }
    }

    draw();
  }

  /* ================================================================
   * 3. 切台遥控器 & 磁带机悬浮停靠 DOM（挂载 body 永不被 Pjax 清除）
   * ================================================================ */
  var dockEls = {};

  function triggerTvStatic() {
    var flash = document.createElement('div');
    flash.className = 'vw-static-flash';
    document.body.appendChild(flash);
    setTimeout(function () {
      flash.remove();
    }, 340);
  }

  function applyChannel(ch, withFlash) {
    if (ch === 'neon') {
      document.documentElement.removeAttribute('data-vw-channel');
    } else {
      document.documentElement.setAttribute('data-vw-channel', ch);
    }
    localStorage.setItem(STORAGE_CH, ch);
    if (withFlash) triggerTvStatic();
    updateRemoteUI();
  }

  function applyCrt(level) {
    document.documentElement.setAttribute('data-vw-crt', level);
    localStorage.setItem(STORAGE_CRT, level);
    updateRemoteUI();
  }

  function updateRemoteUI() {
    var ch = localStorage.getItem(STORAGE_CH) || 'neon';
    var crt = localStorage.getItem(STORAGE_CRT) || 'normal';
    var chLabel = ch === 'sunset' ? 'CH-02' : ch === 'matrix' ? 'CH-03' : 'CH-01';
    if (dockEls.remotePill) {
      dockEls.remotePill.innerHTML = '<span class="vw-dock-dot"></span>' + chLabel + ' 📺';
    }
    if (!dockEls.remoteWin) return;
    var btns = dockEls.remoteWin.querySelectorAll('.vw-ch-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('is-active', btns[i].getAttribute('data-ch') === ch);
    }
    var crtBtn = dockEls.remoteWin.querySelector('#vw-btn-crt');
    if (crtBtn) {
      var crtText = crt === 'off' ? 'CRT: 关' : crt === 'high' ? 'CRT: 浓' : 'CRT: 轻';
      crtBtn.textContent = crtText;
      crtBtn.classList.toggle('is-active', crt !== 'off');
    }
    var starBtn = dockEls.remoteWin.querySelector('#vw-btn-stars');
    if (starBtn) {
      starBtn.textContent = starsEnabled ? '星尘: 开' : '星尘: 关';
      starBtn.classList.toggle('is-active', starsEnabled);
    }
  }

  function updateTapeUI() {
    var track = TAPE_TRACKS[currentTrackIdx];
    if (dockEls.tapePill) {
      dockEls.tapePill.classList.toggle('is-playing', isPlaying);
      dockEls.tapePill.innerHTML =
        '<span class="vw-dock-dot"></span>' + (isPlaying ? 'ON AIR 📼' : 'TAPE 📼');
    }
    if (!dockEls.tapeWin) return;
    var deck = dockEls.tapeWin.querySelector('.vw-cassette-deck');
    if (deck) deck.classList.toggle('is-spinning', isPlaying);
    var label = dockEls.tapeWin.querySelector('.vw-cassette-label');
    if (label) label.textContent = track.name;
    var playBtn = dockEls.tapeWin.querySelector('#vw-tape-toggle');
    if (playBtn) playBtn.textContent = isPlaying ? '❚❚ PAUSE' : '▶ PLAY';
  }

  function mountDock() {
    if (document.querySelector('.vw-dock-wrap')) return;

    var wrap = document.createElement('div');
    wrap.className = 'vw-dock-wrap';
    wrap.innerHTML =
      '<div class="vw-mini-win" id="vw-remote-win">' +
        '<div class="vw-mini-bar"><span>TV_REMOTE.EXE // 切台</span><button class="vw-mini-close" data-close="remote">×</button></div>' +
        '<div class="vw-mini-body">' +
          '<p class="vw-ctrl-label">▸ 切换频道皮肤</p>' +
          '<div class="vw-ch-grid">' +
            '<button class="vw-ch-btn" data-ch="neon">CH-01 // 午夜霓虹（默认）</button>' +
            '<button class="vw-ch-btn" data-ch="sunset">CH-02 // 樱花落日黄昏</button>' +
            '<button class="vw-ch-btn" data-ch="matrix">CH-03 // 90s 黑客绿屏</button>' +
          '</div>' +
          '<p class="vw-ctrl-label">▸ 氛围特效开关</p>' +
          '<div class="vw-toggle-row">' +
            '<button class="vw-toggle-btn" id="vw-btn-crt">CRT: 轻</button>' +
            '<button class="vw-toggle-btn" id="vw-btn-stars">星尘: 开</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="vw-mini-win" id="vw-tape-win">' +
        '<div class="vw-mini-bar"><span>WALKMAN_95.EXE // 午夜电台</span><button class="vw-mini-close" data-close="tape">×</button></div>' +
        '<div class="vw-mini-body">' +
          '<div class="vw-cassette-deck">' +
            '<div class="vw-cassette-label">SIDE A // 午夜合成波和弦</div>' +
            '<div class="vw-cassette-reels">' +
              '<div class="vw-reel"></div>' +
              '<div class="vw-tape-bridge"></div>' +
              '<div class="vw-reel"></div>' +
            '</div>' +
            '<canvas id="vw-audio-viz" width="244" height="44"></canvas>' +
          '</div>' +
          '<div class="vw-tape-controls">' +
            '<button id="vw-tape-prev">◀ PREV</button>' +
            '<button id="vw-tape-toggle">▶ PLAY</button>' +
            '<button id="vw-tape-next">NEXT ▶</button>' +
          '</div>' +
          '<div class="vw-tape-vol">' +
            '<span>VOL</span>' +
            '<input id="vw-tape-vol-slider" type="range" min="0" max="100" value="35">' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="vw-dock-pills">' +
        '<button class="vw-dock-btn" id="vw-pill-remote" title="切换电视频道与特效"><span class="vw-dock-dot"></span>CH-01 📺</button>' +
        '<button class="vw-dock-btn" id="vw-pill-tape" title="打开午夜蒸汽波磁带电台"><span class="vw-dock-dot"></span>TAPE 📼</button>' +
      '</div>';

    document.body.appendChild(wrap);

    dockEls.remoteWin = wrap.querySelector('#vw-remote-win');
    dockEls.tapeWin = wrap.querySelector('#vw-tape-win');
    dockEls.remotePill = wrap.querySelector('#vw-pill-remote');
    dockEls.tapePill = wrap.querySelector('#vw-pill-tape');

    dockEls.remotePill.addEventListener('click', function () {
      dockEls.tapeWin.classList.remove('is-open');
      dockEls.remoteWin.classList.toggle('is-open');
    });

    dockEls.tapePill.addEventListener('click', function () {
      dockEls.remoteWin.classList.remove('is-open');
      dockEls.tapeWin.classList.toggle('is-open');
      if (dockEls.tapeWin.classList.contains('is-open')) startViz();
    });

    wrap.querySelectorAll('.vw-mini-close').forEach(function (btn) {
      btn.addEventListener('click', function () {
        dockEls.remoteWin.classList.remove('is-open');
        dockEls.tapeWin.classList.remove('is-open');
      });
    });

    dockEls.remoteWin.querySelectorAll('.vw-ch-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyChannel(btn.getAttribute('data-ch'), true);
      });
    });

    dockEls.remoteWin.querySelector('#vw-btn-crt').addEventListener('click', function () {
      var cur = localStorage.getItem(STORAGE_CRT) || 'normal';
      var next = cur === 'normal' ? 'high' : cur === 'high' ? 'off' : 'normal';
      applyCrt(next);
    });

    dockEls.remoteWin.querySelector('#vw-btn-stars').addEventListener('click', function () {
      setStarsState(!starsEnabled);
      updateRemoteUI();
    });

    dockEls.tapeWin.querySelector('#vw-tape-toggle').addEventListener('click', function () {
      if (isPlaying) pauseCurrentTrack();
      else startCurrentTrack();
    });

    dockEls.tapeWin.querySelector('#vw-tape-prev').addEventListener('click', function () {
      currentTrackIdx = (currentTrackIdx - 1 + TAPE_TRACKS.length) % TAPE_TRACKS.length;
      if (isPlaying) startCurrentTrack();
      else updateTapeUI();
    });

    dockEls.tapeWin.querySelector('#vw-tape-next').addEventListener('click', function () {
      currentTrackIdx = (currentTrackIdx + 1) % TAPE_TRACKS.length;
      if (isPlaying) startCurrentTrack();
      else updateTapeUI();
    });

    dockEls.tapeWin.querySelector('#vw-tape-vol-slider').addEventListener('input', function (e) {
      volumeValue = Number(e.target.value) / 100;
      if (masterGain && audioCtx) {
        masterGain.gain.setTargetAtTime(volumeValue, audioCtx.currentTime, 0.04);
      }
    });

    // 恢复已保存偏好
    var savedCh = localStorage.getItem(STORAGE_CH) || 'neon';
    var savedCrt = localStorage.getItem(STORAGE_CRT) || 'normal';
    applyChannel(savedCh, false);
    applyCrt(savedCrt);
    setStarsState(starsEnabled);
    updateTapeUI();
  }

  /* ================================================================
   * 4. 文章底霓虹点赞分享条 + VHS 藏馆筛选（兼容 Pjax）
   * ================================================================ */
  function mountPostSignalBar() {
    var postBox = document.querySelector('#post #article-container');
    if (!postBox || document.querySelector('.vw-post-signal-bar')) return;

    var key = 'eimoe_like_' + location.pathname;
    var liked = localStorage.getItem(key) === '1';
    var baseCount = 17 + (location.pathname.length % 19);

    var bar = document.createElement('div');
    bar.className = 'vw-post-signal-bar';
    bar.innerHTML =
      '<div class="vw-signal-text">📡 接收到来自 EIMOE.CN 的频率信号 · 觉得不错就发个波吧～</div>' +
      '<div class="vw-signal-actions">' +
        '<button class="vw-like-btn' + (liked ? ' is-liked' : '') + '">♥ 点赞信号 (<span class="vw-like-num">' + (baseCount + (liked ? 1 : 0)) + '</span>)</button>' +
        '<button class="vw-share-btn">⧉ 复制链接</button>' +
      '</div>';

    postBox.insertAdjacentElement('afterend', bar);

    var likeBtn = bar.querySelector('.vw-like-btn');
    var numEl = bar.querySelector('.vw-like-num');
    likeBtn.addEventListener('click', function () {
      liked = !liked;
      localStorage.setItem(key, liked ? '1' : '0');
      likeBtn.classList.toggle('is-liked', liked);
      numEl.textContent = baseCount + (liked ? 1 : 0);
    });

    var shareBtn = bar.querySelector('.vw-share-btn');
    shareBtn.addEventListener('click', function () {
      var url = location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          shareBtn.textContent = '✓ 已复制！';
          setTimeout(function () { shareBtn.textContent = '⧉ 复制链接'; }, 1800);
        });
      }
    });
  }

  function bindVhsCollectionFilters() {
    var filterWrap = document.querySelector('.vw-vhs-filters');
    if (!filterWrap || filterWrap.dataset.bound === '1') return;
    filterWrap.dataset.bound = '1';

    var buttons = filterWrap.querySelectorAll('.vw-vhs-filter');
    var cards = document.querySelectorAll('.vw-vhs-card');

    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tag = btn.getAttribute('data-filter');
        buttons.forEach(function (b) { b.classList.remove('is-active'); });
        btn.classList.add('is-active');
        cards.forEach(function (card) {
          var cats = (card.getAttribute('data-cat') || '').split(',');
          var show = tag === 'all' || cats.indexOf(tag) !== -1;
          card.classList.toggle('is-hidden', !show);
        });
      });
    });
  }

  function onPageReady() {
    mountDock();
    mountPostSignalBar();
    bindVhsCollectionFilters();
  }

  document.addEventListener('DOMContentLoaded', onPageReady);
  document.addEventListener('pjax:complete', onPageReady);
  if (document.readyState !== 'loading') onPageReady();
})();
