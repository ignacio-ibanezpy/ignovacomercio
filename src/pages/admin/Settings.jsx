import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Store } from 'lucide-react'
import { useAuth } from '../../context/auth'
import { supabase } from '../../lib/supabase'
import { copyText } from '../../lib/clipboard'
import { buildStorePublicUrl } from '../../lib/store'
import { isValidWhatsapp } from '../../lib/validation'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Field from '../../components/ui/Field'
import { inputClass } from '../../components/ui/formStyles'

const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/
const LIMITS = {
  name: 120,
  description: 500,
  address: 200,
  hours: 120,
  whatsapp: 15,
}

function initialValues(store) {
  return {
    name: store.name ?? '',
    description: store.description ?? '',
    whatsapp: store.whatsapp ?? '',
    address: store.address ?? '',
    hours: store.hours ?? '',
    primary_color: store.primary_color ?? '#0f172a',
  }
}

export default function Settings() {
  const { store, refreshStore } = useAuth()
  const [values, setValues] = useState(() => initialValues(store))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')
  const copyTimerRef = useRef(null)

  const publicUrl = useMemo(
    () => buildStorePublicUrl(window.location.origin, store.slug),
    [store.slug],
  )

  useEffect(
    () => () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    },
    [],
  )

  function updateField(field, value) {
    setValues((previous) => ({ ...previous, [field]: value }))
    setErrors((previous) => (previous[field] ? { ...previous, [field]: undefined } : previous))
    setFormError('')
    setSuccessMessage('')
  }

  function handleWhatsappChange(rawValue) {
    const digits = rawValue.replace(/\D/g, '')
    updateField('whatsapp', digits)
    if (digits.length > LIMITS.whatsapp) {
      setErrors((previous) => ({
        ...previous,
        whatsapp: `Usá como máximo ${LIMITS.whatsapp} dígitos, con código de país.`,
      }))
    }
  }

  async function handleCopy() {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    setCopyError('')

    try {
      await copyText(publicUrl)
      setCopied(true)
      copyTimerRef.current = setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false)
      setCopyError('No se pudo copiar automáticamente. Seleccioná el link y copialo a mano.')
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving) return

    setFormError('')
    setSuccessMessage('')

    const nextErrors = {}
    const cleanName = values.name.trim()
    const cleanDescription = values.description.trim()
    const cleanAddress = values.address.trim()
    const cleanHours = values.hours.trim()
    const cleanWhatsapp = values.whatsapp.replace(/\D/g, '')

    if (!cleanName) nextErrors.name = 'Ingresá el nombre de la tienda.'
    else if (cleanName.length > LIMITS.name) {
      nextErrors.name = `Usá ${LIMITS.name} caracteres como máximo.`
    }

    if (cleanWhatsapp.length > LIMITS.whatsapp) {
      nextErrors.whatsapp = `Usá como máximo ${LIMITS.whatsapp} dígitos, con código de país.`
    } else if (!isValidWhatsapp(cleanWhatsapp)) {
      nextErrors.whatsapp = 'Ingresá entre 8 y 15 dígitos, sin + ni espacios. Ej: 595981123456.'
    }

    if (cleanDescription.length > LIMITS.description) {
      nextErrors.description = `Usá ${LIMITS.description} caracteres como máximo.`
    }
    if (cleanAddress.length > LIMITS.address) {
      nextErrors.address = `Usá ${LIMITS.address} caracteres como máximo.`
    }
    if (cleanHours.length > LIMITS.hours) {
      nextErrors.hours = `Usá ${LIMITS.hours} caracteres como máximo.`
    }

    if (!COLOR_PATTERN.test(values.primary_color)) {
      nextErrors.primary_color = 'Elegí un color válido.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setErrors({})
    setSaving(true)

    try {
      const payload = {
        name: cleanName,
        description: cleanDescription || null,
        whatsapp: cleanWhatsapp || null,
        address: cleanAddress || null,
        hours: cleanHours || null,
        primary_color: values.primary_color,
      }

      const { data, error } = await supabase
        .from('stores')
        .update(payload)
        .eq('id', store.id)
        .select('*')
        .single()

      if (error) {
        if (error.code === '23514') {
          setFormError('Revisá los datos: hay un valor fuera de los límites permitidos.')
        } else if (error.code === '42501') {
          setFormError('No tenés permiso para editar esta tienda.')
        } else {
          setFormError('No se pudieron guardar los cambios. Revisá tu conexión e intentá de nuevo.')
        }
        return
      }

      const { error: refreshError } = await refreshStore()
      if (refreshError) {
        setFormError(
          'Los cambios se guardaron, pero no se pudo actualizar la sesión. Recargá la página para verlos.',
        )
        return
      }

      if (data) setValues(initialValues(data))
      setSuccessMessage('Cambios guardados correctamente.')
    } catch {
      setFormError('No se pudieron guardar los cambios. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
          Ajustes
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          Configuración
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Actualizá los datos que ven tus clientes y compartí el link de tu tienda.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700"
            >
              <Store className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight text-slate-900">
                Datos de la tienda
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                El nombre, la dirección y el WhatsApp se usan en el catálogo y en el ticket.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            {formError ? <Alert tone="error">{formError}</Alert> : null}
            {successMessage ? <Alert tone="success">{successMessage}</Alert> : null}

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Nombre" htmlFor="settings-name" error={errors.name} required>
                <input
                  id="settings-name"
                  type="text"
                  value={values.name}
                  onChange={(event) => updateField('name', event.target.value)}
                  maxLength={LIMITS.name}
                  className={inputClass}
                  disabled={saving}
                />
              </Field>

              <Field
                label="WhatsApp"
                htmlFor="settings-whatsapp"
                error={errors.whatsapp}
                hint="Solo dígitos con código de país, entre 8 y 15. Ej: 595981123456"
              >
                <input
                  id="settings-whatsapp"
                  type="tel"
                  inputMode="numeric"
                  value={values.whatsapp}
                  onChange={(event) => handleWhatsappChange(event.target.value)}
                  placeholder="595981123456"
                  className={inputClass}
                  disabled={saving}
                />
              </Field>
            </div>

            <Field
              label="Descripción"
              htmlFor="settings-description"
              error={errors.description}
              hint={`Máximo ${LIMITS.description} caracteres · ${values.description.length}/${LIMITS.description}`}
            >
              <textarea
                id="settings-description"
                rows={3}
                value={values.description}
                onChange={(event) => updateField('description', event.target.value)}
                placeholder="Contá en pocas líneas qué vendés."
                maxLength={LIMITS.description}
                className={`${inputClass} resize-y`}
                disabled={saving}
              />
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                label="Dirección"
                htmlFor="settings-address"
                error={errors.address}
                hint={`Máximo ${LIMITS.address} caracteres · ${values.address.length}/${LIMITS.address}`}
              >
                <input
                  id="settings-address"
                  type="text"
                  value={values.address}
                  onChange={(event) => updateField('address', event.target.value)}
                  placeholder="Ej: Av. Mariscal López 1234, Asunción"
                  maxLength={LIMITS.address}
                  className={inputClass}
                  disabled={saving}
                />
              </Field>

              <Field
                label="Horarios"
                htmlFor="settings-hours"
                error={errors.hours}
                hint={`Máximo ${LIMITS.hours} caracteres · ${values.hours.length}/${LIMITS.hours}`}
              >
                <input
                  id="settings-hours"
                  type="text"
                  value={values.hours}
                  onChange={(event) => updateField('hours', event.target.value)}
                  placeholder="Ej: Lun a sáb, 8:00 a 20:00"
                  maxLength={LIMITS.hours}
                  className={inputClass}
                  disabled={saving}
                />
              </Field>
            </div>

            <Field
              label="Color primario"
              htmlFor="settings-color"
              error={errors.primary_color}
              hint="Se usa como color de acento en tu tienda pública."
            >
              <div className="flex items-center gap-3">
                <input
                  id="settings-color"
                  type="color"
                  value={values.primary_color}
                  onChange={(event) => updateField('primary_color', event.target.value)}
                  className="h-11 w-16 cursor-pointer rounded-xl border border-slate-200 bg-white p-1 shadow-sm disabled:cursor-not-allowed"
                  disabled={saving}
                />
                <span className="font-mono text-sm text-slate-600">{values.primary_color}</span>
              </div>
            </Field>

            <div className="border-t border-slate-100 pt-5">
              <Button type="submit" size="lg" loading={saving}>
                {saving ? 'Guardando...' : 'Guardar cambios'}
              </Button>
            </div>
          </form>
        </section>

        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-slate-900">
                  Link público
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  Compartilo con tus clientes para que vean tu catálogo.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <p className="break-all font-mono text-xs leading-5 text-slate-700">{publicUrl}</p>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
              <Button
                onClick={handleCopy}
                variant={copied ? 'accent' : 'primary'}
                className="flex-1"
              >
                {copied ? (
                  <Check aria-hidden="true" className="size-4" />
                ) : (
                  <Copy aria-hidden="true" className="size-4" />
                )}
                {copied ? 'Link copiado' : 'Copiar link'}
              </Button>
              <a
                href={publicUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <ExternalLink aria-hidden="true" className="size-4" />
                Abrir tienda
              </a>
            </div>

            {copyError ? (
              <p role="alert" className="mt-3 text-xs font-medium text-red-600">
                {copyError}
              </p>
            ) : null}

            <p className="mt-4 text-xs leading-5 text-slate-500">
              La dirección web (/tienda/{store.slug}) no se edita desde acá para no romper links
              ya compartidos.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
