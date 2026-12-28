/**
 * EiMoe 1995 午夜街机厅核心引擎 (/arcade/)
 * 四大霓虹像素街机：
 * 1. DANMAKU // 霓虹弹幕闪避（东方风 Shift 低速判定点 & GRAZE 擦弹）
 * 2. TETRIS // 像素俄罗斯方块（幽灵落点预览 + NEXT 预览 + 硬降）
 * 3. MINESWEEPER // 蒸汽波扫雷（首点安全 + 右键插旗 + 手机标旗模式）
 * 4. NEON SNAKE // 霓虹贪吃蛇
 */
(function () {
  var rafId = null;
  var mineTimer = null;
  var activeGame = 'danmaku';
  var running = false;
  var soundOn = true;
  var sfxCtx = null;
  var keys = {};
  var pointer = { active: false, x: 0, y: 0 };

  /** 8-Bit 复古合成音效 */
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

      if (type === 'star' || type === 'clear') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(type === 'clear' ? 523 : 660, now);
        osc.frequency.setValueAtTime(type === 'clear' ? 784 : 990, now + 0.05);
        if (type === 'clear') osc.frequency.setValueAtTime(1046, now + 0.11);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.start(now);
        osc.stop(now + 0.2);
      } else if (type === 'graze' || type === 'click') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(type === 'click' ? 880 : 1240, now);
        g.gain.setValueAtTime(0.045, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        osc.start(now);
        osc.stop(now + 0.06);
      } else if (type === 'drop') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.07);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.09);
      } else if (type === 'over') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.38);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        osc.start(now);
        osc.stop(now + 0.42);
      }
    } catch (e) {}
  }

  function stopAll() {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (mineTimer) {
      clearInterval(mineTimer);
      mineTimer = null;
    }
  }

  function initArcade() {
    stopAll();
    var shell = document.querySelector('.vw-arcade-shell');
    if (!shell) return;

    var canvas = shell.querySelector('#vw-arcade-canvas');
    var ctx = canvas.getContext('2d');
    var stageBox = shell.querySelector('.vw-arcade-stage');
    var mineWrap = shell.querySelector('#vw-mine-wrap');
    var mineGrid = shell.querySelector('#vw-mine-grid');
    var mineModeBtn = shell.querySelector('#vw-mine-flag-mode');
    var mineDiffBtn = shell.querySelector('#vw-mine-diff');
    var mineResetBtn = shell.querySelector('#vw-mine-reset');
    var scoreEl = shell.querySelector('#vw-arcade-score');
    var bestEl = shell.querySelector('#vw-arcade-best');
    var extraEl = shell.querySelector('#vw-arcade-extra');
    var hintEl = shell.querySelector('#vw-arcade-hint');
    var overlay = shell.querySelector('#vw-arcade-overlay');
    var overTitle = shell.querySelector('#vw-over-title');
    var overDesc = shell.querySelector('#vw-over-desc');
    var startBtn = shell.querySelector('#vw-arcade-start');
    var sfxBtn = shell.querySelector('#vw-arcade-sfx');
    var tabs = shell.querySelectorAll('.vw-arcade-tab[data-game]');

    var W = 640;
    var H = 400;
    canvas.width = W;
    canvas.height = H;

    function bestKey(g) { return 'eimoe_arcade_best_' + g; }
    function loadBest(g) { return Number(localStorage.getItem(bestKey(g)) || 0); }
    function saveBest(g, sc, lowerBetter) {
      var prev = loadBest(g);
      if (lowerBetter) {
        if (prev === 0 || sc < prev) {
          localStorage.setItem(bestKey(g), String(sc));
          return sc;
        }
        return prev;
      }
      if (sc > prev) {
        localStorage.setItem(bestKey(g), String(sc));
        return sc;
      }
      return prev;
    }

    /* ============================================================
     * 游戏 1：DANMAKU // 霓虹弹幕闪避
     * ============================================================ */
    var dm = {};
    function resetDanmaku() {
      dm = { x: W / 2, y: H * 0.78, hitR: 3.5, grazeR: 22, score: 0, graze: 0, tick: 0, bullets: [], stars: [] };
      dm.stars.push({ x: 80 + Math.random() * (W - 160), y: 70 + Math.random() * (H - 160), r: 9, pulse: 0 });
    }

    function stepDanmaku() {
      dm.tick++;
      var slow = !!(keys['ShiftLeft'] || keys['ShiftRight']);
      var spd = slow ? 2.1 : 4.5;
      if (pointer.active) {
        var dx = pointer.x - dm.x, dy = pointer.y - dm.y;
        var dist = Math.hypot(dx, dy);
        if (dist > 2) {
          var mv = Math.min(dist, slow ? 2.6 : 6.2);
          dm.x += (dx / dist) * mv;
          dm.y += (dy / dist) * mv;
        }
      } else {
        if (keys['ArrowLeft'] || keys['KeyA']) dm.x -= spd;
        if (keys['ArrowRight'] || keys['KeyD']) dm.x += spd;
        if (keys['ArrowUp'] || keys['KeyW']) dm.y -= spd;
        if (keys['ArrowDown'] || keys['KeyS']) dm.y += spd;
      }
      dm.x = Math.max(12, Math.min(W - 12, dm.x));
      dm.y = Math.max(12, Math.min(H - 12, dm.y));

      var t = dm.tick;
      var diff = Math.min(2.6, 1 + t / 1800);
      if (t % Math.max(18, Math.round(36 / diff)) === 0) {
        var cx = W * (0.2 + 0.6 * ((Math.sin(t * 0.02) + 1) / 2));
        var count = Math.min(14, 7 + Math.floor(t / 450));
        var baseA = t * 0.11;
        for (var i = 0; i < count; i++) {
          var a = baseA + (Math.PI * 2 * i) / count;
          var s = (1.6 + Math.random() * 0.45) * Math.min(1.5, 0.9 + diff * 0.25);
          dm.bullets.push({ x: cx, y: 26, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 4.5, color: i % 2 === 0 ? '#ff2a85' : '#9b5de5', grazed: false });
        }
      }
      if (t % Math.max(26, Math.round(52 / diff)) === 10) {
        var sx = Math.random() < 0.5 ? 24 : W - 24;
        var sy = 30 + Math.random() * 140;
        var ang = Math.atan2(dm.y - sy, dm.x - sx);
        for (var j = -1; j <= 1; j++) {
          var a2 = ang + j * 0.19;
          var s2 = 2.35 * Math.min(1.55, 0.9 + diff * 0.25);
          dm.bullets.push({ x: sx, y: sy, vx: Math.cos(a2) * s2, vy: Math.sin(a2) * s2, r: 4, color: '#ffbe0b', grazed: false });
        }
      }
      if (t % 6 === 0) dm.score += 1;

      ctx.fillStyle = '#070312';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.08)';
      ctx.lineWidth = 1;
      var off = (t * 1.2) % 32;
      for (var gx = 0; gx < W; gx += 32) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
      for (var gy = off; gy < H; gy += 32) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

      for (var k = dm.stars.length - 1; k >= 0; k--) {
        var st = dm.stars[k];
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
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
        if (Math.hypot(dm.x - st.x, dm.y - st.y) < sr + 12) {
          dm.score += 100;
          dm.stars.splice(k, 1);
          playSfx('star');
          dm.stars.push({ x: 50 + Math.random() * (W - 100), y: 50 + Math.random() * (H - 120), r: 9, pulse: 0 });
        }
      }

      var hit = false;
      for (var b = dm.bullets.length - 1; b >= 0; b--) {
        var bl = dm.bullets[b];
        bl.x += bl.vx; bl.y += bl.vy;
        if (bl.x < -20 || bl.x > W + 20 || bl.y < -20 || bl.y > H + 20) { dm.bullets.splice(b, 1); continue; }
        ctx.beginPath(); ctx.arc(bl.x, bl.y, bl.r, 0, Math.PI * 2);
        ctx.fillStyle = bl.color; ctx.shadowColor = bl.color; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0;
        ctx.beginPath(); ctx.arc(bl.x, bl.y, bl.r * 0.45, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
        var d = Math.hypot(dm.x - bl.x, dm.y - bl.y);
        if (d < dm.hitR + bl.r - 1) hit = true;
        else if (!bl.grazed && d < dm.grazeR) { bl.grazed = true; dm.graze++; dm.score += 15; playSfx('graze'); }
      }

      ctx.save();
      ctx.translate(dm.x, dm.y);
      ctx.fillStyle = '#00f5d4'; ctx.shadowColor = '#00f5d4'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(10, 10); ctx.lineTo(0, 5); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      if (slow) {
        ctx.beginPath(); ctx.arc(0, 0, dm.grazeR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0, 245, 212, 0.35)'; ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.beginPath(); ctx.arc(0, 0, dm.hitR, 0, Math.PI * 2); ctx.fillStyle = slow ? '#ff2a85' : '#ffffff'; ctx.fill();
      ctx.restore();

      scoreEl.textContent = dm.score;
      extraEl.textContent = 'GRAZE: ' + dm.graze;
      if (hit) gameOver(dm.score, '中弹啦！擦弹 ' + dm.graze + ' 次 · 最终得分 ' + dm.score);
    }

    /* ============================================================
     * 游戏 2：TETRIS // 像素俄罗斯方块（幽灵落点 + NEXT + 硬降）
     * ============================================================ */
    var SHAPES = [
      { m: [[1, 1, 1, 1]], c: '#00f5d4' },             // I
      { m: [[1, 1], [1, 1]], c: '#ffbe0b' },           // O
      { m: [[0, 1, 0], [1, 1, 1]], c: '#ff2a85' },     // T
      { m: [[1, 0, 0], [1, 1, 1]], c: '#38bdf8' },     // J
      { m: [[0, 0, 1], [1, 1, 1]], c: '#fb923c' },     // L
      { m: [[0, 1, 1], [1, 1, 0]], c: '#34d399' },     // S
      { m: [[1, 1, 0], [0, 1, 1]], c: '#c084fc' }      // Z
    ];
    var T_COLS = 10;
    var T_ROWS = 20;
    var T_CELL = 19;
    var T_OX = 225;
    var T_OY = 10;
    var tet = {};

    function cloneMat(m) { return m.map(function (r) { return r.slice(); }); }
    function rotateMat(m) {
      var rows = m.length, cols = m[0].length, out = [];
      for (var c = 0; c < cols; c++) {
        out[c] = [];
        for (var r = rows - 1; r >= 0; r--) out[c].push(m[r][c]);
      }
      return out;
    }

    function randomPiece() {
      var s = SHAPES[Math.floor(Math.random() * SHAPES.length)];
      return { m: cloneMat(s.m), c: s.c, x: Math.floor((T_COLS - s.m[0].length) / 2), y: 0 };
    }

    function tetCollides(piece, dx, dy, testM) {
      var m = testM || piece.m;
      for (var r = 0; r < m.length; r++) {
        for (var c = 0; c < m[r].length; c++) {
          if (!m[r][c]) continue;
          var nx = piece.x + c + dx;
          var ny = piece.y + r + dy;
          if (nx < 0 || nx >= T_COLS || ny >= T_ROWS) return true;
          if (ny >= 0 && tet.board[ny][nx]) return true;
        }
      }
      return false;
    }

    function resetTetris() {
      var board = [];
      for (var r = 0; r < T_ROWS; r++) {
        board[r] = [];
        for (var c = 0; c < T_COLS; c++) board[r][c] = 0;
      }
      tet = {
        board: board,
        cur: randomPiece(),
        next: randomPiece(),
        score: 0,
        lines: 0,
        level: 1,
        lastDrop: 0
      };
    }

    function lockTetrisPiece() {
      var p = tet.cur;
      for (var r = 0; r < p.m.length; r++) {
        for (var c = 0; c < p.m[r].length; c++) {
          if (p.m[r][c] && p.y + r >= 0) {
            tet.board[p.y + r][p.x + c] = p.c;
          }
        }
      }
      // 消行判定
      var cleared = 0;
      for (var row = T_ROWS - 1; row >= 0; row--) {
        if (tet.board[row].every(function (v) { return v !== 0; })) {
          tet.board.splice(row, 1);
          var empty = [];
          for (var i = 0; i < T_COLS; i++) empty.push(0);
          tet.board.unshift(empty);
          cleared++;
          row++;
        }
      }
      if (cleared > 0) {
        var pts = [0, 100, 300, 500, 800][cleared] || 1000;
        tet.score += pts * tet.level;
        tet.lines += cleared;
        tet.level = 1 + Math.floor(tet.lines / 10);
        playSfx('clear');
      } else {
        playSfx('drop');
      }
      tet.cur = tet.next;
      tet.next = randomPiece();
      if (tetCollides(tet.cur, 0, 0)) {
        gameOver(tet.score, '堆到顶啦！消除 ' + tet.lines + ' 行 · 最终得分 ' + tet.score);
      }
    }

    function tetMove(dx) {
      if (!running || activeGame !== 'tetris') return;
      if (!tetCollides(tet.cur, dx, 0)) { tet.cur.x += dx; playSfx('click'); }
    }

    function tetRotate() {
      if (!running || activeGame !== 'tetris') return;
      var rm = rotateMat(tet.cur.m);
      var kicks = [0, -1, 1, -2, 2];
      for (var i = 0; i < kicks.length; i++) {
        if (!tetCollides(tet.cur, kicks[i], 0, rm)) {
          tet.cur.m = rm;
          tet.cur.x += kicks[i];
          playSfx('click');
          return;
        }
      }
    }

    function tetSoftDrop() {
      if (!running || activeGame !== 'tetris') return;
      if (!tetCollides(tet.cur, 0, 1)) { tet.cur.y += 1; tet.score += 1; }
      else lockTetrisPiece();
    }

    function tetHardDrop() {
      if (!running || activeGame !== 'tetris') return;
      var dropped = 0;
      while (!tetCollides(tet.cur, 0, 1)) { tet.cur.y += 1; dropped++; }
      tet.score += dropped * 2;
      lockTetrisPiece();
    }

    function drawTetBlock(px, py, size, color, ghost) {
      if (ghost) {
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 2, py + 2, size - 4, size - 4);
        ctx.globalAlpha = 1;
        return;
      }
      ctx.fillStyle = color;
      ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.fillRect(px + 2, py + 2, size - 4, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(px + 2, py + size - 5, size - 4, 3);
    }

    function stepTetris(ts) {
      var interval = Math.max(110, 620 - (tet.level - 1) * 52);
      if (ts - tet.lastDrop >= interval) {
        tet.lastDrop = ts;
        if (!tetCollides(tet.cur, 0, 1)) tet.cur.y++;
        else lockTetrisPiece();
      }
      if (!running) return;

      ctx.fillStyle = '#070312';
      ctx.fillRect(0, 0, W, H);

      // 左右蒸汽波装饰信息面板
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(T_OX - 2, T_OY - 2, T_COLS * T_CELL + 4, T_ROWS * T_CELL + 4);

      ctx.strokeStyle = 'rgba(155, 93, 229, 0.14)';
      ctx.lineWidth = 1;
      for (var c = 0; c <= T_COLS; c++) {
        ctx.beginPath(); ctx.moveTo(T_OX + c * T_CELL, T_OY); ctx.lineTo(T_OX + c * T_CELL, T_OY + T_ROWS * T_CELL); ctx.stroke();
      }
      for (var r = 0; r <= T_ROWS; r++) {
        ctx.beginPath(); ctx.moveTo(T_OX, T_OY + r * T_CELL); ctx.lineTo(T_OX + T_COLS * T_CELL, T_OY + r * T_CELL); ctx.stroke();
      }

      // 绘制已落定方块
      for (var br = 0; br < T_ROWS; br++) {
        for (var bc = 0; bc < T_COLS; bc++) {
          if (tet.board[br][bc]) drawTetBlock(T_OX + bc * T_CELL, T_OY + br * T_CELL, T_CELL, tet.board[br][bc], false);
        }
      }

      // 幽灵落点预览
      var gy = tet.cur.y;
      while (!tetCollides(tet.cur, 0, gy - tet.cur.y + 1)) gy++;
      for (var gr = 0; gr < tet.cur.m.length; gr++) {
        for (var gc = 0; gc < tet.cur.m[gr].length; gc++) {
          if (tet.cur.m[gr][gc]) {
            drawTetBlock(T_OX + (tet.cur.x + gc) * T_CELL, T_OY + (gy + gr) * T_CELL, T_CELL, tet.cur.c, true);
          }
        }
      }

      // 当前下落方块
      for (var cr = 0; cr < tet.cur.m.length; cr++) {
        for (var cc = 0; cc < tet.cur.m[cr].length; cc++) {
          if (tet.cur.m[cr][cc]) {
            drawTetBlock(T_OX + (tet.cur.x + cc) * T_CELL, T_OY + (tet.cur.y + cr) * T_CELL, T_CELL, tet.cur.c, false);
          }
        }
      }

      // 右侧 NEXT 预览盒
      var nx = T_OX + T_COLS * T_CELL + 28;
      var ny = 24;
      ctx.fillStyle = 'rgba(18, 11, 36, 0.9)';
      ctx.fillRect(nx, ny, 148, 118);
      ctx.strokeStyle = 'rgba(255, 42, 133, 0.65)';
      ctx.strokeRect(nx, ny, 148, 118);
      ctx.fillStyle = '#00f5d4';
      ctx.font = '12px Silkscreen, monospace';
      ctx.fillText('NEXT PIECE', nx + 14, ny + 22);
      for (var nr = 0; nr < tet.next.m.length; nr++) {
        for (var nc = 0; nc < tet.next.m[nr].length; nc++) {
          if (tet.next.m[nr][nc]) {
            drawTetBlock(nx + 28 + nc * 20, ny + 44 + nr * 20, 20, tet.next.c, false);
          }
        }
      }

      // 左侧状态盒
      ctx.fillStyle = 'rgba(18, 11, 36, 0.85)';
      ctx.fillRect(36, 24, 160, 144);
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.45)';
      ctx.strokeRect(36, 24, 160, 144);
      ctx.fillStyle = '#ff2a85';
      ctx.fillText('VAPOR TETRIS', 50, 50);
      ctx.fillStyle = '#f3ebff';
      ctx.fillText('LV : ' + tet.level, 50, 84);
      ctx.fillText('LINES : ' + tet.lines, 50, 110);
      ctx.fillStyle = '#ffbe0b';
      ctx.fillText('SPACE = DROP', 50, 144);

      scoreEl.textContent = tet.score;
      extraEl.textContent = 'LV.' + tet.level + ' / ' + tet.lines + 'L';
    }

    /* ============================================================
     * 游戏 3：MINESWEEPER // 蒸汽波霓虹扫雷
     * ============================================================ */
    var mineCfg = [
      { name: '初级 9×9 (10雷)', rows: 9, cols: 9, mines: 10 },
      { name: '中级 12×14 (26雷)', rows: 12, cols: 14, mines: 26 }
    ];
    var mineDiffIdx = 0;
    var mineFlagMode = false;
    var ms = {};

    function initMinesweeper() {
      stopAll();
      var cfg = mineCfg[mineDiffIdx];
      ms = {
        rows: cfg.rows,
        cols: cfg.cols,
        mines: cfg.mines,
        firstClick: true,
        over: false,
        flags: 0,
        revealed: 0,
        sec: 0,
        cells: []
      };
      for (var r = 0; r < cfg.rows; r++) {
        ms.cells[r] = [];
        for (var c = 0; c < cfg.cols; c++) {
          ms.cells[r][c] = { mine: false, rev: false, flag: false, num: 0 };
        }
      }
      scoreEl.textContent = '0s';
      extraEl.textContent = 'MINES: ' + cfg.mines;
      var bestSec = loadBest('minesweeper_' + mineDiffIdx);
      bestEl.textContent = bestSec > 0 ? bestSec + 's' : '--';
      if (mineDiffBtn) mineDiffBtn.textContent = cfg.name;
      renderMineBoard();
    }

    function placeMines(safeR, safeC) {
      var placed = 0;
      while (placed < ms.mines) {
        var r = Math.floor(Math.random() * ms.rows);
        var c = Math.floor(Math.random() * ms.cols);
        if (ms.cells[r][c].mine) continue;
        if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
        ms.cells[r][c].mine = true;
        placed++;
      }
      for (var r2 = 0; r2 < ms.rows; r2++) {
        for (var c2 = 0; c2 < ms.cols; c2++) {
          if (ms.cells[r2][c2].mine) continue;
          var n = 0;
          for (var dr = -1; dr <= 1; dr++) {
            for (var dc = -1; dc <= 1; dc++) {
              var nr = r2 + dr, nc = c2 + dc;
              if (nr >= 0 && nr < ms.rows && nc >= 0 && nc < ms.cols && ms.cells[nr][nc].mine) n++;
            }
          }
          ms.cells[r2][c2].num = n;
        }
      }
    }

    function revealCell(r, c) {
      if (ms.over) return;
      var cell = ms.cells[r][c];
      if (cell.rev || cell.flag) return;
      if (ms.firstClick) {
        ms.firstClick = false;
        placeMines(r, c);
        mineTimer = setInterval(function () {
          if (ms.over || activeGame !== 'minesweeper') { clearInterval(mineTimer); return; }
          ms.sec++;
          scoreEl.textContent = ms.sec + 's';
        }, 1000);
      }

      if (cell.mine) {
        ms.over = true;
        clearInterval(mineTimer);
        playSfx('over');
        for (var rr = 0; rr < ms.rows; rr++) {
          for (var cc = 0; cc < ms.cols; cc++) {
            if (ms.cells[rr][cc].mine) ms.cells[rr][cc].rev = true;
          }
        }
        extraEl.textContent = 'BOOM! 踩雷啦';
        renderMineBoard();
        return;
      }

      // BFS 泛洪展开空白区域
      var q = [[r, c]];
      while (q.length > 0) {
        var cur = q.shift();
        var cr = cur[0], cc2 = cur[1];
        var item = ms.cells[cr][cc2];
        if (item.rev || item.flag) continue;
        item.rev = true;
        ms.revealed++;
        if (item.num === 0) {
          for (var dr = -1; dr <= 1; dr++) {
            for (var dc = -1; dc <= 1; dc++) {
              var nr = cr + dr, nc = cc2 + dc;
              if (nr >= 0 && nr < ms.rows && nc >= 0 && nc < ms.cols && !ms.cells[nr][nc].rev) {
                q.push([nr, nc]);
              }
            }
          }
        }
      }
      playSfx('click');

      if (ms.revealed === ms.rows * ms.cols - ms.mines) {
        ms.over = true;
        clearInterval(mineTimer);
        playSfx('clear');
        var best = saveBest('minesweeper_' + mineDiffIdx, Math.max(1, ms.sec), true);
        bestEl.textContent = best + 's';
        extraEl.textContent = 'CLEAR! 用时 ' + ms.sec + 's ✨';
      }
      renderMineBoard();
    }

    function toggleFlag(r, c) {
      if (ms.over) return;
      var cell = ms.cells[r][c];
      if (cell.rev) return;
      cell.flag = !cell.flag;
      ms.flags += cell.flag ? 1 : -1;
      extraEl.textContent = 'MINES: ' + (ms.mines - ms.flags);
      playSfx('click');
      renderMineBoard();
    }

    function renderMineBoard() {
      if (!mineGrid) return;
      mineGrid.style.gridTemplateColumns = 'repeat(' + ms.cols + ', 1fr)';
      var html = '';
      for (var r = 0; r < ms.rows; r++) {
        for (var c = 0; c < ms.cols; c++) {
          var cell = ms.cells[r][c];
          var cls = 'vw-mine-cell';
          var txt = '';
          if (cell.rev) {
            cls += ' is-open';
            if (cell.mine) { cls += ' is-boom'; txt = '✹'; }
            else if (cell.num > 0) { cls += ' n-' + cell.num; txt = String(cell.num); }
          } else if (cell.flag) {
            cls += ' is-flag';
            txt = '⚑';
          }
          html += '<button class="' + cls + '" data-r="' + r + '" data-c="' + c + '">' + txt + '</button>';
        }
      }
      mineGrid.innerHTML = html;
    }

    if (mineGrid) {
      mineGrid.addEventListener('click', function (e) {
        var btn = e.target.closest('.vw-mine-cell');
        if (!btn) return;
        var r = Number(btn.getAttribute('data-r'));
        var c = Number(btn.getAttribute('data-c'));
        if (mineFlagMode) toggleFlag(r, c);
        else revealCell(r, c);
      });
      mineGrid.addEventListener('contextmenu', function (e) {
        var btn = e.target.closest('.vw-mine-cell');
        if (!btn) return;
        e.preventDefault();
        toggleFlag(Number(btn.getAttribute('data-r')), Number(btn.getAttribute('data-c')));
      });
    }
    if (mineModeBtn) {
      mineModeBtn.addEventListener('click', function () {
        mineFlagMode = !mineFlagMode;
        mineModeBtn.classList.toggle('is-active', mineFlagMode);
        mineModeBtn.textContent = mineFlagMode ? '⚑ 当前: 插旗模式' : '⛏ 当前: 排雷模式';
      });
    }
    if (mineDiffBtn) {
      mineDiffBtn.addEventListener('click', function () {
        mineDiffIdx = (mineDiffIdx + 1) % mineCfg.length;
        initMinesweeper();
      });
    }
    if (mineResetBtn) {
      mineResetBtn.addEventListener('click', initMinesweeper);
    }

    /* ============================================================
     * 游戏 4：NEON SNAKE // 霓虹贪吃蛇
     * ============================================================ */
    var sn = {};
    var CELL = 20, COLS = W / CELL, ROWS = H / CELL;

    function resetSnake() {
      sn = { body: [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }], dir: { x: 1, y: 0 }, nextDir: { x: 1, y: 0 }, food: { x: 18, y: 10 }, score: 0, lastStep: 0, interval: 115 };
      placeFood();
    }
    function placeFood() {
      for (var t = 0; t < 200; t++) {
        var fx = Math.floor(Math.random() * COLS), fy = Math.floor(Math.random() * ROWS);
        if (!sn.body.some(function (seg) { return seg.x === fx && seg.y === fy; })) { sn.food = { x: fx, y: fy }; return; }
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
        var head = { x: sn.body[0].x + sn.dir.x, y: sn.body[0].y + sn.dir.y };
        if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS || sn.body.some(function (s) { return s.x === head.x && s.y === head.y; })) {
          gameOver(sn.score, '撞到霓虹结界啦！长度 ' + sn.body.length + ' · 最终得分 ' + sn.score);
          return;
        }
        sn.body.unshift(head);
        if (head.x === sn.food.x && head.y === sn.food.y) {
          sn.score += 50;
          sn.interval = Math.max(58, 115 - Math.floor(sn.score / 100) * 4);
          playSfx('star');
          placeFood();
        } else sn.body.pop();
      }
      ctx.fillStyle = '#070312'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(155, 93, 229, 0.12)';
      for (var x = 0; x < W; x += CELL) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (var y = 0; y < H; y += CELL) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.fillStyle = '#ffbe0b'; ctx.shadowColor = '#ffbe0b'; ctx.shadowBlur = 14;
      ctx.fillRect(sn.food.x * CELL + 3, sn.food.y * CELL + 3, CELL - 6, CELL - 6); ctx.shadowBlur = 0;
      for (var i = 0; i < sn.body.length; i++) {
        var seg = sn.body[i];
        ctx.fillStyle = i === 0 ? '#00f5d4' : i / Math.max(1, sn.body.length - 1) < 0.5 ? '#9b5de5' : '#ff2a85';
        ctx.fillRect(seg.x * CELL + 2, seg.y * CELL + 2, CELL - 4, CELL - 4);
      }
      scoreEl.textContent = sn.score;
      extraEl.textContent = 'LEN: ' + sn.body.length;
    }

    /* ============================================================
     * 公共调度与输入控制
     * ============================================================ */
    function showMenu(title, desc, btnText) {
      overTitle.textContent = title;
      overDesc.textContent = desc;
      startBtn.textContent = btnText;
      overlay.classList.remove('is-hidden');
      bestEl.textContent = loadBest(activeGame);
    }

    function gameOver(finalScore, msg) {
      stopAll();
      playSfx('over');
      bestEl.textContent = saveBest(activeGame, finalScore, false);
      showMenu('GAME OVER', msg, '↻ 再来一局');
    }

    function startGame() {
      stopAll();
      overlay.classList.add('is-hidden');
      running = true;
      if (activeGame === 'danmaku') resetDanmaku();
      else if (activeGame === 'tetris') resetTetris();
      else if (activeGame === 'snake') resetSnake();

      function tick(ts) {
        if (!running || !document.body.contains(canvas)) { stopAll(); return; }
        if (activeGame === 'danmaku') stepDanmaku();
        else if (activeGame === 'tetris') stepTetris(ts);
        else if (activeGame === 'snake') stepSnake(ts);
        if (running) rafId = requestAnimationFrame(tick);
      }
      rafId = requestAnimationFrame(tick);
    }

    function switchTab(game) {
      stopAll();
      activeGame = game;
      tabs.forEach(function (t) { t.classList.toggle('is-active', t.getAttribute('data-game') === game); });
      var isMine = game === 'minesweeper';
      stageBox.style.display = isMine ? 'none' : 'block';
      mineWrap.style.display = isMine ? 'block' : 'none';

      if (isMine) {
        hintEl.textContent = '操作：左键排雷 · 右键插霓虹小旗（手机可切插旗模式）· 首点必安全';
        initMinesweeper();
        return;
      }

      scoreEl.textContent = '0';
      if (game === 'danmaku') {
        extraEl.textContent = 'GRAZE: 0';
        hintEl.textContent = '操作：WASD / 方向键 / 鼠标拖动 · 按住 Shift 低速精准判定点';
        showMenu('DANMAKU // 霓虹弹幕', '方向键 / WASD 或鼠标/手指拖动闪避弹幕，按住 Shift 点亮东方风低速判定点，擦弹赚 GRAZE！', '▶ INSERT COIN');
      } else if (game === 'tetris') {
        extraEl.textContent = 'LV.1 / 0L';
        hintEl.textContent = '操作：← → 移动 · ↑ / W 旋转 · ↓ 加速 · 空格键瞬间硬降';
        showMenu('VAPOR TETRIS // 像素俄罗斯方块', '自带半透明幽灵落点预览与下一方块提示，空格键一键硬降爽快消行！', '▶ INSERT COIN');
      } else {
        extraEl.textContent = 'LEN: 3';
        hintEl.textContent = '操作：WASD / 方向键或下方虚拟键控制霓虹蛇';
        showMenu('NEON SNAKE // 霓虹贪吃蛇', '控制发光霓虹蛇吃掉落日金能量豆，越吃越快！', '▶ INSERT COIN');
      }
    }

    tabs.forEach(function (tab) { tab.addEventListener('click', function () { switchTab(tab.getAttribute('data-game')); }); });
    startBtn.addEventListener('click', startGame);
    sfxBtn.addEventListener('click', function () {
      soundOn = !soundOn;
      sfxBtn.textContent = soundOn ? '8-BIT 音效: 开' : '8-BIT 音效: 关';
    });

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

    shell.querySelectorAll('[data-dir]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var d = btn.getAttribute('data-dir');
        if (activeGame === 'snake') {
          if (d === 'up') setSnakeDir(0, -1);
          else if (d === 'down') setSnakeDir(0, 1);
          else if (d === 'left') setSnakeDir(-1, 0);
          else if (d === 'right') setSnakeDir(1, 0);
        } else if (activeGame === 'tetris') {
          if (d === 'up') tetRotate();
          else if (d === 'down') tetHardDrop();
          else if (d === 'left') tetMove(-1);
          else if (d === 'right') tetMove(1);
        }
      });
    });

    // 绑定俄罗斯方块按键单步响应（每次初始化前移除旧引用防止重复触发）
    if (window.__EIMOE_TETRIS_KEY__) {
      window.removeEventListener('keydown', window.__EIMOE_TETRIS_KEY__);
    }
    window.__EIMOE_TETRIS_KEY__ = function (e) {
      if (!running || activeGame !== 'tetris') return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); tetMove(-1); }
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); tetMove(1); }
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); tetRotate(); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); tetSoftDrop(); }
      else if (e.code === 'Space') { e.preventDefault(); tetHardDrop(); }
    };
    window.addEventListener('keydown', window.__EIMOE_TETRIS_KEY__);

    switchTab('tetris');
  }

  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (running && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) !== -1) {
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });

  document.addEventListener('DOMContentLoaded', initArcade);
  document.addEventListener('pjax:complete', initArcade);
  if (document.readyState !== 'loading') initArcade();
})();
