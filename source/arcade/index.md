---
title: 午夜机厅 // ARCADE
date: 2026-12-29 01:26:00
comments: false
---

{% raw %}
<div class="vw-arcade-shell">
  <div class="vw-arcade-tabs">
    <button class="vw-arcade-tab is-active" data-game="danmaku">✦ DANMAKU // 霓虹弹幕闪避</button>
    <button class="vw-arcade-tab" data-game="snake">◈ NEON SNAKE // 霓虹贪吃蛇</button>
  </div>

  <div class="vw-arcade-cabinet">
    <div class="vw-arcade-hud">
      <span>SCORE: <strong id="vw-arcade-score">0</strong></span>
      <span id="vw-arcade-extra">GRAZE: 0</span>
      <span>HIGH SCORE: <strong id="vw-arcade-best">0</strong></span>
    </div>

    <div class="vw-arcade-stage">
      <canvas id="vw-arcade-canvas"></canvas>
      <div class="vw-arcade-overlay" id="vw-arcade-overlay">
        <h3 id="vw-over-title">DANMAKU // 霓虹弹幕</h3>
        <p id="vw-over-desc">方向键 / WASD 或鼠标拖动闪避弹幕，按住 Shift 进入低速精准判定点模式！</p>
        <button class="vw-arcade-start" id="vw-arcade-start">▶ INSERT COIN</button>
      </div>
    </div>

    <div class="vw-arcade-bar">
      <span>操作：WASD / 方向键 / 拖动 · Shift 精确低速</span>
      <button class="vw-arcade-tab" id="vw-arcade-sfx" style="padding: 4px 10px; font-size: 0.74rem;">🔊 8-BIT 音效: 开</button>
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
