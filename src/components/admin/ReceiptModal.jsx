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

export default function ReceiptModal({ open, onClose, receipt, reopened = false }) {
  if (!receipt) return null

  const { sale, items, store } = receipt
  const total = Number(sale.total) || 0
  const discount = Number(sale.discount_amount) || 0
  const subtotal = total + discount
  const isCash = sale.payment_method === 'efectivo'
  const isVoided = sale.status === 'voided'
  const cashPaid = isCash ? Number(sale.cash_received ?? sale.total) : null
  const change = isCash ? Math.max(0, cashPaid - total) : null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Comprobante de venta"
      description={
        reopened
          ? 'Comprobante de una venta ya registrada.'
          : 'La venta se registró correctamente.'
      }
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
            Imprimir / PDF
          </Button>
        </>
      }
    >
      <div className="mx-auto w-full max-w-[340px] text-slate-900">
        <header className="text-center">
          <p className="text-lg font-bold uppercase leading-6 tracking-tight">{store.name}</p>
          {store.address ? (
            <p className="mt-1 text-[11px] leading-4 text-slate-600">{store.address}</p>
          ) : null}
          {store.whatsapp ? (
            <p className="text-[11px] leading-4 text-slate-600">WhatsApp: +{store.whatsapp}</p>
          ) : null}
        </header>

        <div className="my-3.5 border-t border-dashed border-slate-300" />

        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-xs leading-5">
          <dt className="text-slate-500">Comprobante</dt>
          <dd className="text-right font-mono font-bold tracking-wide">{saleCode(sale.id)}</dd>
          <dt className="text-slate-500">Fecha</dt>
          <dd className="text-right tabular-nums">{formatDateTime(sale.created_at)}</dd>
          <dt className="text-slate-500">Origen</dt>
          <dd className="text-right">{channelLabel(sale.channel)}</dd>
          <dt className="text-slate-500">Pago</dt>
          <dd className="text-right">{paymentLabel(sale.payment_method)}</dd>
          {sale.customer_name ? (
            <>
              <dt className="text-slate-500">Cliente</dt>
              <dd className="break-words text-right">{sale.customer_name}</dd>
            </>
          ) : null}
          {sale.payment_reference ? (
            <>
              <dt className="text-slate-500">Referencia</dt>
              <dd className="break-words text-right">{sale.payment_reference}</dd>
            </>
          ) : null}
        </dl>

        {isVoided ? (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-center text-[11px] leading-4 text-red-700">
            <p className="font-bold uppercase tracking-wide">Venta anulada</p>
            {sale.void_reason ? (
              <p className="mt-0.5 font-medium">Motivo: {sale.void_reason}</p>
            ) : null}
          </div>
        ) : null}

        <div className="my-3.5 border-t border-dashed border-slate-300" />

        <table className="w-full table-fixed text-xs">
          <caption className="sr-only">Detalle de productos vendidos</caption>
          <thead>
            <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wide text-slate-500">
              <th scope="col" className="w-8 pb-1.5 font-semibold">
                Cant.
              </th>
              <th scope="col" className="pb-1.5 font-semibold">
                Producto
              </th>
              <th scope="col" className="w-[80px] pb-1.5 text-right font-semibold">
                P. Unit.
              </th>
              <th scope="col" className="w-[86px] pb-1.5 text-right font-semibold">
                Subtotal
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item, index) => (
              <tr key={`${item.product_name}-${index}`}>
                <td className="py-2 align-top tabular-nums">{item.quantity}</td>
                <td className="break-words py-2 pr-2 align-top font-medium leading-4">
                  {item.product_name}
                </td>
                <td className="whitespace-nowrap py-2 text-right align-top text-[10px] leading-4 tabular-nums">
                  {formatGs(item.unit_price)}
                </td>
                <td className="whitespace-nowrap py-2 text-right align-top text-[10px] font-semibold leading-4 tabular-nums">
                  {formatGs(item.unit_price * item.quantity)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="my-3.5 border-t border-dashed border-slate-300" />

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-4 text-xs">
            <span className="text-slate-500">Subtotal</span>
            <span className="font-semibold tabular-nums">{formatGs(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between gap-4 text-xs">
            <span className="text-slate-500">Descuento</span>
            <span className="font-semibold tabular-nums">
              {discount > 0 ? `- ${formatGs(discount)}` : formatGs(0)}
            </span>
          </div>
          <div className="flex items-end justify-between gap-4 pt-2">
            <span className="pb-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Total a pagar
            </span>
            <span className="text-2xl font-bold leading-7 tracking-tight tabular-nums">
              {formatGs(total)}
            </span>
          </div>
        </div>

        {isCash ? (
          <dl className="mt-3 space-y-1 border-t border-dashed border-slate-300 pt-3 text-xs">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Abonado</dt>
              <dd className="font-semibold tabular-nums">{formatGs(cashPaid)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Vuelto</dt>
              <dd className="font-semibold tabular-nums">{formatGs(change)}</dd>
            </div>
          </dl>
        ) : null}

        <div className="mt-4 border-t border-dashed border-slate-300 pt-3">
          <p className="text-center text-[11px] leading-4 text-slate-500">
            ¡Gracias por su compra! — Comprobante no fiscal
          </p>
        </div>
      </div>
    </Modal>
  )
}
