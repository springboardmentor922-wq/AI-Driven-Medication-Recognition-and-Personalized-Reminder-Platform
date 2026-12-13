export function getRoleDashboard(role) {
  switch (role) {
    case 'patient':
      return '/patient/dashboard'

    case 'caregiver':
      return '/caregiver/dashboard'

    case 'admin':
      return '/admin/dashboard'

    default:
      return '/login'
  }
}