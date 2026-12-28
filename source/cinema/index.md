---
title: 爆米花看番影院 // CINEMA 302
date: 2026-12-29 01:52:00
comments: false
---

{% raw %}
<div class="vw-cinema-shell">
  <div class="vw-cinema-toolbar">
    <div class="vw-cinema-status">
      <span class="vw-dock-dot"></span>
      <span id="vw-cinema-mode-label">演示片库模式 // 待连接 123 云盘 302</span>
    </div>
    <div class="vw-cinema-tools">
      <input class="vw-cinema-search" id="vw-cinema-search" type="text" placeholder="搜索番剧名称...">
      <button class="vw-arcade-tab" id="vw-btn-rescrape" style="padding:6px 12px;font-size:0.78rem;">↻ 重新刮削</button>
      <button class="vw-arcade-tab" id="vw-btn-quick-play" style="padding:6px 12px;font-size:0.78rem;">▶ 直链速播</button>
      <button class="vw-arcade-tab is-active" id="vw-btn-pan-cfg" style="padding:6px 12px;font-size:0.78rem;">⚙ 连接 123 云盘</button>
    </div>
  </div>

  <!-- 123 云盘 302 Worker 接口配置面板 -->
  <div class="vw-pan-config" id="vw-pan-config">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <strong style="color:var(--vw-cyan);">📡 接入你的 123 云盘 302 边缘接口（像网易爆米花一样直链秒播）</strong>
      <button class="vw-mini-close" id="vw-pan-cfg-close">×</button>
    </div>
    <p class="vw-pan-help">
      支持 <strong>123 云盘年费 / 会员官方 WebDAV（无需买开放平台！）</strong>：Worker 用加密机密里的 WebDAV 账号读取番剧目录，播放视频时直接返回 <code>HTTP 302</code> 跳转 123 官方高速 CDN，<strong>0 消耗博客流量</strong>！<br>
      遇到浏览器放不了的 <code>MKV / H.265 / ASS 特效字幕</code> 番剧，点下方 <strong>PotPlayer / VLC / IINA</strong> 即可把 302 直链一键丢给本地播放器 4K 满速硬解～
    </p>
    <div class="vw-gb-row">
      <input class="vw-gb-input" id="vw-pan-endpoint" type="text" placeholder="Worker 接口地址（如 https://pan.eimoe.cn）">
      <input class="vw-gb-input" id="vw-pan-pass" type="password" placeholder="你的私人影院访问密码">
    </div>
    <div class="vw-gb-row">
      <input class="vw-gb-input" id="vw-pan-root" type="text" placeholder="123 盘番剧文件夹路径（如 /番剧，默认 /）">
      <div style="display:flex;gap:8px;align-items:center;">
        <button class="vw-like-btn" id="vw-pan-save" style="flex:1;">✓ 保存并拉取 123 番剧库</button>
        <button class="vw-share-btn" id="vw-pan-demo">切回演示库</button>
      </div>
    </div>
    <div style="border-top:1px dashed rgba(0,245,212,0.3);padding-top:10px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
      <input class="vw-gb-input" id="vw-direct-url" type="text" style="flex:1;min-width:220px;" placeholder="或者粘贴任意 MP4 / 123 云盘 302 直链立即测试播放...">
      <button class="vw-like-btn" id="vw-direct-go">▶ 立刻开播</button>
    </div>
  </div>

  <!-- 影院播放大厅视图 -->
  <div class="vw-theater-view" id="vw-theater-view">
    <div class="vw-theater-head">
      <div>
        <div class="vw-theater-title" id="vw-th-title">正在播放</div>
        <div style="font-size:0.74rem;color:#b4a3d8;margin-top:3px;" id="vw-th-ep-name">选择下方剧集开始播放</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="vw-arcade-tab" id="vw-th-rescrape" style="padding:6px 12px;font-size:0.76rem;">✎ 修正刮削</button>
        <button class="vw-share-btn" id="vw-th-close">✕ 返回海报墙</button>
      </div>
    </div>

    <!-- 爆米花式番剧元数据详情条（自动刮削填充） -->
    <div class="vw-meta-banner" id="vw-meta-banner" style="display:none;">
      <img class="vw-meta-poster" id="vw-meta-poster" referrerpolicy="no-referrer" alt="poster">
      <div class="vw-meta-info">
        <div class="vw-meta-title-line">
          <span class="vw-meta-cn" id="vw-meta-cn"></span>
          <span class="vw-meta-score" id="vw-meta-score"></span>
        </div>
        <div class="vw-meta-sub" id="vw-meta-sub"></div>
        <div class="vw-meta-tags" id="vw-meta-tags"></div>
        <p class="vw-meta-summary" id="vw-meta-summary"></p>
      </div>
    </div>

    <div class="vw-video-frame">
      <video id="vw-video" controls playsinline preload="metadata"></video>
      <div class="vw-video-placeholder" id="vw-video-placeholder">
        <div style="font-size:1.1rem;color:var(--vw-cyan);">🎬 EIMOE 302 THEATER READY</div>
        <div style="font-size:0.84rem;max-width:440px;line-height:1.7;" id="vw-ph-msg">
          当前为演示海报卡片。点击右上角「连接 123 云盘」接入你的专属 302 接口，或点击「直链速播」粘贴视频直链即可立刻观看！
        </div>
      </div>
    </div>

    <div class="vw-ext-players">
      <span>字幕：</span>
      <select class="vw-sub-select" id="vw-sub-select">
        <option value="">无外挂字幕</option>
      </select>
      <label class="vw-arcade-tab" style="padding:4px 10px;font-size:0.74rem;cursor:pointer;">
        📂 导入本地字幕
        <input id="vw-sub-file" type="file" accept=".vtt,.srt,.ass,.ssa" style="display:none;">
      </label>
      <span style="margin-left:6px;">本地硬解 (MKV/内封ASS)：</span>
      <button class="vw-arcade-tab" id="vw-ext-pot" style="padding:4px 10px;font-size:0.74rem;">▶ PotPlayer</button>
      <button class="vw-arcade-tab" id="vw-ext-vlc" style="padding:4px 10px;font-size:0.74rem;">▶ VLC</button>
      <button class="vw-arcade-tab" id="vw-ext-m3u" style="padding:4px 10px;font-size:0.74rem;">📼 导出整季 .m3u</button>
      <button class="vw-arcade-tab" id="vw-ext-copy" style="padding:4px 10px;font-size:0.74rem;">⧉ 复制 302 直链</button>
    </div>

    <div>
      <div style="font-size:0.78rem;color:var(--vw-gold);margin-bottom:8px;">▸ 剧集列表（自动记忆上次播放进度）</div>
      <div class="vw-ep-grid" id="vw-ep-grid"></div>
    </div>
  </div>

  <!-- 面包屑目录返回条（远程多层番剧目录时显示） -->
  <div id="vw-cinema-crumb" style="display:none;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;padding:8px 12px;background:rgba(155,93,229,0.12);border:1px dashed var(--vw-cyan);border-radius:4px;font-size:0.78rem;">
    <span id="vw-crumb-path" style="color:var(--vw-cyan);">DIR // /</span>
    <button class="vw-arcade-tab" id="vw-crumb-up" style="padding:4px 10px;font-size:0.74rem;">↩ 返回上一层</button>
  </div>

  <!-- 爆米花式海报墙 -->
  <div class="vw-poster-grid" id="vw-poster-grid"></div>
</div>
{% endraw %}
