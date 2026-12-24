
import api from "./api";

export const getPatientProfile = async () => {
  const response = await api.get("/profiles/patient");
  return response.data.profile;
};

export const createPatientProfile = async (profileData) => {
  const response = await api.post("/profiles/patient", profileData);
  return response.data.profile;
};

export const updatePatientProfile = async (profileData) => {
  const response = await api.put("/profiles/patient", profileData);
  return response.data.profile;
};

export const getCaregiverProfile = async () => {
  const response = await api.get("/profiles/caregiver");
  return response.data.profile;
};

export const createCaregiverProfile = async (profileData) => {
  const response = await api.post("/profiles/caregiver", profileData);
  return response.data.profile;
};

export const updateCaregiverProfile = async (profileData) => {
  const response = await api.put("/profiles/caregiver", profileData);
  return response.data.profile;
};

export const getAssignedPatients = async () => {
  const response = await api.get("/profiles/caregiver/assigned-patients");
  return response.data.patients;
};

export const getAssignedPatientDetails = async (patientId) => {
  const response = await api.get(
    `/profiles/caregiver/assigned-patients/${patientId}`
  );

  return response.data.patient;
};

// Get caregivers assigned to the logged-in patient
export const getMyCaregivers = async () => {
  const response = await api.get("/profiles/patient/assigned-caregivers");
  return response.data.caregivers;
};