import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { MessageCircle, Minus, Plus, ShoppingCart, Trash2, X } from 'lucide-react'
import { formatGs } from '../../lib/format'
import { buildWhatsAppOrderMessage, buildWhatsAppOrderUrl } from '../../lib/storefront'
import Alert from '../ui/Alert'
import Button from '../ui/Button'
import Field from '../ui/Field'
import { inputClass } from '../ui/formStyles'

export default function CartDrawer({
  open,
  onClose,
  storeName,
  whatsapp,
  items,
  count,
  total,
  customerName,
  onCustomerNameChange,
  onIncrement,
  onDecrement,
  onRemove,
}) {
  useEffect(() => {
    if (!open) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose?.()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, onClose])

  if (!open) return null

  const message = buildWhatsAppOrderMessage({
    storeName,
    items,
    total,
    customerName,
  })
  const whatsappUrl = buildWhatsAppOrderUrl(whatsapp, message)
  const canSend = items.length > 0 && Boolean(whatsappUrl)

  function handleBackdropMouseDown(event) {
    if (event.target === event.currentTarget) onClose?.()
  }

  function handleSend() {
    if (!whatsappUrl) return
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer')
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[2px]"
      onMouseDown={handleBackdropMouseDown}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Carrito de compras"
        className="flex h-full w-full max-w-md flex-col overflow-hidden bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-6">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">Tu pedido</h2>
            <p className="mt-1 text-sm text-slate-500" aria-live="polite">
              {count} {count === 1 ? 'unidad' : 'unidades'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carrito"
            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {items.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 px-4 py-12 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <ShoppingCart aria-hidden="true" className="size-5" />
              </span>
              <p className="mt-3 text-sm font-semibold text-slate-800">Tu carrito está vacío</p>
              <p className="mt-1 max-w-[240px] text-xs leading-5 text-slate-500">
                Agregá productos del catálogo para armar tu pedido por WhatsApp.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <ul className="divide-y divide-slate-100">
                {items.map((item) => (
                  <li key={item.product_id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatGs(item.sale_price)} c/u
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemove(item.product_id)}
                        aria-label={`Quitar ${item.name} del carrito`}
                        className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-red-600"
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-3">
                      <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white">
                        <button
                          type="button"
                          onClick={() => onDecrement(item.product_id)}
                          aria-label={`Restar una unidad de ${item.name}`}
                          className="rounded-l-xl p-2 text-slate-600 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-slate-900"
                        >
                          <Minus aria-hidden="true" className="size-3.5" />
                        </button>
                        <span className="min-w-8 text-center text-sm font-semibold tabular-nums text-slate-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onIncrement(item.product_id)}
                          disabled={item.quantity >= item.stock}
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

              <Field
                label="Tu nombre (opcional)"
                htmlFor="storefront-customer"
                hint="Se incluye en el mensaje para que el negocio sepa quién hace el pedido."
              >
                <input
                  id="storefront-customer"
                  type="text"
                  value={customerName}
                  onChange={(event) => onCustomerNameChange(event.target.value)}
                  placeholder="Ej: Ana Pérez"
                  maxLength={120}
                  className={inputClass}
                />
              </Field>

              {!whatsappUrl ? (
                <Alert tone="error">
                  Esta tienda todavía no tiene un número de WhatsApp configurado. Podés
                  contactarla por otro medio.
                </Alert>
              ) : null}
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-5 sm:px-6">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-sm font-semibold text-slate-700">Total</span>
            <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900">
              {formatGs(total)}
            </span>
          </div>

          <Button
            variant="accent"
            size="lg"
            onClick={handleSend}
            disabled={!canSend}
            className="mt-4 w-full"
          >
            <MessageCircle aria-hidden="true" className="size-4" />
            Enviar pedido por WhatsApp
          </Button>
          <p className="mt-3 text-center text-xs leading-5 text-slate-500">
            Se abre WhatsApp con el pedido listo para enviar. No se registra ninguna venta en la
            tienda.
          </p>
        </div>
      </aside>
    </div>,
    document.body,
  )
}
