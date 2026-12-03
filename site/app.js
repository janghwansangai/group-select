// 내 컴퓨터에 맞는 내려받기 버튼 · 최신 버전/파일 크기 표시
(function () {
  var REL = 'https://github.com/janghwansangai/group-select/releases/latest/download/';
  var ua = navigator.userAgent || '';
  var mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
  var os = mobile ? 'mobile' : /Windows/i.test(ua) ? 'win' : /Macintosh|Mac OS X/i.test(ua) ? 'mac' : 'html';

  var btn = document.getElementById('primary-dl');
  var label = document.getElementById('primary-dl-label');
  if (btn && label) {
    if (os === 'win') {
      btn.href = REL + 'GroupSelect-Setup.exe';
      label.textContent = '윈도우용 무료 내려받기';
    } else if (os === 'mac') {
      btn.href = REL + 'GroupSelect-mac.dmg';
      label.textContent = '맥용 무료 내려받기';
    } else if (os === 'mobile') {
      btn.href = '#download';
      label.textContent = 'PC에서 내려받기';
    }
  }
  var card = document.querySelector('.dl[data-os="' + os + '"]');
  if (card) card.classList.add('mine');

  function size(bytes) {
    var mb = bytes / 1024 / 1024;
    return mb >= 10 ? Math.round(mb) + 'MB' : mb.toFixed(1) + 'MB';
  }
  fetch('https://api.github.com/repos/janghwansangai/group-select/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (rel) {
      if (!rel) return;
      var v = document.getElementById('ver');
      if (v && rel.tag_name) v.textContent = rel.tag_name;
      var rep = document.getElementById('report-link');
      if (rep && rel.tag_name) rep.href = rep.href.replace(/v=[^&]*/, 'v=' + encodeURIComponent(rel.tag_name.replace(/^v/, '')));
      (rel.assets || []).forEach(function (a) {
        var el = document.querySelector('[data-size="' + a.name + '"]');
        if (el) el.textContent = size(a.size);
      });
    })
    .catch(function () {});
})();

// 사용 영상 — 누를 때만 유튜브 플레이어(개인정보 보호 모드)를 불러옴. 누르기 전에는 유튜브에 연결하지 않음
(function () {
  var ID = 'Bl6YS_JSUKQ';
  var box = document.getElementById('video-box');
  if (!box) return;
  var links = document.querySelectorAll('.chapters a[data-t]');

  var YT = 'https://www.youtube-nocookie.com';
  function play(t) {
    var f = document.createElement('iframe');
    var origin = /^https?:/.test(location.protocol) ? '&origin=' + encodeURIComponent(location.origin) : '';
    f.src = YT + '/embed/' + ID + '?autoplay=1&rel=0&playsinline=1&enablejsapi=1' + origin + (t > 0 ? '&start=' + t : '');
    f.title = '반편성 도우미 사용 방법 영상';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    // 영상에 자막이 이미 들어 있어서, 유튜브 자동 자막이 겹쳐 보이지 않게 처음 몇 초 동안 자막 모듈을 끔
    f.addEventListener('load', function () {
      var n = 0;
      var timer = setInterval(function () {
        if (!f.isConnected || ++n > 16) return clearInterval(timer);
        var send = function (o) { f.contentWindow.postMessage(JSON.stringify(o), YT); };
        send({ event: 'listening', id: 1, channel: 'widget' });
        send({ event: 'command', func: 'unloadModule', args: ['captions'], id: 1, channel: 'widget' });
      }, 500);
    }, { once: true });
    box.replaceChildren(f);
  }
  function mark(a) {
    links.forEach(function (x) { x.removeAttribute('aria-current'); });
    if (a) a.setAttribute('aria-current', 'true');
  }

  var poster = document.getElementById('video-play');
  if (poster) poster.addEventListener('click', function (e) {
    e.preventDefault();
    mark(links[0]);
    play(0);
  });
  links.forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      mark(a);
      play(+a.getAttribute('data-t'));
      var r = box.getBoundingClientRect();
      if (r.top < 64 || r.bottom > window.innerHeight) box.scrollIntoView({ block: 'center' });
    });
  });
})();
