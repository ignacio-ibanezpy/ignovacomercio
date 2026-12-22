import { useId } from 'react'
import { CalendarDays } from 'lucide-react'
import { DATE_PRESETS, getPresetRange } from '../../lib/periods'
import Field from '../ui/Field'
import { inputClass } from '../ui/formStyles'

export default function DateRangeFilter({ preset, fromKey, toKey, onChange, error = '' }) {
  const id = useId().replace(/:/g, '')

  function selectPreset(value) {
    onChange(getPresetRange(value))
  }

  function changeFrom(value) {
    onChange({ preset: 'custom', fromKey: value, toKey })
  }

  function changeTo(value) {
    onChange({ preset: 'custom', fromKey, toKey: value })
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
            <CalendarDays aria-hidden="true" className="size-3.5" />
            Período
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Rangos rápidos">
            {DATE_PRESETS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={preset === option.value}
                onClick={() => selectPreset(option.value)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                  preset === option.value
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:flex sm:items-end">
          <Field label="Desde" htmlFor={`${id}-from`} className="min-w-0 sm:w-40">
            <input
              id={`${id}-from`}
              type="date"
              value={fromKey}
              max={toKey || undefined}
              onChange={(event) => changeFrom(event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Hasta" htmlFor={`${id}-to`} className="min-w-0 sm:w-40">
            <input
              id={`${id}-to`}
              type="date"
              value={toKey}
              min={fromKey || undefined}
              onChange={(event) => changeTo(event.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-xs font-medium text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  )
}
