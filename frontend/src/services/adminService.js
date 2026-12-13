
import api from "./api";

// Get all registered users (Admin only)
export const getAllUsers = async () => {
  const response = await api.get("/admin/users");
  return response.data;
};

// Activate or deactivate a user account (Admin only)
export const updateUserStatus = async (userId, isActive) => {
  const response = await api.patch(`/admin/users/${userId}/status`, {
    is_active: isActive,
  });
  return response.data;
};

// Permanently delete a user account (Admin only)
export const deleteUser = async (userId) => {
  const response = await api.delete(`/admin/users/${userId}`);
  return response.data;
};

// Assign a patient to a caregiver
export const assignPatientToCaregiver = async (
  patientId,
  caregiverId
) => {
  const response = await api.post("/profiles/assign-patient", {
    patient_id: Number(patientId),
    caregiver_id: Number(caregiverId),
  });

  return response.data;
};

// Get all patient-caregiver assignments (Admin only)
export const getAllAssignments = async () => {
  const response = await api.get("/profiles/assignments");
  return response.data;
};

// Activate or deactivate a patient-caregiver assignment
export const updateAssignmentStatus = async (
  assignmentId,
  isActive
) => {
  const response = await api.patch(
    `/profiles/assignments/${assignmentId}/status`,
    {
      is_active: isActive,
    }
  );

  return response.data;
};
