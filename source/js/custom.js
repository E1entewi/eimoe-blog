/**
 * EiMoe // Vaporwave 1995 轻量交互彩蛋脚本
 * 1. 首屏复古 VHS 实时信号角标（兼容 Pjax）
 * 2. 鼠标点击青粉霓虹涟漪（轻量纯 CSS 动画，自动清理 DOM）
 * 3. 标签页切换全角蒸汽波卖萌标题
 */
(function () {
  var originTitle = document.title;
  var titleTimer = null;
  var hudTimer = null;

  /** 格式化两位数时间 */
  function pad2(num) {
    return num < 10 ? '0' + num : '' + num;
  }

  /** 在首页首屏挂载并刷新 VHS 录像机角标 */
  function mountVhsHud() {
    if (hudTimer) {
      clearInterval(hudTimer);
      hudTimer = null;
    }

    var header = document.querySelector('#page-header.full_page');
    if (!header) return;

    var existing = header.querySelector('.vw-vhs-hud');
    if (existing) existing.remove();

    var hud = document.createElement('div');
    hud.className = 'vw-vhs-hud';
    hud.innerHTML =
      '<span class="vw-hud-row">PLAY ► // CH-03 EIMOE.CN</span>' +
      '<span class="vw-hud-row" id="vw-vhs-clock">SP // 00:00:00</span>';
    header.appendChild(hud);

    var clockEl = hud.querySelector('#vw-vhs-clock');
    function updateClock() {
      if (!clockEl) return;
      var now = new Date();
      var dateStr = now.getFullYear() + '.' + pad2(now.getMonth() + 1) + '.' + pad2(now.getDate());
      var timeStr = pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds());
      clockEl.textContent = 'VHS-SP // ' + dateStr + ' ' + timeStr;
    }
    updateClock();
    hudTimer = setInterval(updateClock, 1000);
  }

  /** 鼠标轻点生成一圈青粉霓虹涟漪 */
  document.addEventListener('click', function (e) {
    if (e.button !== 0) return;
    var ripple = document.createElement('span');
    ripple.className = 'vw-click-ripple';
    ripple.style.left = e.clientX + 'px';
    ripple.style.top = e.clientY + 'px';
    document.body.appendChild(ripple);
    setTimeout(function () {
      ripple.remove();
    }, 620);
  });

  /** 标签页切走/返回蒸汽波信号提示 */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (
        document.title.indexOf('ＮＯ ＳＩＧＮＡＬ') === -1 &&
        document.title.indexOf('ＲＥＣＯＮＮＥＣＴＥＤ') === -1
      ) {
        originTitle = document.title;
      }
      document.title = 'ＮＯ ＳＩＧＮＡＬ // 别走嘛~';
      clearTimeout(titleTimer);
    } else {
      document.title = 'ＲＥＣＯＮＮＥＣＴＥＤ ✨ EiMoe';
      clearTimeout(titleTimer);
      titleTimer = setTimeout(function () {
        document.title = originTitle;
      }, 1800);
    }
  });

  /** 首次加载与 Pjax 跳转后同步初始化 */
  document.addEventListener('DOMContentLoaded', mountVhsHud);
  document.addEventListener('pjax:complete', function () {
    originTitle = document.title;
    mountVhsHud();
  });

  if (document.readyState !== 'loading') {
    mountVhsHud();
  }
})();
