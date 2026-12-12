'use strict';
(() => {
  const samples = [
    [
      'クロワッサン',
      [
        28, 32, 30, 37, 43, 58, 48, 30, 29, 34, 33, 41, 62, 52, 34, 30, 38, 37, 48, 65, 55, 33, 36, 39,
        42, 50, 69, 58,
      ],
      6,
      12,
      84,
    ],
    [
      '塩パン',
      [
        45, 43, 44, 48, 52, 75, 70, 50, 42, 46, 50, 54, 77, 72, 44, 48, 47, 52, 57, 73, 72, 48, 47, 48,
        53, 60, 78, 70,
      ],
      8,
      10,
      90,
    ],
    [
      '山食パン',
      [
        9, 12, 10, 13, 12, 19, 14, 8, 9, 10, 12, 13, 21, 16, 8, 10, 10, 13, 15, 19, 17, 9, 12, 13, 13,
        16, 18, 16,
      ],
      3,
      4,
      20,
    ],
  ];
  let current = 0;
  const state = samples.map(([name, a, res, lot, cap]) => ({
    data: a.join(', '),
    res,
    lot,
    cap,
    buf: 5,
  }));
  function init() {
    const s = state[current],
      name = samples[current][0];
    el('work').innerHTML = `
    <div class="pagetitle bread-title"><div><h1>明日の仕込み</h1></div>
    <div class="tabs" aria-label="パンの種類">${samples.map(([n], i) => '<button data-n="' + i + '" aria-pressed="' + (i === current) + '" class="' + (i === current ? 'selected' : '') + '">' + n + '</button>').join('')}</div></div>
    <div class="grid bakery">
    <section class="mix">
    <img class="pastry" src="bread.webp" width="800" height="440" alt="天板に並んだクロワッサン">
    <h2>仕込み条件</h2><div class="pairs">
    ${[
      ['res', '明日の予約数', '個'],
      ['buf', '予備の割合', '%'],
      ['lot', '天板1枚あたり', '個'],
      ['cap', '製造上限', '個'],
    ]
      .map(
        ([k, t, unit]) =>
          '<label for="' +
          k +
          '">' +
          t +
          '<span><input type="number" id="' +
          k +
          '" max="' +
          (k === 'buf' ? 100 : 9999) +
          '" min="' +
          (['res', 'buf'].includes(k) ? 0 : 1) +
          '" value="' +
          s[k] +
          '"><i>' +
          unit +
          '</i></span></label>',
      )
      .join('')}
    </div><details><summary>店頭販売の履歴を編集</summary><label class="sub">古い日から連続21〜84日分。予約を除き、休業日は0。<textarea class="gap" rows="5" id="series"></textarea></label><button id="example" class="link">見本の履歴に戻す</button></details>
    <p class="muted">初期値は架空の28日分です。最後の販売日の翌日を予測します。</p>
    </section><section id="forecast"></section></div>`;
    el('series').value = s.data;
    document.querySelectorAll('[data-n]').forEach(
      (b) =>
        (b.onclick = () => {
          current = +b.dataset.n;
          init();
        }),
    );
    el('example').onclick = () => {
      s.data = samples[current][1].join(', ');
      init();
    };
    const render = () => {
      const area = el('forecast');
      s.data = el('series').value;
      const a = s.data
        .normalize('NFKC')
        .trim()
        .split(/,\s*|\s+/);
      const data = a.map(Number);
      const valid = ['res', 'buf', 'lot', 'cap']
        .map((k) => {
          let e = el(k);
          s[k] = e.value;
          return e.value !== '' && e.validity.valid;
        })
        .every(Boolean);
      if (!valid || data.length < 21 || data.length > 84 || a.some((x) => !/^\d{1,4}$/.test(x))) {
        area.innerHTML =
          '<h2>仕込み数は未確定です</h2><p class="gap">販売数は21〜84個の整数をカンマか空白で区切ってください。上乗せは0〜100%、天板と製造上限は1以上です。</p>';
        return;
      }
      const { best, candidates, need, plan, short } = Engine.forecast(
        data,
        +s.res,
        +s.buf,
        +s.lot,
        +s.cap,
      );
      const bars = data.slice(-14).concat(best.pred),
        max = Math.max(1, ...bars);
      const trays = plan / +s.lot;
      const breakdown = [
        ['店頭予測', best.pred],
        ['予備', need - best.pred - s.res],
        ['予約', Number(s.res)],
        ['必要数', need],
      ];
      area.innerHTML =
        `
      <div class="production">
        <div class="amount"><h2>${name}</h2><div><b>${num(plan)}</b><small>個</small></div></div>
        <div class="trays"><h3>天板</h3><div><b>${num(trays)}</b><small>枚</small></div></div>
        <div class="trayprint" aria-hidden="true">${Array.from({ length: Math.min(trays, 4) }, (_, n) => '<span style="--i:' + n + '"></span>').join('')}</div>
      </div>
      <div class="equation">${breakdown.map(([label, v], i) => '<div><span>' + label + '</span><b>' + num(v) + '</b></div>' + (i < 3 ? '<i>' + (i === 2 ? '=' : '+') + '</i>' : '')).join('')}</div>
      ${short ? '<div class="notice">天板単位では' + num(short) + '個足りません。' + (plan < s.res ? '予約数も満たせません。' : '') + '製造上限を確認してください。</div>' : '<p class="rounding">天板に合わせて切り上げると、必要数より <b>' + num(plan - need) + ' 個</b>多く焼けます。</p>'}
      <div class="chartTitle row"><h3>店頭の販売数</h3><small>直近14日間の実績と翌日予測</small></div>
      <div class="chart" aria-label="過去14日と翌日予測">${bars.map((v, i) => '<div title="' + (i === 14 ? '予測' : 14 - i + '日前') + ' ' + v + '個"><small>' + v + '</small><div style="height:' + Math.round((v / max) * 111) + 'px"></div></div>').join('')}</div>
      <div class="axis"><small>14日前</small><small>7日前</small><small>明日</small></div>
      <div class="forecastFoot"><details><summary>予測方法の比較　平均誤差 ${best.mae.toFixed(1)} 個</summary>` +
        ' 個</summary><table><tr><th>予測法</th><th>平均絶対誤差</th><th>明日</th></tr>' +
        candidates
          .map(
            (x) =>
              '<tr><td>' +
              x.name +
              '</td><td>' +
              x.mae.toFixed(1) +
              '個</td><td>' +
              x.pred +
              '個</td></tr>',
          )
          .join('') +
        '</table><p class="muted">直近7日を1日ずつ、当日より前の販売数だけで予測。実績との差の絶対値が平均で最小の方法を選びました。同じ7日間で選んだ参考値で、将来の精度を保証しません。</p></details><div class="actions"><button id="plan" class="primary" ' +
        (short ? 'disabled' : '') +
        '>' +
        icon('down') +
        '仕込み表を保存</button></div></div>';
      area
        .querySelectorAll('.production b,.chart small,.equation b')
        .forEach((el) => el.classList.toggle('long', el.textContent.length > 3));
      el('plan').onclick = () =>
        csv('翌日仕込み表_' + name, [
          [
            '商品名',
            '予測法',
            '店頭予測',
            '予約',
            '上乗せ率%',
            '必要数',
            '製造上限',
            '天板数',
            '仕込み数',
          ],
          [name, best.name, best.pred, s.res, s.buf, need, s.cap, plan / s.lot, plan],
        ]);
    };
    document.querySelectorAll('.bakery input,.bakery textarea').forEach((e) => (e.oninput = render));
    render();
  }
  views.bread = {
    tag: 'パン屋の仕込み表',
    title: '明日は、何枚焼こう。',
    desc: '店頭で売れた数に、予約と予備を加えて。明日の仕込みを天板単位で決めます。',
    detail:
      '<p>販売履歴を編集すると、直近7日間での予測の外れ方を3つの手法で比較します。曜日の影響を織り込む方法と、直近の増減も加える方法、移動平均のうち、誤差の小さい方法を選びます。</p><p>予約を含まない店頭販売実績を入力してください。天候や欠品による販売機会の損失は推定しません。上限は商品別です。複数商品のオーブン共用は計算しません。</p>',
    init,
  };
})();
