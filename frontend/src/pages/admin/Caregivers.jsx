import ProfileDirectory from '../../components/ProfileDirectory'

import {
  getCaregivers,
} from '../../api/admin'


export default function Caregivers() {
  return (
    <ProfileDirectory
      title="Caregivers"
      description="View all registered caregiver profiles on PillSync."
      role="caregiver"
      fetchProfiles={getCaregivers}
    />
  )
}