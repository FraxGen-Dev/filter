// 영상 제스처.
// - 영상 위로 스와이프 / 유튜브 전체화면 버튼 → 전체화면 (앱이 화면을 가로로 돌린다)
// - 전체화면에서 아래로 스와이프 → 나가기
// - 일반 화면에서 영상을 아래로 스와이프 → 오른쪽 아래 작은 플레이어 (앱이 지원할 때만)
// - 양옆 두 번 탭 → 10초 뒤로 / 앞으로
// - 전체화면에서 두 손가락으로 배율 조정 가능
(() => {
  const SEEK = 10, DOUBLE_MS = 300, SWIPE_PX = 60;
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
      width: 100% !important; height: 100% !important; object-fit: contain !important;
      transform: none !important; }
    html.ytfs .ytfs-box .html5-video-container { transform: none !important; }`;
  html.appendChild(style);

  let box = null, start = null, lastTap = 0, lastX = 0;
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

  // 전체화면 동안 배율 기준을 1로 (작아지지는 않게). 확대는 두 손가락으로 사용자가 조정할 수 있다.
  let savedViewport = null;
  const lockZoom = (on) => {
    let m = document.querySelector('meta[name="viewport"]');
    if (!m) { m = document.createElement('meta'); m.name = 'viewport'; document.head.appendChild(m); }
    if (on) {
      if (savedViewport === null) savedViewport = m.content;
      m.content = 'width=device-width, initial-scale=1, minimum-scale=1';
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

  const toast = (v, text, side) => {
    const d = document.createElement('div');
    d.textContent = text;
    Object.assign(d.style, {
      position: 'absolute', zIndex: 2147483647, top: '50%', transform: 'translateY(-50%)',
      [side]: '24px', padding: '8px 14px', borderRadius: '20px', background: 'rgba(0,0,0,.7)',
      color: '#fff', font: '600 15px -apple-system', pointerEvents: 'none', transition: 'opacity .4s',
    });
    playerOf(v).appendChild(d);
    setTimeout(() => (d.style.opacity = '0'), 400);
    setTimeout(() => d.remove(), 800);
  };

  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    start = e.touches.length === 1 && hitVideo(t.clientX, t.clientY) ? { x: t.clientX, y: t.clientY } : null;
  }, { capture: true, passive: true });

  // 영상 위에서 위로 끌 때(또는 전체화면에서 끌 때) 페이지가 같이 스크롤·확대되지 않게
  document.addEventListener('touchmove', (e) => {
    if (!start) return;
    if (e.touches.length > 1) return;  // 두 손가락(배율 조정)은 막지 않는다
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
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) return;

    // 두 번 탭 → 왼쪽 -10초 / 오른쪽 +10초 (가운데는 유튜브 기본 동작)
    const now = Date.now();
    if (now - lastTap < DOUBLE_MS && Math.abs(t.clientX - lastX) < 60) {
      const r = (isFs() ? box : v).getBoundingClientRect();
      const rel = (t.clientX - r.left) / r.width;
      if (rel < 0.4 || rel > 0.6) {
        stop(e);
        const back = rel < 0.4;
        v.currentTime = Math.max(0, Math.min(v.duration || 1e9, v.currentTime + (back ? -SEEK : SEEK)));
        toast(v, back ? '« 10초' : '10초 »', back ? 'left' : 'right');
      }
      lastTap = 0;
    } else {
      lastTap = now; lastX = t.clientX;
    }
  }, { capture: true, passive: false });
})();
