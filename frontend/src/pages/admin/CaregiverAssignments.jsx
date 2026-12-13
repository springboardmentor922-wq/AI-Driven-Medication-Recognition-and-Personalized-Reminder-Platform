import { useState, useEffect } from 'react'

import {
  Link2,
  Plus,
  Users,
  HeartPulse,
  Trash2,
  Search,
  LoaderCircle,
  RefreshCw,
} from 'lucide-react'

import toast from 'react-hot-toast'

import LoadingSpinner from '../../components/LoadingSpinner'
import ConfirmDialog from '../../components/ConfirmDialog'

import {
  getPatients,
  getCaregivers,
  getAssignments,
  createAssignment,
  deleteAssignment,
} from '../../api/admin'

import {
  getErrorMessage,
} from '../../utils/errorHandler'


const selectClass =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100'


export default function CaregiverAssignments() {
  const [patients, setPatients] = useState([])
  const [caregivers, setCaregivers] = useState([])
  const [assignments, setAssignments] = useState([])

  const [patientId, setPatientId] = useState('')
  const [caregiverId, setCaregiverId] = useState('')

  const [search, setSearch] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState(null)

  const [reloadKey, setReloadKey] = useState(0)


  useEffect(() => {
    let cancelled = false

    async function loadData() {
      setLoading(true)
      setError('')

      try {
        const [
          patientsData,
          caregiversData,
          assignmentsData,
        ] = await Promise.all([
          getPatients(),
          getCaregivers(),
          getAssignments(),
        ])

        if (!cancelled) {
          setPatients(patientsData)
          setCaregivers(caregiversData)
          setAssignments(assignmentsData)

          setPatientId('')
          setCaregiverId('')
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

    loadData()

    return () => {
      cancelled = true
    }

  }, [reloadKey])


  const activePatients = patients.filter(
    (patient) => patient.is_active
  )

  const activeCaregivers = caregivers.filter(
    (caregiver) => caregiver.is_active
  )


  async function handleCreate(event) {
    event.preventDefault()

    if (saving || deleting) return

    if (!patientId || !caregiverId) {
      toast.error('Please select a patient and caregiver.')
      return
    }

    const selectedPatientId = Number(patientId)
    const selectedCaregiverId = Number(caregiverId)

    const duplicate = assignments.some(
      (assignment) =>
        assignment.patient_id === selectedPatientId
        && assignment.caregiver_id === selectedCaregiverId
    )

    if (duplicate) {
      toast.error(
        'This caregiver is already assigned to the selected patient.'
      )
      return
    }

    setSaving(true)

    try {
      const created = await createAssignment({
        patient_id: selectedPatientId,
        caregiver_id: selectedCaregiverId,
      })

      setAssignments((previous) => [
        ...previous,
        created,
      ])

      setPatientId('')
      setCaregiverId('')

      toast.success('Caregiver assigned successfully')

    } catch (error) {
      toast.error(getErrorMessage(error))

    } finally {
      setSaving(false)
    }
  }


  async function handleDelete() {
    if (!deleteTarget || deleting) return

    setDeleting(true)

    try {
      await deleteAssignment(deleteTarget.id)

      setAssignments((previous) =>
        previous.filter(
          (assignment) =>
            assignment.id !== deleteTarget.id
        )
      )

      setDeleteTarget(null)

      toast.success(
        'Caregiver assignment removed successfully'
      )

    } catch (error) {
      toast.error(getErrorMessage(error))

    } finally {
      setDeleting(false)
    }
  }


  const filteredAssignments = assignments.filter(
    (assignment) => {
      const query = search.trim().toLowerCase()

      return (
        assignment.patient_name
          .toLowerCase()
          .includes(query)

        || assignment.caregiver_name
          .toLowerCase()
          .includes(query)
      )
    }
  )


  const assignedPatientCount = new Set(
    assignments.map(
      (assignment) => assignment.patient_id
    )
  ).size

  const assignedCaregiverCount = new Set(
    assignments.map(
      (assignment) => assignment.caregiver_id
    )
  ).size


  const busy = saving || deleting


  if (loading) {
    return (
      <LoadingSpinner
        message="Loading caregiver assignments..."
      />
    )
  }


  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">

        {error}

        <button
          onClick={() => setReloadKey((key) => key + 1)}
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

          <h1 className="text-3xl font-bold">
            Caregiver Assignments
          </h1>

          <p className="mt-2 text-slate-500">
            Manage relationships between patients
            and their caregivers.
          </p>

        </div>

        <button
          disabled={busy || Boolean(deleteTarget)}
          onClick={() => setReloadKey((key) => key + 1)}
          className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium disabled:opacity-50"
        >

          <RefreshCw size={17} />

          Refresh

        </button>

      </div>


      {/* Assignment statistics */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">

        {[
          {
            title: 'Total Assignments',
            value: assignments.length,
            icon: Link2,
          },
          {
            title: 'Assigned Patients',
            value: assignedPatientCount,
            icon: HeartPulse,
          },
          {
            title: 'Assigned Caregivers',
            value: assignedCaregiverCount,
            icon: Users,
          },
        ].map((item) => (

          <div
            key={item.title}
            className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >

            <div className="rounded-xl bg-teal-50 p-3 text-teal-600">

              <item.icon size={25} />

            </div>

            <div>

              <p className="text-2xl font-bold">
                {item.value}
              </p>

              <p className="text-sm text-slate-500">
                {item.title}
              </p>

            </div>

          </div>

        ))}

      </div>


      {/* Delete confirmation */}

      {deleteTarget && (

        <ConfirmDialog
          title="Remove Caregiver Assignment?"
          message={`Remove ${deleteTarget.caregiver_name}'s assignment to ${deleteTarget.patient_name}? The caregiver will lose access to this patient's information through the removed assignment.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
          busy={deleting}
        />

      )}


      {/* Create assignment form */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex items-center gap-3">

          <div className="rounded-xl bg-teal-50 p-3 text-teal-600">

            <Link2 size={25} />

          </div>

          <div>

            <h2 className="text-xl font-semibold">
              Create New Assignment
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Select an active patient and caregiver.
            </p>

          </div>

        </div>


        <form
          onSubmit={handleCreate}
          className="mt-6"
        >

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

            {/* Patient selection */}

            <div>

              <label
                htmlFor="assignment_patient"
                className="mb-2 block text-sm font-medium"
              >
                Select Patient
              </label>

              <select
                id="assignment_patient"
                value={patientId}
                onChange={(event) =>
                  setPatientId(event.target.value)
                }
                disabled={busy || Boolean(deleteTarget)}
                required
                className={selectClass}
              >

                <option value="">
                  Choose a patient
                </option>

                {activePatients.map((patient) => (

                  <option
                    key={patient.profile_id}
                    value={patient.profile_id}
                  >

                    {patient.full_name} — {patient.email}

                  </option>

                ))}

              </select>

              {activePatients.length === 0 && (

                <p className="mt-2 text-xs text-red-600">
                  No active patients available.
                </p>

              )}

            </div>


            {/* Caregiver selection */}

            <div>

              <label
                htmlFor="assignment_caregiver"
                className="mb-2 block text-sm font-medium"
              >
                Select Caregiver
              </label>

              <select
                id="assignment_caregiver"
                value={caregiverId}
                onChange={(event) =>
                  setCaregiverId(event.target.value)
                }
                disabled={busy || Boolean(deleteTarget)}
                required
                className={selectClass}
              >

                <option value="">
                  Choose a caregiver
                </option>

                {activeCaregivers.map((caregiver) => (

                  <option
                    key={caregiver.profile_id}
                    value={caregiver.profile_id}
                  >

                    {caregiver.full_name} — {caregiver.email}

                  </option>

                ))}

              </select>

              {activeCaregivers.length === 0 && (

                <p className="mt-2 text-xs text-red-600">
                  No active caregivers available.
                </p>

              )}

            </div>

          </div>


          <div className="mt-6 flex justify-end">

            <button
              type="submit"
              disabled={
                busy
                || Boolean(deleteTarget)
                || !patientId
                || !caregiverId
              }
              className="flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
            >

              {saving ? (

                <LoaderCircle
                  size={18}
                  className="animate-spin"
                />

              ) : (

                <Plus size={18} />

              )}

              {saving
                ? 'Creating...'
                : 'Create Assignment'}

            </button>

          </div>

        </form>

      </section>


      {/* Existing assignments */}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-5">

          <div>

            <h2 className="text-lg font-semibold">
              Existing Assignments
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              View and manage caregiver relationships.
            </p>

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
              placeholder="Search assignments..."
              aria-label="Search assignments"
              className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-4 text-sm outline-none focus:border-teal-500"
            />

          </div>

        </div>


        <div className="overflow-x-auto">

          <table className="w-full min-w-[750px] text-left text-sm">

            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">

              <tr>

                <th className="px-5 py-4">ID</th>
                <th className="px-5 py-4">Patient</th>
                <th className="px-5 py-4">Caregiver</th>
                <th className="px-5 py-4">Assigned Date</th>
                <th className="px-5 py-4">Action</th>

              </tr>

            </thead>

            <tbody className="divide-y divide-slate-100">

              {filteredAssignments.map((assignment) => (

                <tr
                  key={assignment.id}
                  className="hover:bg-slate-50"
                >

                  <td className="px-5 py-5 text-slate-500">
                    #{assignment.id}
                  </td>

                  <td className="px-5 py-5">

                    <p className="font-semibold">
                      {assignment.patient_name}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      Profile ID: #{assignment.patient_id}
                    </p>

                  </td>

                  <td className="px-5 py-5">

                    <p className="font-semibold">
                      {assignment.caregiver_name}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      Profile ID: #{assignment.caregiver_id}
                    </p>

                  </td>

                  <td className="px-5 py-5 text-slate-500">

                    {new Date(
                      assignment.assigned_at
                    ).toLocaleDateString('en-IN')}

                  </td>

                  <td className="px-5 py-5">

                    <button
                      disabled={busy || Boolean(deleteTarget)}
                      onClick={() => {
                        setDeleteTarget(assignment)

                        window.scrollTo({
                          top: 0,
                          behavior: 'smooth',
                        })
                      }}
                      className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-50"
                    >

                      <Trash2 size={15} />

                      Remove

                    </button>

                  </td>

                </tr>

              ))}


              {filteredAssignments.length === 0 && (

                <tr>

                  <td
                    colSpan={5}
                    className="p-12 text-center text-slate-500"
                  >

                    {search.trim()
                      ? 'No matching assignments found.'
                      : 'No caregiver assignments created yet.'}

                  </td>

                </tr>

              )}

            </tbody>

          </table>

        </div>

        <div className="border-t border-slate-100 p-4 text-sm text-slate-500">

          Showing {filteredAssignments.length} of {assignments.length} assignments

        </div>

      </section>

    </div>
  )
}