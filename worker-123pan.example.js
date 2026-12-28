/**
 * EiMoe 1995 · 123 云盘官方 WebDAV 302 直链 Cloudflare Worker 边缘服务端
 * ------------------------------------------------------------------------
 * 适用于：123 云盘年费 / VIP / SVIP 会员（无需购买开放平台！）
 *
 * 部署步骤（约 2 分钟）：
 * 1. 登录 123 云盘网页端 -> 设置 -> 第三方挂载 / WebDAV -> 新增应用，记下：
 *    - 服务器地址（通常为 https://dav.123pan.cn/webdav）
 *    - 账号（你的 123 登录手机号/邮箱）
 *    - 应用密码（页面生成的专用密码）
 * 2. 登录 Cloudflare -> 计算 -> Workers 和 Pages -> 创建 -> 从 Hello World! 开始，起名如 pan-cinema
 * 3. 点「编辑代码」，把本文件全部内容粘贴进去并点击「部署」
 * 4. 点进该 Worker 的「设置」->「变量和机密」，新增 4 个加密机密（Secret）：
 *    - WEBDAV_URL   : https://dav.123pan.cn/webdav
 *    - WEBDAV_USER  : 你的 123 WebDAV 账号
 *    - WEBDAV_PASS  : 你的 123 WebDAV 应用密码
 *    - CINEMA_PASS  : 你自己设的私人看番密码（防外人白嫖你的 123 盘流量）
 * 5. 在该 Worker 的「域」里绑一个你自己的子域名（如 pan.eimoe.cn，国内访问更稳！）
 * 6. 打开 https://eimoe.cn/cinema/ 点「⚙ 连接 123 云盘」填入 https://pan.eimoe.cn 和密码即可！
 */

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Cinema-Pass',
    'Cache-Control': 'no-store'
  };
}

/** 规范化并安全编码 WebDAV 路径（支持中文目录与空格） */
function encodeWebDavPath(rawPath) {
  const cleaned = '/' + String(rawPath || '/').replace(/^\/+|\/+$/g, '');
  if (cleaned === '/') return '/';
  return '/' + cleaned
    .slice(1)
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function buildAuthHeader(env) {
  const bytes = new TextEncoder().encode(`${env.WEBDAV_USER}:${env.WEBDAV_PASS}`);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return 'Basic ' + btoa(bin);
}

/** 解码 XML 实体字符 */
function unescapeXml(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/** 解析 WebDAV PROPFIND XML 响应，提取目录与视频文件 */
function parsePropfindXml(xml, baseUrlPath, reqDirPath) {
  const responses = xml.match(/<[\w:-]*response\b[^>]*>[\s\S]*?<\/[\w:-]*response>/gi) || [];
  const normReq = encodeWebDavPath(reqDirPath).replace(/\/+$/, '') || '/';
  const normBase = String(baseUrlPath || '').replace(/\/+$/, '');
  const items = [];

  for (const block of responses) {
    const hrefMatch = block.match(/<[\w:-]*href\b[^>]*>([\s\S]*?)<\/[\w:-]*href>/i);
    if (!hrefMatch) continue;
    let href = unescapeXml(hrefMatch[1]).trim();

    // 去掉可能包含的协议域名，只留路径部分
    try {
      if (/^https?:\/\//i.test(href)) {
        href = new URL(href).pathname;
      }
    } catch (e) {}

    // 去掉 WebDAV 基础前缀（如 /webdav）
    let relEncoded = href;
    if (normBase && relEncoded.startsWith(normBase)) {
      relEncoded = relEncoded.slice(normBase.length);
    }
    const isTrailingSlash = relEncoded.endsWith('/');
    relEncoded = relEncoded.replace(/\/+$/, '') || '/';

    // 跳过目录自身条目
    const relDecoded = relEncoded === '/'
      ? '/'
      : '/' + relEncoded.slice(1).split('/').map((s) => {
          try { return decodeURIComponent(s); } catch (e) { return s; }
        }).join('/');

    const reqDecoded = normReq === '/'
      ? '/'
      : '/' + normReq.slice(1).split('/').map((s) => {
          try { return decodeURIComponent(s); } catch (e) { return s; }
        }).join('/');

    if (relDecoded === reqDecoded) continue;

    const isCollection = /<[\w:-]*collection\b/i.test(block) || isTrailingSlash;
    const sizeMatch = block.match(/<[\w:-]*getcontentlength\b[^>]*>(\d+)<\/[\w:-]*getcontentlength>/i);
    const segments = relDecoded.split('/').filter(Boolean);
    const filename = segments[segments.length - 1] || relDecoded;

    items.push({
      path: relDecoded,
      filename,
      type: isCollection ? 1 : 0, // 1=文件夹, 0=文件
      size: sizeMatch ? Number(sizeMatch[1]) : 0
    });
  }
  return items;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const headers = corsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    // 校验私人看番密码
    const pass = request.headers.get('X-Cinema-Pass') || url.searchParams.get('pass') || '';
    if (!env.CINEMA_PASS || pass !== env.CINEMA_PASS) {
      return new Response(JSON.stringify({ code: 401, message: '私人影院访问密码错误' }), {
        status: 401,
        headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    if (!env.WEBDAV_URL || !env.WEBDAV_USER || !env.WEBDAV_PASS) {
      return new Response(JSON.stringify({ code: 500, message: '请先在 Cloudflare 机密中配置 WEBDAV_URL / WEBDAV_USER / WEBDAV_PASS' }), {
        status: 500,
        headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    const baseDav = env.WEBDAV_URL.replace(/\/+$/, '');
    const baseDavPath = new URL(baseDav).pathname;
    const auth = buildAuthHeader(env);

    try {
      // 1. 列出目录：GET /api/list?path=/番剧
      if (url.pathname === '/api/list') {
        const reqPath = url.searchParams.get('path') || '/';
        const encoded = encodeWebDavPath(reqPath);
        const target = baseDav + (encoded === '/' ? '/' : encoded + '/');

        const propfindBody = '<?xml version="1.0" encoding="utf-8"?><D:propfind xmlns:D="DAV:"><D:allprop/></D:propfind>';
        const res = await fetch(target, {
          method: 'PROPFIND',
          headers: {
            'Authorization': auth,
            'Depth': '1',
            'Content-Type': 'application/xml; charset=utf-8'
          },
          body: propfindBody
        });

        if (!res.ok && res.status !== 207) {
          throw new Error(`WebDAV 目录读取失败 (HTTP ${res.status})，请检查目录路径与 WebDAV 密码`);
        }
        const xml = await res.text();
        const files = parsePropfindXml(xml, baseDavPath, reqPath);
        return new Response(JSON.stringify({ code: 0, path: reqPath, files }), {
          headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
        });
      }

      // 2. 视频 302 直链跳转：GET /api/play?path=/番剧/xxx/01.mp4&pass=xxx
      if (url.pathname === '/api/play') {
        const filePath = url.searchParams.get('path');
        if (!filePath) {
          return new Response('Missing path', { status: 400, headers });
        }
        const target = baseDav + encodeWebDavPath(filePath);
        const upstreamHeaders = { 'Authorization': auth };
        const range = request.headers.get('Range');
        if (range) upstreamHeaders['Range'] = range;

        // 关键：redirect: 'manual' 只截获 123 云盘吐出的 302 CDN 直链，零消耗 Worker 流量！
        const res = await fetch(target, {
          method: 'GET',
          headers: upstreamHeaders,
          redirect: 'manual'
        });

        const location = res.headers.get('Location');
        if (res.status >= 300 && res.status < 400 && location) {
          return Response.redirect(location, 302);
        }

        // 少数情况若直接返回 200/206 流，平滑透传
        if (res.ok) {
          const outHeaders = new Headers(res.headers);
          Object.entries(headers).forEach(([k, v]) => outHeaders.set(k, v));
          return new Response(res.body, { status: res.status, headers: outHeaders });
        }

        return new Response(`WebDAV 播放获取失败 (HTTP ${res.status})`, { status: res.status, headers });
      }

      // 3. Bangumi 番剧元数据自动刮削（免 API Key）：GET /api/scrape?q=葬送的芙莉莲
      if (url.pathname === '/api/scrape') {
        const q = (url.searchParams.get('q') || '').trim();
        if (!q) {
          return new Response(JSON.stringify({ code: 400, message: '缺少搜索关键词 q' }), {
            status: 400,
            headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
          });
        }

        const bgmSearch = async (onlyAnime) => {
          const body = { keyword: q, sort: 'match' };
          if (onlyAnime) body.filter = { type: [2] };
          const r = await fetch('https://api.bgm.tv/v0/search/subjects?limit=3', {
            method: 'POST',
            headers: {
              'User-Agent': 'EiMoeCinema/1.0 (https://eimoe.cn)',
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify(body)
          });
          if (!r.ok) return null;
          const j = await r.json();
          return (j && Array.isArray(j.data) && j.data.length > 0) ? j.data[0] : null;
        };

        let hit = await bgmSearch(true);
        if (!hit) hit = await bgmSearch(false);

        if (!hit) {
          return new Response(JSON.stringify({ code: 0, meta: null }), {
            headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
          });
        }

        const imgs = hit.images || {};
        const meta = {
          id: hit.id,
          title: hit.name_cn || hit.name || q,
          originalTitle: hit.name || '',
          cover: imgs.large || imgs.common || imgs.medium || '',
          score: hit.rating && hit.rating.score ? Number(hit.rating.score).toFixed(1) : '',
          year: hit.date ? String(hit.date).slice(0, 4) : '',
          eps: hit.eps || hit.total_episodes || 0,
          summary: (hit.summary || '').trim(),
          tags: Array.isArray(hit.tags) ? hit.tags.slice(0, 4).map((t) => t.name) : []
        };

        return new Response(JSON.stringify({ code: 0, meta }), {
          headers: {
            ...headers,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=86400'
          }
        });
      }

      // 4. 外挂字幕文本拉取（自动跟随 302 并透传 CORS，支持 .vtt / .srt / .ass）：GET /api/sub?path=...
      if (url.pathname === '/api/sub') {
        const subPath = url.searchParams.get('path');
        if (!subPath) {
          return new Response('Missing path', { status: 400, headers });
        }
        const target = baseDav + encodeWebDavPath(subPath);
        // 先拿 302 直链，再不带 WebDAV Authorization 头拉取 CDN 文本（避免 123 CDN 拒绝多余 Auth 头）
        const step1 = await fetch(target, {
          method: 'GET',
          headers: { 'Authorization': auth },
          redirect: 'manual'
        });
        let subRes = step1;
        const loc = step1.headers.get('Location');
        if (step1.status >= 300 && step1.status < 400 && loc) {
          subRes = await fetch(loc, { method: 'GET' });
        }
        if (!subRes.ok) {
          return new Response(`字幕拉取失败 (HTTP ${subRes.status})`, { status: subRes.status, headers });
        }
        const buf = await subRes.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let text = '';
        if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
          text = new TextDecoder('utf-16le').decode(bytes);
        } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
          text = new TextDecoder('utf-16be').decode(bytes);
        } else {
          text = new TextDecoder('utf-8').decode(bytes);
        }
        return new Response(text, {
          status: 200,
          headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }

      return new Response('EiMoe 123Pan WebDAV 302 Cinema Worker Online', { status: 200, headers });
    } catch (err) {
      return new Response(JSON.stringify({ code: 500, message: err.message }), {
        status: 500,
        headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
      });
    }
  }
};
