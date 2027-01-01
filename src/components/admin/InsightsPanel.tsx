import { useMemo } from 'react';
import { formatINR } from '../../lib/imageUtils';
import { computeStoreInsights } from '../../lib/insights';
import type { OrderDTO } from '../../types/store';

function shortDay(day: string): string {
  return new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function InsightsPanel({ orders }: { orders: OrderDTO[] }) {
  const insights = useMemo(() => computeStoreInsights(orders, new Date(), 30), [orders]);
  const peakDaily = Math.max(1, ...insights.dailyRevenue.map((entry) => entry.revenue));

  const cards = [
    {
      label: 'Sales, last 30 days',
      value: String(insights.sales),
      hint: `${insights.placed} placed, ${insights.cancelledPercent}% cancelled`,
    },
    {
      label: 'Revenue, last 30 days',
      value: formatINR(insights.revenue),
      hint: 'Every order that was not cancelled, including delivery and gift wrap',
    },
    {
      label: 'Average order',
      value: formatINR(insights.averageOrderValue),
      hint: 'Revenue divided by the number of sales',
    },
    {
      label: 'Repeat customers',
      value: `${insights.repeatCustomerPercent}%`,
      hint: `${insights.customers} customers so far, matched by phone number`,
    },
    {
      label: 'Orders using a code',
      value: `${insights.couponPercent}%`,
      hint: `${formatINR(insights.couponDiscount)} given in discounts`,
    },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#141715]">Shop Insights</h1>
        <p className="text-xs text-[#141715]/65 mt-1">
          Worked out from your orders. Cancelled orders are left out of revenue. Figures update when you reopen this tab.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((card) => (
          <div key={card.label} className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#141715]/55">{card.label}</div>
            <div className="font-display text-2xl font-semibold text-[#141715] mt-2 tabular-nums">{card.value}</div>
            <div className="text-xs text-[#141715]/60 mt-1">{card.hint}</div>
          </div>
        ))}
      </div>

      <section className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5">
        <h2 className="font-display text-xl font-semibold text-[#141715]">Revenue, last 14 days</h2>
        <div className="mt-4 flex items-end gap-1.5 h-44" role="img" aria-label="Daily revenue for the last 14 days">
          {insights.dailyRevenue.map((entry) => (
            <div key={entry.day} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1">
              <div
                className="w-full rounded-t bg-[#0B3B2B]/80"
                style={{ height: `${Math.max(2, Math.round((entry.revenue / peakDaily) * 100))}%` }}
                title={`${shortDay(entry.day)}: ${formatINR(entry.revenue)} from ${entry.orders} ${entry.orders === 1 ? 'order' : 'orders'}`}
              />
              <span className="text-[10px] text-[#141715]/55 whitespace-nowrap">{shortDay(entry.day).split(' ')[0]}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5">
        <h2 className="font-display text-xl font-semibold text-[#141715]">Best sellers, last 30 days</h2>
        {insights.topProducts.length === 0 ? (
          <p className="text-xs text-[#141715]/60 mt-3">No sales in the last 30 days yet.</p>
        ) : (
          <table className="w-full mt-3 text-sm">
            <thead>
              <tr className="text-left text-xs text-[#141715]/55">
                <th className="py-2 font-semibold">Product</th>
                <th className="py-2 font-semibold text-right">Flacons sold</th>
                <th className="py-2 font-semibold text-right">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {insights.topProducts.map((product) => (
                <tr key={product.productName} className="border-t border-[#141715]/10">
                  <td className="py-2 text-[#141715]">{product.productName}</td>
                  <td className="py-2 text-right tabular-nums">{product.units}</td>
                  <td className="py-2 text-right tabular-nums">{formatINR(product.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
