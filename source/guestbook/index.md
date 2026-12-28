---
title: 赛博留言板 // GUESTBOOK
date: 2026-12-29 01:50:00
---

欢迎接入 **EiMoe 1995** 信号留言站 📡✨  
在这里留下你的昵称、频率标签和想对站长说的话吧～

{% raw %}
<div class="vw-gb-shell">
  <form class="vw-gb-form" id="vw-gb-form">
    <div class="vw-gb-row">
      <input class="vw-gb-input" id="vw-gb-nick" type="text" maxlength="24" placeholder="你的昵称（如：路过的弹幕玩家）">
      <input class="vw-gb-input" id="vw-gb-tag" type="text" maxlength="16" placeholder="频道标签（如：东方 / 友链 / 打卡）">
    </div>
    <textarea class="vw-gb-textarea" id="vw-gb-msg" rows="3" maxlength="300" placeholder="写点想说的话，发送霓虹电波信号..."></textarea>
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
      <span style="font-size:0.74rem; opacity:0.75;">* 本地演示便签立即可用；开启下方 Giscus 后自动升级为全网共享 GitHub 评论区</span>
      <button type="submit" class="vw-like-btn">📡 发送电波留言</button>
    </div>
  </form>

  <div class="vw-gb-list" id="vw-gb-list"></div>
</div>
{% endraw %}

---

### 💡 1 分钟免费升级全网公开评论区（GitHub Giscus）
当前站点已做好 **Giscus（0 元免费、基于 GitHub Discussions）** 预留：
1. 打开你的仓库 `https://github.com/E1entewi/eimoe-blog/settings` → 勾选开启 **Discussions**；
2. 前往 [giscus.app/zh-CN](https://giscus.app/zh-CN) 输入 `E1entewi/eimoe-blog` 获取 `repo_id` 和 `category_id`；
3. 把这两个 ID 发给猫猫（或填入 `_config.butterfly.yml` 的 `giscus` 栏），全站所有文章与留言板瞬间解锁真人跨设备同步留言！
