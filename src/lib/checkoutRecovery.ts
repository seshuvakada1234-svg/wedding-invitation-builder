type GatewayPayment = { id: string; status: string; amount: string | number; currency: string };
type GatewayOrder = { status: string; amount: string | number; currency: string };

// Only reopen the *same* order, and only when the gateway shows no unresolved attempt.
export function classifyCheckoutRecovery(order: GatewayOrder, payments: GatewayPayment[], expectedAmount: number) {
  const captured = payments.find(p =>
    p.status === 'captured' && Number(p.amount) === expectedAmount && p.currency === 'INR'
  );
  if (captured) return { state: 'captured' as const, paymentId: captured.id };
  if ((order.status === 'created' || order.status === 'attempted') &&
      Number(order.amount) === expectedAmount && order.currency === 'INR' &&
      payments.every(p => p.status === 'failed')) {
    return { state: 'reopen' as const };
  }
  return { state: 'pending' as const };
}

export function selectEditorSnapshot<T>(draft: T | undefined, published: T | undefined, fallback: T, hasPendingChanges: boolean): T {
  return (hasPendingChanges ? draft ?? published : published ?? draft) ?? fallback;
}
