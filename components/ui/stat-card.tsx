export function StatCard({ label, value, variant = 'neutral' }: { label: string; value: string; variant?: 'positive' | 'negative' | 'neutral' }) {
  const variantClass = variant === 'positive' ? 'border-ledger-green' : variant === 'negative' ? 'border-red-500' : 'border-black/20'
  return (
    <article className={`panel rounded-xl p-8 ${variantClass}`}>
      <p className="text-base font-medium text-ledger-muted">{label}</p>
      <p className="text-2xl font-semibold text-ledger-text mt-3">{value}</p>
    </article>
  );
}
