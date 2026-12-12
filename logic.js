'use strict';
// Lightweight supervised classifier. N-grams keep the demonstration browser-only.
const Engine = (() => {
  const training = {
    新規注文: [
      '注文します',
      '以下を発注します',
      '注文をお願いします',
      '発注をお願いします',
      'ください',
      '納品希望です',
      'こちらの内容で発注',
      '珈琲豆を注文します',
      '下記の注文です',
      '新規発注です',
    ],
    '変更・取消': [
      '数量を変更します',
      '注文を取り消したい',
      '追加ではなく訂正です',
      'キャンセルお願いします',
      '前の発注を変更',
      '取り消し',
      '数量を減らしてください',
      '注文をやめます',
    ],
    問い合わせ: [
      '見積もりをお願いします',
      '在庫はありますか',
      '送料の確認です',
      '値段を教えて',
      '納期はいつですか',
      '注文できますか',
      '何日かかりますか',
      '価格を知りたい',
    ],
  };
  const grams = (s) => {
    const str = s.normalize('NFKC').replace(/[\s。、！!]/g, '');
    return new Set(
      Array.from(str)
        .slice(1)
        .map((_, i) => str.slice(i, i + 2)),
    );
  };
  const examples = Object.entries(training).flatMap(([k, arr]) => arr.map((x) => [k, grams(x)]));
  function classify(s) {
    const g = grams(s);
    const [name, score] = examples
      .map(([cls, set]) => [
        cls,
        [...set].filter((x) => g.has(x)).length / Math.sqrt(set.size * Math.max(1, g.size)),
      ])
      .sort((a, b) => b[1] - a[1])[0];
    return score > 0.19 ? name : '判別保留';
  }
  const products = [
    { id: 'B01', name: '朝霧ブレンド', alias: ['朝霧ブレンド', '朝霧', 'B01'], price: 680, stock: 32 },
    {
      id: 'E02',
      name: 'エチオピア',
      alias: ['エチオピア', 'イルガチェフェ', 'E02'],
      price: 920,
      stock: 8,
    },
    { id: 'G03', name: 'グアテマラ', alias: ['グアテマラ', 'グァテマラ', 'G03'], price: 800, stock: 18 },
    { id: 'D04', name: 'デカフェ', alias: ['デカフェ', 'カフェインレス', 'D04'], price: 890, stock: 6 },
  ];
  function check(raw, stock) {
    const normal = raw.normalize('NFKC').trim();
    const blocks = normal
      .split(/[\n、,。]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    const intent = classify(normal),
      reasons = [],
      items = new Map(),
      trace = ['文面分類　' + intent];
    let command = false;
    if (intent !== '新規注文') reasons.push('新規の発注か担当者が確認してください。');
    for (const line of blocks) {
      if (/^(?:新規)?(?:発注|注文)(?:します|です|をお願いします|お願いします)?$/.test(line)) {
        command = true;
        continue;
      }
      const m = line.match(/^([^:：]+?)\s*(?:を|:)?\s*(\d{1,3})\s*袋(?:お願いします|ください)?$/);
      const product = m && products.find((p) => p.alias.includes(m[1].trim().toUpperCase()));
      if (!product || !Number(m[2])) {
        reasons.push('要確認「' + line.slice(0, 42) + '」');
        continue;
      }
      items.set(product.id, { ...product, qty: (items.get(product.id)?.qty || 0) + Number(m[2]) });
    }
    if (!command) reasons.push('独立した行に「発注します」と明記してください。');
    const rows = [...items.values()].map((p) => ({ ...p, stock: stock[p.id], amount: p.qty * p.price }));
    if (!rows.length) reasons.push('商品名と袋数を確認できません。');
    trace.push('商品台帳　' + rows.map((p) => p.id).join(' / '));
    for (const p of rows) {
      trace.push(
        '在庫照合　' + p.name + '　' + p.stock + ' − ' + p.qty + ' = ' + (p.stock - p.qty) + '袋',
      );
      if (p.qty > p.stock) reasons.push(p.name + 'が' + (p.qty - p.stock) + '袋不足しています。');
    }
    return { intent, rows, reasons, total: rows.reduce((sum, p) => sum + p.amount, 0), trace };
  }
  function commit(id, raw, stock, ledger) {
    if (ledger.some((x) => x.id === id)) throw Error('承認済みです。');
    const r = check(raw, stock);
    if (r.reasons.length) throw Error('要確認のため処理できません。');
    const updated = { ...stock };
    for (const p of r.rows) updated[p.id] -= p.qty;
    return { stock: updated, ledger: [...ledger, { id, ...r }] };
  }
  // Each validation point uses only data preceding that day.
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const models = [
    ['直近7日平均', (a) => mean(a.slice(-7))],
    ['同じ曜日の平均', (a) => mean(a.filter((_, i) => (a.length - i) % 7 === 0))],
    ['曜日＋直近の増減', (a) => a.at(-7) + mean(a.slice(-7)) - mean(a.slice(-14, -7))],
  ];
  function forecast(data, reserve, buffer, lot, cap) {
    if (
      data.length < 21 ||
      data.length > 84 ||
      data.some((n) => !Number.isInteger(n) || n < 0 || n > 9999) ||
      ![reserve, buffer, lot, cap].every(Number.isInteger) ||
      lot < 1 ||
      cap < 1 ||
      reserve < 0 ||
      buffer < 0
    )
      throw Error('販売履歴と条件を確認してください。');
    const candidates = models
      .map(([name, fn]) => {
        const predict = (a) => Math.max(0, Math.round(fn(a)));
        const errors = Array.from({ length: 7 }, (_, i) => {
          const n = data.length - 7 + i;
          return Math.abs(predict(data.slice(0, n)) - data[n]);
        });
        return { name, mae: mean(errors), errors, pred: predict(data) };
      })
      .sort((a, b) => a.mae - b.mae);
    const best = candidates[0],
      need = Math.ceil((best.pred * (100 + buffer)) / 100) + reserve,
      plan = Math.min(Math.floor(cap / lot), Math.ceil(need / lot)) * lot;
    return { candidates, best, need, plan, short: Math.max(0, need - plan) };
  }
  // Reserve virtually in arrival order. No mutation until a human applies the whole plan.
  function plan(orders, stock, ledger) {
    let state = { stock: { ...stock }, ledger: [...ledger] };
    const steps = [];
    for (const o of orders) {
      if (state.ledger.some((r) => r.id === o.id)) continue;
      const r = check(o.raw, state.stock);
      const blocked = r.reasons.length > 0;
      if (!blocked) state = commit(o.id, o.raw, state.stock, state.ledger);
      const note = blocked
        ? r.intent === '変更・取消'
          ? '変更元の注文番号と数量を確認'
          : r.reasons[0]
        : r.rows.map((p) => p.name + ' ' + p.qty + '袋').join('・');
      steps.push({ id: o.id, name: o.name, blocked, note, amount: blocked ? 0 : r.total });
    }
    return { ...state, steps };
  }
  return { check, commit, products, forecast, classify, plan };
})();
if (typeof module !== 'undefined') module.exports = Engine;
