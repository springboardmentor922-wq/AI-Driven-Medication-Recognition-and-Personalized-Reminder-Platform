function getDashboardPath(role) {
  if (role === 'patient') return '/patient'
  if (role === 'caregiver') return '/caregiver'
  if (role === 'admin') return '/admin'
  return '/'
}

export { getDashboardPath }
