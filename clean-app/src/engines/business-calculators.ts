export function formatMoney(value: number, currency: string): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (/^[A-Z]{3}$/.test(currency)) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' }).format(safe).replace(/[^\S\r\n]+/g, ' ');
  }
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return `${sign}${currency}${abs}`;
}

// =============================================================================
// 13 Business Calculator Pure Functions
// =============================================================================

export interface BreakEvenResult {
  viable: boolean;
  contributionMargin: number;
  contributionMarginRatioPct: number;
  breakEvenUnits: number;
  breakEvenRevenue: number;
  targetProfitUnits: number;
  targetProfitRevenue: number;
  scenarios: Array<{ units: number; revenue: number; totalCost: number; profit: number; marginPct: number }>;
}

export function calculateBreakEven(
  fixedCosts: number,
  variableCostPerUnit: number,
  pricePerUnit: number,
  targetProfit = 0
): BreakEvenResult {
  const fc = Math.max(0, fixedCosts);
  const vc = Math.max(0, variableCostPerUnit);
  const price = Math.max(0, pricePerUnit);
  const tp = Math.max(0, targetProfit);
  const cm = price - vc;
  const cmRatio = price > 0 ? (cm / price) * 100 : 0;
  const viable = cm > 0;
  const exactBe = viable ? fc / cm : 0;
  const breakEvenUnits = viable ? Math.ceil(exactBe) : 0;
  const breakEvenRevenue = viable ? exactBe * price : 0;
  const targetProfitUnits = viable ? Math.ceil((fc + tp) / cm) : 0;
  const targetProfitRevenue = viable ? targetProfitUnits * price : 0;
  const baseUnits = viable && breakEvenUnits > 0 ? breakEvenUnits : 100;
  const factors = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
  const scenarios = factors.map((f) => {
    const units = Math.max(1, Math.round(baseUnits * f));
    const revenue = units * price;
    const totalCost = fc + units * vc;
    const profit = revenue - totalCost;
    const marginPct = revenue > 0 ? (profit / revenue) * 100 : 0;
    return { units, revenue, totalCost, profit, marginPct };
  });
  return {
    viable,
    contributionMargin: cm,
    contributionMarginRatioPct: cmRatio,
    breakEvenUnits,
    breakEvenRevenue,
    targetProfitUnits,
    targetProfitRevenue,
    scenarios
  };
}

export interface CommissionTier {
  upTo: number | null;
  ratePct: number;
}

export function calculateCommission(
  salesAmount: number,
  baseSalary: number,
  mode: 'flat' | 'tiered',
  flatRatePct: number,
  tiers: CommissionTier[],
  bonusThreshold = 0,
  bonusAmount = 0
) {
  const sales = Math.max(0, salesAmount);
  const base = Math.max(0, baseSalary);
  const tierRows: Array<{ label: string; ratePct: number; salesInTier: number; commission: number }> = [];
  let commissionEarned = 0;

  if (mode === 'flat') {
    const rate = Math.max(0, flatRatePct);
    commissionEarned = sales * (rate / 100);
    tierRows.push({ label: 'All Sales', ratePct: rate, salesInTier: sales, commission: commissionEarned });
  } else {
    let prev = 0;
    for (const tier of tiers) {
      const cap = tier.upTo === null ? Infinity : Math.max(prev, tier.upTo);
      const slice = Math.max(0, Math.min(sales, cap) - prev);
      const comm = slice * (Math.max(0, tier.ratePct) / 100);
      commissionEarned += comm;
      tierRows.push({
        label: cap === Infinity ? `${prev.toLocaleString()}+` : `${prev.toLocaleString()} – ${cap.toLocaleString()}`,
        ratePct: tier.ratePct,
        salesInTier: slice,
        commission: comm
      });
      prev = cap;
      if (cap === Infinity) break;
    }
  }

  const bonusEarned = bonusThreshold > 0 && sales >= bonusThreshold ? Math.max(0, bonusAmount) : 0;
  const totalCompensation = base + commissionEarned + bonusEarned;
  const effectiveRatePct = sales > 0 ? ((commissionEarned + bonusEarned) / sales) * 100 : 0;
  return { commissionEarned, bonusEarned, totalCompensation, effectiveRatePct, tierRows };
}

export function calculateConversionRate(visitors: number, conversions: number, avgOrderValue: number) {
  const v = Math.max(0, visitors);
  const c = Math.max(0, conversions);
  const aov = Math.max(0, avgOrderValue);
  const ratePct = v > 0 ? (c / v) * 100 : 0;
  const visitorsPerConversion = c > 0 ? v / c : 0;
  const totalRevenue = c * aov;
  const revenuePerVisitor = v > 0 ? totalRevenue / v : 0;
  const lifts = [0, 0.5, 1, 2, 3, 5];
  const scenarios = lifts.map((lift) => {
    const projectedRatePct = Math.min(100, ratePct + lift);
    const projectedConversions = Math.round((v * projectedRatePct) / 100);
    const projectedRevenue = projectedConversions * aov;
    return {
      liftLabel: lift === 0 ? 'Current' : `+${lift}% CR`,
      projectedRatePct,
      projectedConversions,
      projectedRevenue,
      incrementalRevenue: projectedRevenue - totalRevenue
    };
  });
  return { ratePct, visitorsPerConversion, totalRevenue, revenuePerVisitor, scenarios };
}

export function calculateCpc(adSpend: number, clicks: number, conversions = 0, revenue = 0) {
  const spend = Math.max(0, adSpend);
  const clk = Math.max(0, clicks);
  const conv = Math.max(0, conversions);
  const rev = Math.max(0, revenue);
  const cpc = clk > 0 ? spend / clk : 0;
  const clicksPer100 = cpc > 0 ? 100 / cpc : 0;
  const cpa = conv > 0 ? spend / conv : 0;
  const convRatePct = clk > 0 ? (conv / clk) * 100 : 0;
  const roas = spend > 0 ? rev / spend : 0;
  const factors = [0.6, 0.8, 1, 1.2, 1.4];
  const scenarios = factors.map((f) => {
    const testCpc = cpc * f;
    const estClicks = testCpc > 0 ? Math.round(spend / testCpc) : 0;
    const estConv = Math.round(estClicks * (convRatePct / 100));
    return {
      label: f === 1 ? 'Current' : `${Math.round((f - 1) * 100)}% CPC`,
      cpc: testCpc,
      estClicks,
      estConv,
      estCpa: estConv > 0 ? spend / estConv : 0
    };
  });
  return { cpc, clicksPer100, cpa, convRatePct, roas, scenarios };
}

export function calculateCpm(
  solveFor: 'cpm' | 'cost' | 'impressions',
  adSpend: number,
  impressions: number,
  cpmRate: number
) {
  const spend = Math.max(0, adSpend);
  const imp = Math.max(0, impressions);
  const rate = Math.max(0, cpmRate);
  let finalSpend = spend;
  let finalImp = imp;
  let finalCpm = rate;
  if (solveFor === 'cpm') {
    finalCpm = imp > 0 ? (spend / imp) * 1000 : 0;
  } else if (solveFor === 'cost') {
    finalSpend = (imp / 1000) * rate;
  } else {
    finalImp = rate > 0 ? Math.round((spend / rate) * 1000) : 0;
  }
  const costPerImpression = finalImp > 0 ? finalSpend / finalImp : 0;
  const impressionsPerDollar = finalSpend > 0 ? finalImp / finalSpend : 0;
  const scales = [10_000, 50_000, 100_000, 250_000, 500_000, 1_000_000].map((qty) => ({
    impressions: qty,
    cost: (qty / 1000) * finalCpm,
    dailyBudget30d: ((qty / 1000) * finalCpm) / 30
  }));
  return {
    adSpend: finalSpend,
    impressions: finalImp,
    cpm: finalCpm,
    costPerImpression,
    impressionsPerDollar,
    scales
  };
}

export function calculateCtr(impressions: number, clicks: number, adSpend = 0) {
  const imp = Math.max(0, impressions);
  const clk = Math.max(0, clicks);
  const spend = Math.max(0, adSpend);
  const ctrPct = imp > 0 ? (clk / imp) * 100 : 0;
  const impressionsPerClick = clk > 0 ? imp / clk : 0;
  const effectiveCpc = clk > 0 ? spend / clk : 0;
  const effectiveCpm = imp > 0 ? (spend / imp) * 1000 : 0;
  const benchmarks = [0.5, 1, 2, 3.5, 5, 8].map((pct) => {
    const estClicks = Math.round((imp * pct) / 100);
    return {
      ctrPct: pct,
      estClicks,
      estCpc: estClicks > 0 ? spend / estClicks : 0,
      clickDelta: estClicks - clk
    };
  });
  return { ctrPct, impressionsPerClick, effectiveCpc, effectiveCpm, benchmarks };
}

export function calculateFreelanceRate(
  targetNetIncome: number,
  annualExpenses: number,
  taxRatePct: number,
  weeksPerYear: number,
  billableHoursPerWeek: number,
  profitBufferPct = 10
) {
  const net = Math.max(0, targetNetIncome);
  const exp = Math.max(0, annualExpenses);
  const taxDivisor = Math.max(0.05, 1 - Math.min(95, Math.max(0, taxRatePct)) / 100);
  const preTaxIncomeNeeded = net / taxDivisor;
  const grossRevenueNeeded = (preTaxIncomeNeeded + exp) * (1 + Math.max(0, profitBufferPct) / 100);
  const weeks = Math.max(1, weeksPerYear);
  const hoursWk = Math.max(1, billableHoursPerWeek);
  const annualHours = weeks * hoursWk;
  const hourlyRate = grossRevenueNeeded / annualHours;
  const dayRate = hourlyRate * 8;
  const weeklyRate = hourlyRate * hoursWk;
  const monthlyRetainer = grossRevenueNeeded / 12;
  const scenarios = [15, 20, 25, 28, 32, 36, 40].map((h) => ({
    hoursPerWeek: h,
    annualHours: h * weeks,
    hourlyRate: grossRevenueNeeded / (h * weeks),
    dayRate: (grossRevenueNeeded / (h * weeks)) * 8
  }));
  return {
    grossRevenueNeeded,
    taxReserve: preTaxIncomeNeeded - net,
    annualHours,
    hourlyRate,
    dayRate,
    weeklyRate,
    monthlyRetainer,
    scenarios
  };
}

export function calculateMarkup(cost: number, mode: 'by-markup' | 'by-price', markupPctInput: number, priceInput: number) {
  const c = Math.max(0, cost);
  let sellingPrice = Math.max(0, priceInput);
  let markupPct = markupPctInput;
  if (mode === 'by-markup') {
    sellingPrice = c * (1 + markupPct / 100);
  } else {
    markupPct = c > 0 ? ((sellingPrice - c) / c) * 100 : 0;
  }
  const profit = sellingPrice - c;
  const grossMarginPct = sellingPrice > 0 ? (profit / sellingPrice) * 100 : 0;
  const multiplier = c > 0 ? sellingPrice / c : 0;
  const tiers = [15, 25, 33.33, 50, 75, 100, 150, 200].map((m) => {
    const sp = c * (1 + m / 100);
    const pr = sp - c;
    return { markupPct: m, sellingPrice: sp, profit: pr, grossMarginPct: sp > 0 ? (pr / sp) * 100 : 0 };
  });
  return { sellingPrice, profit, markupPct, grossMarginPct, multiplier, tiers };
}

export function calculateProfitMargin(cost: number, revenue: number, operatingExpenses = 0) {
  const c = Math.max(0, cost);
  const rev = Math.max(0, revenue);
  const opex = Math.max(0, operatingExpenses);
  const grossProfit = rev - c;
  const grossMarginPct = rev > 0 ? (grossProfit / rev) * 100 : 0;
  const markupPct = c > 0 ? (grossProfit / c) * 100 : 0;
  const netProfit = grossProfit - opex;
  const netMarginPct = rev > 0 ? (netProfit / rev) * 100 : 0;
  const targetMargins = [15, 20, 30, 40, 50, 60, 75].map((m) => {
    const reqPrice = c / (1 - m / 100);
    const gp = reqPrice - c;
    return {
      targetMarginPct: m,
      requiredPrice: reqPrice,
      grossProfit: gp,
      markupPct: c > 0 ? (gp / c) * 100 : 0,
      netProfit: gp - opex
    };
  });
  return { grossProfit, grossMarginPct, markupPct, netProfit, netMarginPct, targetMargins };
}

export function calculateRevenue(
  unitPrice: number,
  unitsSold: number,
  discountPct = 0,
  taxPct = 0,
  period: 'monthly' | 'quarterly' | 'annual' = 'monthly'
) {
  const price = Math.max(0, unitPrice);
  const units = Math.max(0, unitsSold);
  const disc = Math.min(100, Math.max(0, discountPct));
  const tax = Math.max(0, taxPct);
  const grossRevenue = price * units;
  const discountAmount = grossRevenue * (disc / 100);
  const netRevenue = grossRevenue - discountAmount;
  const taxAmount = netRevenue * (tax / 100);
  const totalBilled = netRevenue + taxAmount;
  const periodFactor = period === 'monthly' ? 12 : period === 'quarterly' ? 4 : 1;
  const annualizedNet = netRevenue * periodFactor;
  const monthlyRunRate = annualizedNet / 12;
  const scenarios = [0.5, 0.75, 1, 1.25, 1.5, 2].map((f) => {
    const u = Math.round(units * f);
    const g = u * price;
    const n = g * (1 - disc / 100);
    return { units: u, grossRevenue: g, netRevenue: n, annualizedNet: n * periodFactor };
  });
  return { grossRevenue, discountAmount, netRevenue, taxAmount, totalBilled, annualizedNet, monthlyRunRate, scenarios };
}

export function calculateRoas(adSpend: number, adRevenue: number, grossMarginPct = 60) {
  const spend = Math.max(0, adSpend);
  const rev = Math.max(0, adRevenue);
  const gm = Math.max(0, grossMarginPct);
  const roasRatio = spend > 0 ? rev / spend : 0;
  const roasPct = roasRatio * 100;
  const netAdRevenue = rev - spend;
  const netProfitAfterCogs = rev * (gm / 100) - spend;
  const breakEvenRoas = gm > 0 ? 100 / gm : 0;
  const acosPct = rev > 0 ? (spend / rev) * 100 : 0;
  const tiers = [1.5, 2, 3, 4, 5, 8, 10].map((r) => {
    const rRev = spend * r;
    return {
      roas: r,
      revenue: rRev,
      netProfit: rRev * (gm / 100) - spend,
      acosPct: r > 0 ? 100 / r : 0
    };
  });
  return { roasRatio, roasPct, netAdRevenue, netProfitAfterCogs, breakEvenRoas, acosPct, tiers };
}

export function calculateRoi(initialInvestment: number, finalValue: number, additionalCosts = 0, years = 1) {
  const init = Math.max(0, initialInvestment);
  const fin = Math.max(0, finalValue);
  const extra = Math.max(0, additionalCosts);
  const yrs = Math.max(0.01, years);
  const totalCostBasis = init + extra;
  const netProfit = fin - totalCostBasis;
  const roiPct = totalCostBasis > 0 ? (netProfit / totalCostBasis) * 100 : 0;
  const annualizedRoiPct =
    totalCostBasis > 0 && fin > 0 ? (Math.pow(fin / totalCostBasis, 1 / yrs) - 1) * 100 : 0;
  const multiple = totalCostBasis > 0 ? fin / totalCostBasis : 0;
  const rate = annualizedRoiPct / 100;
  const horizons = [1, 2, 3, 5, 7, 10].map((y) => {
    const val = totalCostBasis * Math.pow(1 + rate, y);
    const gain = val - totalCostBasis;
    return { years: y, projectedValue: val, netGain: gain, cumulativeRoiPct: totalCostBasis > 0 ? (gain / totalCostBasis) * 100 : 0 };
  });
  return { totalCostBasis, netProfit, roiPct, annualizedRoiPct, multiple, horizons };
}

export type SalaryFrequency = 'hourly' | 'daily' | 'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | 'annual';

export function calculateSalary(
  amount: number,
  frequency: SalaryFrequency,
  hoursPerWeek = 40,
  weeksPerYear = 52,
  taxRatePct = 22
) {
  const amt = Math.max(0, amount);
  const hrs = Math.max(1, hoursPerWeek);
  const wks = Math.max(1, weeksPerYear);
  const tax = Math.min(95, Math.max(0, taxRatePct)) / 100;

  let annualGross = amt;
  if (frequency === 'hourly') annualGross = amt * hrs * wks;
  else if (frequency === 'daily') annualGross = amt * 5 * wks;
  else if (frequency === 'weekly') annualGross = amt * wks;
  else if (frequency === 'biweekly') annualGross = amt * (wks / 2);
  else if (frequency === 'semimonthly') annualGross = amt * 24;
  else if (frequency === 'monthly') annualGross = amt * 12;

  const annualNet = annualGross * (1 - tax);
  const periods: Array<{ key: SalaryFrequency; label: string; divisor: number }> = [
    { key: 'hourly', label: 'Hourly', divisor: hrs * wks },
    { key: 'daily', label: 'Daily', divisor: 5 * wks },
    { key: 'weekly', label: 'Weekly', divisor: wks },
    { key: 'biweekly', label: 'Bi-Weekly', divisor: wks / 2 },
    { key: 'semimonthly', label: 'Semi-Monthly', divisor: 24 },
    { key: 'monthly', label: 'Monthly', divisor: 12 },
    { key: 'annual', label: 'Annual', divisor: 1 }
  ];
  const breakdown = periods.map((p) => {
    const gross = annualGross / p.divisor;
    const net = annualNet / p.divisor;
    return { key: p.key, label: p.label, gross, tax: gross - net, net };
  });
  return { annualGross, annualNet, annualTax: annualGross - annualNet, breakdown };
}

export function buildCsvString(headers: string[], rows: Array<Array<string | number>>): string {
  const escapeCell = (cell: string | number) => {
    const str = String(cell);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
}
