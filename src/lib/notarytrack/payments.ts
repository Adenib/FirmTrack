// Pure helpers for money the firm received directly. Shared with the screens.

export type PaymentMethod = 'bank_transfer' | 'cash' | 'pos' | 'cheque' | 'other'

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  bank_transfer: 'Bank transfer', cash: 'Cash', pos: 'POS', cheque: 'Cheque', other: 'Other',
}

const cents = (n: number) => Math.round(Number(n) * 100)

// Reversals are negative rows, so the sum is what the firm actually holds.
export function paidTotal(payments: { amount: number }[]): number {
  return payments.reduce((sum, p) => sum + cents(p.amount), 0) / 100
}

export function balanceDue(fee: number, payments: { amount: number }[], waived: boolean): number {
  return waived ? 0 : Math.max(0, cents(fee) - cents(paidTotal(payments))) / 100
}

// Payments are never edited or deleted, so numbering them in the order they
// were recorded gives each receipt a stable number.
export function withReceiptNumbers<T extends { id: string; amount: number; reverses_id: string | null }>(
  reference: string,
  payments: T[] // oldest first
) {
  const reversed = new Set(payments.map((p) => p.reverses_id).filter(Boolean))
  let n = 0
  return payments.map((p) => ({
    ...p,
    receipt_number: p.reverses_id ? null : `${reference}-R${++n}`,
    reversed: reversed.has(p.id),
  }))
}
