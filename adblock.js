// YouTube 영상 광고 제거.
// 1) 플레이어가 받는 데이터에서 광고 항목을 지운다 (JSON.parse · ytInitialPlayerResponse · fetch).
// 2) 그래도 광고가 재생되면 끝으로 넘기고 건너뛰기 버튼을 누른다.
// 3) 앱이 뒤로 가도 페이지가 "보이는 중"으로 알게 해서 소리가 이어지게 한다.
(() => {
  const AD_KEYS = ['adPlacements', 'adSlots', 'playerAds', 'adBreakHeartbeatParams'];

  const prune = (o) => {
    if (!o || typeof o !== 'object') return o;
    if (Array.isArray(o)) { o.forEach(prune); return o; }
    for (const k of AD_KEYS) if (k in o) delete o[k];
    if (o.playerResponse) prune(o.playerResponse);
    return o;
  };

  // 1-a) JSON.parse
  const origParse = JSON.parse;
  JSON.parse = function (...args) { return prune(origParse.apply(this, args)); };

  // 1-b) 첫 페이지에 박혀 오는 플레이어 데이터
  let initial;
  try {
    Object.defineProperty(window, 'ytInitialPlayerResponse', {
      configurable: true,
      get: () => initial,
      set: (v) => { initial = prune(v); },
    });
  } catch {}

  // 1-c) 영상 바꿀 때 받아 오는 데이터
  const origFetch = window.fetch;
  window.fetch = async function (input, init) {
    const res = await origFetch.call(this, input, init);
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!/\/youtubei\/v1\/(player|next|reel)/.test(url)) return res;
    try {
      const data = prune(await res.clone().json());
      const headers = new Headers(res.headers);
      headers.delete('content-length');
      headers.delete('content-encoding');
      return new Response(JSON.stringify(data), { status: res.status, statusText: res.statusText, headers });
    } catch {
      return res;
    }
  };

  // 2) 남은 광고 넘기기
  let mutedByUs = false;
  setInterval(() => {
    const player = document.querySelector('.html5-video-player');
    const v = player && player.querySelector('video');
    if (!v) return;
    if (player.classList.contains('ad-showing')) {
      if (!v.muted) { v.muted = true; mutedByUs = true; }
      if (isFinite(v.duration) && v.duration > 0) v.currentTime = v.duration;
      const skip = document.querySelector('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button');
      if (skip) skip.click();
    } else if (mutedByUs) {
      v.muted = false;
      mutedByUs = false;
    }
  }, 300);

  // 3) 백그라운드 재생
  try {
    Object.defineProperty(document, 'hidden', { get: () => false });
    Object.defineProperty(document, 'visibilityState', { get: () => 'visible' });
    document.addEventListener('visibilitychange', (e) => e.stopImmediatePropagation(), true);
  } catch {}
})();
