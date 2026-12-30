import { PageHeading } from '../components/DashboardComponents.jsx'
import PatientMedicationReminders from '../components/PatientMedicationReminders.jsx'
import PatientMedicationSchedules from '../components/PatientMedicationSchedules.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'

function MedicationSchedulePage() {
  return (
    <DashboardLayout role="patient">
      <PageHeading
        eyebrow="Your daily plan"
        title="Medication schedule"
        description="Manage prescribed dose times and respond to reminders when they are due."
      />
      <PatientMedicationReminders />
      <PatientMedicationSchedules />
    </DashboardLayout>
  )
}

export default MedicationSchedulePage
