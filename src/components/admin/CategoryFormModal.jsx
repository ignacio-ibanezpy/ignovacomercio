import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import Alert from '../ui/Alert'
import Button from '../ui/Button'
import Field from '../ui/Field'
import Modal from '../ui/Modal'
import { inputClass } from '../ui/formStyles'

const FORM_ID = 'category-form'

export default function CategoryFormModal({
  category,
  categories,
  storeId,
  onClose,
  onSaved,
}) {
  const [name, setName] = useState(category?.name ?? '')
  const [nameError, setNameError] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving) return

    setFormError('')
    const cleanName = name.trim()

    if (!cleanName) {
      setNameError('Ingresá un nombre para la categoría.')
      return
    }
    if (cleanName.length > 80) {
      setNameError('Usá 80 caracteres como máximo.')
      return
    }
    const duplicate = categories.some(
      (item) =>
        item.id !== category?.id && item.name.trim().toLowerCase() === cleanName.toLowerCase(),
    )
    if (duplicate) {
      setNameError('Ya existe una categoría con ese nombre.')
      return
    }

    setNameError('')
    setSaving(true)

    try {
      const query = category
        ? supabase
            .from('categories')
            .update({ name: cleanName })
            .eq('id', category.id)
            .eq('store_id', storeId)
            .select('id')
            .single()
        : supabase
            .from('categories')
            .insert({ store_id: storeId, name: cleanName })
            .select('id')
            .single()

      const { error } = await query
      if (error) {
        if (error.code === '42501') {
          setFormError('No tenés permiso para guardar esta categoría.')
        } else if (error.code === '23514') {
          setFormError('El nombre no cumple los límites permitidos (1 a 80 caracteres).')
        } else {
          setFormError('No se pudo guardar la categoría. Revisá tu conexión e intentá de nuevo.')
        }
        return
      }

      await onSaved()
    } catch {
      setFormError('No se pudo guardar la categoría. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={category ? 'Editar categoría' : 'Nueva categoría'}
      description="Agrupá tus productos para encontrarlos más rápido en el POS y en el catálogo."
      size="sm"
      dismissible={!saving}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} loading={saving}>
            {saving ? 'Guardando...' : category ? 'Guardar cambios' : 'Crear categoría'}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-5">
        {formError ? <Alert tone="error">{formError}</Alert> : null}

        <Field label="Nombre" htmlFor="category-name" error={nameError} required>
          <input
            id="category-name"
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (nameError) setNameError('')
            }}
            placeholder="Ej: Ropa de mujer"
            maxLength={80}
            className={inputClass}
            disabled={saving}
            autoFocus
          />
        </Field>
      </form>
    </Modal>
  )
}
