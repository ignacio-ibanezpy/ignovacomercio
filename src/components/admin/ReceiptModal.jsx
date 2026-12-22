import { Printer } from 'lucide-react'
import {
  channelLabel,
  formatDateTime,
  formatGs,
  paymentLabel,
  saleCode,
} from '../../lib/format'
import Button from '../ui/Button'
import Modal from '../ui/Modal'

export default function ReceiptModal({ open, onClose, receipt }) {
  if (!receipt) return null

  const { sale, items, store } = receipt

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ticket de venta"
      description="La venta se registró correctamente."
      size="sm"
      panelClassName="receipt-print-area"
      headerClassName="receipt-no-print"
      footerClassName="receipt-no-print"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
          <Button onClick={() => window.print()}>
            <Printer aria-hidden="true" className="size-4" />
            Imprimir ticket
          </Button>
        </>
      }
    >
      <div className="text-slate-900">
        <div className="text-center">
          <p className="text-base font-bold tracking-tight">{store.name}</p>
          {store.address ? <p className="mt-1 text-xs leading-5">{store.address}</p> : null}
          {store.whatsapp ? <p className="text-xs leading-5">WhatsApp: +{store.whatsapp}</p> : null}
        </div>

        <div className="my-4 border-t border-dashed border-slate-300" />

        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <dt className="text-slate-500">Ticket</dt>
          <dd className="text-right font-mono font-semibold">{saleCode(sale.id)}</dd>
          <dt className="text-slate-500">Fecha</dt>
          <dd className="text-right tabular-nums">{formatDateTime(sale.created_at)}</dd>
          <dt className="text-slate-500">Canal</dt>
          <dd className="text-right">{channelLabel(sale.channel)}</dd>
          <dt className="text-slate-500">Pago</dt>
          <dd className="text-right">{paymentLabel(sale.payment_method)}</dd>
          {sale.customer_name ? (
            <>
              <dt className="text-slate-500">Cliente</dt>
              <dd className="text-right">{sale.customer_name}</dd>
            </>
          ) : null}
        </dl>

        <div className="my-4 border-t border-dashed border-slate-300" />

        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
              <th scope="col" className="w-10 pb-2 font-medium">
                Cant.
              </th>
              <th scope="col" className="pb-2 font-medium">
                Producto
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Subtotal
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item, index) => (
              <tr key={`${item.product_name}-${index}`}>
                <td className="py-2 align-top tabular-nums">{item.quantity}</td>
                <td className="py-2 pr-2 align-top">
                  <p className="font-medium">{item.product_name}</p>
                  <p className="text-[11px] text-slate-500">{formatGs(item.unit_price)} c/u</p>
                </td>
                <td className="py-2 text-right align-top tabular-nums">
                  {formatGs(item.unit_price * item.quantity)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="my-4 border-t border-dashed border-slate-300" />

        <div className="flex items-baseline justify-between gap-4">
          <span className="text-sm font-semibold">Total</span>
          <span className="text-xl font-bold tabular-nums">{formatGs(sale.total)}</span>
        </div>

        <p className="mt-6 text-center text-[11px] text-slate-500">Gracias por su compra</p>
      </div>
    </Modal>
  )
}
