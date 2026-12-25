import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Engine = require('../js/engine.js');

const egyptBase = {
  monthlyOrders: 1000,
  aov: 1000,
  vatPct: 14,
  vatInclusive: true,
  cogs: 360,
  packaging: 20,
  shipOutbound: 60,
  shipReturn: 60,
  restockLoss: 15,
  codSharePct: 80,
  cardSharePct: 15,
  bnplSharePct: 5,
  codFeeFixed: 10,
  codFeePct: 0,
  cardFeePct: 2.75,
  cardFeeFixed: 3,
  bnplFeePct: 1.5,
  bnplFeeFixed: 0,
  codRtoPct: 28,
  prepaidReturnPct: 4,
  adSpendPerOrder: 140,
  monthlyOverhead: 20000,
};

test('break-even CPA identity: setting adSpendPerOrder to breakEvenCpaPerPlaced yields zero profit', () => {
  const base = Engine.calculateUnitEconomics(egyptBase);
  assert.ok(Number.isFinite(base.breakEvenCpaPerPlaced));
  const atBreakEven = Engine.calculateUnitEconomics({
    ...egyptBase,
    adSpendPerOrder: base.breakEvenCpaPerPlaced,
  });
  assert.ok(
    Math.abs(atBreakEven.monthlyNetProfit) < 0.01,
    `Expected ~0 profit at break-even CPA, got ${atBreakEven.monthlyNetProfit}`
  );
  // Check break-even ROAS matches gross placed / total ad spend at break-even
  const roasCheck = atBreakEven.monthlyGrossPlaced / atBreakEven.monthlyAdSpend;
  assert.ok(Math.abs(roasCheck - base.breakEvenRoasPlaced) < 0.001);
});

test('VAT inclusive vs exclusive calculation matches exact tax formula', () => {
  const inc = Engine.calculateUnitEconomics({ ...egyptBase, vatPct: 15, vatInclusive: true });
  assert.ok(Math.abs(inc.exVatAov - 1000 / 1.15) < 0.001);
  assert.ok(Math.abs(inc.vatPerOrder - (1000 - 1000 / 1.15)) < 0.001);

  const exc = Engine.calculateUnitEconomics({ ...egyptBase, vatPct: 15, vatInclusive: false });
  assert.ok(Math.abs(exc.exVatAov - 1000) < 0.001);
  assert.ok(Math.abs(exc.grossCheckoutPerOrder - 1150) < 0.001);
});

test('true break-even ROAS is strictly higher than naive platform ROAS when VAT and RTO exist', () => {
  const res = Engine.calculateUnitEconomics(egyptBase);
  assert.ok(res.breakEvenRoasPlaced > res.naiveBreakEvenRoas);
  assert.ok(res.monthlyTotalRtoDrain > 0);
});

test('recovery simulator produces positive profit delta when RTO decreases', () => {
  const sim = Engine.simulateRecovery(egyptBase, 14, 15);
  assert.ok(sim.monthlyProfitDelta > 0);
  assert.ok(sim.annualProfitDelta === sim.monthlyProfitDelta * 12);
  assert.ok(sim.savedOrdersPerMonth > 0);
  assert.ok(sim.rtoDropPts > 0);
});

test('phone normalization handles Egypt, Saudi Arabia, and UAE local formats', () => {
  assert.equal(Engine.normalizePhone('010-1234-5678', 'EG'), '201012345678');
  assert.equal(Engine.normalizePhone('+20 11 9988 7766', 'EG'), '201199887766');
  assert.equal(Engine.normalizePhone('0551234567', 'SA'), '966551234567');
  assert.equal(Engine.normalizePhone('0501234567', 'AE'), '971501234567');
  assert.equal(Engine.isValidMobile('201012345678', 'EG'), true);
  assert.equal(Engine.isValidMobile('0223456789', 'EG'), false);
});

test('risk scoring catches blacklist, invalid phone, short address, remote zone, and prepaid discount', () => {
  const ctx = {
    market: 'EG',
    avgAov: 1000,
    blacklistPhones: new Set(['201199887766']),
    duplicateCounts: { '201544332211': 2 },
  };

  const highRisk = Engine.scoreOrder(
    {
      id: '1',
      phone: '01199887766',
      city: 'سوهاج',
      address: 'سوهاج',
      total: 2500,
      paymentMethod: 'COD',
      priorDeliveredOrders: 0,
    },
    ctx
  );
  assert.equal(highRisk.level, 'high');
  assert.ok(highRisk.score >= 80);

  const prepaid = Engine.scoreOrder(
    {
      id: '2',
      phone: '01199887766',
      city: 'سوهاج',
      address: 'short',
      total: 2500,
      paymentMethod: 'CARD',
      priorDeliveredOrders: 0,
    },
    ctx
  );
  assert.equal(prepaid.level, 'low');
  assert.ok(prepaid.score < 20);
});

test('WhatsApp template rendering and URL encoding produce valid wa.me links', () => {
  const msg = Engine.renderTemplate('Hello {name}, total {total}', { name: 'Ahmed', total: '950 EGP' });
  assert.equal(msg, 'Hello Ahmed, total 950 EGP');
  const url = Engine.buildWhatsAppUrl('01012345678', 'EG', msg);
  assert.ok(url.startsWith('https://wa.me/201012345678?text='));
  assert.ok(url.includes(encodeURIComponent('Hello Ahmed, total 950 EGP')));
});

test('CSV parser handles quotes and serializer neutralizes formula injection', () => {
  const parsed = Engine.parseCsv('id,address,total\n"1","Cairo, Apt 4",950\n"2","Alex",1200');
  assert.equal(parsed.length, 3);
  assert.equal(parsed[1][1], 'Cairo, Apt 4');

  const csvOut = Engine.toCsv([['=SUM(A1)', 'Normal, Text']], ['a', 'b']);
  assert.ok(csvOut.includes("'=SUM(A1)"));
  assert.ok(csvOut.includes('"Normal, Text"'));
});
