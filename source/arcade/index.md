---
title: 午夜机厅 // ARCADE
date: 2026-12-29 01:26:00
comments: false
---

{% raw %}
<div class="vw-arcade-shell">
  <div class="vw-arcade-tabs">
    <button class="vw-arcade-tab is-active" data-game="tetris">▣ TETRIS // 像素方块</button>
    <button class="vw-arcade-tab" data-game="minesweeper">✹ MINES // 蒸汽波扫雷</button>
    <button class="vw-arcade-tab" data-game="danmaku">✦ DANMAKU // 霓虹弹幕</button>
    <button class="vw-arcade-tab" data-game="snake">◈ SNAKE // 霓虹贪吃蛇</button>
  </div>

  <div class="vw-arcade-cabinet">
    <div class="vw-arcade-hud">
      <span>SCORE: <strong id="vw-arcade-score">0</strong></span>
      <span id="vw-arcade-extra">LV.1 / 0L</span>
      <span>BEST: <strong id="vw-arcade-best">0</strong></span>
    </div>

    <div class="vw-arcade-stage">
      <canvas id="vw-arcade-canvas"></canvas>
      <div class="vw-arcade-overlay" id="vw-arcade-overlay">
        <h3 id="vw-over-title">VAPOR TETRIS</h3>
        <p id="vw-over-desc">准备投入游戏币...</p>
        <button class="vw-arcade-start" id="vw-arcade-start">▶ INSERT COIN</button>
      </div>
    </div>

    <div class="vw-mine-wrap" id="vw-mine-wrap" style="display: none;">
      <div class="vw-mine-toolbar">
        <button class="vw-arcade-tab" id="vw-mine-diff">初级 9×9 (10雷)</button>
        <button class="vw-arcade-tab" id="vw-mine-flag-mode">⛏ 当前: 排雷模式</button>
        <button class="vw-arcade-tab" id="vw-mine-reset">↻ 重新开局</button>
      </div>
      <div class="vw-mine-grid" id="vw-mine-grid"></div>
    </div>

    <div class="vw-arcade-bar">
      <span id="vw-arcade-hint">操作：← → 移动 · ↑ 旋转 · ↓ 加速 · 空格键硬降</span>
      <button class="vw-arcade-tab" id="vw-arcade-sfx" style="padding: 4px 10px; font-size: 0.74rem;">8-BIT 音效: 开</button>
    </div>

    <div class="vw-arcade-pad">
      <div></div>
      <button data-dir="up">▲</button>
      <div></div>
      <button data-dir="left">◀</button>
      <button data-dir="down">▼</button>
      <button data-dir="right">▶</button>
    </div>
  </div>
</div>
{% endraw %}
