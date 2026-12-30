import { PageHeading } from '../components/DashboardComponents.jsx'
import PatientHealthConditions from '../components/PatientHealthConditions.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'

function PatientHealthConditionsPage() {
  return (
    <DashboardLayout role="patient">
      <PageHeading
        eyebrow="Your care profile"
        title="Health conditions"
        description="Manage the health conditions linked to your medication records."
      />
      <PatientHealthConditions />
    </DashboardLayout>
  )
}

export default PatientHealthConditionsPage
