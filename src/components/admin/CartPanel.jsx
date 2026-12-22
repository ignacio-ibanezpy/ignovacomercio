import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react'
import { formatGs } from '../../lib/format'
import Alert from '../ui/Alert'
import Button from '../ui/Button'
import Field from '../ui/Field'
import { inputClass, labelClass } from '../ui/formStyles'

const PAYMENT_OPTIONS = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'qr', label: 'QR' },
]

const CHANNEL_OPTIONS = [
  { value: 'pos', label: 'POS' },
  { value: 'whatsapp', label: 'WhatsApp' },
]

export default function CartPanel({
  idPrefix,
  hideTitle = false,
  items,
  count,
  total,
  customerName,
  onCustomerNameChange,
  paymentMethod,
  onPaymentMethodChange,
  channel,
  onChannelChange,
  onIncrement,
  onDecrement,
  onRemove,
  onCheckout,
  processing,
  error,
}) {
  return (
    <section
      aria-label="Carrito de venta"
      className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3">
        {hideTitle ? null : (
          <h2 className="text-base font-semibold tracking-tight text-slate-900">Carrito</h2>
        )}
        <span
          className={`text-xs font-semibold text-slate-500 ${hideTitle ? 'ml-auto' : ''}`}
          aria-live="polite"
        >
          {count} {count === 1 ? 'unidad' : 'unidades'}
        </span>
      </div>

      {items.length === 0 ? (
        <>
          <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <ShoppingCart aria-hidden="true" className="size-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-800">El carrito está vacío</p>
            <p className="mt-1 max-w-[220px] text-xs leading-5 text-slate-500">
              Tocá un producto del catálogo para agregarlo a la venta.
            </p>
          </div>
          {error ? (
            <Alert tone="error" className="mt-4">
              {error}
            </Alert>
          ) : null}
        </>
      ) : (
        <div className="mt-4 space-y-4">
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto pr-1">
            {items.map((item) => (
              <li key={item.product_id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatGs(item.sale_price)} c/u
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(item.product_id)}
                    disabled={processing}
                    aria-label={`Quitar ${item.name} del carrito`}
                    className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-red-600 disabled:opacity-40"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-3">
                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => onDecrement(item.product_id)}
                      disabled={processing}
                      aria-label={`Restar una unidad de ${item.name}`}
                      className="rounded-l-xl p-2 text-slate-600 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-slate-900 disabled:opacity-40"
                    >
                      <Minus aria-hidden="true" className="size-3.5" />
                    </button>
                    <span className="min-w-8 text-center text-sm font-semibold tabular-nums text-slate-900">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onIncrement(item.product_id)}
                      disabled={processing || item.quantity >= item.stock}
                      aria-label={`Sumar una unidad de ${item.name}`}
                      className="rounded-r-xl p-2 text-slate-600 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <Plus aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>
                  <p className="text-sm font-semibold tabular-nums text-slate-900">
                    {formatGs(item.sale_price * item.quantity)}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <Field label="Cliente (opcional)" htmlFor={`${idPrefix}-customer`}>
            <input
              id={`${idPrefix}-customer`}
              type="text"
              value={customerName}
              onChange={(event) => onCustomerNameChange(event.target.value)}
              placeholder="Nombre del cliente"
              maxLength={120}
              className={inputClass}
              disabled={processing}
            />
          </Field>

          <fieldset>
            <legend className={labelClass}>Canal de venta</legend>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              {CHANNEL_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={channel === option.value}
                  onClick={() => onChannelChange(option.value)}
                  disabled={processing}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-slate-900 disabled:opacity-60 ${
                    channel === option.value
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className={labelClass}>Método de pago</legend>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={paymentMethod === option.value}
                  onClick={() => onPaymentMethodChange(option.value)}
                  disabled={processing}
                  className={`rounded-xl border px-3 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60 ${
                    paymentMethod === option.value
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          {error ? <Alert tone="error">{error}</Alert> : null}

          <div className="flex items-baseline justify-between gap-4 border-t border-slate-100 pt-4">
            <span className="text-sm font-semibold text-slate-700">Total</span>
            <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900">
              {formatGs(total)}
            </span>
          </div>

          <Button
            variant="accent"
            size="lg"
            onClick={onCheckout}
            loading={processing}
            disabled={processing}
            className="w-full"
          >
            {processing ? 'Registrando venta...' : `Cobrar ${formatGs(total)}`}
          </Button>
          <p className="text-center text-xs leading-5 text-slate-500">
            El stock se descuenta al confirmar la venta.
          </p>
        </div>
      )}
    </section>
  )
}
