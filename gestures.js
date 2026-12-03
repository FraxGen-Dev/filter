// 영상 제스처.
// - 영상 위로 스와이프 / 유튜브 전체화면 버튼 → 전체화면 (앱이 화면을 가로로 돌린다)
// - 전체화면에서 아래로 스와이프 → 나가기
// - 일반 화면에서 영상을 아래로 스와이프 → 오른쪽 아래 작은 플레이어 (앱이 지원할 때만)
// (두 번 탭 ±10초 · 자막 버튼은 유튜브 기본 기능을 그대로 쓴다)
(() => {
  const SWIPE_PX = 60;
  const html = document.documentElement;

  const style = document.createElement('style');
  style.textContent = `
    html, body { touch-action: manipulation !important; }
    html.ytfs, html.ytfs body { overflow: hidden !important; }
    html.ytfs bottom-sheet-container { z-index: 2147483647 !important; }
    html.ytfs #header-bar, html.ytfs .mobile-topbar-header-background { display: none !important; }
    html.ytfs .ytfs-box { position: fixed !important; top: 0 !important; left: 0 !important;
      margin: 0 !important; padding: 0 !important; z-index: 2147483646 !important; background: #000 !important;
      width: 100vw !important; height: 100vh !important; transform: none !important; }
    html.ytfs .ytfs-box #player, html.ytfs .ytfs-box #movie_player,
    html.ytfs .ytfs-box #player-control-container, html.ytfs .ytfs-box ytm-custom-control,
    html.ytfs .ytfs-box .html5-video-container { position: absolute !important;
      top: 0 !important; left: 0 !important; width: 100% !important; height: 100% !important;
      margin: 0 !important; padding: 0 !important; }
    html.ytfs .ytfs-box #player-thumbnail-overlay { display: none !important; }
    html.ytfs .ytfs-box video { position: absolute !important; top: 0 !important; left: 0 !important;
      width: 100% !important; height: 100% !important; object-fit: contain !important; }`;
  html.appendChild(style);

  let box = null, start = null;
  const isFs = () => html.classList.contains('ytfs');
  const playerOf = (v) => v.closest('.html5-video-player') || v.parentElement;
  const native = (on) => {
    try { window.webkit.messageHandlers.native.postMessage({ type: 'fullscreen', on }); } catch {}
  };
  // 작은 플레이어는 앱(빌드 3~)이 지원할 때만. 예전 앱에서는 아무것도 안 한다.
  const canMini = () => !!(window.__ingkmNative && window.__ingkmNative.mini) && location.pathname === '/watch';
  const toMini = (v) => {
    const id = new URLSearchParams(location.search).get('v');
    if (!id) return false;
    try {
      window.webkit.messageHandlers.native.postMessage({ type: 'mini', id, t: Math.floor(v.currentTime || 0) });
    } catch { return false; }
    v.pause();
    return true;
  };

  // 가로로 돌 때 iOS 가 페이지를 확대해 버리지 않도록, 전체화면 동안 배율을 1로 고정
  let savedViewport = null;
  const lockZoom = (on) => {
    let m = document.querySelector('meta[name="viewport"]');
    if (!m) { m = document.createElement('meta'); m.name = 'viewport'; document.head.appendChild(m); }
    if (on) {
      if (savedViewport === null) savedViewport = m.content;
      m.content = 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no';
    } else if (savedViewport !== null) {
      m.content = savedViewport;
      savedViewport = null;
    }
  };

  function enter(v) {
    if (!v || isFs()) return;
    // 재생 컨트롤(자막·설정·재생바)이 플레이어 바깥 상자에 있어서, 둘을 감싼 컨테이너를 통째로 키운다
    box = v.closest('#player-container-id') || playerOf(v);
    box.classList.add('ytfs-box');
    html.classList.add('ytfs');
    lockZoom(true);
    native(true);
  }
  function exit() {
    if (!isFs()) return;
    html.classList.remove('ytfs');
    if (box) box.classList.remove('ytfs-box');
    box = null;
    lockZoom(false);
    native(false);
  }
  const toggle = (v) => (isFs() ? exit() : enter(v));

  // 유튜브 전체화면 버튼 → 기본 플레이어 대신 우리 전체화면
  const findVideo = (el) =>
    (el && el.tagName === 'VIDEO' ? el : el && el.querySelector && el.querySelector('video')) ||
    document.querySelector('video');
  HTMLVideoElement.prototype.webkitEnterFullscreen = function () { toggle(this); };
  for (const name of ['requestFullscreen', 'webkitRequestFullscreen']) {
    Element.prototype[name] = function () { toggle(findVideo(this)); return Promise.resolve(); };
  }
  for (const name of ['exitFullscreen', 'webkitExitFullscreen']) {
    Document.prototype[name] = function () { exit(); return Promise.resolve(); };
  }
  // 다른 영상으로 넘어가면 전체화면 해제
  addEventListener('yt-navigate-start', exit);

  const hitVideo = (x, y) => {
    const v = (box && box.querySelector('video')) || document.querySelector('video');
    if (!v) return null;
    const r = (isFs() ? box : v).getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? { v, r } : null;
  };
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };


  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    start = e.touches.length === 1 && hitVideo(t.clientX, t.clientY) ? { x: t.clientX, y: t.clientY } : null;
  }, { capture: true, passive: true });

  // 영상 위에서 위로 끌 때(또는 전체화면에서 끌 때) 페이지가 같이 스크롤·확대되지 않게
  document.addEventListener('touchmove', (e) => {
    if (!start) return;
    if (e.touches.length > 1) { if (isFs()) e.preventDefault(); return; }
    const t = e.touches[0];
    const dx = t.clientX - start.x, dy = t.clientY - start.y;
    if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) && (isFs() || dy < 0 || canMini())) e.preventDefault();
  }, { capture: true, passive: false });

  document.addEventListener('touchend', (e) => {
    if (!start) return;
    const hit = hitVideo(start.x, start.y);
    if (!hit) return;
    const { v } = hit, t = e.changedTouches[0];
    const dx = t.clientX - start.x, dy = t.clientY - start.y;

    if (Math.abs(dy) > SWIPE_PX && Math.abs(dy) > Math.abs(dx)) {
      if (dy < 0 && !isFs()) { stop(e); enter(v); }
      else if (dy > 0 && isFs()) { stop(e); exit(); }
      else if (dy > 0 && canMini()) { stop(e); toMini(v); }
      return;
    }
  }, { capture: true, passive: false });
})();
