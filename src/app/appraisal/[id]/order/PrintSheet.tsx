// The parts-counter sheet, visible only on paper: white, VIN big at the top, table, signature line.
import { formatPrice } from "@/components/format";
import type { Order } from "@/lib/order/order";
import { FITMENT, fitmentBanner, hasDemoData, partName } from "./orderView";

const COLUMNS = ["#", "Part", "Part number", "Brand", "Supplier", "Fitment", "Qty", "Unit", "Total"];
const cell = "border border-black px-2 py-1 text-left align-top";

export function PrintSheet({ order, vin, vehicle }: { order: Order; vin: string | null; vehicle: string | null }) {
  const money = (amount: number | null) => (amount === null ? "—" : formatPrice(amount, order.currency));
  return (
    <div className="hidden bg-white p-4 text-black print:block">
      <h1 className="text-xl font-bold">Parts order</h1>
      {vehicle && <p>{vehicle}</p>}
      <p className="font-mono-code my-2 text-3xl font-bold">VIN {vin ?? "not read"}</p>
      {hasDemoData(order) && <p className="font-bold">DEMO DATA: prices and part numbers are not real listings.</p>}
      <table className="mt-3 w-full border-collapse text-xs">
        <thead>
          <tr>
            {COLUMNS.map((heading) => (
              <th key={heading} scope="col" className={cell}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {order.groups.flatMap((group) =>
            group.lines.map((line) => (
              <tr key={line.needKey} className="break-inside-avoid">
                <td className={cell}>{line.line}</td>
                <td className={cell}>
                  {partName(line)} ({line.findingCode})
                </td>
                <td className={`${cell} font-mono-code`}>{line.partNumber ?? "—"}</td>
                <td className={cell}>{line.brand ?? "—"}</td>
                <td className={cell}>{line.supplier}</td>
                <td className={cell}>{FITMENT[line.fitment ?? "check"]}</td>
                <td className={cell}>{line.qty}</td>
                <td className={cell}>{money(line.unitPrice)}</td>
                <td className={cell}>{money(line.extPrice)}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
      <p className="mt-3 font-bold">
        Total of priced parts: {money(order.total)} {order.currency}
        {order.unpricedCount > 0 && ` (${order.unpricedCount} without a price)`}
      </p>
      <p className="mt-2">{fitmentBanner(vin)}</p>
      <p className="mt-12">Checked by ______________________</p>
    </div>
  );
}
