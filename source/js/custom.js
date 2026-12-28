/**
 * EiMoe 博客轻量交互彩蛋：浏览器标签页切换时的可爱标题提示
 * 兼容 Pjax 无刷新跳转，零性能负担
 */
(function () {
  var originTitle = document.title;
  var titleTimer = null;

  // Pjax 切换页面后同步记录最新真实标题
  document.addEventListener('pjax:complete', function () {
    originTitle = document.title;
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (!document.title.startsWith('w(ﾟДﾟ)w') && !document.title.startsWith('(*≧∀≦*)')) {
        originTitle = document.title;
      }
      document.title = 'w(ﾟДﾟ)w 咦？别走嘛~';
      clearTimeout(titleTimer);
    } else {
      document.title = '(*≧∀≦*) 欢迎回到 EiMoe！';
      clearTimeout(titleTimer);
      titleTimer = setTimeout(function () {
        document.title = originTitle;
      }, 1800);
    }
  });
})();
