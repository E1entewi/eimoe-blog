---
title: 你好，EiMoe！我的第一篇博客
date: 2026-12-28 23:46:00
tags:
  - Hexo
  - Butterfly
  - 建站记录
categories:
  - 折腾日记
cover: /img/vaporwave-banner.jpg
description: 欢迎接入 eimoe.cn 蒸汽波频道！记录个人博客正式上线，以及后续写文章、换图与自动发布的极简备忘。
---

欢迎来到 **EiMoe (`eimoe.cn`)** 的个人博客！🎉

这个博客由 **Hexo + Butterfly 主题** 驱动，源码托管在 **GitHub**，并通过 **Cloudflare Pages** 实现免费静态托管与全球加速。

## 以后怎么发新文章？

完全不需要懂后端，平时只需要 3 步：

1. 在博客目录 `D:\Agent\Blog` 中打开终端，输入下面命令新建文章：
   ```bash
   npx hexo new "我的新文章标题"
   ```
2. 用记事本、Typora 或编辑器打开 `source/_posts/` 下刚生成的 `.md` 文件，用 Markdown 写内容。
3. 执行 `git add .`、`git commit -m "新增文章"`、`git push`，Cloudflare Pages 会在 1 分钟内自动重新构建并更新到 `https://eimoe.cn`！

## 怎么自定义头像、封面图和个人信息？

- **博客标题、站长昵称、网址**：修改根目录下的 `_config.yml`
- **头像、首页封面图、导航栏、公告、GitHub 链接**：修改根目录下的 `_config.butterfly.yml`
- **放置本地图片**：在 `source/img/` 里放入自己的图片（比如 `avatar.jpg`、`banner.jpg`），然后在 `_config.butterfly.yml` 里把对应路径改为 `/img/avatar.jpg` 即可。

祝你在自己的小天地里写得开心！✨
