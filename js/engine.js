/**
 * SafiCOD Core Engine — Pure, testable financial & COD risk logic.
 * Works both in the browser (window.SafiEngine) and in Node.js (ESM / CJS).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.SafiEngine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function num(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  /**
   * Computes true unit economics for a MENA / global e-commerce store mixing
   * Cash-on-Delivery (COD), prepaid cards/wallets, and BNPL.
   *
   * Key accounting insight:
   * - If prices are VAT-inclusive (standard in Egypt, KSA, UAE), platform ROAS
   *   divides gross tax-inclusive checkout value by ad spend, overstating profitability.
   * - Every RTO (Return-to-Origin) order yields zero revenue while incurring
   *   outbound shipping + return shipping + packaging/restock loss + ad spend!
   */
  function calculateUnitEconomics(input) {
    const orders = Math.max(1, Math.round(num(input.monthlyOrders, 1000)));
    const aovGross = Math.max(0.01, num(input.aov, 1000));
    const vatPct = clamp(num(input.vatPct, 0), 0, 50) / 100;
    const vatInclusive = input.vatInclusive !== false;
    const cogs = Math.max(0, num(input.cogs, 0));
    const packaging = Math.max(0, num(input.packaging, 0));

    // Payment mix (normalized to sum to 100%)
    const rawCod = Math.max(0, num(input.codSharePct, 70));
    const rawCard = Math.max(0, num(input.cardSharePct, 20));
    const rawBnpl = Math.max(0, num(input.bnplSharePct, 10));
    const rawMixTotal = rawCod + rawCard + rawBnpl || 100;
    const codShare = rawCod / rawMixTotal;
    const cardShare = rawCard / rawMixTotal;
    const bnplShare = rawBnpl / rawMixTotal;

    // Shipping & COD fees
    const shipOutbound = Math.max(0, num(input.shipOutbound, 0));
    const shipReturn = Math.max(0, num(input.shipReturn, 0));
    const restockLoss = Math.max(0, num(input.restockLoss, 0));
    const codFeeFixed = Math.max(0, num(input.codFeeFixed, 0));
    const codFeePct = clamp(num(input.codFeePct, 0), 0, 20) / 100;

    // Prepaid card / wallet & BNPL fees
    const cardFeePct = clamp(num(input.cardFeePct, 0), 0, 20) / 100;
    const cardFeeFixed = Math.max(0, num(input.cardFeeFixed, 0));
    const bnplFeePct = clamp(num(input.bnplFeePct, 0), 0, 30) / 100;
    const bnplFeeFixed = Math.max(0, num(input.bnplFeeFixed, 0));

    // Return-to-Origin (RTO) & Prepaid Return rates
    const codRtoRate = clamp(num(input.codRtoPct, 25), 0, 95) / 100;
    const prepaidReturnRate = clamp(num(input.prepaidReturnPct, 4), 0, 95) / 100;

    // Blended delivery failure rate across all shipped orders
    const codOrders = orders * codShare;
    const cardOrders = orders * cardShare;
    const bnplOrders = orders * bnplShare;

    const codRtoOrders = codOrders * codRtoRate;
    const prepaidReturnedOrders = (cardOrders + bnplOrders) * prepaidReturnRate;
    const totalReturnedOrders = codRtoOrders + prepaidReturnedOrders;
    const deliveredOrders = Math.max(0.0001, orders - totalReturnedOrders);
    const blendedRtoRate = totalReturnedOrders / orders;
    const deliveryRate = deliveredOrders / orders;

    // Revenue ex-VAT per delivered order
    const exVatAov = vatInclusive ? aovGross / (1 + vatPct) : aovGross;
    const vatPerOrder = vatInclusive ? aovGross - exVatAov : aovGross * vatPct;
    const grossCheckoutPerOrder = vatInclusive ? aovGross : aovGross * (1 + vatPct);

    // Variable cost per delivered order (when sale actually succeeds)
    const deliveredCodShare = (codOrders * (1 - codRtoRate)) / deliveredOrders;
    const deliveredCardShare = (cardOrders * (1 - prepaidReturnRate)) / deliveredOrders;
    const deliveredBnplShare = (bnplOrders * (1 - prepaidReturnRate)) / deliveredOrders;

    const codFeePerDelivered = codFeeFixed + aovGross * codFeePct;
    const cardFeePerDelivered = cardFeeFixed + aovGross * cardFeePct;
    const bnplFeePerDelivered = bnplFeeFixed + aovGross * bnplFeePct;

    const blendedPaymentFeePerDelivered =
      deliveredCodShare * codFeePerDelivered +
      deliveredCardShare * cardFeePerDelivered +
      deliveredBnplShare * bnplFeePerDelivered;

    // Contribution per delivered order BEFORE RTO loss & ad spend
    const contributionBeforeRtoAndAds =
      exVatAov - cogs - packaging - shipOutbound - blendedPaymentFeePerDelivered;

    // Cost of a single returned (RTO) parcel
    const rtoCostPerFailedParcel = shipOutbound + shipReturn + packaging + restockLoss;

    // Total monthly figures
    const monthlyGrossPlaced = orders * grossCheckoutPerOrder;
    const monthlyDeliveredGross = deliveredOrders * grossCheckoutPerOrder;
    const monthlyDeliveredExVat = deliveredOrders * exVatAov;
    const monthlyVatPayable = deliveredOrders * vatPerOrder;
    const monthlyCogs = deliveredOrders * cogs;
    const monthlyPackagingDelivered = deliveredOrders * packaging;
    const monthlyShipDelivered = deliveredOrders * shipOutbound;
    const monthlyPaymentFees = deliveredOrders * blendedPaymentFeePerDelivered;

    // Direct logistics & packaging loss from failed deliveries (RTO)
    const monthlyRtoLogisticsLoss = totalReturnedOrders * rtoCostPerFailedParcel;
    // Lost gross profit margin is tracked separately as opportunity cost
    const monthlyRtoLostRevenue = totalReturnedOrders * exVatAov;

    // Ad spend (cost per placed order, i.e., what Meta/TikTok/Snap reports)
    const adSpendPerPlacedOrder = Math.max(0, num(input.adSpendPerOrder, 0));
    const monthlyAdSpend = orders * adSpendPerPlacedOrder;
    const adSpendPerDeliveredOrder = monthlyAdSpend / deliveredOrders;
    // Ad spend wasted specifically on orders that came back RTO
    const monthlyAdSpendOnRto = totalReturnedOrders * adSpendPerPlacedOrder;

    // Fixed monthly ops overhead (optional)
    const monthlyOverhead = Math.max(0, num(input.monthlyOverhead, 0));

    // Total contribution before fixed overhead
    const monthlyContributionBeforeAds =
      deliveredOrders * contributionBeforeRtoAndAds - monthlyRtoLogisticsLoss;

    const monthlyNetProfit =
      monthlyContributionBeforeAds - monthlyAdSpend - monthlyOverhead;

    const netProfitPerPlacedOrder = monthlyNetProfit / orders;
    const netProfitPerDeliveredOrder = monthlyNetProfit / deliveredOrders;
    const netMarginOnExVatPct =
      monthlyDeliveredExVat > 0 ? (monthlyNetProfit / monthlyDeliveredExVat) * 100 : 0;

    // Reported platform ROAS vs True Delivered Net ROAS
    const reportedRoas = monthlyAdSpend > 0 ? monthlyGrossPlaced / monthlyAdSpend : 0;
    const deliveredRoas = monthlyAdSpend > 0 ? monthlyDeliveredExVat / monthlyAdSpend : 0;

    // Exact Break-Even CPA (per PLACED order) & Break-Even ROAS (measured on gross placed revenue)
    // At break-even: monthlyContributionBeforeAds - monthlyOverhead = orders * beCpa
    const breakEvenAdBudget = monthlyContributionBeforeAds - monthlyOverhead;
    const breakEvenCpaPerPlaced = breakEvenAdBudget / orders;
    const breakEvenRoasPlaced =
      breakEvenAdBudget > 0 ? monthlyGrossPlaced / breakEvenAdBudget : Infinity;

    // Also compute Break-Even ROAS ignoring RTO & VAT (the naive Meta Ads Manager trap)
    const naiveProfitPerOrder = aovGross - cogs - packaging - shipOutbound;
    const naiveBreakEvenRoas =
      naiveProfitPerOrder > 0 ? aovGross / naiveProfitPerOrder : Infinity;

    return {
      orders,
      codOrders,
      cardOrders,
      bnplOrders,
      deliveredOrders,
      totalReturnedOrders,
      codRtoOrders,
      prepaidReturnedOrders,
      blendedRtoPct: blendedRtoRate * 100,
      deliveryRatePct: deliveryRate * 100,
      exVatAov,
      vatPerOrder,
      grossCheckoutPerOrder,
      rtoCostPerFailedParcel,
      blendedPaymentFeePerDelivered,
      contributionBeforeRtoAndAds,
      adSpendPerPlacedOrder,
      adSpendPerDeliveredOrder,
      netProfitPerPlacedOrder,
      netProfitPerDeliveredOrder,
      netMarginOnExVatPct,
      monthlyGrossPlaced,
      monthlyDeliveredGross,
      monthlyDeliveredExVat,
      monthlyVatPayable,
      monthlyCogs,
      monthlyPackagingDelivered,
      monthlyShipDelivered,
      monthlyPaymentFees,
      monthlyRtoLogisticsLoss,
      monthlyRtoLostRevenue,
      monthlyAdSpend,
      monthlyAdSpendOnRto,
      monthlyTotalRtoDrain: monthlyRtoLogisticsLoss + monthlyAdSpendOnRto,
      monthlyOverhead,
      monthlyContributionBeforeAds,
      monthlyNetProfit,
      annualRtoDrain: (monthlyRtoLogisticsLoss + monthlyAdSpendOnRto) * 12,
      reportedRoas,
      deliveredRoas,
      breakEvenCpaPerPlaced,
      breakEvenRoasPlaced,
      naiveBreakEvenRoas,
      isProfitable: monthlyNetProfit >= 0,
      paymentMixNormalized: {
        codPct: codShare * 100,
        cardPct: cardShare * 100,
        bnplPct: bnplShare * 100,
      },
    };
  }

  /**
   * Simulates profit recovery by reducing COD RTO and shifting a share of COD
   * orders to prepaid (e.g., partial deposit or card incentive).
   */
  function simulateRecovery(baseInput, targetCodRtoPct, shiftCodToPrepaidPct) {
    const base = calculateUnitEconomics(baseInput);
    const currentCodPct = base.paymentMixNormalized.codPct;
    const shiftAmount = clamp(num(shiftCodToPrepaidPct, 0), 0, currentCodPct);

    const improvedInput = {
      ...baseInput,
      codRtoPct: clamp(num(targetCodRtoPct, baseInput.codRtoPct), 0, 95),
      codSharePct: currentCodPct - shiftAmount,
      cardSharePct: base.paymentMixNormalized.cardPct + shiftAmount,
      bnplSharePct: base.paymentMixNormalized.bnplPct,
    };

    const improved = calculateUnitEconomics(improvedInput);
    const monthlyProfitDelta = improved.monthlyNetProfit - base.monthlyNetProfit;
    const annualProfitDelta = monthlyProfitDelta * 12;
    const savedOrdersPerMonth = Math.max(
      0,
      base.totalReturnedOrders - improved.totalReturnedOrders
    );

    return {
      base,
      improved,
      monthlyProfitDelta,
      annualProfitDelta,
      savedOrdersPerMonth,
      rtoDropPts: base.blendedRtoPct - improved.blendedRtoPct,
      breakEvenRoasDrop:
        Number.isFinite(base.breakEvenRoasPlaced) &&
        Number.isFinite(improved.breakEvenRoasPlaced)
          ? base.breakEvenRoasPlaced - improved.breakEvenRoasPlaced
          : 0,
    };
  }

  /**
   * Normalizes phone numbers for Egypt (20), Saudi Arabia (966), UAE (971), or generic E.164.
   */
  function normalizePhone(rawPhone, market) {
    const cleaned = String(rawPhone || '').replace(/[^\d+]/g, '');
    let digits = cleaned.replace(/^\+/, '');
    if (digits.startsWith('00')) digits = digits.slice(2);

    if (market === 'EG') {
      if (digits.startsWith('01') && digits.length === 11) {
        return '20' + digits.slice(1);
      }
      if (digits.startsWith('1') && digits.length === 10) {
        return '20' + digits;
      }
      return digits;
    }

    if (market === 'SA') {
      if (digits.startsWith('05') && digits.length === 10) {
        return '966' + digits.slice(1);
      }
      if (digits.startsWith('5') && digits.length === 9) {
        return '966' + digits;
      }
      return digits;
    }

    if (market === 'AE') {
      if (digits.startsWith('05') && digits.length === 10) {
        return '971' + digits.slice(1);
      }
      if (digits.startsWith('5') && digits.length === 9) {
        return '971' + digits;
      }
      return digits;
    }

    return digits;
  }

  function isValidMobile(normalized, market) {
    if (!normalized) return false;
    if (market === 'EG') return /^201[0125]\d{8}$/.test(normalized);
    if (market === 'SA') return /^9665\d{8}$/.test(normalized);
    if (market === 'AE') return /^9715\d{8}$/.test(normalized);
    return normalized.length >= 8 && normalized.length <= 15;
  }

  const REMOTE_ZONES = {
    EG: [
      'سوهاج', 'قنا', 'أسوان', 'الأقصر', 'أسيوط', 'المنيا', 'مطروح', 'الوادي',
      'شمال سيناء', 'جنوب سيناء', 'البحر الأحمر', 'الغردقة', 'شرم الشيخ',
      'sohag', 'qena', 'aswan', 'luxor', 'asyut', 'minya', 'matrouh', 'sinai', 'red sea',
    ],
    SA: [
      'جازان', 'نجران', 'الباحة', 'تبوك', 'الجوف', 'عرعر', 'حفر الباطن', 'بيشة',
      'jazan', 'najran', 'tabuk', 'arar', 'hafr', 'jouf', 'baha', 'remote',
    ],
    AE: [
      'الفجيرة', 'رأس الخيمة', 'أم القيوين', 'الذيد', 'حتا', 'ليوا', 'غياثي',
      'fujairah', 'rak', 'ras al khaimah', 'umm al quwain', 'hatta', 'liwa',
    ],
    US: ['alaska', 'hawaii', 'puerto rico', 'rural'],
  };

  /**
   * Explainable COD RTO Risk Scoring Engine (0–100).
   * Returns { score, level, reasons[] } where reasons are stable i18n keys + params.
   */
  function scoreOrder(order, context) {
    const market = (context && context.market) || 'EG';
    const avgAov = Math.max(1, num(context && context.avgAov, 1000));
    const blacklistSet =
      context && context.blacklistPhones instanceof Set
        ? context.blacklistPhones
        : new Set((context && context.blacklistPhones) || []);
    const duplicateCounts = (context && context.duplicateCounts) || {};
    const weights = Object.assign(
      {
        blacklist: 65,
        invalidPhone: 35,
        shortAddress: 22,
        noLandmark: 10,
        highValue: 18,
        duplicatePhone: 20,
        remoteZone: 14,
        firstTimeCod: 10,
      },
      (context && context.weights) || {}
    );

    const payment = String(order.paymentMethod || 'COD').toUpperCase();
    const normalizedPhone = normalizePhone(order.phone, market);
    const reasons = [];
    let score = 0;

    // Prepaid orders have minimal RTO risk
    if (payment !== 'COD') {
      return {
        score: 6,
        level: 'low',
        normalizedPhone,
        reasons: [{ key: 'reason_prepaid' }],
      };
    }

    if (normalizedPhone && blacklistSet.has(normalizedPhone)) {
      score += weights.blacklist;
      reasons.push({ key: 'reason_blacklist', pts: weights.blacklist });
    }

    if (!isValidMobile(normalizedPhone, market)) {
      score += weights.invalidPhone;
      reasons.push({ key: 'reason_invalid_phone', pts: weights.invalidPhone });
    }

    const address = String(order.address || '').trim();
    if (address.length < 18) {
      score += weights.shortAddress;
      reasons.push({ key: 'reason_short_address', pts: weights.shortAddress });
    } else if (!/\d|شقة|دور|عمارة|بناية|فيلا|شارع|مقابل|بجوار|apt|floor|bldg|villa|st|near|flat/i.test(address)) {
      score += weights.noLandmark;
      reasons.push({ key: 'reason_no_landmark', pts: weights.noLandmark });
    }

    const total = num(order.total, 0);
    if (total >= avgAov * 2.0) {
      score += weights.highValue;
      reasons.push({ key: 'reason_high_value', pts: weights.highValue });
    }

    if (normalizedPhone && (duplicateCounts[normalizedPhone] || 0) > 1) {
      score += weights.duplicatePhone;
      reasons.push({
        key: 'reason_duplicate_phone',
        pts: weights.duplicatePhone,
        count: duplicateCounts[normalizedPhone],
      });
    }

    const regionText = (String(order.city || '') + ' ' + address).toLowerCase();
    const remoteList = REMOTE_ZONES[market] || [];
    if (remoteList.some((z) => regionText.includes(z.toLowerCase()))) {
      score += weights.remoteZone;
      reasons.push({ key: 'reason_remote_zone', pts: weights.remoteZone });
    }

    const priorOrders = num(order.priorDeliveredOrders, 0);
    if (priorOrders === 0) {
      score += weights.firstTimeCod;
      reasons.push({ key: 'reason_first_time', pts: weights.firstTimeCod });
    } else if (priorOrders >= 2) {
      score = Math.max(0, score - 18);
      reasons.push({ key: 'reason_repeat_buyer', pts: -18 });
    }

    score = clamp(Math.round(score), 0, 100);
    const level = score >= 55 ? 'high' : score >= 28 ? 'medium' : 'low';

    return { score, level, normalizedPhone, reasons };
  }

  function renderTemplate(template, vars) {
    return String(template || '').replace(/\{(\w+)\}/g, function (_, key) {
      return vars && vars[key] !== undefined && vars[key] !== null
        ? String(vars[key])
        : '';
    });
  }

  function buildWhatsAppUrl(phone, market, message) {
    const normalized = normalizePhone(phone, market);
    if (!normalized) return '#';
    return 'https://wa.me/' + encodeURIComponent(normalized) + '?text=' + encodeURIComponent(message || '');
  }

  /**
   * RFC-4180 aware CSV parser (handles quoted commas & newlines).
   */
  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    const s = String(text || '').replace(/^\uFEFF/, '');

    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const next = s[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field.trim());
          field = '';
        } else if (ch === '\r' && next === '\n') {
          row.push(field.trim());
          rows.push(row);
          row = [];
          field = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          row.push(field.trim());
          rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field.trim());
      rows.push(row);
    }
    return rows.filter((r) => r.some((cell) => cell !== ''));
  }

  /**
   * CSV serializer with spreadsheet formula-injection neutralization.
   */
  function escapeCsvCell(val) {
    let str = val === null || val === undefined ? '' : String(val);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = "'" + str;
    }
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function toCsv(rows, headers) {
    const lines = [];
    if (headers && headers.length) {
      lines.push(headers.map(escapeCsvCell).join(','));
    }
    for (const r of rows) {
      lines.push(r.map(escapeCsvCell).join(','));
    }
    return lines.join('\r\n');
  }

  return {
    calculateUnitEconomics,
    simulateRecovery,
    normalizePhone,
    isValidMobile,
    scoreOrder,
    renderTemplate,
    buildWhatsAppUrl,
    parseCsv,
    escapeCsvCell,
    toCsv,
  };
});
