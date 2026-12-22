import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/auth'
import { supabase } from '../../lib/supabase'
import { isValidSlug, slugify } from '../../lib/slug'
import { isValidWhatsapp } from '../../lib/validation'
import Alert from '../../components/ui/Alert'
import AuthShell from '../../components/ui/AuthShell'
import Button from '../../components/ui/Button'
import Field from '../../components/ui/Field'
import LoadingScreen from '../../components/ui/LoadingScreen'
import { inputClass } from '../../components/ui/formStyles'

const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/

export default function Onboarding() {
  const { user, store, storeReady, storeLoading, storeError, refreshStore, signOut } = useAuth()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [whatsapp, setWhatsapp] = useState('')
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [hours, setHours] = useState('')
  const [primaryColor, setPrimaryColor] = useState('#0f172a')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  if (storeLoading || !storeReady) return <LoadingScreen label="Cargando tu tienda..." />

  if (storeError) {
    return (
      <AuthShell
        title="No pudimos cargar tu cuenta"
        subtitle="Revisá tu conexión y volvé a intentar."
      >
        <div className="space-y-4">
          <Alert tone="error">{storeError}</Alert>
          <Button onClick={() => refreshStore()} className="w-full">
            Reintentar
          </Button>
        </div>
      </AuthShell>
    )
  }

  if (store) return <Navigate to="/admin" replace />

  function handleNameChange(event) {
    const value = event.target.value
    setName(value)
    if (!slugTouched) setSlug(slugify(value))
  }

  function handleSlugChange(event) {
    const next = slugify(event.target.value)
    setSlug(next)
    setSlugTouched(next.length > 0)
  }

  function handleWhatsappChange(event) {
    setWhatsapp(event.target.value.replace(/\D/g, '').slice(0, 15))
  }

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut()
      navigate('/login', { replace: true })
    } finally {
      setSigningOut(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving || !user) return

    setFormError('')
    const cleanName = name.trim()
    const nextErrors = {}

    if (!cleanName) nextErrors.name = 'Ingresá el nombre de tu tienda.'
    else if (cleanName.length > 120) nextErrors.name = 'Usá 120 caracteres como máximo.'
    if (!isValidSlug(slug)) {
      nextErrors.slug = 'Usá entre 2 y 80 caracteres: minúsculas, números y guiones simples.'
    }
    if (!isValidWhatsapp(whatsapp)) {
      nextErrors.whatsapp = 'Ingresá entre 8 y 15 dígitos, sin + ni espacios. Ej: 595981123456.'
    }
    if (!COLOR_PATTERN.test(primaryColor)) {
      nextErrors.primaryColor = 'Elegí un color válido.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setErrors({})
    setSaving(true)
    try {
      const { error } = await supabase
        .from('stores')
        .insert({
          owner_id: user.id,
          name: cleanName,
          slug,
          whatsapp: whatsapp || null,
          description: description.trim() || null,
          address: address.trim() || null,
          hours: hours.trim() || null,
          primary_color: primaryColor,
        })
        .select('id')
        .single()

      if (error) {
        if (error.code === '23505') {
          setFormError('Ese slug ya está en uso. Probá con otro.')
        } else if (error.code === '42501') {
          setFormError('Tu sesión no tiene permiso para crear la tienda. Volvé a iniciar sesión.')
        } else if (error.code === '23514') {
          setFormError('Revisá los datos: hay un valor fuera de los límites permitidos.')
        } else {
          setFormError('No se pudo crear la tienda. Revisá tu conexión e intentá de nuevo.')
        }
        return
      }

      const { error: refreshError } = await refreshStore()
      if (refreshError) {
        setFormError('La tienda se creó, pero no se pudo cargar. Recargá la página para continuar.')
        return
      }
      navigate('/admin', { replace: true })
    } catch {
      setFormError('No se pudo crear la tienda. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AuthShell
      maxWidth="max-w-2xl"
      title="Creá tu tienda"
      subtitle="Estos datos se usan en tu catálogo público y en el ticket de venta. Vas a poder editarlos más adelante."
      footer={
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="font-semibold text-slate-900 underline-offset-4 hover:underline disabled:opacity-50"
        >
          {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión y usar otra cuenta'}
        </button>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {formError ? <Alert tone="error">{formError}</Alert> : null}

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Nombre de la tienda" htmlFor="onboarding-name" error={errors.name} required>
            <input
              id="onboarding-name"
              type="text"
              value={name}
              onChange={handleNameChange}
              placeholder="Ej: Bodega Doña Rosa"
              maxLength={120}
              className={inputClass}
              disabled={saving}
              autoFocus
            />
          </Field>

          <Field
            label="Dirección web"
            htmlFor="onboarding-slug"
            error={errors.slug}
            hint="Así se verá tu tienda: /tienda/tu-direccion"
            required
          >
            <div className="flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/10">
              <span className="flex items-center border-r border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-500">
                /tienda/
              </span>
              <input
                id="onboarding-slug"
                type="text"
                value={slug}
                onChange={handleSlugChange}
                placeholder="mi-tienda"
                maxLength={80}
                autoCapitalize="none"
                spellCheck={false}
                className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:bg-slate-50"
                disabled={saving}
              />
            </div>
          </Field>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="WhatsApp del negocio"
            htmlFor="onboarding-whatsapp"
            error={errors.whatsapp}
            hint="Opcional. Solo dígitos con código de país. Ej: 595981123456"
          >
            <input
              id="onboarding-whatsapp"
              type="tel"
              inputMode="numeric"
              value={whatsapp}
              onChange={handleWhatsappChange}
              placeholder="595981123456"
              className={inputClass}
              disabled={saving}
            />
          </Field>

          <Field
            label="Color de tu tienda"
            htmlFor="onboarding-color"
            error={errors.primaryColor}
            hint="Se usa como acento en tu catálogo público."
          >
            <div className="flex items-center gap-3">
              <input
                id="onboarding-color"
                type="color"
                value={primaryColor}
                onChange={(event) => setPrimaryColor(event.target.value)}
                className="h-11 w-16 cursor-pointer rounded-xl border border-slate-200 bg-white p-1 shadow-sm disabled:cursor-not-allowed"
                disabled={saving}
              />
              <span className="font-mono text-sm text-slate-600">{primaryColor}</span>
            </div>
          </Field>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Dirección" htmlFor="onboarding-address">
            <input
              id="onboarding-address"
              type="text"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Ej: Av. Mariscal López 1234, Asunción"
              className={inputClass}
              disabled={saving}
            />
          </Field>

          <Field label="Horarios" htmlFor="onboarding-hours">
            <input
              id="onboarding-hours"
              type="text"
              value={hours}
              onChange={(event) => setHours(event.target.value)}
              placeholder="Ej: Lun a sáb, 8:00 a 20:00"
              className={inputClass}
              disabled={saving}
            />
          </Field>
        </div>

        <Field label="Descripción" htmlFor="onboarding-description">
          <textarea
            id="onboarding-description"
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Contá en pocas líneas qué vendés."
            className={`${inputClass} resize-y`}
            disabled={saving}
          />
        </Field>

        <div className="rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-500">
          Todo esto es opcional salvo el nombre y la dirección web. Podrás completarlo más adelante.
        </div>

        <Button type="submit" size="lg" loading={saving} className="w-full">
          {saving ? 'Creando tu tienda...' : 'Crear tienda y entrar al panel'}
        </Button>
      </form>
    </AuthShell>
  )
}
