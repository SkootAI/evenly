/** Mirrors of the database enums, safe to import in the browser. */

export const SplitMode = { EQUAL: "EQUAL", EXACT: "EXACT", PERCENT: "PERCENT", SHARES: "SHARES" } as const;
export type SplitMode = (typeof SplitMode)[keyof typeof SplitMode];

export const GroupKind = { HOME: "HOME", TRIP: "TRIP", COUPLE: "COUPLE", WORK: "WORK", OTHER: "OTHER" } as const;
export type GroupKind = (typeof GroupKind)[keyof typeof GroupKind];

export const Category = {
  FOOD: "FOOD",
  GROCERIES: "GROCERIES",
  RENT: "RENT",
  UTILITIES: "UTILITIES",
  TRANSPORT: "TRANSPORT",
  TRAVEL: "TRAVEL",
  STAYS: "STAYS",
  SHOPPING: "SHOPPING",
  FUN: "FUN",
  HEALTH: "HEALTH",
  GIFTS: "GIFTS",
  OTHER: "OTHER",
} as const;
export type Category = (typeof Category)[keyof typeof Category];
