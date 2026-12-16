import { describe, expect, it } from 'vitest';
import {
  buildCsvString,
  calculateBreakEven,
  calculateCommission,
  calculateConversionRate,
  calculateCpc,
  calculateCpm,
  calculateCtr,
  calculateFreelanceRate,
  calculateMarkup,
  calculateProfitMargin,
  calculateRevenue,
  calculateRoas,
  calculateRoi,
  calculateSalary
} from '../../src/engines/business-calculators';

describe('M5.5 business calculators', () => {
  it('computes break-even units, revenue, target profit, and non-viable cases', () => {
    const res = calculateBreakEven(10000, 30, 50, 5000);
    expect(res.viable).toBe(true);
    expect(res.contributionMargin).toBe(20);
    expect(res.breakEvenUnits).toBe(500);
    expect(res.breakEvenRevenue).toBeCloseTo(25000, 2);
    expect(res.targetProfitUnits).toBe(750);

    const nonViable = calculateBreakEven(10000, 60, 50);
    expect(nonViable.viable).toBe(false);
  });

  it('computes flat and tiered progressive commissions with bonus', () => {
    const tiered = calculateCommission(
      100000,
      3000,
      'tiered',
      8,
      [
        { upTo: 25000, ratePct: 5 },
        { upTo: 75000, ratePct: 8 },
        { upTo: null, ratePct: 12 }
      ],
      80000,
      1500
    );
    // 25k*5% (1250) + 50k*8% (4000) + 25k*12% (3000) = 8250
    expect(tiered.commissionEarned).toBeCloseTo(8250, 2);
    expect(tiered.bonusEarned).toBe(1500);
    expect(tiered.totalCompensation).toBeCloseTo(12750, 2);

    const flat = calculateCommission(50000, 2000, 'flat', 10, [], 60000, 1000);
    expect(flat.commissionEarned).toBe(5000);
    expect(flat.bonusEarned).toBe(0);
    expect(flat.totalCompensation).toBe(7000);
  });

  it('computes conversion rate, CPC, CPM, CTR, and ROAS accurately', () => {
    const cvr = calculateConversionRate(10000, 250, 80);
    expect(cvr.ratePct).toBeCloseTo(2.5, 4);
    expect(cvr.totalRevenue).toBe(20000);
    expect(cvr.revenuePerVisitor).toBeCloseTo(2, 4);

    const cpc = calculateCpc(1000, 500, 25, 4000);
    expect(cpc.cpc).toBeCloseTo(2, 4);
    expect(cpc.cpa).toBeCloseTo(40, 4);
    expect(cpc.roas).toBeCloseTo(4, 4);

    const cpm = calculateCpm('cpm', 1200, 200000, 0);
    expect(cpm.cpm).toBeCloseTo(6, 4);
    const cpmCost = calculateCpm('cost', 0, 500000, 8);
    expect(cpmCost.adSpend).toBeCloseTo(4000, 4);
    const cpmImp = calculateCpm('impressions', 2000, 0, 5);
    expect(cpmImp.impressions).toBe(400000);

    const ctr = calculateCtr(50000, 1500, 750);
    expect(ctr.ctrPct).toBeCloseTo(3, 4);
    expect(ctr.effectiveCpc).toBeCloseTo(0.5, 4);

    const roas = calculateRoas(2000, 10000, 50);
    expect(roas.roasRatio).toBeCloseTo(5, 4);
    expect(roas.breakEvenRoas).toBeCloseTo(2, 4);
    expect(roas.netProfitAfterCogs).toBeCloseTo(3000, 2);
  });

  it('computes freelance rate, markup, profit margin, revenue, ROI, and salary', () => {
    const fr = calculateFreelanceRate(75000, 10000, 25, 50, 20, 0);
    // (75000 / 0.75 + 10000) / 1000 = 110000 / 1000 = 110
    expect(fr.hourlyRate).toBeCloseTo(110, 2);
    expect(fr.dayRate).toBeCloseTo(880, 2);

    const mk = calculateMarkup(50, 'by-markup', 100, 0);
    expect(mk.sellingPrice).toBeCloseTo(100, 2);
    expect(mk.grossMarginPct).toBeCloseTo(50, 2);

    const pm = calculateProfitMargin(60, 100, 15);
    expect(pm.grossMarginPct).toBeCloseTo(40, 2);
    expect(pm.netMarginPct).toBeCloseTo(25, 2);
    expect(pm.markupPct).toBeCloseTo(66.6667, 2);

    const rev = calculateRevenue(100, 50, 10, 10, 'monthly');
    // gross=5000, disc=500, net=4500, tax=450, total=4950, arr=54000
    expect(rev.netRevenue).toBeCloseTo(4500, 2);
    expect(rev.totalBilled).toBeCloseTo(4950, 2);
    expect(rev.annualizedNet).toBeCloseTo(54000, 2);

    const roi = calculateRoi(10000, 14400, 0, 2);
    expect(roi.roiPct).toBeCloseTo(44, 2);
    expect(roi.annualizedRoiPct).toBeCloseTo(20, 2);

    const sal = calculateSalary(50, 'hourly', 40, 52, 20);
    expect(sal.annualGross).toBeCloseTo(104000, 2);
    expect(sal.annualNet).toBeCloseTo(83200, 2);
  });

  it('escapes CSV values cleanly', () => {
    const csv = buildCsvString(['Item', 'Amount'], [['Design, "Pro"', '$1,200.00']]);
    expect(csv).toBe('Item,Amount\n"Design, ""Pro""","$1,200.00"');
  });
});
