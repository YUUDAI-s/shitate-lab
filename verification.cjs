const { test } = require('node:test');
const assert = require('node:assert/strict');
const engine = require('./logic.js');
const stock = Object.fromEntries(engine.products.map((p) => [p.id, p.stock]));
const order = '発注します\n朝霧ブレンド 12袋\nエチオピア 6袋';
test('明細を税別で合算', () => assert.equal(engine.check(order, stock).total, 13680));
test('別名と全角数字を合算してから不足判定', () => {
  const r = engine.check('注文します\nイルガチェフェ ６袋\nE02 3袋', stock);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].qty, 9);
  assert.ok(r.reasons.length);
});
for (const [label, input] of [
  ['取消', 'キャンセルお願いします\n朝霧 3袋'],
  ['数量がゼロ', '発注します\n朝霧 0袋'],
  ['未登録品', '発注します\n未知の豆 2袋'],
  ['単位の違い', '注文します\nデカフェ 3kg'],
  ['メモ付き', '発注します\nデカフェ 1袋\n特別価格でお願いします'],
  ['混在注文', '発注します\nデカフェ 8袋\n朝霧 2袋'],
])
  test(label + 'を保留', () => assert.throws(() => engine.commit(1, input, stock, [])));
test('重複承認を拒否', () => {
  const a = engine.commit(1, order, stock, []);
  assert.throws(() => engine.commit(1, order, a.stock, a.ledger));
});
test('仮引当は受付順で、保留した注文は他の在庫を消費しない', () => {
  const r = engine.plan(
    [
      order,
      '発注します\nデカフェ 8袋\n朝霧 6袋',
      '注文します\nグァテマラ 8袋\nカフェインレス 3袋',
      '前の発注を変更します\nエチオピア 5袋',
      '発注します\nイルガチェフェ 4袋',
    ].map((raw, id) => ({ raw, id })),
    stock,
    [],
  );
  assert.deepEqual(
    r.ledger.map((x) => x.id),
    [0, 2],
  );
  assert.deepEqual(r.stock, { B01: 20, E02: 2, G03: 10, D04: 3 });
  assert.equal(stock.E02, 8);
  assert.equal(
    r.ledger.reduce((sum, x) => sum + x.total, 0),
    22750,
  );
});
test('曜日の繰り返しから予測し予約を加算', () => {
  const f = engine.forecast(
    Array.from({ length: 28 }, (_, i) => (i % 7) + 20),
    3,
    10,
    6,
    40,
  );
  assert.equal(f.best.mae, 0);
  assert.equal(f.need, 25);
  assert.equal(f.plan, 30);
});
test('製造上限で足りない個数を返す', () =>
  assert.equal(engine.forecast(Array(28).fill(20), 4, 0, 6, 19).short, 6));
test('不完全な履歴を拒否', () => assert.throws(() => engine.forecast([12, 6], 0, 0, 5, 40)));
