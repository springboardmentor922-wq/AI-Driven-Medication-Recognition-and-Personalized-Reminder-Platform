import api from "../api.js";

export async function loadAccessiblePatients(user) {
  if (user.role === "patient") {
    return [{ id: user.id, full_name: user.full_name }];
  }
  if (user.role === "admin") {
    const { data } = await api.get("/admin/users?role=patient");
    return data;
  }

  const { data: assignments } = await api.get("/profiles/assignments");
  return Promise.all(
    assignments
      .filter((assignment) => assignment.status === "active")
      .map(async (assignment) => {
        const { data: patient } = await api.get(
          `/profiles/patients/${assignment.patient_id}`,
        );
        return { ...patient.user, profile: patient.profile };
      }),
  );
}
