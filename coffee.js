'use strict';
(() => {
  const seed = [
    ['喫茶こずえ', '発注します\n朝霧ブレンド 12袋\nエチオピア 6袋'],
    ['湖畔の宿', '発注します\nデカフェ 8袋\n朝霧 6袋'],
    ['青葉書店', '注文します\nグァテマラ 8袋\nカフェインレス 3袋'],
    ['菓子店こまち', '前の発注を変更します\nエチオピア 5袋'],
    ['試作用の注文', '発注します\nイルガチェフェ 4袋'],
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
  function detail() {
    const o = orders[index],
      done = record(o),
      r = done || Engine.check(o.raw, stock),
      ok = !r.reasons.length;
    const markup =
      '<div class="row"><h2>照合結果</h2><span class="pill ' +
      (done ? 'gray' : ok ? '' : 'warn') +
      '">' +
      (done ? '在庫を確保済み' : ok ? '在庫あり ・ 承認待ち' : '保留 ・ 確認が必要') +
      '</span></div>' +
      (r.rows.length
        ? '<table class="gap"><thead><tr><th>商品名／200g袋</th><th>注文</th><th>引当前</th><th>差引残</th><th>小計</th></tr></thead><tbody>' +
          r.rows
            .map(
              (p) =>
                '<tr><td><b>' +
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
          (ok ? '商品計' : '照合分のみ') +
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
    text('count', ledger.length + ' / ' + orders.length + '件 確保済み');
  }
  function init() {
    const o = orders[index];
    el('work').innerHTML =
      '<div class="grid orders"><section class="panel"><div class="hd row"><h2>注文箱</h2><small id="count"></small></div><div id="tickets"></div><div class="hd row"><button id="reset" class="link">' +
      icon('back') +
      '最初に戻す</button><button id="export">' +
      icon('down') +
      '確保分のCSV</button></div></section><section class="panel"><div class="pad"><div class="row"><h2>' +
      o.name +
      '</h2><small>' +
      o.id +
      ' ・ 架空の注文</small></div><label class="sub gap" for="mail">注文メモ　' +
      (record(o) ? '確保済みのため編集できません' : '書き換えると再照合します') +
      '</label><textarea id="mail" rows="3" maxlength="420"></textarea></div><div id="review" class="pad"></div></section></div>';
    el('tickets').insertAdjacentHTML(
      'beforebegin',
      '<div class="batch"><button class="primary" id="auto">' +
        icon('layers') +
        '注文をまとめて仮引当</button></div>',
    );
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
      '<p>「注文をまとめて仮引当」で、在庫を確保できる注文と保留理由を確認できます。喫茶こずえを優先すると、エチオピアは8袋から2袋に減り、4袋を希望する試作用の注文が要確認に変わります。</p><p>短い例文を使った文字2-gramの最近傍分類器で、注文、変更、問い合わせを仕分けます。商品別名、袋数、在庫は別の規則で検証します。表記や挨拶の違いでも保留になる限定的な仕組みです。</p><p>「発注します」の次の行から、朝霧、エチオピア、グアテマラ、デカフェを各行「商品名 3袋」の形で入力してください。返信は定型文です。実際の倉庫には接続しません。</p>',
    init,
  };
})();
