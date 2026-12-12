'use strict';
(() => {
  // Estimate bright background from corners, ignore isolated dust and determine object bounds.
  function bounds(img, threshold) {
    const c = document.createElement('canvas'),
      ctx = c.getContext('2d', { willReadFrequently: true }),
      scale = 520 / Math.max(img.width, img.height);
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const w = c.width,
      h = c.height;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const pix = ctx.getImageData(0, 0, w, h).data;
    const corners = [0, w - 1, (h - 1) * w, w * h - 1].map((i) => [
      pix[i * 4],
      pix[i * 4 + 1],
      pix[i * 4 + 2],
    ]);
    const bg = [0, 1, 2].map((j) => corners.map((c) => c[j]).sort((a, b) => a - b)[1]);
    if (Math.min(...bg) < 206 || corners.some((c) => c.some((v, j) => Math.abs(v - bg[j]) > 35)))
      throw Error('四隅の色が揃う明るい背景の写真をお試しください。');
    const cols = new Uint16Array(w),
      rows = new Uint16Array(h);
    for (let i = 0; i < w * h; i++) {
      if (Math.max(...bg.map((v, j) => Math.abs(pix[4 * i + j] - v))) > threshold) {
        cols[i % w]++;
        rows[Math.floor(i / w)]++;
      }
    }
    const used = (v) => v >= 3;
    const x = cols.findIndex(used),
      y = rows.findIndex(used),
      right = cols.findLastIndex(used) + 1,
      bt = rows.findLastIndex(used) + 1;
    if (x < 0 || y < 0 || right - x < 12 || bt - y < 12)
      throw Error('商品が見つかりません。背景との色差を小さくして再試行してください。');
    if (!x || !y || right === w || bt === h)
      throw Error('商品が端に接しています。全体が写っている写真を選んでください。');
    return [
      (x / w) * img.width,
      (y / h) * img.height,
      ((right - x) / w) * img.width,
      ((bt - y) / h) * img.height,
    ];
  }
  function init() {
    el('work').innerHTML = `
    <div class="pagetitle photo-title"><div><h1>商品写真の余白調整</h1><p>白い背景から商品を見つけて、中央に配置します。</p></div>
    <div class="actions"><button class="outline" id="pick"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12h18M12 3v18"/></svg>写真を選ぶ</button><input type="file" id="file" hidden accept="image/jpeg,image/png,image/webp"><button disabled id="jpg" class="primary">${icon('down')}JPEGを保存</button></div></div>
    <div class="grid studio">
    <section class="board">
    <div class="stageBar row"><div class="switch"><button id="original" aria-pressed="false">検出範囲</button><button id="output" aria-pressed="true">仕上がり</button></div><small id="dims"></small></div>
    <div class="mat"><canvas aria-label="書き出しプレビュー" id="after"></canvas><canvas aria-label="元写真の検出範囲" id="largeOrigin" hidden></canvas></div>
    <p id="status" role="status" class="muted"></p>
    </section>
    <aside class="settings">
    <div class="row"><h2>元の写真</h2><button class="link" id="sample">${icon('back')}見本に戻す</button></div>
    <button id="enlarge" class="mini" aria-label="検出した範囲を大きく表示"><canvas id="before"></canvas></button>
    <small>JPEG・PNG・WebP　最大12MB</small>
    <hr><h2>仕上がりの比率</h2>
    <div class="tabs"><button class="selected" aria-pressed="true" id="square"><i></i>正方形<span>1:1</span></button><button id="portrait" aria-pressed="false"><i></i>縦長<span>4:5</span></button></div>
    <label class="adjust">商品の大きさ<b id="pct"></b><input aria-label="商品の大きさ" id="zoom" type="range" min="50" max="96" value="82"></label>
    <label class="adjust">背景との色差<b id="val"></b><input aria-label="背景との色差" id="diff" type="range" min="15" max="120" value="56"></label>
    <p class="muted">影が商品に含まれるときは色差を上げ、白い商品が欠けるときは下げてください。</p></aside></div>`;
    let img,
      ratio = 1,
      serial = 0;
    const before = el('before'),
      after = el('after'),
      save = el('jpg');
    const big = el('largeOrigin');
    function focusMode(original) {
      el('original').setAttribute('aria-pressed', String(original));
      el('output').setAttribute('aria-pressed', String(!original));
      big.hidden = !original;
      after.hidden = original;
      if (original) {
        big.width = before.width;
        big.height = before.height;
        if (before.width && before.height) big.getContext('2d').drawImage(before, 0, 0);
        text('dims', '元の写真');
      } else text('dims', after.width + ' × ' + after.height + ' px');
    }
    el('original').onclick = () => focusMode(true);
    el('output').onclick = () => focusMode(false);
    el('enlarge').onclick = () => {
      focusMode(true);
      big.scrollIntoView({ block: 'nearest' });
    };
    function render() {
      for (const k of ['zoom', 'diff']) {
        const e = el(k);
        e.style.setProperty('--pos', ((e.value - e.min) / (e.max - e.min)) * 100 + '%');
      }
      for (const k of ['square', 'portrait'])
        el(k).setAttribute('aria-pressed', String((ratio === 1) === (k === 'square')));
      const showingOriginal = !big.hidden;
      big.width = 0;
      save.disabled = true;
      after.width = 1200;
      after.height = 1200 * ratio;
      text('dims', after.width + ' × ' + after.height + ' px');
      text('pct', el('zoom').value + '%');
      text('val', el('diff').value);
      if (!img) return;
      before.width = 780;
      before.height = Math.round((780 * img.height) / img.width);
      const b = before.getContext('2d');
      b.drawImage(img, 0, 0, before.width, before.height);
      try {
        const [x, y, w, h] = bounds(img, +el('diff').value),
          q = before.width / img.width;
        b.strokeStyle = '#4750e7';
        b.lineWidth = 4;
        b.setLineDash([14, 9]);
        b.strokeRect(x * q, y * q, w * q, h * q);
        const s = (Math.min(after.width / w, after.height / h) * el('zoom').value) / 100;
        const c = after.getContext('2d');
        c.fillStyle = 'white';
        c.fillRect(0, 0, after.width, after.height);
        c.imageSmoothingQuality = 'high';
        const dx = (after.width - w * s) / 2,
          dy = (after.height - h * s) / 2;
        // Extend the edges of the light background without stretching the product.
        const ox = dx - x * s,
          oy = dy - y * s,
          iw = img.width * s,
          ih = img.height * s;
        c.drawImage(img, ox, oy, iw, ih);
        const ax = Math.max(0, Math.ceil(ox)),
          ay = Math.max(0, Math.ceil(oy)),
          bx = Math.min(after.width, Math.floor(ox + iw)),
          by = Math.min(after.height, Math.floor(oy + ih));
        if (ax > 0) c.drawImage(after, ax, ay, 1, by - ay, 0, ay, ax + 1, by - ay);
        if (bx < after.width)
          c.drawImage(after, bx - 1, ay, 1, by - ay, bx - 1, ay, after.width - bx + 1, by - ay);
        if (ay > 0) c.drawImage(after, 0, ay, after.width, 1, 0, 0, after.width, ay + 1);
        if (by < after.height)
          c.drawImage(after, 0, by - 1, after.width, 1, 0, by - 1, after.width, after.height - by + 1);
        text(
          'status',
          '原寸 ' +
            img.width +
            ' × ' +
            img.height +
            ' px。' +
            (s > 1.01 ? '拡大で画質が低下する場合があります。' : '') +
            '背景の境界や見切れを確認してから保存してください。',
        );
        save.disabled = false;
        focusMode(showingOriginal);
      } catch (e) {
        text(
          'status',
          e.name === 'SecurityError'
            ? 'ローカル表示では「写真を選ぶ」から photo.webp を開いてください。'
            : e.message,
        );
      }
    }
    async function use(file) {
      const run = ++serial;
      save.disabled = true;
      img = null;
      before.width = after.width = 0;
      big.width = 0;
      focusMode(false);
      text('dims', '');
      text('status', '画像を確認中…');
      if (
        file &&
        (file.size > 12000000 || !['image/jpeg', 'image/webp', 'image/png'].includes(file.type))
      )
        return text('status', '12MB以内のJPEG・PNG・WebPを選んでください。');
      const src = file ? URL.createObjectURL(file) : 'photo.webp';
      try {
        const image = new Image();
        image.src = src;
        await image.decode();
        if (run !== serial || !before.isConnected) return;
        if (
          image.width * image.height > 32000000 ||
          Math.max(image.width / image.height, image.height / image.width) > 4
        )
          throw Error();
        img = image;
        render();
      } catch {
        if (run === serial && before.isConnected)
          text('status', '読み込めません。3,200万画素以内、縦横比4倍以内の写真でお試しください。');
      } finally {
        if (file) URL.revokeObjectURL(src);
      }
    }
    el('pick').onclick = () => el('file').click();
    el('file').onchange = (e) => {
      if (e.target.files.length) use(e.target.files[0]);
      e.target.value = '';
    };
    el('sample').onclick = () => use();
    el('zoom').oninput = () => {
      focusMode(false);
      render();
    };
    el('diff').oninput = render;
    for (const id of ['square', 'portrait'])
      el(id).onclick = () => {
        focusMode(false);
        ratio = id === 'square' ? 1 : 1.25;
        for (const k of ['square', 'portrait']) el(k).classList.toggle('selected', id === k);
        render();
      };
    save.onclick = () =>
      after.toBlob(
        (blob) => {
          if (blob) download('shitate-1200x' + after.height + '.jpg', blob);
        },
        'image/jpeg',
        0.94,
      );
    use();
  }
  views.photo = {
    tag: 'ネットショップの写真仕上げ',
    title: '余白をそろえて、棚に並べる。',
    desc: '白背景の写真から商品を探し、中心に配置。正方形と縦長の2サイズに仕上げます。',
    detail:
      '<p>四隅の明るさから背景色を推定し、色の違う画素がまとまった範囲を検出します。長辺や短辺の比率を変えず、指定した枠に収まるよう拡大縮小します。</p><p>切り抜きや背景除去は行いません。強い影や複数の物が写ると結果がずれる場合があります。写真はブラウザ内だけで扱い、サーバーに送信しません。画面を切り替えると写真はリセットされます。</p>',
    init,
  };
})();
