import PatientMedicines from '../components/PatientMedicines.jsx'
import { PageHeading } from '../components/DashboardComponents.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'

function PatientMedicinesPage() {
  return (
    <DashboardLayout role="patient">
      <PageHeading
        eyebrow="Medication library"
        title="My medicines"
        description="Review your recorded medicines, stock counts, and prescription details."
      />
      <PatientMedicines />
    </DashboardLayout>
  )
}

export default PatientMedicinesPage
