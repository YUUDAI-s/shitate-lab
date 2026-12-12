'use strict';
const el = (id) => document.getElementById(id),
  num = (n) => n.toLocaleString('ja-JP'),
  views = {},
  text = (id, value) => (el(id).textContent = value);
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  );
const icon = (name) =>
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  {
    down: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
    check: 'M4 12l5 5L20 6',
    back: 'M3 11a9 9 0 1 1 2 8M3 4v7h7',
    play: 'M5 4v16l15-8z',
    mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
    layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
    right: 'M3 12h18m-7-7 7 7-7 7',
  }[name] +
  '"/></svg>';
let toastTimer;
function notify(s) {
  clearTimeout(toastTimer);
  text('toast', s);
  el('toast').classList.add('show');
  toastTimer = setTimeout(() => el('toast').classList.remove('show'), 3800);
}
function download(name, data) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function csv(name, rows) {
  download(
    name + '.csv',
    new Blob(
      [
        '\ufeff',
        rows
          .map((row) =>
            row
              .map(
                (v) =>
                  '"' +
                  String(v)
                    .replace(/^[\s]*[=+@-]/, (x) => "'" + x)
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(','),
          )
          .join('\r\n'),
      ],
      { type: 'text/csv;charset=utf-8' },
    ),
  );
}
function route() {
  const k = ['order', 'bread', 'photo'].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : 'order';
  document.body.dataset.page = k;
  const v = views[k];
  document
    .querySelectorAll('nav a')
    .forEach((a) => a.setAttribute('aria-current', a.hash === '#' + k ? 'page' : 'false'));
  el('art').src = k + '.webp';
  text('tag', v.tag);
  text('headline', v.title);
  text('intro', v.desc);
  document.title = v.tag + '｜仕立て';
  el('explain').innerHTML =
    '<h2>' +
    v.tag +
    '</h2>' +
    v.detail +
    '<hr><p>架空の例を使ったポートフォリオです。実際の顧客情報や機密資料は入力しないでください。外部API、広告、解析タグは使用していません。再読み込みで編集内容は消えます。</p>';
  v.init();
  window.scrollTo(0, 0);
}
el('about').onclick = () => el('info').showModal();
window.addEventListener('hashchange', route);
window.addEventListener('DOMContentLoaded', route);
