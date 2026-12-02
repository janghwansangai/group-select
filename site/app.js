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
