import ProfileDirectory from '../../components/ProfileDirectory'

import {
  getPatients,
} from '../../api/admin'


export default function Patients() {
  return (
    <ProfileDirectory
      title="Patients"
      description="View all registered patient profiles on PillSync."
      role="patient"
      fetchProfiles={getPatients}
    />
  )
}