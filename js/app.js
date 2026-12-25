/**
 * SafiCOD Interactive UI Controller
 * Zero external runtime dependencies. Safe DOM rendering (no untrusted innerHTML).
 */
(function () {
  'use strict';

  const Engine = window.SafiEngine;
  const Data = window.SafiData;
  const STORAGE_KEY = 'saficod_state_v1';

  const DEFAULT_WEIGHTS = {
    blacklist: 65,
    invalidPhone: 35,
    shortAddress: 22,
    noLandmark: 10,
    highValue: 18,
    duplicatePhone: 20,
    remoteZone: 14,
    firstTimeCod: 10,
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function createInitialState() {
    const preset = Data.MARKET_PRESETS.EG;
    return {
      lang: 'ar',
      market: 'EG',
      activeTab: 'profit',
      billingCycle: 'monthly',
      inputs: extractInputsFromPreset(preset),
      storeName: preset.sampleStoreName,
      simTargetRto: 15,
      simShiftPrepaid: 15,
      profiles: [],
      orders: clone(Data.SAMPLE_ORDERS.EG),
      blacklist: clone(Data.SAMPLE_BLACKLIST.EG),
      weights: clone(DEFAULT_WEIGHTS),
      queueFilter: 'all',
      queueDialect: preset.defaultDialect,
      tplDialect: preset.defaultDialect,
      tplType: 'confirm',
      templates: clone(Data.DEFAULT_TEMPLATES),
    };
  }

  function extractInputsFromPreset(p) {
    return {
      monthlyOrders: p.monthlyOrders,
      aov: p.aov,
      vatPct: p.vatPct,
      vatInclusive: p.vatInclusive,
      cogs: p.cogs,
      packaging: p.packaging,
      shipOutbound: p.shipOutbound,
      shipReturn: p.shipReturn,
      restockLoss: p.restockLoss,
      codSharePct: p.codSharePct,
      cardSharePct: p.cardSharePct,
      bnplSharePct: p.bnplSharePct,
      codFeeFixed: p.codFeeFixed,
      codFeePct: p.codFeePct,
      cardFeePct: p.cardFeePct,
      cardFeeFixed: p.cardFeeFixed,
      bnplFeePct: p.bnplFeePct,
      bnplFeeFixed: p.bnplFeeFixed,
      codRtoPct: p.codRtoPct,
      prepaidReturnPct: p.prepaidReturnPct,
      adSpendPerOrder: p.adSpendPerOrder,
      monthlyOverhead: p.monthlyOverhead,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      const base = createInitialState();
      return {
        ...base,
        ...parsed,
        inputs: { ...base.inputs, ...(parsed.inputs || {}) },
        weights: { ...DEFAULT_WEIGHTS, ...(parsed.weights || {}) },
        templates: { ...clone(Data.DEFAULT_TEMPLATES), ...(parsed.templates || {}) },
        profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : base.orders,
        blacklist: Array.isArray(parsed.blacklist) ? parsed.blacklist : base.blacklist,
      };
    } catch (_) {
      return createInitialState();
    }
  }

  const state = loadState();
  let toastTimer = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Storage quota full or unavailable — ignore silently
    }
  }

  function t(key) {
    const dict = Data.I18N[state.lang] || Data.I18N.ar;
    return dict[key] !== undefined ? dict[key] : key;
  }

  function preset() {
    return Data.MARKET_PRESETS[state.market] || Data.MARKET_PRESETS.EG;
  }

  function lri(str) {
    return '\u2066' + str + '\u2069';
  }

  function fmtMoney(val, showSign) {
    const p = preset();
    const rounded = Math.round(val);
    const absStr = Math.abs(rounded).toLocaleString('en-US');
    const unit = p.currencyLabel[state.lang];
    const sign = rounded < 0 ? '-' : showSign && rounded > 0 ? '+' : '';
    return state.lang === 'ar'
      ? `${lri(sign + absStr)} ${unit}`
      : p.currency === 'USD'
        ? `${sign}$${absStr}`
        : `${sign}${absStr} ${p.currency}`;
  }

  const PHONE_PLACEHOLDERS = {
    EG: '01012345678',
    SA: '0551234567',
    AE: '0501234567',
    US: '+14155550192',
  };

  function fmtUsd(val) {
    return '$' + Math.round(val).toLocaleString('en-US');
  }

  function fmtRoas(val) {
    if (!Number.isFinite(val) || val > 99) return '∞';
    return val.toFixed(2) + 'x';
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2300);
  }

  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (k === 'className') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'style' && typeof v === 'string') node.style.cssText = v;
        else if (k.startsWith('on') && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (v !== undefined && v !== null) {
          node.setAttribute(k, String(v));
        }
      }
    }
    if (Array.isArray(children)) {
      for (const child of children) {
        if (child) node.appendChild(child);
      }
    }
    return node;
  }

  // ---------------- Language & Market ----------------
  function applyI18n() {
    document.documentElement.lang = state.lang;
    document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
    document.getElementById('langToggle').textContent = state.lang === 'ar' ? 'EN' : 'عربي';

    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      if (key) node.textContent = t(key);
    });

    const p = preset();
    document.getElementById('benchmarkNote').textContent = p.benchmarkNote[state.lang];
    document.getElementById('lblCardPct').textContent = p.gatewayLabels.card[state.lang] + ' (%)';
    document.getElementById('lblBnplPct').textContent = p.gatewayLabels.bnpl[state.lang] + ' (%)';

    const ph = PHONE_PLACEHOLDERS[state.market] || PHONE_PLACEHOLDERS.EG;
    ['checkPhoneInput', 'blPhone', 'newOrdPhone'].forEach((id) => {
      const n = document.getElementById(id);
      if (n) n.placeholder = ph;
    });

    document.querySelectorAll('.market-btn[data-market]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-market') === state.market);
    });

    document.getElementById('chartTitleText').textContent =
      state.lang === 'ar'
        ? 'حساسية صافي الربح تجاه نسبة مرتجعات COD'
        : 'Net profit sensitivity to COD RTO rate';
  }

  function switchMarket(newMarket) {
    if (!Data.MARKET_PRESETS[newMarket]) return;
    const p = Data.MARKET_PRESETS[newMarket];
    state.market = newMarket;
    state.inputs = extractInputsFromPreset(p);
    state.storeName = p.sampleStoreName;
    state.orders = clone(Data.SAMPLE_ORDERS[newMarket] || []);
    state.blacklist = clone(Data.SAMPLE_BLACKLIST[newMarket] || []);
    state.queueDialect = p.defaultDialect;
    state.tplDialect = p.defaultDialect;
    state.simTargetRto = Math.max(5, Math.round(p.codRtoPct * 0.55));
    syncInputsToDom();
    saveState();
    renderAll();
    showToast(p.name[state.lang]);
  }

  function switchTab(tabId) {
    state.activeTab = tabId;
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
    });
    document.querySelectorAll('.panel').forEach((p) => {
      p.classList.toggle('active', p.id === 'panel-' + tabId);
    });
    saveState();
  }

  // ---------------- Calculator Bindings ----------------
  const INPUT_MAP = [
    ['inpOrders', 'monthlyOrders', 'num'],
    ['inpAov', 'aov', 'num'],
    ['inpCogs', 'cogs', 'num'],
    ['inpPackaging', 'packaging', 'num'],
    ['inpVat', 'vatPct', 'num'],
    ['inpVatInclusive', 'vatInclusive', 'bool'],
    ['inpShipOut', 'shipOutbound', 'num'],
    ['inpShipRet', 'shipReturn', 'num'],
    ['inpRestock', 'restockLoss', 'num'],
    ['inpCodRto', 'codRtoPct', 'num'],
    ['inpPrepaidRet', 'prepaidReturnPct', 'num'],
    ['inpCodShare', 'codSharePct', 'num'],
    ['inpCardShare', 'cardSharePct', 'num'],
    ['inpBnplShare', 'bnplSharePct', 'num'],
    ['inpCodFee', 'codFeeFixed', 'num'],
    ['inpCardPct', 'cardFeePct', 'num'],
    ['inpCardFixed', 'cardFeeFixed', 'num'],
    ['inpBnplPct', 'bnplFeePct', 'num'],
    ['inpBnplFixed', 'bnplFeeFixed', 'num'],
    ['inpAdCpa', 'adSpendPerOrder', 'num'],
    ['inpOverhead', 'monthlyOverhead', 'num'],
  ];

  function syncInputsToDom() {
    document.getElementById('inpStoreName').value = state.storeName;
    for (const [id, key, type] of INPUT_MAP) {
      const node = document.getElementById(id);
      if (!node) continue;
      if (type === 'bool') node.checked = Boolean(state.inputs[key]);
      else node.value = state.inputs[key];
    }
    document.getElementById('simRangeRto').value = state.simTargetRto;
    document.getElementById('simRangeShift').value = state.simShiftPrepaid;
    document.getElementById('queueDialectSelect').value = state.queueDialect;
    document.getElementById('tplDialectSelect').value = state.tplDialect;
  }

  function renderProfit() {
    const res = Engine.calculateUnitEconomics(state.inputs);

    // KPI Cards
    const netCard = document.getElementById('kpiNetCard');
    netCard.classList.toggle('highlight-profit', res.isProfitable);
    netCard.classList.toggle('highlight-loss', !res.isProfitable);
    document.getElementById('kpiNetProfitVal').textContent = fmtMoney(res.monthlyNetProfit, true);
    document.getElementById('kpiNetProfitMeta').textContent =
      `${fmtMoney(res.netProfitPerDeliveredOrder, true)} ${t('kpiPerOrder')} · ${lri(res.netMarginOnExVatPct.toFixed(1) + '%')}`;

    document.getElementById('kpiRtoDrainVal').textContent = fmtMoney(-res.monthlyTotalRtoDrain, false);
    document.getElementById('kpiRtoDrainMeta').textContent =
      `${lri(Math.round(res.totalReturnedOrders))} ${state.lang === 'ar' ? 'مرتجع/شهر' : 'RTO/mo'} · ${fmtMoney(res.annualRtoDrain)} ${t('kpiAnnualDrain')}`;

    document.getElementById('kpiBeRoasVal').textContent = fmtRoas(res.breakEvenRoasPlaced);
    document.getElementById('kpiBeRoasMeta').textContent =
      state.lang === 'ar'
        ? `أقصى تكلفة إعلان (${lri('CPA')}): ${fmtMoney(Math.max(0, res.breakEvenCpaPerPlaced))}`
        : `Max CPA: ${fmtMoney(Math.max(0, res.breakEvenCpaPerPlaced))}`;

    document.getElementById('kpiNaiveRoasVal').textContent = fmtRoas(res.naiveBreakEvenRoas);
    const gap =
      Number.isFinite(res.breakEvenRoasPlaced) && Number.isFinite(res.naiveBreakEvenRoas)
        ? res.breakEvenRoasPlaced - res.naiveBreakEvenRoas
        : 0;
    document.getElementById('kpiNaiveRoasMeta').textContent =
      state.lang === 'ar'
        ? `فجوة الأمان المخفية: ${lri('+' + gap.toFixed(2) + 'x')}`
        : `Hidden safety gap: +${gap.toFixed(2)}x`;

    document.getElementById('deliverySummaryLine').textContent =
      state.lang === 'ar'
        ? `${Math.round(res.deliveredOrders).toLocaleString('en-US')} طلب مسلّم (${res.deliveryRatePct.toFixed(1)}%) من أصل ${res.orders.toLocaleString('en-US')} · تكلفة المرتجع الواحد: ${fmtMoney(res.rtoCostPerFailedParcel)}`
        : `${Math.round(res.deliveredOrders).toLocaleString('en-US')} delivered (${res.deliveryRatePct.toFixed(1)}%) of ${res.orders.toLocaleString('en-US')} placed · Cost per failed RTO parcel: ${fmtMoney(res.rtoCostPerFailedParcel)}`;

    // Waterfall Rows
    const baseGross = Math.max(1, res.monthlyGrossPlaced);
    const rows = [
      {
        label: t('grossPlaced'),
        sub: `${res.orders.toLocaleString('en-US')} × ${fmtMoney(res.grossCheckoutPerOrder)}`,
        val: res.monthlyGrossPlaced,
        bar: 'gross',
        isNeg: false,
      },
      {
        label: t('vatDeduction'),
        sub: state.inputs.vatPct + '%',
        val: -res.monthlyVatPayable,
        bar: 'vat',
        isNeg: true,
      },
      {
        label: t('cogsPackaging'),
        sub: `${Math.round(res.deliveredOrders)} × ${fmtMoney(Number(state.inputs.cogs) + Number(state.inputs.packaging))}`,
        val: -(res.monthlyCogs + res.monthlyPackagingDelivered),
        bar: 'cogs',
        isNeg: true,
      },
      {
        label: t('shipPayment'),
        sub: `${state.lang === 'ar' ? 'شحن المسلّم + عمولات الدفع' : 'Delivered shipping + fees'}`,
        val: -(res.monthlyShipDelivered + res.monthlyPaymentFees),
        bar: 'ship',
        isNeg: true,
      },
      {
        label: t('rtoLossDirect'),
        sub: `${Math.round(res.totalReturnedOrders)} × ${fmtMoney(res.rtoCostPerFailedParcel)}`,
        val: -res.monthlyRtoLogisticsLoss,
        bar: 'rto',
        isNeg: true,
      },
      {
        label: t('adSpendLine'),
        sub: `${state.lang === 'ar' ? 'منه ضائع على مرتجعات:' : 'Wasted on RTO:'} ${fmtMoney(res.monthlyAdSpendOnRto)}`,
        val: -res.monthlyAdSpend,
        bar: 'ads',
        isNeg: true,
      },
      {
        label: t('overheadLine'),
        sub: '',
        val: -res.monthlyOverhead,
        bar: 'overhead',
        isNeg: true,
      },
      {
        label: t('finalNetLine'),
        sub: `${res.netMarginOnExVatPct.toFixed(1)}% ${state.lang === 'ar' ? 'هامش صافي' : 'net margin'}`,
        val: res.monthlyNetProfit,
        bar: res.isProfitable ? 'net-pos' : 'net-neg',
        final: true,
      },
    ];

    const wfList = document.getElementById('waterfallList');
    wfList.textContent = '';
    for (const r of rows) {
      const pct = Math.min(100, Math.max(2, (Math.abs(r.val) / baseGross) * 100));
      const rowNode = el('div', { className: 'wf-row' + (r.final ? ' wf-final' : '') }, [
        el('div', { className: 'wf-label' }, [
          el('span', { text: r.label }),
          r.sub ? el('span', { className: 'wf-sub', text: r.sub }) : null,
        ]),
        el('div', { className: 'wf-track' }, [
          el('div', { className: 'wf-bar ' + r.bar, style: `width:${pct.toFixed(1)}%` }),
        ]),
        el('div', {
          className:
            'waterfall-val ' + (r.final ? (r.val >= 0 ? 'pos' : 'neg') : r.isNeg ? 'neg' : ''),
          text: fmtMoney(r.val, Boolean(r.final)),
        }),
      ]);
      wfList.appendChild(rowNode);
    }

    // Recovery Simulator
    const sim = Engine.simulateRecovery(
      state.inputs,
      state.simTargetRto,
      state.simShiftPrepaid
    );
    document.getElementById('simRtoVal').textContent = state.simTargetRto + '%';
    document.getElementById('simShiftVal').textContent = '+' + state.simShiftPrepaid + '%';
    document.getElementById('simMonthlyVal').textContent = fmtMoney(sim.monthlyProfitDelta, true);
    document.getElementById('simAnnualVal').textContent = fmtMoney(sim.annualProfitDelta, true);
    document.getElementById('simOrdersVal').textContent = Math.round(sim.savedOrdersPerMonth).toLocaleString('en-US');

    const p = preset();
    const planCostLocal = 29 / (p.fxToUsd || 1);
    const savePerOrder = res.rtoCostPerFailedParcel + Number(state.inputs.adSpendPerOrder || 0);
    const ordersToPayback = savePerOrder > 0 ? Math.max(1, Math.ceil(planCostLocal / savePerOrder)) : 1;
    document.getElementById('simPaybackVal').textContent = `${ordersToPayback} ${t('simPaybackUnit')}`;

    renderSensitivityChart(res);
    renderPricingRoi(res, sim, ordersToPayback);
    renderProfiles();
  }

  function renderSensitivityChart(currentRes) {
    const svg = document.getElementById('sensitivityChart');
    svg.textContent = '';
    const ns = 'http://www.w3.org/2000/svg';
    const make = (tag, attrs) => {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      return n;
    };

    const points = [];
    for (let rto = 5; rto <= 40; rto += 5) {
      const calc = Engine.calculateUnitEconomics({ ...state.inputs, codRtoPct: rto });
      points.push({ rto, profit: calc.monthlyNetProfit });
    }

    const W = 640;
    const H = 196;
    const padL = 78;
    const padR = 24;
    const padT = 26;
    const padB = 34;

    const vals = points.map((p) => p.profit).concat([0]);
    const minY = Math.min(...vals);
    const maxY = Math.max(...vals);
    const spanY = Math.max(1, maxY - minY);

    const xOf = (rto) => padL + 28 + ((rto - 5) / 35) * (W - padL - padR - 56);
    const yOf = (val) => padT + (1 - (val - minY) / spanY) * (H - padT - padB);

    // Zero baseline
    const y0 = yOf(0);
    svg.appendChild(
      make('line', {
        x1: padL,
        y1: y0,
        x2: W - padR,
        y2: y0,
        stroke: '#9aa3ab',
        'stroke-dasharray': '4 4',
        'stroke-width': 1,
      })
    );
    svg.appendChild(
      make('text', {
        x: padL - 8,
        y: y0 + 4,
        'text-anchor': 'end',
        fill: '#768089',
        'font-size': 10,
      })
    ).textContent = '0';

    // Bars
    const barW = 40;
    for (const pt of points) {
      const cx = xOf(pt.rto);
      const yVal = yOf(pt.profit);
      const top = Math.min(y0, yVal);
      const height = Math.max(2, Math.abs(yVal - y0));
      const isCurrent = Math.abs(pt.rto - Number(state.inputs.codRtoPct)) < 2.6;
      const fill =
        pt.profit < 0 ? '#c0392b' : isCurrent ? '#0d5c46' : '#5f9e89';

      svg.appendChild(
        make('rect', {
          x: cx - barW / 2,
          y: top,
          width: barW,
          height,
          rx: 5,
          fill,
          opacity: isCurrent ? 1 : 0.78,
        })
      );

      // X-axis label
      svg.appendChild(
        make('text', {
          x: cx,
          y: H - 12,
          'text-anchor': 'middle',
          fill: isCurrent ? '#141a1f' : '#525c65',
          'font-size': 11,
          'font-weight': isCurrent ? 700 : 500,
        })
      ).textContent = pt.rto + '%';

      // Value label
      const labelY = pt.profit >= 0 ? top - 5 : top + height + 11;
      svg.appendChild(
        make('text', {
          x: cx,
          y: Math.max(11, Math.min(H - 24, labelY)),
          'text-anchor': 'middle',
          fill: pt.profit < 0 ? '#b42318' : '#0d5c46',
          'font-size': 9.5,
          'font-weight': 600,
        })
      ).textContent = (pt.profit >= 0 ? '' : '-') + compactNum(Math.abs(pt.profit));
    }

    // Current marker note
    svg.appendChild(
      make('text', {
        x: padL - 8,
        y: padT + 4,
        'text-anchor': 'end',
        fill: '#525c65',
        'font-size': 10,
      })
    ).textContent = compactNum(maxY);
  }

  function compactNum(n) {
    if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
    if (Math.abs(n) >= 1_000) return (n / 1_000).toFixed(0) + 'k';
    return String(Math.round(n));
  }

  // ---------------- Profiles ----------------
  function renderProfiles() {
    const container = document.getElementById('profilesList');
    container.textContent = '';
    if (!state.profiles.length) {
      container.appendChild(
        el('p', {
          className: 'card-sub',
          style: 'grid-column:1/-1',
          text: t('noProfiles'),
        })
      );
      return;
    }

    state.profiles.forEach((prof, idx) => {
      const calc = Engine.calculateUnitEconomics(prof.inputs);
      const item = el('div', { className: 'profile-item' }, [
        el('div', { className: 'profile-item-top' }, [
          el('span', { className: 'profile-name', text: prof.name }),
          el('span', { className: 'pay-tag', text: prof.market }),
        ]),
        el('div', {
          className: 'profile-meta num',
          text: `${calc.orders} orders · RTO ${prof.inputs.codRtoPct}% · ${Math.round(calc.monthlyNetProfit).toLocaleString('en-US')} ${Data.MARKET_PRESETS[prof.market].currency}`,
        }),
        el('div', { className: 'profile-actions' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: state.lang === 'ar' ? 'تحميل' : 'Load',
            onClick: () => {
              state.market = prof.market;
              state.storeName = prof.name;
              state.inputs = clone(prof.inputs);
              syncInputsToDom();
              saveState();
              renderAll();
              showToast(t('toastSaved'));
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-sm btn-ghost',
            text: t('deleteOrder'),
            onClick: () => {
              state.profiles.splice(idx, 1);
              saveState();
              renderProfiles();
            },
          }),
        ]),
      ]);
      container.appendChild(item);
    });
  }

  // ---------------- Queue & Scoring ----------------
  function getScoringContext() {
    const blacklistPhones = new Set(state.blacklist.map((b) => b.phone));
    const duplicateCounts = {};
    for (const o of state.orders) {
      const norm = Engine.normalizePhone(o.phone, state.market);
      if (norm) duplicateCounts[norm] = (duplicateCounts[norm] || 0) + 1;
    }
    return {
      market: state.market,
      avgAov: Number(state.inputs.aov) || 500,
      blacklistPhones,
      duplicateCounts,
      weights: state.weights,
    };
  }

  function renderQueue() {
    const ctx = getScoringContext();
    const scored = state.orders.map((order) => ({
      order,
      eval: Engine.scoreOrder(order, ctx),
    }));

    const highCount = scored.filter((x) => x.eval.level === 'high').length;
    const confirmedCount = scored.filter((x) => x.order.status === 'confirmed').length;
    const atRiskShipping =
      scored.filter((x) => x.eval.level === 'high' && x.order.status !== 'cancelled').length *
      (Number(state.inputs.shipOutbound) + Number(state.inputs.shipReturn));

    document.getElementById('navHighRiskCount').textContent = String(highCount);
    document.getElementById('navBlacklistCount').textContent = String(state.blacklist.length);
    document.getElementById('qStatTotal').textContent = String(scored.length);
    document.getElementById('qStatHigh').textContent = String(highCount);
    document.getElementById('qStatConfirmed').textContent = String(confirmedCount);
    document.getElementById('qStatRiskShip').textContent = fmtMoney(atRiskShipping);

    document.querySelectorAll('#queueFilterPills .pill-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-filter') === state.queueFilter);
    });

    const filtered = scored.filter((x) => {
      const f = state.queueFilter;
      if (f === 'all') return true;
      if (f === 'high' || f === 'medium' || f === 'low') return x.eval.level === f;
      return x.order.status === f;
    });

    const tbody = document.getElementById('ordersTableBody');
    tbody.textContent = '';

    if (!filtered.length) {
      tbody.appendChild(
        el('tr', null, [
          el('td', {
            colspan: 7,
            style: 'text-align:center;padding:30px;color:var(--ink-muted)',
            text: t('emptyQueue'),
          }),
        ])
      );
      return;
    }

    const tplPack = state.templates[state.queueDialect] || Data.DEFAULT_TEMPLATES.EG;

    for (const { order, eval: ev } of filtered) {
      const vars = {
        name: order.customer,
        order_id: order.id,
        store_name: state.storeName || t('brandName'),
        total: fmtMoney(order.total),
        items: order.items,
        address: `${order.city} - ${order.address}`,
      };
      const msgKey = ev.level === 'high' ? 'deposit' : order.status === 'confirmed' ? 'delivery' : 'confirm';
      const msg = Engine.renderTemplate(tplPack[msgKey], vars);
      const waUrl = Engine.buildWhatsAppUrl(order.phone, state.market, msg);
      const waLabel =
        ev.level === 'high' ? t('waDeposit') : order.status === 'confirmed' ? t('waDelivery') : t('waConfirm');

      const isCod = String(order.paymentMethod).toUpperCase() === 'COD';
      const statusSel = el(
        'select',
        {
          className: 'status-select',
          'aria-label': 'Order status',
          onChange: (e) => {
            order.status = e.target.value;
            saveState();
            renderQueue();
          },
        },
        ['pending', 'confirmed', 'hold', 'cancelled'].map((st) => {
          const opt = el('option', { value: st, text: t('status_' + st) });
          if (order.status === st) opt.selected = true;
          return opt;
        })
      );

      const reasonsUl = el(
        'ul',
        { className: 'reasons-list' },
        ev.reasons.slice(0, 3).map((r) =>
          el('li', {
            text: `• ${t(r.key)}${r.pts ? ` (${r.pts > 0 ? '+' : ''}${r.pts})` : ''}`,
          })
        )
      );

      const tr = el('tr', null, [
        el('td', null, [
          el('div', { className: 'order-id num', text: order.id }),
          el('div', { className: 'cell-sub', text: order.items }),
        ]),
        el('td', null, [
          el('div', { style: 'font-weight:600', text: order.customer }),
          el('div', { className: 'cell-sub num', text: order.phone }),
        ]),
        el('td', null, [
          el('div', { style: 'font-weight:600', text: order.city }),
          el('div', { className: 'cell-sub', text: order.address }),
        ]),
        el('td', null, [
          el('div', { className: 'num', style: 'font-weight:700', text: fmtMoney(order.total) }),
          el('span', {
            className: 'pay-tag ' + (isCod ? 'cod' : 'prepaid'),
            text: order.paymentMethod,
          }),
        ]),
        el('td', null, [
          el('span', {
            className: 'risk-badge ' + ev.level,
            text: `${ev.score} / 100 · ${t('risk' + ev.level.charAt(0).toUpperCase() + ev.level.slice(1))}`,
          }),
          reasonsUl,
        ]),
        el('td', null, [statusSel]),
        el('td', null, [
          el('div', { className: 'row-actions' }, [
            el('a', {
              className: 'btn btn-sm btn-wa',
              href: waUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              text: waLabel,
            }),
            el('div', { className: 'row-actions-inline' }, [
              el('button', {
                type: 'button',
                className: 'btn btn-sm btn-danger-soft',
                style: 'flex:1',
                text: t('blockNumber'),
                onClick: () => {
                  const norm = Engine.normalizePhone(order.phone, state.market);
                  if (norm && !state.blacklist.some((b) => b.phone === norm)) {
                    state.blacklist.unshift({
                      phone: norm,
                      rawPhone: order.phone,
                      name: order.customer,
                      refusals: 1,
                      note: `Blocked from ${order.id}`,
                    });
                    order.status = 'hold';
                    saveState();
                    renderQueue();
                    renderBlacklist();
                    showToast(t('toastBlocked'));
                  }
                },
              }),
              el('button', {
                type: 'button',
                className: 'btn btn-sm btn-ghost',
                text: '×',
                'aria-label': t('deleteOrder'),
                onClick: () => {
                  state.orders = state.orders.filter((x) => x.id !== order.id);
                  saveState();
                  renderQueue();
                },
              }),
            ]),
          ]),
        ]),
      ]);

      tbody.appendChild(tr);
    }
  }

  function downloadFile(content, filename, mime) {
    const blob = new Blob(['\uFEFF' + content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportConfirmedOrdersCsv() {
    const ctx = getScoringContext();
    const confirmed = state.orders.filter((o) => o.status === 'confirmed');
    const source = confirmed.length ? confirmed : state.orders;
    const headers = ['order_id', 'customer', 'phone', 'city', 'address', 'items', 'cod_amount', 'payment_method', 'risk_score', 'status'];
    const rows = source.map((o) => {
      const ev = Engine.scoreOrder(o, ctx);
      return [
        o.id,
        o.customer,
        o.phone,
        o.city,
        o.address,
        o.items,
        String(o.paymentMethod).toUpperCase() === 'COD' ? o.total : 0,
        o.paymentMethod,
        ev.score,
        o.status,
      ];
    });
    downloadFile(Engine.toCsv(rows, headers), `saficod-confirmed-${state.market.toLowerCase()}.csv`, 'text/csv;charset=utf-8;');
    showToast(t('toastExported'));
  }

  function importOrdersFromCsvText(text) {
    const rows = Engine.parseCsv(text);
    if (rows.length < 2) return 0;
    const headers = rows[0].map((h) => h.toLowerCase().trim());
    const idxOf = (names) => headers.findIndex((h) => names.includes(h));

    const iId = idxOf(['id', 'order_id', 'order', 'رقم الطلب']);
    const iCust = idxOf(['customer', 'name', 'العميل']);
    const iPhone = idxOf(['phone', 'mobile', 'الهاتف', 'الموبايل']);
    const iCity = idxOf(['city', 'governorate', 'المدينة', 'المحافظة']);
    const iAddr = idxOf(['address', 'العنوان']);
    const iItems = idxOf(['items', 'product', 'products', 'المنتجات']);
    const iTotal = idxOf(['total', 'amount', 'price', 'المبلغ']);
    const iPay = idxOf(['paymentmethod', 'payment_method', 'payment', 'الدفع']);
    const iPrior = idxOf(['priordeliveredorders', 'prior', 'delivered']);

    let added = 0;
    for (let r = 1; r < rows.length; r++) {
      const cols = rows[r];
      if (!cols.length) continue;
      const order = {
        id: (iId >= 0 && cols[iId]) || `CSV-${Date.now()}-${r}`,
        customer: (iCust >= 0 && cols[iCust]) || 'Customer',
        phone: (iPhone >= 0 && cols[iPhone]) || '',
        city: (iCity >= 0 && cols[iCity]) || '',
        address: (iAddr >= 0 && cols[iAddr]) || '',
        items: (iItems >= 0 && cols[iItems]) || 'Order items',
        total: Number(iTotal >= 0 ? cols[iTotal] : 0) || Number(state.inputs.aov),
        paymentMethod: ((iPay >= 0 && cols[iPay]) || 'COD').toUpperCase(),
        priorDeliveredOrders: Number(iPrior >= 0 ? cols[iPrior] : 0) || 0,
        status: 'pending',
      };
      state.orders.unshift(order);
      added++;
    }
    return added;
  }

  // ---------------- Blacklist & Rules ----------------
  function renderBlacklist() {
    document.getElementById('navBlacklistCount').textContent = String(state.blacklist.length);
    const list = document.getElementById('blacklistItems');
    list.textContent = '';

    if (!state.blacklist.length) {
      list.appendChild(
        el('p', {
          className: 'card-sub',
          text: state.lang === 'ar' ? 'قائمة الحظر فارغة حالياً.' : 'Your blacklist is currently empty.',
        })
      );
    } else {
      state.blacklist.forEach((item, idx) => {
        list.appendChild(
          el('div', { className: 'blacklist-item' }, [
            el('div', null, [
              el('div', { style: 'font-weight:700;font-size:0.86rem' }, [
                el('span', { className: 'num', text: item.rawPhone || item.phone }),
                item.name ? el('span', { text: ' — ' + item.name, style: 'color:var(--ink-secondary);font-weight:500' }) : null,
              ]),
              el('div', {
                className: 'cell-sub',
                text: `${item.refusals || 1} ${state.lang === 'ar' ? 'مرات رفض' : 'refusal(s)'}${item.note ? ' · ' + item.note : ''}`,
              }),
            ]),
            el('button', {
              type: 'button',
              className: 'btn btn-sm btn-ghost',
              text: t('deleteOrder'),
              onClick: () => {
                state.blacklist.splice(idx, 1);
                saveState();
                renderBlacklist();
                renderQueue();
              },
            }),
          ])
        );
      });
    }

    const rulesWrap = document.getElementById('rulesSliders');
    rulesWrap.textContent = '';
    const ruleLabels = {
      blacklist: { ar: 'رقم في قائمة الحظر', en: 'Blacklist match' },
      invalidPhone: { ar: 'رقم غير صحيح أو أرضي', en: 'Invalid / landline phone' },
      shortAddress: { ar: 'عنوان قصير جداً', en: 'Short / incomplete address' },
      noLandmark: { ar: 'بدون علامة مميزة/شقة', en: 'Missing landmark / flat' },
      highValue: { ar: 'قيمة COD ≥ ضعف المتوسط', en: 'High COD value (≥2× AOV)' },
      duplicatePhone: { ar: 'طلب مكرر بنفس الرقم', en: 'Duplicate phone in queue' },
      remoteZone: { ar: 'منطقة نائية عالية المرتجعات', en: 'Remote high-RTO region' },
      firstTimeCod: { ar: 'عميل لأول مرة COD', en: 'First-time COD customer' },
    };

    Object.keys(DEFAULT_WEIGHTS).forEach((key) => {
      const pill = el('span', { className: 'range-pill num', text: '+' + state.weights[key] });
      const slider = el('input', {
        type: 'range',
        min: 0,
        max: 80,
        step: 1,
        value: state.weights[key],
        onInput: (e) => {
          state.weights[key] = Number(e.target.value);
          pill.textContent = '+' + state.weights[key];
          saveState();
          renderQueue();
        },
      });
      rulesWrap.appendChild(
        el('div', { className: 'field' }, [
          el('label', { text: ruleLabels[key][state.lang] }),
          el('div', { className: 'range-row' }, [slider, pill]),
        ])
      );
    });
  }

  // ---------------- Templates ----------------
  function renderTemplates() {
    document.querySelectorAll('#tplTypePills .pill-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-tpltype') === state.tplType);
    });
    const dialect = state.tplDialect;
    const type = state.tplType;
    const raw =
      (state.templates[dialect] && state.templates[dialect][type]) ||
      Data.DEFAULT_TEMPLATES[dialect][type];

    const editor = document.getElementById('tplEditor');
    editor.value = raw;
    editor.dir = dialect === 'EN' ? 'ltr' : 'rtl';

    const sampleOrder = state.orders[0] || Data.SAMPLE_ORDERS.EG[0];
    const rendered = Engine.renderTemplate(raw, {
      name: sampleOrder.customer,
      order_id: sampleOrder.id,
      store_name: state.storeName || t('brandName'),
      total: fmtMoney(sampleOrder.total),
      items: sampleOrder.items,
      address: `${sampleOrder.city} — ${sampleOrder.address}`,
    });

    document.getElementById('waPreviewStoreName').textContent = state.storeName || t('brandName');
    const bubble = document.getElementById('waPreviewBubble');
    bubble.textContent = rendered;
    bubble.dir = dialect === 'EN' ? 'ltr' : 'rtl';
  }

  // ---------------- Pricing & GTM ----------------
  function renderPricingRoi(res, sim, ordersToPayback) {
    const annual = state.billingCycle === 'annual';
    document.getElementById('billMonthlyBtn').classList.toggle('active', !annual);
    document.getElementById('billAnnualBtn').classList.toggle('active', annual);

    document.getElementById('pricingRoiText').textContent =
      state.lang === 'ar'
        ? `بناءً على بيانات متجرك (${res.orders.toLocaleString('en-US')} طلب/شهر)، إنقاذ ${ordersToPayback} طلبات فقط يغطي اشتراك باقة Growth. وفي سيناريو المحاكاة توفر ${fmtMoney(sim.monthlyProfitDelta)} شهرياً.`
        : `At your store volume (${res.orders.toLocaleString('en-US')} orders/mo), saving just ${ordersToPayback} RTO parcel(s) covers the Growth plan. Your simulated recovery adds ${fmtMoney(sim.monthlyProfitDelta)}/mo.`;

    const plans = [
      {
        name: t('planFree'),
        price: 0,
        features:
          state.lang === 'ar'
            ? [
                'حاسبة صافي الربح وVAT وBNPL غير محدودة',
                'حتى 100 طلب/شهر في طابور الفحص اليدوي',
                'قوالب واتساب بالأربع لهجات (روابط wa.me)',
                'تخزين محلي آمن في المتصفح',
              ]
            : [
                'Unlimited COD Profit, VAT & BNPL calculator',
                'Up to 100 orders/mo manual risk queue',
                '4-dialect WhatsApp confirmation templates',
                'Private local browser storage',
              ],
        cta: t('ctaStartFree'),
        featured: false,
      },
      {
        name: t('planGrowth'),
        price: annual ? 23 : 29,
        features:
          state.lang === 'ar'
            ? [
                'عدد طلبات غير محدود + استيراد وتصدير CSV لشركات الشحن',
                'سعر شهري ثابت بدون رسوم لكل رسالة أو عميل',
                'قواعد مخاطر مخصصة وقائمة حظر مشتركة للمتجر',
                'تجهيز ربط Shopify / Salla / Zid + تقارير PDF',
              ]
            : [
                'Unlimited orders + courier-ready CSV export',
                'Flat rate — zero per-order or per-message tax',
                'Custom risk weights & repeat-refuser blacklist',
                'Shopify / Salla / Zid webhook blueprint & PDF reports',
              ],
        cta: t('ctaRequestAccess'),
        featured: true,
      },
      {
        name: t('planScale'),
        price: annual ? 63 : 79,
        features:
          state.lang === 'ar'
            ? [
                'متاجر وفرق متعددة (مناسب للوكالات ومشتري الإعلانات)',
                'تأكيد واتساب تلقائي عبر WhatsApp Cloud API (عند التفعيل)',
                'مقارنة أداء شركات الشحن (Bosta / Mylerz / Aramex)',
                'دعم أولوية ومراجعة اقتصاديات الوحدة',
              ]
            : [
                'Multi-store workspaces for brands & agencies',
                'Automated WhatsApp Cloud API workflow (backend ready)',
                'Courier RTO benchmarking (Bosta / Mylerz / Aramex)',
                'Priority onboarding & unit-economics audit',
              ],
        cta: t('ctaRequestAccess'),
        featured: false,
      },
    ];

    const grid = document.getElementById('pricingGrid');
    grid.textContent = '';
    for (const plan of plans) {
      grid.appendChild(
        el('div', { className: 'price-card' + (plan.featured ? ' featured' : '') }, [
          el('div', { className: 'price-top' }, [
            el('strong', { style: 'font-size:1rem', text: plan.name }),
            plan.featured ? el('span', { className: 'price-tag', text: t('mostPopular') }) : null,
          ]),
          el('div', { className: 'price-amount num' }, [
            document.createTextNode('$' + plan.price),
            el('span', { text: state.lang === 'ar' ? ' / شهرياً' : ' / mo' }),
          ]),
          el(
            'ul',
            { className: 'price-features' },
            plan.features.map((f) => el('li', { text: f }))
          ),
          el('button', {
            type: 'button',
            className: 'btn ' + (plan.featured ? 'btn-primary' : ''),
            text: plan.cta,
            onClick: () => {
              if (plan.price === 0) {
                switchTab('profit');
              } else {
                showToast(
                  state.lang === 'ar'
                    ? 'راجع README.md في المشروع لتفعيل الربط والدفع الحقيقي'
                    : 'See README.md in the project to connect live webhooks & billing'
                );
              }
            },
          }),
        ])
      );
    }

    const docs = [
      {
        title: 'MARKET_RESEARCH.md',
        desc:
          state.lang === 'ar'
            ? 'أبحاث السوق الموثّقة لشهر ديسمبر 2026، فجوات المنافسين، ومؤشرات العائد.'
            : 'Verified Dec 2026 market data, BigIdeasDB benchmarks, and competitor gaps.',
      },
      {
        title: 'LAUNCH_KIT.md',
        desc:
          state.lang === 'ar'
            ? 'منشورات إطلاق جاهزة (مصري/خليجي/إنجليزي) + رسائل Outreach + سكريبت ديمو.'
            : 'Ready-to-post launch copy (Arabic EG/GCC & English), cold emails & demo script.',
      },
      {
        title: 'REALISTIC_REVENUE_PLAN.md',
        desc:
          state.lang === 'ar'
            ? 'خريطة طريق واقعية من $0 إلى $1K → $10K → $83.3K MRR بدون وعود وهمية.'
            : 'Honest financial math from $0 to $1K → $10K → $83.3K MRR ($1M ARR).',
      },
    ];

    const gtmGrid = document.getElementById('gtmDocsGrid');
    gtmGrid.textContent = '';
    for (const d of docs) {
      gtmGrid.appendChild(
        el('div', { className: 'gtm-item' }, [
          el('h4', { className: 'num', text: d.title }),
          el('p', { text: d.desc }),
        ])
      );
    }
  }

  function renderAll() {
    applyI18n();
    renderProfit();
    renderQueue();
    renderBlacklist();
    renderTemplates();
  }

  // ---------------- Event Wiring ----------------
  function bindEvents() {
    // Market buttons
    document.querySelectorAll('.market-btn[data-market]').forEach((btn) => {
      btn.addEventListener('click', () => switchMarket(btn.getAttribute('data-market')));
    });

    // Language toggle
    document.getElementById('langToggle').addEventListener('click', () => {
      state.lang = state.lang === 'ar' ? 'en' : 'ar';
      saveState();
      renderAll();
    });

    // Print report
    document.getElementById('printReportBtn').addEventListener('click', () => {
      switchTab('profit');
      window.print();
    });

    // Tabs
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });

    // Store name
    document.getElementById('inpStoreName').addEventListener('input', (e) => {
      state.storeName = e.target.value;
      saveState();
      renderTemplates();
    });

    // Calculator inputs
    for (const [id, key, type] of INPUT_MAP) {
      const node = document.getElementById(id);
      if (!node) continue;
      node.addEventListener(type === 'bool' ? 'change' : 'input', () => {
        state.inputs[key] = type === 'bool' ? node.checked : Number(node.value);
        saveState();
        renderProfit();
        renderQueue();
      });
    }

    // Simulator sliders
    document.getElementById('simRangeRto').addEventListener('input', (e) => {
      state.simTargetRto = Number(e.target.value);
      saveState();
      renderProfit();
    });
    document.getElementById('simRangeShift').addEventListener('input', (e) => {
      state.simShiftPrepaid = Number(e.target.value);
      saveState();
      renderProfit();
    });

    // Save profile
    document.getElementById('saveProfileBtn').addEventListener('click', () => {
      const name = (state.storeName || '').trim() || preset().sampleStoreName;
      state.profiles.unshift({
        name,
        market: state.market,
        inputs: clone(state.inputs),
      });
      if (state.profiles.length > 8) state.profiles.pop();
      saveState();
      renderProfiles();
      showToast(t('toastSaved'));
    });

    // Queue filter pills
    document.querySelectorAll('#queueFilterPills .pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.queueFilter = btn.getAttribute('data-filter');
        saveState();
        renderQueue();
      });
    });

    document.getElementById('queueDialectSelect').addEventListener('change', (e) => {
      state.queueDialect = e.target.value;
      saveState();
      renderQueue();
    });

    document.getElementById('exportConfirmedBtn').addEventListener('click', exportConfirmedOrdersCsv);

    document.getElementById('clearQueueBtn').addEventListener('click', () => {
      state.orders = [];
      saveState();
      renderQueue();
    });

    // Modals
    document.getElementById('openAddOrderBtn').addEventListener('click', () => {
      document.getElementById('newOrdTotal').value = state.inputs.aov;
      document.getElementById('addOrderModal').classList.add('open');
    });

    document.getElementById('openCsvImportBtn').addEventListener('click', () => {
      document.getElementById('csvModal').classList.add('open');
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.getAttribute('data-close-modal')).classList.remove('open');
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.classList.remove('open');
      });
    });

    document.getElementById('addOrderForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.orders.unshift({
        id: document.getElementById('newOrdId').value.trim(),
        customer: document.getElementById('newOrdCustomer').value.trim(),
        phone: document.getElementById('newOrdPhone').value.trim(),
        city: document.getElementById('newOrdCity').value.trim(),
        address: document.getElementById('newOrdAddress').value.trim(),
        items: document.getElementById('newOrdItems').value.trim(),
        total: Number(document.getElementById('newOrdTotal').value) || 0,
        paymentMethod: document.getElementById('newOrdPay').value,
        priorDeliveredOrders: Number(document.getElementById('newOrdPrior').value) || 0,
        status: 'pending',
      });
      e.target.reset();
      document.getElementById('addOrderModal').classList.remove('open');
      saveState();
      renderQueue();
      showToast(t('toastSaved'));
    });

    document.getElementById('csvFileInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        document.getElementById('csvPasteArea').value = String(reader.result || '');
      };
      reader.readAsText(file, 'utf-8');
    });

    document.getElementById('csvImportConfirmBtn').addEventListener('click', () => {
      const text = document.getElementById('csvPasteArea').value;
      const added = importOrdersFromCsvText(text);
      if (added > 0) {
        document.getElementById('csvModal').classList.remove('open');
        saveState();
        renderQueue();
        showToast(`${t('toastImported')} (${added})`);
      }
    });

    // Blacklist check & add
    document.getElementById('checkPhoneBtn').addEventListener('click', () => {
      const raw = document.getElementById('checkPhoneInput').value;
      const norm = Engine.normalizePhone(raw, state.market);
      const hit = state.blacklist.find((b) => b.phone === norm);
      const resEl = document.getElementById('checkPhoneResult');
      resEl.className = 'check-result show ' + (hit ? 'blocked' : 'clean');
      resEl.textContent = hit
        ? state.lang === 'ar'
          ? `${t('checkPhoneBlocked')} (${hit.refusals || 1} مرات رفض)`
          : `${t('checkPhoneBlocked')} (${hit.refusals || 1} refusal(s))`
        : t('checkPhoneClean');
    });

    document.getElementById('addBlacklistForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = document.getElementById('blPhone').value.trim();
      const norm = Engine.normalizePhone(raw, state.market);
      if (!norm) return;
      if (!state.blacklist.some((b) => b.phone === norm)) {
        state.blacklist.unshift({
          phone: norm,
          rawPhone: raw,
          name: document.getElementById('blName').value.trim(),
          refusals: Number(document.getElementById('blRefusals').value) || 1,
          note: document.getElementById('blNote').value.trim(),
        });
      }
      e.target.reset();
      saveState();
      renderBlacklist();
      renderQueue();
      showToast(t('toastBlocked'));
    });

    document.getElementById('exportBlacklistBtn').addEventListener('click', () => {
      const rows = state.blacklist.map((b) => [b.phone, b.rawPhone || '', b.name || '', b.refusals || 1, b.note || '']);
      downloadFile(Engine.toCsv(rows, ['normalized_phone', 'raw_phone', 'name', 'refusals', 'note']), 'saficod-blacklist.csv', 'text/csv;charset=utf-8;');
      showToast(t('toastExported'));
    });

    document.getElementById('resetRulesBtn').addEventListener('click', () => {
      state.weights = clone(DEFAULT_WEIGHTS);
      saveState();
      renderBlacklist();
      renderQueue();
      showToast(t('toastSaved'));
    });

    // Templates
    document.getElementById('tplDialectSelect').addEventListener('change', (e) => {
      state.tplDialect = e.target.value;
      saveState();
      renderTemplates();
    });

    document.querySelectorAll('#tplTypePills .pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tplType = btn.getAttribute('data-tpltype');
        saveState();
        renderTemplates();
      });
    });

    document.getElementById('tplEditor').addEventListener('input', (e) => {
      if (!state.templates[state.tplDialect]) {
        state.templates[state.tplDialect] = clone(Data.DEFAULT_TEMPLATES[state.tplDialect]);
      }
      state.templates[state.tplDialect][state.tplType] = e.target.value;
      saveState();
      const sampleOrder = state.orders[0] || Data.SAMPLE_ORDERS.EG[0];
      document.getElementById('waPreviewBubble').textContent = Engine.renderTemplate(
        e.target.value,
        {
          name: sampleOrder.customer,
          order_id: sampleOrder.id,
          store_name: state.storeName || t('brandName'),
          total: fmtMoney(sampleOrder.total),
          items: sampleOrder.items,
          address: `${sampleOrder.city} — ${sampleOrder.address}`,
        }
      );
    });

    document.querySelectorAll('#tplVarChips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const editor = document.getElementById('tplEditor');
        const v = chip.getAttribute('data-var');
        const start = editor.selectionStart || editor.value.length;
        const end = editor.selectionEnd || editor.value.length;
        editor.value = editor.value.slice(0, start) + v + editor.value.slice(end);
        editor.dispatchEvent(new Event('input'));
        editor.focus();
      });
    });

    document.getElementById('copyTemplateBtn').addEventListener('click', () => {
      const txt = document.getElementById('tplEditor').value;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => showToast(t('toastCopied')));
      } else {
        showToast(t('toastCopied'));
      }
    });

    document.getElementById('resetTemplateBtn').addEventListener('click', () => {
      if (!state.templates[state.tplDialect]) state.templates[state.tplDialect] = {};
      state.templates[state.tplDialect][state.tplType] =
        Data.DEFAULT_TEMPLATES[state.tplDialect][state.tplType];
      saveState();
      renderTemplates();
      showToast(t('toastSaved'));
    });

    // Billing toggle
    document.getElementById('billMonthlyBtn').addEventListener('click', () => {
      state.billingCycle = 'monthly';
      saveState();
      renderProfit();
    });
    document.getElementById('billAnnualBtn').addEventListener('click', () => {
      state.billingCycle = 'annual';
      saveState();
      renderProfit();
    });
  }

  // Boot
  syncInputsToDom();
  bindEvents();
  switchTab(state.activeTab || 'profit');
  renderAll();
})();
