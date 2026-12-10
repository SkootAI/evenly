export type Transfer = { from: string; to: string; amountMinor: number };

/**
 * Turns net balances (positive = is owed, negative = owes) into a short list of payments
 * that settles everyone. Greedy: the biggest debtor pays the biggest creditor until one is square.
 * Deterministic for the same input.
 */
export function simplifyDebts(net: Map<string, number>): Transfer[] {
  const creditors: { id: string; amt: number }[] = [];
  const debtors: { id: string; amt: number }[] = [];
  for (const [id, amt] of net) {
    if (amt > 0) creditors.push({ id, amt });
    else if (amt < 0) debtors.push({ id, amt: -amt });
  }
  const byAmount = (a: { id: string; amt: number }, b: { id: string; amt: number }) => b.amt - a.amt || a.id.localeCompare(b.id);
  creditors.sort(byAmount);
  debtors.sort(byAmount);

  const transfers: Transfer[] = [];
  let c = 0;
  let d = 0;
  while (c < creditors.length && d < debtors.length) {
    const pay = Math.min(creditors[c].amt, debtors[d].amt);
    if (pay > 0) transfers.push({ from: debtors[d].id, to: creditors[c].id, amountMinor: pay });
    creditors[c].amt -= pay;
    debtors[d].amt -= pay;
    if (creditors[c].amt === 0) c++;
    if (debtors[d].amt === 0) d++;
  }
  return transfers;
}
