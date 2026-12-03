/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const calculateFreeViews = (price: number) => {
  if (price >= 9999) return 10000;
  if (price >= 4999) return 5000;
  if (price >= 1999) return 2000;
  if (price >= 1499) return 1500;
  if (price >= 999) return 1000;
  return 500;
};

const DEFAULT_PUBLISH_PRICES: Readonly<Record<string, number>> = Object.freeze({
  minimal: 499,
  'housewarming-south': 799,
  'kerala-wedding': 799,
  konaseema: 999,
  'kerala-envelope-reveal': 1299,
  'royal-wedding': 1499,
  'royal-emerald': 1499,
  'royal-heritage': 1499,
  'royal-rajasthani': 1499,
  'south-india': 999,
  all_access: 1999,
});

export function getPublishPrice(templateId: string, configuredPrice?: unknown): number {
  const value = typeof configuredPrice === 'number' || typeof configuredPrice === 'string'
    ? Number(configuredPrice) : NaN;
  if (Number.isFinite(value) && value >= 1 && Number.isSafeInteger(Math.round(value * 100))) {
    return Math.round(value * 100) / 100;
  }
  return Object.hasOwn(DEFAULT_PUBLISH_PRICES, templateId) ? DEFAULT_PUBLISH_PRICES[templateId] : 999;
}
