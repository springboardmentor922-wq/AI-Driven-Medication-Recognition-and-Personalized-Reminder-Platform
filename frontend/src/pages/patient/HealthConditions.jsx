import {
  useState,
  useEffect,
} from 'react'

import {
  HeartPulse,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Save,
  LoaderCircle,
} from 'lucide-react'

import toast from 'react-hot-toast'

import LoadingSpinner from '../../components/LoadingSpinner'
import ConfirmDialog from '../../components/ConfirmDialog'

import {
  getHealthConditions,
  addHealthCondition,
  updateHealthCondition,
  deleteHealthCondition,
} from '../../api/patient'

import {
  getErrorMessage,
} from '../../utils/errorHandler'


const emptyForm = {
  condition_name: '',
  description: '',
}


export default function HealthConditions() {
  const [conditions, setConditions] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)

  const [form, setForm] = useState(emptyForm)

  const [editingId, setEditingId] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)


  // Retrieve saved health conditions

  useEffect(() => {
    let cancelled = false

    async function loadConditions() {
      try {
        const data = await getHealthConditions()

        if (!cancelled) {
          setConditions(data)
        }

      } catch (error) {
        if (!cancelled) {
          setError(getErrorMessage(error))
        }

      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadConditions()

    return () => {
      cancelled = true
    }

  }, [])


  // Open add condition form

  function openAddForm() {
    setEditingId(null)
    setForm(emptyForm)
    setShowForm(true)
  }


  // Open edit condition form

  function openEditForm(condition) {
    setEditingId(condition.id)

    setForm({
      condition_name: condition.condition_name,
      description: condition.description || '',
    })

    setShowForm(true)

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }


  // Close the form

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    setForm(emptyForm)
  }


  // Add or update a health condition

  async function handleSubmit(event) {
    event.preventDefault()

    if (saving) return

    if (form.condition_name.trim().length < 2) {
      toast.error('Please enter a valid condition name.')
      return
    }

    setSaving(true)

    const payload = {
      condition_name: form.condition_name.trim(),
      description: form.description.trim() || null,
    }

    try {
      if (editingId !== null) {
        const updated = await updateHealthCondition(
          editingId,
          payload
        )

        setConditions((previous) =>
          previous.map((condition) =>
            condition.id === editingId
              ? updated
              : condition
          )
        )

        toast.success('Health condition updated')

      } else {
        const created =
          await addHealthCondition(payload)

        setConditions((previous) => [
          ...previous,
          created,
        ])

        toast.success('Health condition added')
      }

      closeForm()

    } catch (error) {
      toast.error(getErrorMessage(error))

    } finally {
      setSaving(false)
    }
  }


  // Delete health condition

  async function handleDelete() {
    if (!deleteTarget || deleting) return

    setDeleting(true)

    try {
      await deleteHealthCondition(deleteTarget.id)

      setConditions((previous) =>
        previous.filter(
          (condition) =>
            condition.id !== deleteTarget.id
        )
      )

      if (editingId === deleteTarget.id) {
        closeForm()
      }

      setDeleteTarget(null)

      toast.success('Health condition deleted')

    } catch (error) {
      toast.error(getErrorMessage(error))

    } finally {
      setDeleting(false)
    }
  }


  // Search conditions

  const filteredConditions = conditions.filter(
    (condition) => {
      const query = search.trim().toLowerCase()

      return (
        condition.condition_name
          .toLowerCase()
          .includes(query)

        || (condition.description || '')
          .toLowerCase()
          .includes(query)
      )
    }
  )


  const busy = saving || deleting


  if (loading) {
    return (
      <LoadingSpinner
        message="Loading health conditions..."
      />
    )
  }


  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">

        {error}

        <button
          onClick={() => window.location.reload()}
          className="ml-3 font-semibold underline"
        >
          Retry
        </button>

      </div>
    )
  }


  return (
    <div className="space-y-6">

      {/* Page heading */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>

          <h1 className="text-3xl font-bold text-slate-900">
            Health Conditions
          </h1>

          <p className="mt-2 text-slate-500">
            Manage your recorded health conditions.
          </p>

        </div>


        <button
          onClick={openAddForm}
          disabled={busy || showForm || Boolean(deleteTarget)}
          className="flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
        >

          <Plus size={20} />

          Add Condition

        </button>

      </div>


      {/* Add and edit form */}

      {showForm && (

        <section className="rounded-2xl border border-teal-200 bg-white p-6 shadow-sm">

          <div className="flex items-center justify-between">

            <h2 className="text-xl font-semibold">

              {editingId !== null
                ? 'Edit Health Condition'
                : 'Add Health Condition'
              }

            </h2>


            <button
              type="button"
              onClick={closeForm}
              disabled={busy}
              aria-label="Close form"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            >
              <X size={22} />
            </button>

          </div>


          <form
            onSubmit={handleSubmit}
            className="mt-6 space-y-5"
          >

            <div>

              <label
                htmlFor="condition_name"
                className="mb-2 block text-sm font-medium"
              >
                Condition name
              </label>

              <input
                id="condition_name"
                value={form.condition_name}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    condition_name: event.target.value,
                  }))
                }
                placeholder="Example: Diabetes"
                maxLength={150}
                required
                className="w-full rounded-xl border border-slate-300 p-3 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              />

            </div>


            <div>

              <label
                htmlFor="condition_description"
                className="mb-2 block text-sm font-medium"
              >
                Description (optional)
              </label>

              <textarea
                id="condition_description"
                value={form.description}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    description: event.target.value,
                  }))
                }
                placeholder="Enter relevant notes about this condition"
                rows={4}
                maxLength={2000}
                className="w-full resize-y rounded-xl border border-slate-300 p-3 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              />

            </div>


            <div className="flex flex-wrap justify-end gap-3">

              <button
                type="button"
                onClick={closeForm}
                disabled={busy}
                className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-medium text-slate-600"
              >
                Cancel
              </button>


              <button
                type="submit"
                disabled={busy}
                className="flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >

                {saving ? (
                  <LoaderCircle
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <Save size={18} />
                )}

                {saving
                  ? 'Saving...'
                  : editingId !== null
                    ? 'Update Condition'
                    : 'Save Condition'
                }

              </button>

            </div>

          </form>

        </section>

      )}


      {/* Delete confirmation */}

      {deleteTarget && (

        <ConfirmDialog
          title="Delete Health Condition?"
          message={`Are you sure you want to delete "${deleteTarget.condition_name}"? This action cannot be undone.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
          busy={deleting}
        />

      )}


      {/* Search and condition count */}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div className="flex items-center gap-3">

            <div className="rounded-xl bg-teal-50 p-3 text-teal-600">

              <HeartPulse size={25} />

            </div>

            <div>

              <p className="text-2xl font-bold text-slate-900">
                {conditions.length}
              </p>

              <p className="text-sm text-slate-500">
                Recorded conditions
              </p>

            </div>

          </div>


          <div className="relative w-full sm:w-72">

            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Search health conditions"
              placeholder="Search conditions..."
              className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-4 outline-none focus:border-teal-500"
            />

          </div>

        </div>

      </section>


      {/* Health condition cards */}

      {filteredConditions.length > 0 ? (

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">

          {filteredConditions.map((condition) => (

            <article
              key={condition.id}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >

              <div className="flex items-start gap-4">

                <div className="shrink-0 rounded-xl bg-teal-50 p-3 text-teal-600">

                  <HeartPulse size={25} />

                </div>


                <div className="min-w-0 flex-1">

                  <h2 className="break-words text-lg font-semibold text-slate-900">
                    {condition.condition_name}
                  </h2>

                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-500">

                    {condition.description
                      || 'No description provided.'}

                  </p>

                </div>

              </div>


              <div className="mt-5 border-t border-slate-100 pt-4">

                <p className="text-xs text-slate-400">

                  Recorded on{' '}

                  {new Date(
                    condition.created_at
                  ).toLocaleDateString('en-IN')}

                </p>


                <div className="mt-4 flex flex-wrap gap-3">

                  <button
                    onClick={() =>
                      openEditForm(condition)
                    }
                    disabled={busy || showForm || Boolean(deleteTarget)}
                    className="flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-100 disabled:opacity-50"
                  >

                    <Pencil size={16} />

                    Edit

                  </button>


                  <button
                    onClick={() => {
                      setDeleteTarget(condition)

                      window.scrollTo({
                        top: 0,
                        behavior: 'smooth',
                      })
                    }}
                    disabled={busy || showForm || Boolean(deleteTarget)}
                    className="flex items-center gap-2 rounded-lg bg-red-50 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-100 disabled:opacity-50"
                  >

                    <Trash2 size={16} />

                    Delete

                  </button>

                </div>

              </div>

            </article>

          ))}

        </div>

      ) : (

        <section className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">

          <HeartPulse
            size={45}
            className="mx-auto text-slate-300"
          />

          <h2 className="mt-4 text-lg font-semibold">

            {search.trim()
              ? 'No matching conditions'
              : 'No health conditions recorded'}

          </h2>

          <p className="mt-2 text-sm text-slate-500">

            {search.trim()
              ? 'Try a different search term.'
              : 'Add your first health condition to get started.'}

          </p>

        </section>

      )}

    </div>
  )
}