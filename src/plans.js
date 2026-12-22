// The same ids must be created in App Store Connect, in one subscription group
export const PLANS = [
  { id: 'com.marik.lingualens.pro.year', labelKey: 'planYear', months: 12 },
  { id: 'com.marik.lingualens.pro.quarter', labelKey: 'planQuarter', months: 3 },
  { id: 'com.marik.lingualens.pro.month', labelKey: 'planMonth', months: 1 },
  { id: 'com.marik.lingualens.pro.week', labelKey: 'planWeek', months: 12 / 52 },
];

// Savings against paying monthly, counted from real prices
export function withSavings(plans) {
  const month = plans.find((p) => p.months === 1);
  return plans.map((p) => ({
    ...p,
    save: month?.value && p.months > 1 && p.value ? Math.max(0, Math.floor((1 - p.value / p.months / month.value) * 100)) : 0,
  }));
}
