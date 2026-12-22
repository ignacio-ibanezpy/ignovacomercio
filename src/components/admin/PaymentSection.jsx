import { Info } from 'lucide-react'
import { formatGs } from '../../lib/format'
import { CARD_TYPE_OPTIONS, MAX_CASH_AMOUNT, PAYMENT_OPTIONS } from '../../lib/payments'
import Field from '../ui/Field'
import { inputClass, labelClass } from '../ui/formStyles'

const QUICK_BUTTON_CLASS =
  'rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-50'

export default function PaymentSection({
  idPrefix,
  paymentMethod,
  onPaymentMethodChange,
  locked,
  cashInputValue,
  cashSummary,
  onCashChange,
  onCashQuick,
  transferReference,
  onTransferReferenceChange,
  cardType,
  onCardTypeChange,
  cardReference,
  onCardReferenceChange,
  qrReference,
  onQrReferenceChange,
}) {
  return (
    <>
      <fieldset>
        <legend className={labelClass}>Método de pago</legend>
        <div className="grid grid-cols-2 gap-2">
          {PAYMENT_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={paymentMethod === option.value}
              onClick={() => onPaymentMethodChange(option.value)}
              disabled={locked}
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

      {paymentMethod === 'efectivo' ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
          <Field label="Abona con (Gs.)" htmlFor={`${idPrefix}-cash`}>
            <input
              id={`${idPrefix}-cash`}
              type="number"
              inputMode="numeric"
              min="0"
              max={MAX_CASH_AMOUNT}
              step="1"
              value={cashInputValue}
              onChange={(event) => onCashChange(event.target.value)}
              placeholder="0"
              className={inputClass}
              disabled={locked}
            />
          </Field>

          <div
            className="mt-2 flex flex-wrap gap-2"
            role="group"
            aria-label="Montos rápidos de efectivo"
          >
            <button
              type="button"
              onClick={() => onCashQuick('exact')}
              disabled={locked}
              className={QUICK_BUTTON_CLASS}
            >
              Exacto
            </button>
            <button
              type="button"
              onClick={() => onCashQuick('50000')}
              disabled={locked}
              className={QUICK_BUTTON_CLASS}
            >
              50.000
            </button>
            <button
              type="button"
              onClick={() => onCashQuick('100000')}
              disabled={locked}
              className={QUICK_BUTTON_CLASS}
            >
              100.000
            </button>
          </div>

          <div
            className="mt-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
            aria-live="polite"
          >
            {cashSummary.valid ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                  <span>Abonado</span>
                  <span className="font-medium tabular-nums text-slate-700">
                    {formatGs(cashSummary.received)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 font-semibold text-slate-900">
                  <span>Vuelto</span>
                  <span className="tabular-nums text-emerald-700">
                    {formatGs(cashSummary.change)}
                  </span>
                </div>
              </div>
            ) : cashSummary.missing !== null && cashSummary.missing > 0 ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                  <span>Abonado</span>
                  <span className="font-medium tabular-nums text-slate-700">
                    {formatGs(cashSummary.received)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 font-semibold text-red-700">
                  <span>Falta</span>
                  <span className="tabular-nums">{formatGs(cashSummary.missing)}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs leading-5 text-slate-500">
                {cashSummary.error || 'Ingresá el monto con el que abona el cliente.'}
              </p>
            )}
          </div>
        </div>
      ) : null}

      {paymentMethod === 'transferencia' ? (
        <Field
          label="N.º de comprobante / Banco (opcional)"
          htmlFor={`${idPrefix}-transfer-ref`}
        >
          <input
            id={`${idPrefix}-transfer-ref`}
            type="text"
            value={transferReference}
            onChange={(event) => onTransferReferenceChange(event.target.value)}
            placeholder="Ej: 00123456 · Itaú"
            maxLength={80}
            className={inputClass}
            disabled={locked}
          />
        </Field>
      ) : null}

      {paymentMethod === 'tarjeta' ? (
        <div className="space-y-3">
          <fieldset>
            <legend className={labelClass}>Tipo de tarjeta</legend>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              {CARD_TYPE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={cardType === option.value}
                  onClick={() => onCardTypeChange(option.value)}
                  disabled={locked}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-slate-900 disabled:opacity-60 ${
                    cardType === option.value
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          <Field
            label="Ref. / Últimos 4 dígitos (opcional)"
            htmlFor={`${idPrefix}-card-ref`}
          >
            <input
              id={`${idPrefix}-card-ref`}
              type="text"
              value={cardReference}
              onChange={(event) => onCardReferenceChange(event.target.value)}
              placeholder="Ej: 4821"
              maxLength={40}
              className={inputClass}
              disabled={locked}
            />
          </Field>
        </div>
      ) : null}

      {paymentMethod === 'qr' ? (
        <div className="space-y-3">
          <Field label="N.º de operación (opcional)" htmlFor={`${idPrefix}-qr-ref`}>
            <input
              id={`${idPrefix}-qr-ref`}
              type="text"
              value={qrReference}
              onChange={(event) => onQrReferenceChange(event.target.value)}
              placeholder="Ej: 987654321"
              maxLength={60}
              className={inputClass}
              disabled={locked}
            />
          </Field>
          <p className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs leading-5 text-sky-900">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            Verificá que el pago por QR esté acreditado antes de confirmar la venta.
          </p>
        </div>
      ) : null}
    </>
  )
}
