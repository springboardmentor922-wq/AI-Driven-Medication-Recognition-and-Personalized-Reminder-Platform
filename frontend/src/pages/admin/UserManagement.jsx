import { useState, useEffect } from 'react'

import {
  Users,
  UserCheck,
  UserX,
  Search,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react'

import toast from 'react-hot-toast'

import StatCard from '../../components/StatCard'
import StatusBadge from '../../components/StatusBadge'
import LoadingSpinner from '../../components/LoadingSpinner'

import {
  getUsers,
  updateUserStatus,
} from '../../api/admin'

import {
  getErrorMessage,
} from '../../utils/errorHandler'


const roleStyles = {
  patient: 'bg-blue-50 text-blue-700',
  caregiver: 'bg-teal-50 text-teal-700',
  admin: 'bg-violet-50 text-violet-700',
}


const selectClass =
  'rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-teal-500'


export default function UserManagement() {
  const [users, setUsers] = useState([])

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [selectedUser, setSelectedUser] = useState(null)
  const [busy, setBusy] = useState(false)

  const [reloadKey, setReloadKey] = useState(0)


  useEffect(() => {
    let cancelled = false

    async function loadUsers() {
      setLoading(true)
      setError('')

      try {
        const data = await getUsers()

        if (!cancelled) {
          setUsers(data)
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

    loadUsers()

    return () => {
      cancelled = true
    }

  }, [reloadKey])


  async function handleStatusChange() {
    if (!selectedUser || busy) return

    setBusy(true)

    try {
      const result = await updateUserStatus(
        selectedUser.id,
        !selectedUser.is_active
      )

      setUsers((previous) =>
        previous.map((item) =>
          item.id === selectedUser.id
            ? {
                ...item,
                is_active: result.is_active,
              }
            : item
        )
      )

      toast.success(
        result.is_active
          ? 'Account activated successfully'
          : 'Account deactivated successfully'
      )

      setSelectedUser(null)

    } catch (error) {
      toast.error(getErrorMessage(error))

    } finally {
      setBusy(false)
    }
  }


  const filteredUsers = users.filter((item) => {
    const query = search.trim().toLowerCase()

    const matchesSearch =
      item.full_name.toLowerCase().includes(query)
      || item.email.toLowerCase().includes(query)

    const matchesRole =
      roleFilter === 'all'
      || item.role === roleFilter

    const matchesStatus =
      statusFilter === 'all'
      || (
        statusFilter === 'active'
          ? item.is_active
          : !item.is_active
      )

    return (
      matchesSearch
      && matchesRole
      && matchesStatus
    )
  })


  const activeUsers = users.filter(
    (item) => item.is_active
  ).length


  if (loading) {
    return (
      <LoadingSpinner message="Loading users..." />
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
            User Management
          </h1>

          <p className="mt-2 text-slate-500">
            View and manage registered PillSync accounts.
          </p>

        </div>

        <button
          disabled={busy || Boolean(selectedUser)}
          onClick={() => setReloadKey((key) => key + 1)}
          className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
        >

          <RefreshCw size={17} />

          Refresh

        </button>

      </div>


      {/* Statistics */}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">

        <StatCard
          title="Total Users"
          value={users.length}
          description="Registered accounts"
          icon={Users}
          color="teal"
        />

        <StatCard
          title="Active Users"
          value={activeUsers}
          description="Enabled accounts"
          icon={UserCheck}
          color="green"
        />

        <StatCard
          title="Inactive Users"
          value={users.length - activeUsers}
          description="Disabled accounts"
          icon={UserX}
          color="violet"
        />

      </div>


      {/* Status change confirmation */}

      {selectedUser && (

        <section
          role="alertdialog"
          aria-label="Confirm account status change"
          className={`rounded-2xl border p-6 ${
            selectedUser.is_active
              ? 'border-red-200 bg-red-50'
              : 'border-green-200 bg-green-50'
          }`}
        >

          <div className="flex items-center gap-3">

            <AlertTriangle
              size={24}
              className="text-slate-700"
            />

            <h2 className="text-lg font-semibold">

              {selectedUser.is_active
                ? 'Deactivate Account?'
                : 'Activate Account?'}

            </h2>

          </div>

          <p className="mt-3 text-sm text-slate-600">

            {selectedUser.is_active
              ? `Deactivate the account of ${selectedUser.full_name}? This user will lose access to protected features.`
              : `Reactivate the account of ${selectedUser.full_name}? This user will be able to access PillSync again.`}

          </p>

          <div className="mt-5 flex flex-wrap justify-end gap-3">

            <button
              disabled={busy}
              onClick={() => setSelectedUser(null)}
              className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              disabled={busy}
              onClick={handleStatusChange}
              className={`rounded-xl px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50 ${
                selectedUser.is_active
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-green-600 hover:bg-green-700'
              }`}
            >

              {busy
                ? 'Updating...'
                : selectedUser.is_active
                  ? 'Confirm Deactivation'
                  : 'Confirm Activation'}

            </button>

          </div>

        </section>

      )}


      {/* User table */}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

        {/* Search and filters */}

        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-5">

          <div className="relative min-w-0 flex-1 basis-64">

            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Search by name or email..."
              aria-label="Search users"
              className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-4 text-sm outline-none focus:border-teal-500"
            />

          </div>

          <select
            value={roleFilter}
            onChange={(event) =>
              setRoleFilter(event.target.value)
            }
            aria-label="Filter by role"
            className={selectClass}
          >

            <option value="all">All roles</option>
            <option value="patient">Patient</option>
            <option value="caregiver">Caregiver</option>
            <option value="admin">Admin</option>

          </select>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
            }
            aria-label="Filter by account status"
            className={selectClass}
          >

            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>

          </select>

        </div>


        {/* Responsive table */}

        <div className="overflow-x-auto">

          <table className="w-full min-w-[800px] text-left text-sm">

            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">

              <tr>

                <th className="px-5 py-4">ID</th>
                <th className="px-5 py-4">User</th>
                <th className="px-5 py-4">Role</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4">Registered</th>
                <th className="px-5 py-4">Actions</th>

              </tr>

            </thead>

            <tbody className="divide-y divide-slate-100">

              {filteredUsers.map((item) => (

                <tr
                  key={item.id}
                  className="hover:bg-slate-50"
                >

                  <td className="px-5 py-5 text-slate-500">
                    #{item.id}
                  </td>

                  <td className="px-5 py-5">

                    <p className="font-semibold">
                      {item.full_name}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {item.email}
                    </p>

                  </td>

                  <td className="px-5 py-5">

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${
                        roleStyles[item.role]
                        || 'bg-slate-100 text-slate-600'
                      }`}
                    >

                      {item.role}

                    </span>

                  </td>

                  <td className="px-5 py-5">

                    <StatusBadge active={item.is_active} />

                  </td>

                  <td className="px-5 py-5 text-slate-500">

                    {new Date(
                      item.created_at
                    ).toLocaleDateString('en-IN')}

                  </td>

                  <td className="px-5 py-5">

                    {item.role === 'admin' ? (

                      <span className="inline-flex items-center gap-1 text-xs text-slate-400">

                        <ShieldCheck size={15} />

                        Protected

                      </span>

                    ) : (

                      <button
                        disabled={busy || Boolean(selectedUser)}
                        onClick={() => {
                          setSelectedUser(item)

                          window.scrollTo({
                            top: 0,
                            behavior: 'smooth',
                          })
                        }}
                        className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                          item.is_active
                            ? 'bg-red-50 text-red-600 hover:bg-red-100'
                            : 'bg-green-50 text-green-700 hover:bg-green-100'
                        }`}
                      >

                        {item.is_active
                          ? 'Deactivate'
                          : 'Activate'}

                      </button>

                    )}

                  </td>

                </tr>

              ))}

              {filteredUsers.length === 0 && (

                <tr>

                  <td
                    colSpan={6}
                    className="p-12 text-center text-slate-500"
                  >

                    No matching users found.

                  </td>

                </tr>

              )}

            </tbody>

          </table>

        </div>

        <div className="border-t border-slate-100 p-4 text-sm text-slate-500">

          Showing {filteredUsers.length} of {users.length} users

        </div>

      </section>

    </div>
  )
}