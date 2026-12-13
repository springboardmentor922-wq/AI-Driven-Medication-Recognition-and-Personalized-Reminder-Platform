import api from "./api";

// Get logged-in patient's health conditions
export const getHealthConditions = async () => {
  const response = await api.get("/health-conditions/");
  return response.data;
};

// Add health condition
export const addHealthCondition = async (data) => {
  const response = await api.post("/health-conditions/", data);
  return response.data;
};

// Update health condition
export const updateHealthCondition = async (id, data) => {
  const response = await api.put(`/health-conditions/${id}`, data);
  return response.data;
};

// Delete health condition
export const deleteHealthCondition = async (id) => {
  const response = await api.delete(`/health-conditions/${id}`);
  return response.data;
};

// Get health conditions of an assigned patient (caregiver)
export const getPatientHealthConditions = async (patientId) => {
  const response = await api.get(
    `/health-conditions/patient/${patientId}`
  );
  return response.data;
};