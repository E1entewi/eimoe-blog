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
   * 2. 双模蒸汽波音乐播放器引擎（支持 Web Audio 合成 + 真实 MP3 歌曲）
   *    明天添加本地 MP3 只需往 TAPE_TRACKS 里填 { mode: 'mp3', url: '/music/xxx.mp3', ... }
   * ================================================================ */
  var TAPE_TRACKS = [
    {
      id: 'vapor',
      name: 'Midnight Frequency 1995 (合成波)',
      artist: 'EiMoe Vaporwave Radio',
      tag: 'SIDE A',
      cover: '/img/vaporwave-banner.jpg',
      mode: 'vapor',
      duration: 180
    },
    {
      id: 'rain',
      name: '深夜窗边 Lo-Fi 雨声电台',
      artist: 'EiMoe Ambient FM',
      tag: 'SIDE B',
      cover: '/img/stocking-avatar.jpg',
      mode: 'rain',
      duration: 180
    },
    {
      id: 'chip',
      name: '8-Bit 像素星空八音盒',
      artist: 'EiMoe Chiptune 1995',
      tag: 'SIDE C',
      cover: '/img/vaporwave-banner.jpg',
      mode: 'chip',
      duration: 180
    }
  ];

  var audioCtx = null;
  var masterGain = null;
  var analyser = null;
  var htmlAudio = null;
  var htmlAudioSource = null;
  var isPlaying = false;
  var currentTrackIdx = 0;
  var loopSingle = false;
  var stepTimer = null;
  var progressTimer = null;
  var synthElapsed = 0;
  var activeNodes = [];
  var vizRaf = null;
  var volumeValue = 0.4;

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00';
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' + s : s);
  }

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

  function ensureHtmlAudio() {
    if (!htmlAudio) {
      htmlAudio = new Audio();
      htmlAudio.crossOrigin = 'anonymous';
      htmlAudio.addEventListener('ended', function () {
        if (loopSingle) {
          htmlAudio.currentTime = 0;
          htmlAudio.play();
        } else {
          currentTrackIdx = (currentTrackIdx + 1) % TAPE_TRACKS.length;
          startCurrentTrack();
        }
      });
    }
    if (!htmlAudioSource && audioCtx) {
      try {
        htmlAudioSource = audioCtx.createMediaElementSource(htmlAudio);
        htmlAudioSource.connect(masterGain);
      } catch (e) {}
    }
  }

  function stopTrackAudio() {
    if (stepTimer) {
      clearInterval(stepTimer);
      stepTimer = null;
    }
    if (progressTimer) {
      clearInterval(progressTimer);
      progressTimer = null;
    }
    if (htmlAudio) {
      try { htmlAudio.pause(); } catch (e) {}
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

  function updateProgressUI() {
    if (!dockEls.tapeWin) return;
    var track = TAPE_TRACKS[currentTrackIdx];
    var curEl = dockEls.tapeWin.querySelector('#vw-time-cur');
    var durEl = dockEls.tapeWin.querySelector('#vw-time-dur');
    var fillEl = dockEls.tapeWin.querySelector('#vw-track-fill');
    if (!curEl || !durEl || !fillEl) return;

    if (track.mode === 'mp3' && htmlAudio) {
      var cur = htmlAudio.currentTime || 0;
      var dur = htmlAudio.duration || track.duration || 180;
      curEl.textContent = fmtTime(cur);
      durEl.textContent = fmtTime(dur);
      fillEl.style.width = Math.min(100, (cur / Math.max(1, dur)) * 100) + '%';
    } else {
      var cycle = track.duration || 180;
      curEl.textContent = fmtTime(synthElapsed % cycle);
      durEl.textContent = '∞ LIVE';
      fillEl.style.width = Math.min(100, ((synthElapsed % cycle) / cycle) * 100) + '%';
    }
  }

  function startCurrentTrack() {
    ensureAudio();
    stopTrackAudio();
    isPlaying = true;
    synthElapsed = 0;
    var track = TAPE_TRACKS[currentTrackIdx];

    if (track.mode === 'mp3' && track.url) {
      ensureHtmlAudio();
      if (htmlAudio.src.indexOf(track.url) === -1) {
        htmlAudio.src = track.url;
      }
      htmlAudio.currentTime = 0;
      htmlAudio.play().catch(function () {});
    } else if (track.mode === 'vapor') {
      startVaporChords();
    } else if (track.mode === 'rain') {
      startMidnightRain();
    } else {
      startChiptuneLullaby();
    }

    progressTimer = setInterval(function () {
      if (!isPlaying) return;
      synthElapsed += 0.5;
      updateProgressUI();
    }, 500);

    updateTapeUI();
    updateProgressUI();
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
      var bars = 14;
      var gap = 2;
      var barW = (canvas.width - gap * (bars + 1)) / bars;

      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(bins);
      }

      for (var i = 0; i < bars; i++) {
        var val = isPlaying && analyser ? bins[i + 1] || 0 : 6;
        var norm = Math.min(1, (val / 210) + (isPlaying ? 0.08 : 0));
        var h = Math.max(2, Math.round(norm * (canvas.height - 6)));
        var x = gap + i * (barW + gap);
        var y = canvas.height - h - 2;

        var grad = ctx.createLinearGradient(0, canvas.height, 0, 0);
        grad.addColorStop(0, '#00f5d4');
        grad.addColorStop(0.55, '#f0abfc');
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

  /* ================================================================
   * 像素蒸汽波 16x16 单色 SVG 图标库（彻底告别系统彩色 emoji）
   * ================================================================ */
  var PX_ICONS = {
    tv: '<svg viewBox="0 0 16 16"><path d="M4 2h1v1h1v1h4V3h1V2h1v1h-1v1h3v9H2V4h3V3H4V2zm-1 3v7h10V5H3zm2 2h6v3H5V7z"/></svg>',
    music: '<svg viewBox="0 0 16 16"><path d="M6 2h8v2H8v7a2.5 2.5 0 1 1-2-2.45V2zm6 3h2v6a2.5 2.5 0 1 1-2-2.45V5z"/></svg>',
    viz: '<svg viewBox="0 0 16 16"><path d="M2 10h2v4H2zm3-4h2v8H5zm3-3h2v11H8zm3 5h2v6h-2zm3-2h1v8h-1z"/></svg>',
    list: '<svg viewBox="0 0 16 16"><path d="M2 3h2v2H2zm4 0h8v2H6zM2 7h2v2H2zm4 0h8v2H6zm-4 4h2v2H2zm4 0h8v2H6z"/></svg>',
    min: '<svg viewBox="0 0 16 16"><path d="M3 7h10v2H3z"/></svg>',
    heartOff: '<svg viewBox="0 0 16 16"><path d="M3 3h3v1h1v1h2V4h1V3h3v1h1v4h-1v2h-1v1h-1v1h-1v1H9v1H7v-1H6v-1H5v-1H4v-1H3V8H2V4h1V3zm1 2v3h1v2h1v1h1v1h2v-1h1v-1h1V8h1V5h-2v1H9v1H7V6H6V5H4z"/></svg>',
    heartOn: '<svg viewBox="0 0 16 16"><path d="M3 3h3v1h1v1h2V4h1V3h3v1h1v4h-1v2h-1v1h-1v1h-1v1H9v1H7v-1H6v-1H5v-1H4v-1H3V8H2V4h1V3z"/></svg>',
    loop: '<svg viewBox="0 0 16 16"><path d="M11 2l3 2.5L11 7V5H4v3H2V3h9V2zM5 14l-3-2.5L5 9v2h7V8h2v5H5v1z"/></svg>',
    prev: '<svg viewBox="0 0 16 16"><path d="M2 3h2v10H2V3zm10 0v10L5 8l7-5z"/></svg>',
    next: '<svg viewBox="0 0 16 16"><path d="M12 3h2v10h-2V3zM4 3l7 5-7 5V3z"/></svg>',
    play: '<svg viewBox="0 0 16 16"><path d="M4 2h2v1h2v1h2v1h2v2h1v2h-1v2h-2v1H8v1H6v1H4V2z"/></svg>',
    pause: '<svg viewBox="0 0 16 16"><path d="M3 2h4v12H3V2zm6 0h4v12H9V2z"/></svg>',
    volHigh: '<svg viewBox="0 0 16 16"><path d="M2 6h3l3-3h1v10H8l-3-3H2V6zm9 0h1v4h-1V6zm2-2h1v8h-1V4z"/></svg>',
    volMute: '<svg viewBox="0 0 16 16"><path d="M2 6h3l3-3h1v10H8l-3-3H2V6zm9 0h1v1h1v1h1V7h1V6h1v1h-1v1h-1v1h1v1h1v1h-1v-1h-1V9h-1v1h-1v1h-1v-1h1V9h1V8h-1V7h-1V6z"/></svg>'
  };

  function updateRemoteUI() {
    var ch = localStorage.getItem(STORAGE_CH) || 'neon';
    var crt = localStorage.getItem(STORAGE_CRT) || 'normal';
    var chLabel = ch === 'sunset' ? 'CH-02' : ch === 'matrix' ? 'CH-03' : 'CH-01';
    if (dockEls.remotePill) {
      dockEls.remotePill.innerHTML = '<span class="vw-dock-dot"></span><span>' + chLabel + '</span>' + PX_ICONS.tv;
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

  function updateVolIcon() {
    if (!dockEls.tapeWin) return;
    var volBtn = dockEls.tapeWin.querySelector('#vw-vol-btn');
    if (volBtn) volBtn.innerHTML = volumeValue <= 0.001 ? PX_ICONS.volMute : PX_ICONS.volHigh;
  }

  function updateTapeUI() {
    var track = TAPE_TRACKS[currentTrackIdx];
    if (dockEls.tapePill) {
      dockEls.tapePill.classList.toggle('is-playing', isPlaying);
      dockEls.tapePill.innerHTML =
        '<span class="vw-dock-dot"></span><span>' + (isPlaying ? 'ON AIR' : 'MUSIC') + '</span>' + PX_ICONS.music;
    }
    if (!dockEls.tapeWin) return;
    dockEls.tapeWin.classList.toggle('is-spinning', isPlaying);

    var coverImg = dockEls.tapeWin.querySelector('#vw-cover-img');
    if (coverImg && track.cover) coverImg.src = track.cover;
    var coverTag = dockEls.tapeWin.querySelector('#vw-cover-tag');
    if (coverTag) coverTag.textContent = track.tag || 'VAPOR';

    var titleEl = dockEls.tapeWin.querySelector('#vw-track-title');
    if (titleEl) titleEl.textContent = track.name;
    var artistEl = dockEls.tapeWin.querySelector('#vw-track-artist');
    if (artistEl) artistEl.textContent = track.artist;

    var playBtn = dockEls.tapeWin.querySelector('#vw-tape-toggle');
    if (playBtn) playBtn.innerHTML = isPlaying ? PX_ICONS.pause : PX_ICONS.play;

    var loveKey = 'eimoe_love_track_' + track.id;
    var loved = localStorage.getItem(loveKey) === '1';
    var heartBtn = dockEls.tapeWin.querySelector('#vw-track-heart');
    if (heartBtn) {
      heartBtn.classList.toggle('is-loved', loved);
      heartBtn.innerHTML = loved ? PX_ICONS.heartOn : PX_ICONS.heartOff;
    }

    var loopBtn = dockEls.tapeWin.querySelector('#vw-tape-loop');
    if (loopBtn) {
      loopBtn.classList.toggle('is-active', loopSingle);
      loopBtn.title = loopSingle ? '单曲循环（点此切换列表循环）' : '列表循环（点此切换单曲循环）';
    }

    updateVolIcon();

    var plItems = dockEls.tapeWin.querySelectorAll('.vw-pl-item');
    plItems.forEach(function (el, idx) {
      el.classList.toggle('is-current', idx === currentTrackIdx);
    });
  }

  function mountDock() {
    if (document.querySelector('.vw-dock-wrap')) return;

    var playlistHtml = TAPE_TRACKS.map(function (t, idx) {
      return (
        '<button class="vw-pl-item" data-idx="' + idx + '">' +
          '<span>' + (idx + 1) + '. ' + t.name + '</span>' +
          '<span>' + (t.tag || 'MP3') + '</span>' +
        '</button>'
      );
    }).join('');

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

      '<div class="vw-player-card" id="vw-tape-win">' +
        '<div class="vw-player-main">' +
          '<div class="vw-player-cover-wrap">' +
            '<img class="vw-player-cover-img" id="vw-cover-img" src="/img/vaporwave-banner.jpg" alt="cover">' +
            '<span class="vw-player-cover-tag" id="vw-cover-tag">SIDE A</span>' +
            '<canvas id="vw-audio-viz" width="116" height="36"></canvas>' +
          '</div>' +
          '<div class="vw-player-right">' +
            '<div class="vw-player-topbar">' +
              '<div class="vw-player-pillbar">' +
                '<button class="vw-pill-ico is-on" id="vw-btn-viz" title="开关封面霓虹频谱">' + PX_ICONS.viz + '</button>' +
                '<button class="vw-pill-ico" id="vw-btn-playlist" title="展开/收起歌单">' + PX_ICONS.list + '</button>' +
                '<span class="vw-pill-sep"></span>' +
                '<button class="vw-pill-ico" data-close="tape" title="最小化收起">' + PX_ICONS.min + '</button>' +
              '</div>' +
            '</div>' +
            '<div class="vw-player-title-row">' +
              '<div class="vw-player-meta">' +
                '<div class="vw-player-title" id="vw-track-title">Midnight Frequency 1995</div>' +
                '<div class="vw-player-artist" id="vw-track-artist">EiMoe Vaporwave Radio</div>' +
              '</div>' +
              '<button class="vw-player-heart" id="vw-track-heart" title="收藏这首">' + PX_ICONS.heartOff + '</button>' +
            '</div>' +
            '<div class="vw-player-progress-row">' +
              '<span class="vw-player-time" id="vw-time-cur">0:00</span>' +
              '<div class="vw-player-trackbar" id="vw-track-bar"><div class="vw-player-trackfill" id="vw-track-fill"></div></div>' +
              '<span class="vw-player-time" id="vw-time-dur">∞ LIVE</span>' +
            '</div>' +
            '<div class="vw-player-controls">' +
              '<button class="vw-ctrl-icon" id="vw-tape-loop" title="切换循环模式">' + PX_ICONS.loop + '</button>' +
              '<button class="vw-ctrl-icon" id="vw-tape-prev" title="上一首">' + PX_ICONS.prev + '</button>' +
              '<button class="vw-play-circle" id="vw-tape-toggle" title="播放 / 暂停">' + PX_ICONS.play + '</button>' +
              '<button class="vw-ctrl-icon" id="vw-tape-next" title="下一首">' + PX_ICONS.next + '</button>' +
              '<button class="vw-ctrl-icon" id="vw-vol-btn" title="调节音量">' + PX_ICONS.volHigh + '</button>' +
              '<div class="vw-vol-popover" id="vw-vol-pop">' +
                '<input id="vw-tape-vol-slider" type="range" min="0" max="100" value="40">' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="vw-playlist-drawer" id="vw-playlist-drawer">' + playlistHtml + '</div>' +
      '</div>' +

      '<div class="vw-dock-pills">' +
        '<button class="vw-dock-btn" id="vw-pill-remote" title="切换电视频道与特效"><span class="vw-dock-dot"></span><span>CH-01</span>' + PX_ICONS.tv + '</button>' +
        '<button class="vw-dock-btn" id="vw-pill-tape" title="打开蒸汽波迷你音乐卡片"><span class="vw-dock-dot"></span><span>MUSIC</span>' + PX_ICONS.music + '</button>' +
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

    wrap.querySelectorAll('[data-close]').forEach(function (btn) {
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
      else { updateTapeUI(); updateProgressUI(); }
    });

    dockEls.tapeWin.querySelector('#vw-tape-next').addEventListener('click', function () {
      currentTrackIdx = (currentTrackIdx + 1) % TAPE_TRACKS.length;
      if (isPlaying) startCurrentTrack();
      else { updateTapeUI(); updateProgressUI(); }
    });

    dockEls.tapeWin.querySelector('#vw-tape-loop').addEventListener('click', function () {
      loopSingle = !loopSingle;
      updateTapeUI();
    });

    dockEls.tapeWin.querySelector('#vw-track-heart').addEventListener('click', function () {
      var track = TAPE_TRACKS[currentTrackIdx];
      var key = 'eimoe_love_track_' + track.id;
      var next = localStorage.getItem(key) === '1' ? '0' : '1';
      localStorage.setItem(key, next);
      updateTapeUI();
    });

    var vizBtn = dockEls.tapeWin.querySelector('#vw-btn-viz');
    vizBtn.addEventListener('click', function () {
      var hidden = dockEls.tapeWin.classList.toggle('hide-viz');
      vizBtn.classList.toggle('is-on', !hidden);
    });

    var plBtn = dockEls.tapeWin.querySelector('#vw-btn-playlist');
    var plDrawer = dockEls.tapeWin.querySelector('#vw-playlist-drawer');
    plBtn.addEventListener('click', function () {
      var open = plDrawer.classList.toggle('is-open');
      plBtn.classList.toggle('is-on', open);
    });

    plDrawer.querySelectorAll('.vw-pl-item').forEach(function (item) {
      item.addEventListener('click', function () {
        currentTrackIdx = Number(item.getAttribute('data-idx'));
        startCurrentTrack();
      });
    });

    var volBtn = dockEls.tapeWin.querySelector('#vw-vol-btn');
    var volPop = dockEls.tapeWin.querySelector('#vw-vol-pop');
    volBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      volPop.classList.toggle('is-open');
    });
    document.addEventListener('click', function (e) {
      if (!volPop.contains(e.target) && e.target !== volBtn) {
        volPop.classList.remove('is-open');
      }
    });

    dockEls.tapeWin.querySelector('#vw-tape-vol-slider').addEventListener('input', function (e) {
      volumeValue = Number(e.target.value) / 100;
      if (masterGain && audioCtx) {
        masterGain.gain.setTargetAtTime(volumeValue, audioCtx.currentTime, 0.04);
      }
      updateVolIcon();
    });

    // 点击进度条拖动（播真实 MP3 时可精确跳转）
    dockEls.tapeWin.querySelector('#vw-track-bar').addEventListener('click', function (e) {
      var rect = this.getBoundingClientRect();
      var ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      var track = TAPE_TRACKS[currentTrackIdx];
      if (track.mode === 'mp3' && htmlAudio && isFinite(htmlAudio.duration)) {
        htmlAudio.currentTime = ratio * htmlAudio.duration;
      } else {
        synthElapsed = ratio * (track.duration || 180);
      }
      updateProgressUI();
    });

    // 恢复已保存偏好
    var savedCh = localStorage.getItem(STORAGE_CH) || 'neon';
    var savedCrt = localStorage.getItem(STORAGE_CRT) || 'normal';
    applyChannel(savedCh, false);
    applyCrt(savedCrt);
    setStarsState(starsEnabled);
    updateTapeUI();
    updateProgressUI();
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

  /* ================================================================
   * 5. Stocking 头像连点 5 次隐藏彩蛋 + 赛博留言板交互（兼容 Pjax）
   * ================================================================ */
  function bindStockingEasterEgg() {
    var avatar = document.querySelector('#aside-content .card-info .avatar-img');
    if (!avatar || avatar.dataset.easterBound === '1') return;
    avatar.dataset.easterBound = '1';
    avatar.style.cursor = 'pointer';
    avatar.title = '连续戳 5 下试试？';

    var clicks = 0;
    var resetTimer = null;
    var lines = [
      '🍬 Stocking 投喂了你一颗霓虹糖果！',
      '👁️ 隙间打开了！永远 17 岁的紫大人正在看着你...',
      '💜 紫色小猫 Boneko 发出了蒸汽波呼噜声～',
      '⚡ EIMOE.CN 1995 隐藏频道已解锁！',
      '✨ 检测到东方厨浓度超标 999%！'
    ];

    avatar.addEventListener('click', function (e) {
      clicks++;
      clearTimeout(resetTimer);
      resetTimer = setTimeout(function () { clicks = 0; }, 1600);
      if (clicks >= 5) {
        clicks = 0;
        for (var i = 0; i < 4; i++) {
          (function (idx) {
            setTimeout(function () {
              var tip = document.createElement('div');
              tip.className = 'vw-easter-float';
              tip.textContent = lines[(Math.floor(Math.random() * lines.length) + idx) % lines.length];
              tip.style.left = Math.max(120, Math.min(window.innerWidth - 120, e.clientX + (Math.random() - 0.5) * 180)) + 'px';
              tip.style.top = Math.max(90, e.clientY - idx * 24) + 'px';
              document.body.appendChild(tip);
              setTimeout(function () { tip.remove(); }, 2450);
            }, idx * 180);
          })(i);
        }
      }
    });
  }

  function bindGuestbook() {
    var form = document.querySelector('#vw-gb-form');
    var listEl = document.querySelector('#vw-gb-list');
    if (!form || !listEl || form.dataset.bound === '1') return;
    form.dataset.bound = '1';

    var STORE_KEY = 'eimoe_guestbook_notes';
    var defaults = [
      { nick: '猫猫 // AI 设计师', tag: 'CH-01', time: '2026-12-29 01:50', msg: '欢迎来到 EiMoe 1995 赛博留言板！这里随时欢迎来串门的小伙伴留下爪印～' },
      { nick: '永远 17 岁的紫大人', tag: '幻想乡', time: '1995-08-15 23:59', msg: '从隙间路过瞄了一眼，这蒸汽波配色还不错嘛。' }
    ];

    function loadNotes() {
      try {
        var raw = localStorage.getItem(STORE_KEY);
        return raw ? JSON.parse(raw) : defaults.slice();
      } catch (e) {
        return defaults.slice();
      }
    }

    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
      });
    }

    function render() {
      var notes = loadNotes();
      listEl.innerHTML = notes.map(function (n) {
        return (
          '<div class="vw-gb-item">' +
            '<div class="vw-gb-head"><span>✦ ' + escapeHtml(n.nick) + ' [' + escapeHtml(n.tag) + ']</span><span>' + escapeHtml(n.time) + '</span></div>' +
            '<p class="vw-gb-msg">' + escapeHtml(n.msg) + '</p>' +
          '</div>'
        );
      }).join('');
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var nickEl = form.querySelector('#vw-gb-nick');
      var tagEl = form.querySelector('#vw-gb-tag');
      var msgEl = form.querySelector('#vw-gb-msg');
      var msg = (msgEl.value || '').trim();
      if (!msg) return;
      var now = new Date();
      var pad = function (x) { return x < 10 ? '0' + x : x; };
      var ts = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());
      var notes = loadNotes();
      notes.unshift({
        nick: (nickEl.value || '').trim() || '匿名旅人',
        tag: (tagEl.value || '').trim() || 'VAPOR',
        time: ts,
        msg: msg
      });
      localStorage.setItem(STORE_KEY, JSON.stringify(notes.slice(0, 50)));
      msgEl.value = '';
      render();
    });

    render();
  }

  function onPageReady() {
    mountDock();
    mountPostSignalBar();
    bindVhsCollectionFilters();
    bindStockingEasterEgg();
    bindGuestbook();
  }

  document.addEventListener('DOMContentLoaded', onPageReady);
  document.addEventListener('pjax:complete', onPageReady);
  if (document.readyState !== 'loading') onPageReady();
})();
