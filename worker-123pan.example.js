/**
 * EiMoe 1995 · 123 云盘 302 直链 Cloudflare Worker 边缘服务端模板
 * ------------------------------------------------------------------
 * 架构说明（零成本、安全不泄露网盘密钥、视频流量直走 123 云盘 302 不经过 Worker）：
 * 1. 在 Cloudflare 新建一个独立 Worker（例如绑定到 pan.eimoe.cn）
 * 2. 在 Worker 设置 -> 变量和机密 (Secrets) 中添加以下 3 个加密变量：
 *    - PAN123_CLIENT_ID      : 123 云盘开放平台申请的 clientID
 *    - PAN123_CLIENT_SECRET  : 123 云盘开放平台申请的 clientSecret
 *    - CINEMA_PASS           : 你自己设置的私人看番密码（防止外人白嫖流量）
 * 3. 在 https://eimoe.cn/cinema/ 右上角点击「连接 123 云盘」，填入 Worker 域名和密码即可！
 */

const OPEN_API = 'https://open-api.123pan.com';
const ALLOWED_ORIGIN = 'https://eimoe.cn';

let cachedToken = null;
let cachedExpireAt = 0;

function corsHeaders(origin) {
  const allow = origin === ALLOWED_ORIGIN || origin === 'http://localhost:4000' ? origin : ALLOWED_ORIGIN;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Cinema-Pass',
    'Cache-Control': 'no-store'
  };
}

/** 获取并短时缓存 123 云盘开放平台 access_token */
async function getAccessToken(env) {
  const now = Date.now();
  if (cachedToken && now < cachedExpireAt - 60000) {
    return cachedToken;
  }
  const res = await fetch(`${OPEN_API}/api/v1/access_token`, {
    method: 'POST',
    headers: {
      'Platform': 'open_platform',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      clientID: env.PAN123_CLIENT_ID,
      clientSecret: env.PAN123_CLIENT_SECRET
    })
  });
  const json = await res.json();
  if (json.code !== 0 || !json.data || !json.data.accessToken) {
    throw new Error(`获取 123 云盘 token 失败: ${json.message || res.status}`);
  }
  cachedToken = json.data.accessToken;
  // 官方 token 有效期较长，此处保守内存缓存 30 分钟
  cachedExpireAt = now + 30 * 60 * 1000;
  return cachedToken;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const headers = corsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    // 校验私人访问密码（支持 Header 或 Query 参数用于 <video> 302 播放）
    const pass = request.headers.get('X-Cinema-Pass') || url.searchParams.get('pass') || '';
    if (!env.CINEMA_PASS || pass !== env.CINEMA_PASS) {
      return new Response(JSON.stringify({ code: 401, message: '私人影院访问密码错误' }), {
        status: 401,
        headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    try {
      const token = await getAccessToken(env);

      // 1. 拉取目录列表：GET /api/list?parentFileId=0
      if (url.pathname === '/api/list') {
        const parentFileId = url.searchParams.get('parentFileId') || '0';
        const apiUrl = `${OPEN_API}/api/v2/file/list?parentFileId=${encodeURIComponent(parentFileId)}&limit=100`;
        const res = await fetch(apiUrl, {
          headers: {
            'Platform': 'open_platform',
            'Authorization': `Bearer ${token}`
          }
        });
        const json = await res.json();
        if (json.code !== 0) {
          throw new Error(json.message || '读取 123 云盘目录失败');
        }
        const rawList = (json.data && json.data.fileList) || [];
        // 过滤回收站文件，仅返回前端展示所需的精简字段
        const files = rawList
          .filter((f) => !f.trashed)
          .map((f) => ({
            fileId: f.fileId,
            filename: f.filename,
            type: f.type, // 1=文件夹, 0=文件
            size: f.size
          }));
        return new Response(JSON.stringify({ code: 0, files }), {
          headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
        });
      }

      // 2. 视频 302 直链跳转：GET /api/play?fileId=xxx&pass=xxx
      if (url.pathname === '/api/play') {
        const fileId = url.searchParams.get('fileId');
        if (!fileId) {
          return new Response('Missing fileId', { status: 400, headers });
        }
        const dlUrl = `${OPEN_API}/api/v1/file/download_info?fileId=${encodeURIComponent(fileId)}`;
        const res = await fetch(dlUrl, {
          headers: {
            'Platform': 'open_platform',
            'Authorization': `Bearer ${token}`
          }
        });
        const json = await res.json();
        const directUrl = json && json.data && json.data.downloadUrl;
        if (json.code !== 0 || !directUrl) {
          throw new Error(json.message || '获取 123 云盘直链失败');
        }
        // 核心：返回 HTTP 302 直接重定向到 123 云盘官方高速节点，零占用 Worker 带宽！
        return Response.redirect(directUrl, 302);
      }

      return new Response('EiMoe 123Pan 302 Cinema Worker Online', { status: 200, headers });
    } catch (err) {
      return new Response(JSON.stringify({ code: 500, message: err.message }), {
        status: 500,
        headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
      });
    }
  }
};
