/**
 * EiMoe 1995 午夜街机厅核心引擎 (/arcade/)
 * 支持两款霓虹像素街机游戏：
 * 1. DANMAKU // 霓虹弹幕闪避（支持 Shift 低速判定点 & 擦弹加分）
 * 2. NEON SNAKE // 霓虹贪吃蛇
 * 全面适配 Pjax 无刷新切换，离开机厅自动回收循环与监听
 */
(function () {
  var rafId = null;
  var activeGame = 'danmaku';
  var running = false;
  var soundOn = true;
  var sfxCtx = null;
  var keys = {};
  var pointer = { active: false, x: 0, y: 0 };

  /** 8-Bit 复古合成音效（零外部音频依赖） */
  function playSfx(type) {
    if (!soundOn) return;
    try {
      if (!sfxCtx) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        sfxCtx = new Ctx();
      }
      if (sfxCtx.state === 'suspended') sfxCtx.resume();
      var now = sfxCtx.currentTime;
      var osc = sfxCtx.createOscillator();
      var g = sfxCtx.createGain();
      osc.connect(g);
      g.connect(sfxCtx.destination);

      if (type === 'star') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.setValueAtTime(990, now + 0.05);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
      } else if (type === 'graze') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1240, now);
        g.gain.setValueAtTime(0.04, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.06);
      } else if (type === 'over') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(75, now + 0.38);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        osc.start(now);
        osc.stop(now + 0.42);
      }
    } catch (e) {}
  }

  function stopLoop() {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function initArcade() {
    stopLoop();
    var shell = document.querySelector('.vw-arcade-shell');
    if (!shell) return;

    var canvas = shell.querySelector('#vw-arcade-canvas');
    var ctx = canvas.getContext('2d');
    var scoreEl = shell.querySelector('#vw-arcade-score');
    var bestEl = shell.querySelector('#vw-arcade-best');
    var extraEl = shell.querySelector('#vw-arcade-extra');
    var overlay = shell.querySelector('#vw-arcade-overlay');
    var overTitle = shell.querySelector('#vw-over-title');
    var overDesc = shell.querySelector('#vw-over-desc');
    var startBtn = shell.querySelector('#vw-arcade-start');
    var sfxBtn = shell.querySelector('#vw-arcade-sfx');
    var tabs = shell.querySelectorAll('.vw-arcade-tab');

    var W = 640;
    var H = 400;
    canvas.width = W;
    canvas.height = H;

    function getBestKey(game) {
      return 'eimoe_arcade_best_' + game;
    }

    function loadBest(game) {
      return Number(localStorage.getItem(getBestKey(game)) || 0);
    }

    function saveBest(game, sc) {
      var prev = loadBest(game);
      if (sc > prev) {
        localStorage.setItem(getBestKey(game), String(sc));
        return sc;
      }
      return prev;
    }

    /* ---------------- 游戏 1：DANMAKU 霓虹弹幕闪避 ---------------- */
    var dm = {};
    function resetDanmaku() {
      dm = {
        x: W / 2,
        y: H * 0.78,
        hitR: 3.5,
        grazeR: 22,
        score: 0,
        graze: 0,
        tick: 0,
        bullets: [],
        stars: [],
        particles: []
      };
      spawnStar();
    }

    function spawnStar() {
      dm.stars.push({
        x: 50 + Math.random() * (W - 100),
        y: 50 + Math.random() * (H - 120),
        r: 9,
        pulse: 0
      });
    }

    function spawnDanmakuWave() {
      var t = dm.tick;
      var diff = Math.min(2.6, 1 + t / 1800);
      // 1. 顶部螺旋环形弹幕
      if (t % Math.max(18, Math.round(36 / diff)) === 0) {
        var cx = W * (0.2 + 0.6 * ((Math.sin(t * 0.02) + 1) / 2));
        var count = Math.min(14, 7 + Math.floor(t / 450));
        var baseAngle = t * 0.11;
        for (var i = 0; i < count; i++) {
          var a = baseAngle + (Math.PI * 2 * i) / count;
          var spd = (1.6 + Math.random() * 0.45) * Math.min(1.5, 0.9 + diff * 0.25);
          dm.bullets.push({
            x: cx,
            y: 26,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            r: 4.5,
            color: i % 2 === 0 ? '#ff2a85' : '#9b5de5',
            grazed: false
          });
        }
      }
      // 2. 自机狙击落日金弹
      if (t % Math.max(26, Math.round(52 / diff)) === 10) {
        var sx = Math.random() < 0.5 ? 24 : W - 24;
        var sy = 30 + Math.random() * 140;
        var ang = Math.atan2(dm.y - sy, dm.x - sx);
        for (var j = -1; j <= 1; j++) {
          var a2 = ang + j * 0.19;
          var spd2 = 2.35 * Math.min(1.55, 0.9 + diff * 0.25);
          dm.bullets.push({
            x: sx,
            y: sy,
            vx: Math.cos(a2) * spd2,
            vy: Math.sin(a2) * spd2,
            r: 4,
            color: '#ffbe0b',
            grazed: false
          });
        }
      }
    }

    function stepDanmaku() {
      dm.tick++;
      var slow = !!(keys['ShiftLeft'] || keys['ShiftRight']);
      var spd = slow ? 2.1 : 4.5;

      if (pointer.active) {
        var dx = pointer.x - dm.x;
        var dy = pointer.y - dm.y;
        var dist = Math.hypot(dx, dy);
        if (dist > 2) {
          var move = Math.min(dist, slow ? 2.6 : 6.2);
          dm.x += (dx / dist) * move;
          dm.y += (dy / dist) * move;
        }
      } else {
        if (keys['ArrowLeft'] || keys['KeyA']) dm.x -= spd;
        if (keys['ArrowRight'] || keys['KeyD']) dm.x += spd;
        if (keys['ArrowUp'] || keys['KeyW']) dm.y -= spd;
        if (keys['ArrowDown'] || keys['KeyS']) dm.y += spd;
      }

      dm.x = Math.max(12, Math.min(W - 12, dm.x));
      dm.y = Math.max(12, Math.min(H - 12, dm.y));

      spawnDanmakuWave();
      if (dm.tick % 6 === 0) dm.score += 1;

      // 背景复古网格
      ctx.fillStyle = '#070312';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.08)';
      ctx.lineWidth = 1;
      var offset = (dm.tick * 1.2) % 32;
      for (var gx = 0; gx < W; gx += 32) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
      }
      for (var gy = offset; gy < H; gy += 32) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
      }

      // 收集星星晶体
      for (var s = dm.stars.length - 1; s >= 0; s--) {
        var st = dm.stars[s];
        st.pulse += 0.09;
        var sr = st.r + Math.sin(st.pulse) * 2;
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(st.pulse * 0.5);
        ctx.strokeStyle = '#00f5d4';
        ctx.fillStyle = 'rgba(0, 245, 212, 0.3)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -sr); ctx.lineTo(sr, 0); ctx.lineTo(0, sr); ctx.lineTo(-sr, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        if (Math.hypot(dm.x - st.x, dm.y - st.y) < sr + 12) {
          dm.score += 100;
          dm.stars.splice(s, 1);
          playSfx('star');
          spawnStar();
        }
      }

      // 更新与绘制弹幕
      var hit = false;
      for (var b = dm.bullets.length - 1; b >= 0; b--) {
        var bl = dm.bullets[b];
        bl.x += bl.vx;
        bl.y += bl.vy;
        if (bl.x < -20 || bl.x > W + 20 || bl.y < -20 || bl.y > H + 20) {
          dm.bullets.splice(b, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(bl.x, bl.y, bl.r, 0, Math.PI * 2);
        ctx.fillStyle = bl.color;
        ctx.shadowColor = bl.color;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.beginPath();
        ctx.arc(bl.x, bl.y, bl.r * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        var d = Math.hypot(dm.x - bl.x, dm.y - bl.y);
        if (d < dm.hitR + bl.r - 1) {
          hit = true;
        } else if (!bl.grazed && d < dm.grazeR) {
          bl.grazed = true;
          dm.graze++;
          dm.score += 15;
          playSfx('graze');
        }
      }

      // 绘制玩家自机（东方风三角霓虹自机 + Shift 低速判定点）
      ctx.save();
      ctx.translate(dm.x, dm.y);
      ctx.fillStyle = '#00f5d4';
      ctx.shadowColor = '#00f5d4';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(10, 10);
      ctx.lineTo(0, 5);
      ctx.lineTo(-10, 10);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;

      // 低速精准模式高亮判定点
      if (slow) {
        ctx.beginPath();
        ctx.arc(0, 0, dm.grazeR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0, 245, 212, 0.35)';
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.arc(0, 0, dm.hitR, 0, Math.PI * 2);
      ctx.fillStyle = slow ? '#ff2a85' : '#ffffff';
      ctx.fill();
      ctx.restore();

      scoreEl.textContent = dm.score;
      extraEl.textContent = 'GRAZE: ' + dm.graze;

      if (hit) {
        gameOver(dm.score, '中弹啦！擦弹 ' + dm.graze + ' 次 · 最终得分 ' + dm.score);
      }
    }

    /* ---------------- 游戏 2：NEON SNAKE 霓虹贪吃蛇 ---------------- */
    var sn = {};
    var CELL = 20;
    var COLS = W / CELL;
    var ROWS = H / CELL;

    function resetSnake() {
      sn = {
        body: [
          { x: 10, y: 10 },
          { x: 9, y: 10 },
          { x: 8, y: 10 }
        ],
        dir: { x: 1, y: 0 },
        nextDir: { x: 1, y: 0 },
        food: { x: 18, y: 10 },
        score: 0,
        lastStep: 0,
        interval: 115
      };
      placeFood();
    }

    function placeFood() {
      var tries = 0;
      while (tries < 200) {
        var fx = Math.floor(Math.random() * COLS);
        var fy = Math.floor(Math.random() * ROWS);
        var conflict = sn.body.some(function (seg) { return seg.x === fx && seg.y === fy; });
        if (!conflict) {
          sn.food = { x: fx, y: fy };
          return;
        }
        tries++;
      }
    }

    function setSnakeDir(dx, dy) {
      if (sn.dir && sn.dir.x === -dx && sn.dir.y === -dy) return;
      sn.nextDir = { x: dx, y: dy };
    }

    function stepSnake(ts) {
      if (keys['ArrowUp'] || keys['KeyW']) setSnakeDir(0, -1);
      else if (keys['ArrowDown'] || keys['KeyS']) setSnakeDir(0, 1);
      else if (keys['ArrowLeft'] || keys['KeyA']) setSnakeDir(-1, 0);
      else if (keys['ArrowRight'] || keys['KeyD']) setSnakeDir(1, 0);

      if (ts - sn.lastStep >= sn.interval) {
        sn.lastStep = ts;
        sn.dir = sn.nextDir;
        var head = {
          x: sn.body[0].x + sn.dir.x,
          y: sn.body[0].y + sn.dir.y
        };
        var hitWall = head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS;
        var hitSelf = sn.body.some(function (seg) { return seg.x === head.x && seg.y === head.y; });
        if (hitWall || hitSelf) {
          gameOver(sn.score, '撞到霓虹结界啦！长度 ' + sn.body.length + ' · 最终得分 ' + sn.score);
          return;
        }
        sn.body.unshift(head);
        if (head.x === sn.food.x && head.y === sn.food.y) {
          sn.score += 50;
          sn.interval = Math.max(58, 115 - Math.floor(sn.score / 100) * 4);
          playSfx('star');
          placeFood();
        } else {
          sn.body.pop();
        }
      }

      ctx.fillStyle = '#070312';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(155, 93, 229, 0.12)';
      for (var x = 0; x < W; x += CELL) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      for (var y = 0; y < H; y += CELL) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }

      // 绘制能量豆
      ctx.fillStyle = '#ffbe0b';
      ctx.shadowColor = '#ffbe0b';
      ctx.shadowBlur = 14;
      ctx.fillRect(sn.food.x * CELL + 3, sn.food.y * CELL + 3, CELL - 6, CELL - 6);
      ctx.shadowBlur = 0;

      // 绘制霓虹蛇身
      for (var i = 0; i < sn.body.length; i++) {
        var seg = sn.body[i];
        var ratio = i / Math.max(1, sn.body.length - 1);
        ctx.fillStyle = i === 0 ? '#00f5d4' : ratio < 0.5 ? '#9b5de5' : '#ff2a85';
        ctx.fillRect(seg.x * CELL + 2, seg.y * CELL + 2, CELL - 4, CELL - 4);
      }

      scoreEl.textContent = sn.score;
      extraEl.textContent = 'LEN: ' + sn.body.length;
    }

    /* ---------------- 公共调度与事件 ---------------- */
    function showMenu(title, desc, btnText) {
      overTitle.textContent = title;
      overDesc.textContent = desc;
      startBtn.textContent = btnText;
      overlay.classList.remove('is-hidden');
      bestEl.textContent = loadBest(activeGame);
    }

    function gameOver(finalScore, msg) {
      stopLoop();
      playSfx('over');
      var best = saveBest(activeGame, finalScore);
      bestEl.textContent = best;
      showMenu('GAME OVER', msg, '↻ 再来一局');
    }

    function startGame() {
      stopLoop();
      overlay.classList.add('is-hidden');
      running = true;
      if (activeGame === 'danmaku') resetDanmaku();
      else resetSnake();

      function tick(ts) {
        if (!running || !document.body.contains(canvas)) {
          stopLoop();
          return;
        }
        if (activeGame === 'danmaku') stepDanmaku();
        else stepSnake(ts);
        if (running) rafId = requestAnimationFrame(tick);
      }
      rafId = requestAnimationFrame(tick);
    }

    function switchTab(game) {
      stopLoop();
      activeGame = game;
      tabs.forEach(function (t) {
        t.classList.toggle('is-active', t.getAttribute('data-game') === game);
      });
      scoreEl.textContent = '0';
      if (game === 'danmaku') {
        extraEl.textContent = 'GRAZE: 0';
        showMenu(
          'DANMAKU // 霓虹弹幕',
          '方向键 / WASD 或鼠标/手指拖动移动自机，按住 Shift 开启低速精准判定点！擦过子弹赚 GRAZE，拾取青色菱形 +100 分！',
          '▶ INSERT COIN'
        );
      } else {
        extraEl.textContent = 'LEN: 3';
        showMenu(
          'NEON SNAKE // 霓虹贪吃蛇',
          '方向键 / WASD 或下方触屏键控制霓虹蛇吃掉落日金能量豆，越吃越快！',
          '▶ INSERT COIN'
        );
      }
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        switchTab(tab.getAttribute('data-game'));
      });
    });

    startBtn.addEventListener('click', startGame);

    sfxBtn.addEventListener('click', function () {
      soundOn = !soundOn;
      sfxBtn.textContent = soundOn ? '🔊 8-BIT 音效: 开' : '🔇 8-BIT 音效: 关';
    });

    // 鼠标/触控支持（弹幕模式丝滑跟手）
    function mapPoint(e) {
      var rect = canvas.getBoundingClientRect();
      var cx = e.touches ? e.touches[0].clientX : e.clientX;
      var cy = e.touches ? e.touches[0].clientY : e.clientY;
      pointer.x = ((cx - rect.left) / rect.width) * W;
      pointer.y = ((cy - rect.top) / rect.height) * H;
    }

    canvas.addEventListener('mousedown', function (e) { pointer.active = true; mapPoint(e); });
    canvas.addEventListener('mousemove', function (e) { if (pointer.active) mapPoint(e); });
    window.addEventListener('mouseup', function () { pointer.active = false; });
    canvas.addEventListener('touchstart', function (e) { pointer.active = true; mapPoint(e); }, { passive: true });
    canvas.addEventListener('touchmove', function (e) { if (pointer.active) mapPoint(e); }, { passive: true });
    canvas.addEventListener('touchend', function () { pointer.active = false; });

    // 手机虚拟方向键（贪吃蛇）
    shell.querySelectorAll('[data-dir]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var d = btn.getAttribute('data-dir');
        if (d === 'up') setSnakeDir(0, -1);
        else if (d === 'down') setSnakeDir(0, 1);
        else if (d === 'left') setSnakeDir(-1, 0);
        else if (d === 'right') setSnakeDir(1, 0);
      });
    });

    switchTab('danmaku');
  }

  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (
      running &&
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) !== -1
    ) {
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
  });

  document.addEventListener('DOMContentLoaded', initArcade);
  document.addEventListener('pjax:complete', initArcade);
  if (document.readyState !== 'loading') initArcade();
})();
