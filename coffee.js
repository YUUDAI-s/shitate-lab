'use strict';
(() => {
  const seed = [
    ['喫茶こずえ', '発注します\n朝霧ブレンド 12袋\nエチオピア 6袋'],
    ['湖畔の宿', '発注します\nデカフェ 8袋\n朝霧 6袋'],
    ['青葉書店', '注文します\nグァテマラ 8袋\nカフェインレス 3袋'],
    ['菓子店こまち', '前の発注を変更します\nエチオピア 5袋'],
    ['カフェ灯台', '発注します\nイルガチェフェ 4袋'],
  ];
  let stock, orders, index, ledger;
  function reset() {
    stock = Object.fromEntries(Engine.products.map((p) => [p.id, p.stock]));
    orders = seed.map(([name, raw], i) => ({ id: 'PO-' + (421 + i), name, raw }));
    index = 0;
    ledger = [];
  }
  reset();
  const record = (o) => ledger.find((r) => r.id === o.id);
  function list() {
    const offset = el('tickets').scrollLeft;
    el('tickets').innerHTML = orders
      .map((o, i) => {
        const done = record(o),
          r = done || Engine.check(o.raw, stock);
        return (
          '<button class="ticket ' +
          (i === index ? 'picked' : '') +
          '" data-i="' +
          i +
          '" aria-pressed="' +
          (index === i) +
          '"><span><small>' +
          o.id +
          '</small><b>' +
          o.name +
          '</b></span><span class="pill ' +
          (done ? 'gray' : r.reasons.length ? 'warn' : '') +
          '">' +
          (done ? '確保済み' : r.reasons.length ? '要確認' : '承認待ち') +
          '</span></button>'
        );
      })
      .join('');
    el('tickets').scrollLeft = offset;
    el('tickets')
      .querySelectorAll('button')
      .forEach(
        (b) =>
          (b.onclick = () => {
            const left = el('tickets').scrollLeft;
            index = +b.dataset.i;
            init();
            el('tickets').scrollLeft = left;
          }),
      );
  }
  function pack(id) {
    const color = { B01: '#ae4f2d', E02: '#375952', G03: '#876e48', D04: '#4b5577' }[id];
    return `<svg class="pack" viewBox="0 0 40 52" width="39" height="50" aria-hidden="true"><path fill="#ceb793" d="M7 3h26v6l3 38-5 3H8l-4-3L7 9z"/><path fill="#e8d6b8" d="M7 3h25l-1 8 2 36H5L8 10z"/><path stroke="#aa9576" fill="none" d="M7 5h25M8 10h23M6 45h26"/><path fill="${color}" d="M9 17h20v21H9z"/><path stroke="#fff" stroke-width="1" fill="none" d="m12 30 5-8 4 6 3-4 3 6M14 33h11"/></svg>`;
  }
  function detail() {
    const o = orders[index],
      done = record(o),
      r = done || Engine.check(o.raw, stock),
      ok = !r.reasons.length;
    el('order-status').innerHTML =
      '<span class="pill ' +
      (done ? 'gray' : ok ? '' : 'warn') +
      '">' +
      (done ? '在庫を確保済み' : ok ? '承認待ち' : '要確認') +
      '</span>';
    const markup =
      '<h3>在庫照合</h3>' +
      (r.rows.length
        ? '<table class="gap"><thead><tr><th>商品（200g）</th><th>注文</th><th>引当前</th><th>残数</th><th>小計</th></tr></thead><tbody>' +
          r.rows
            .map(
              (p) =>
                '<tr><td>' +
                pack(p.id) +
                '<b>' +
                p.name +
                '</b><small class="sub">' +
                p.id +
                '　¥' +
                num(p.price) +
                ' / 袋</small></td><td>' +
                p.qty +
                '</td><td>' +
                p.stock +
                '</td><td><b class="' +
                (p.stock < p.qty ? 'short' : '') +
                '">' +
                (p.stock - p.qty) +
                '</b></td><td>¥' +
                num(p.amount) +
                '</td></tr>',
            )
            .join('') +
          '</tbody></table><div class="sum"><span>' +
          (ok ? '商品計' : '照合分') +
          '（税別）</span><b>¥' +
          num(r.total) +
          '</b></div>'
        : '') +
      (!ok ? '<div class="notice warn">' + r.reasons.map(esc).join('<br>') + '</div>' : '') +
      '<details><summary>判定の根拠と商品台帳</summary><div class="muted">' +
      r.trace.map(esc).join('<br>') +
      '<hr>' +
      Engine.products.map((p) => p.id + '　' + p.name + '　現在 ' + stock[p.id] + '袋').join('<br>') +
      '</div></details>' +
      '<div class="actions"><button id="draft">' +
      icon('mail') +
      '返信案を見る</button><button class="primary" id="approve" ' +
      (ok && !done ? '' : 'disabled') +
      '>' +
      icon('check') +
      (done ? '承認済み' : '承認して在庫を確保') +
      '</button></div><div id="reply"></div>';
    el('review').innerHTML = markup;
    el('draft').onclick = () => {
      const summary = r.rows.map((p) => p.name + ' ' + p.qty + '袋').join('、');
      const shortage = r.rows.filter((p) => p.stock < p.qty);
      const answer = done
        ? summary + 'の在庫を確保しました。発送日については別途ご案内します。'
        : r.intent === '変更・取消'
          ? '変更内容を確認いたします。元の注文番号と変更後の数量をお知らせいただけますか。'
          : shortage.length
            ? shortage.map((p) => p.name + 'は現在' + p.stock + '袋ご用意できます。').join('') +
              '数量の変更をご希望か、お知らせいただけますか。'
            : ok
              ? summary +
                'で承りました。商品計は税別' +
                num(r.total) +
                '円です。確保後に改めてご連絡いたします。'
              : 'お手数ですが、ご希望の商品名と袋数を一品ずつお知らせいただけますか。';
      el('reply').innerHTML =
        '<hr><h3>返信案　<small>送信されません</small></h3><textarea class="gap" aria-label="返信案" rows="4"></textarea>';
      el('reply').querySelector('textarea').value =
        o.name + ' 様\nご連絡ありがとうございます。' + answer;
    };
    el('approve').onclick = () => {
      const result = Engine.commit(o.id, o.raw, stock, ledger);
      stock = result.stock;
      ledger = result.ledger;
      init();
      notify(o.id + ' を確保。他の注文も再照合しました。');
    };
    el('export').disabled = !ledger.length;
    text('count', '確保済み　' + ledger.length + ' / ' + orders.length + ' 件');
  }
  function init() {
    const o = orders[index];
    el('work').innerHTML = `
<div class="pagetitle coffee-title"><div><h1>珈琲豆の受注台帳</h1><p>注文と在庫をまとめて照合し、<wbr>受付順に豆を確保します。</p></div>
<div class="actions"><button id="reset" class="link">${icon('back')}初期化</button><button id="export" class="outline">${icon('down')}確保分のCSV</button><button class="primary" id="auto">${icon('layers')}注文をまとめて仮引当</button></div></div>
<div class="grid orders">
<section class="queue"><img class="scoop" src="order.webp" width="700" height="300" alt="焙煎した豆と真鍮のスコップ">
<div class="queueHead row"><h2>注文一覧</h2><span class="swipe" aria-hidden="true">左右に移動 ↔</span><small id="count"></small></div>
<div id="tickets" aria-label="注文一覧"></div></section>
<section class="invoice">
<div class="row recipient"><div><small>注文番号　${o.id}</small><h2>${o.name}<span>様</span></h2></div><div id="order-status"></div></div>
<div class="memo"><label for="mail"><b>注文メモ</b><small>${record(o) ? '確保済み・編集不可' : '編集すると再照合します'}</small></label><textarea id="mail" rows="3" maxlength="420"></textarea></div>
<div id="review"></div></section></div>`;
    el('auto').onclick = preview;
    list();
    el('mail').value = o.raw;
    el('mail').disabled = !!record(o);
    el('mail').oninput = (e) => {
      o.raw = e.target.value;
      list();
      detail();
    };
    el('reset').onclick = () => {
      if (confirm('編集と在庫確保をリセットして、架空の5件に戻しますか？')) {
        reset();
        init();
      }
    };
    el('export').onclick = () =>
      csv('引当明細', [
        [
          '注文番号',
          '取引先（架空）',
          '商品番号',
          '商品名',
          '数量（袋）',
          '単価（税別）',
          '金額（税別）',
          '確保後在庫（袋）',
        ],
        ...ledger.flatMap((r) =>
          r.rows.map((p) => [
            r.id,
            orders.find((o) => o.id === r.id).name,
            p.id,
            p.name,
            p.qty,
            p.price,
            p.amount,
            p.stock - p.qty,
          ]),
        ),
      ]);
    detail();
  }
  function preview() {
    const result = Engine.plan(orders, stock, ledger);
    const pass = result.steps.filter((r) => !r.blocked);
    const d = document.createElement('dialog');
    d.className = 'plan';
    d.innerHTML =
      '<div class="row"><h2>仮引当の結果</h2><button id="cancel">閉じる ×</button></div><p class="muted">未確保分を受付順に照合。1品でも不足した注文は丸ごと保留します。</p><div class="totals"><b>確保候補 ' +
      pass.length +
      '件</b><b>保留 ' +
      (result.steps.length - pass.length) +
      '件</b><b>税別 ¥' +
      num(pass.reduce((s, p) => s + p.amount, 0)) +
      '</b></div>' +
      result.steps
        .map(
          (r) =>
            '<div class="step"><span class="pill ' +
            (r.blocked ? 'warn' : '') +
            '">' +
            (r.blocked ? '保留' : '候補') +
            '</span><div><b>' +
            r.name +
            '</b><small class="sub">' +
            esc(r.note) +
            '</small></div></div>',
        )
        .join('') +
      '<div class="actions"><button class="primary" id="accept" ' +
      (!pass.length ? 'disabled' : '') +
      '>候補' +
      pass.length +
      '件を承認して確保</button></div>';
    document.body.append(d);
    d.onclose = () => d.remove();
    d.showModal();
    el('cancel').onclick = () => d.close();
    el('accept').onclick = () => {
      const latest = Engine.plan(orders, stock, ledger);
      d.close();
      if (JSON.stringify(result) !== JSON.stringify(latest))
        return notify('注文が変わりました。再照合してください。');
      stock = latest.stock;
      ledger = latest.ledger;
      index = Math.max(
        0,
        orders.findIndex((o) => !record(o)),
      );
      init();
      notify(pass.length + '件を確保しました。残りの注文を確認してください。');
    };
  }
  views.order = {
    tag: '自家焙煎店の受注デスク',
    title: '届いた注文、在庫は足りる？',
    desc: '重なる注文を受付順に照合。足りない豆と袋数を、出荷前に確認できます。',
    detail:
      '<p>「注文をまとめて仮引当」で、在庫を確保できる注文と保留理由を確認できます。喫茶こずえを優先すると、エチオピアは8袋から2袋に減り、4袋を希望するカフェ灯台の注文が要確認に変わります。</p><p>短い例文を使った文字2-gramの最近傍分類器で、注文、変更、問い合わせを仕分けます。商品別名、袋数、在庫は別の規則で検証します。表記や挨拶の違いでも保留になる限定的な仕組みです。</p><p>「発注します」の次の行から、朝霧、エチオピア、グアテマラ、デカフェを各行「商品名 3袋」の形で入力してください。返信は定型文です。実際の倉庫には接続しません。</p>',
    init,
  };
})();
