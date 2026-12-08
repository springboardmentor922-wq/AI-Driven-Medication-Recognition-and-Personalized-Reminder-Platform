"use client";
import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks";
import { GovInput, GovSelect, GovButton, GovCheckbox } from "@/components/forms";
import { GovNoticeBanner } from "@/components/common";
import { UserCheck, Shield } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    contactNumber: "",
    dateOfBirth: "",
    role: "patient",
    password: "",
    confirmPassword: "",
    agreementChecked: false,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!formData.agreementChecked) {
      setError("You must acknowledge the health data disclaimer.");
      return;
    }

    setLoading(true);
    try {
      await register({
        name: formData.name,
        email: formData.email,
        contactNumber: formData.contactNumber,
        dateOfBirth: formData.dateOfBirth,
        role: formData.role,
        password: formData.password,
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err.message || "Registration failed. Please check inputs.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto my-8">
      <div className="gov-card border border-slate-200 rounded-xl shadow-md overflow-hidden bg-white">
        <div className="gov-card-header bg-slate-50 border-b border-slate-200 p-6">
          <span className="text-xs font-bold text-[#0b386b] uppercase tracking-wider block">
            National Health Digital Gateway
          </span>
          <h2 className="text-2xl font-bold text-slate-900 mt-1 flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#0b386b]" />
            Register for PillSync
          </h2>
        </div>

        <div className="p-6 sm:p-8">
          {error && (
            <div className="mb-5 p-3.5 bg-red-50 border-l-4 border-red-600 rounded-r-lg text-sm text-red-800">
              <strong>Registration Error:</strong> {error}
            </div>
          )}

          <div className="mb-6 p-3.5 bg-blue-50 border-l-4 border-[#0b386b] rounded-r-lg text-sm text-slate-700">
            Create an account as a <strong>Citizen Patient</strong> to manage personal prescriptions, or as a <strong>Family Caregiver</strong> to assist loved ones.
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <GovSelect
              label="Registration Role"
              name="role"
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value })}
              options={[
                { value: "patient", label: "Patient (Self Medication Management)" },
                { value: "caregiver", label: "Caregiver (Dependent Monitoring)" },
              ]}
              required
            />

            <GovInput
              label="Full Name (As per National ID / Health Card)"
              name="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g. Ramesh Chandra"
              required
            />

            <GovInput
              label="Email Address"
              name="email"
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="name@example.com"
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <GovInput
                label="Mobile Contact Number"
                name="contactNumber"
                type="tel"
                value={formData.contactNumber}
                onChange={(e) => setFormData({ ...formData, contactNumber: e.target.value })}
                placeholder="+91 98765 43210"
              />
              <GovInput
                label="Date of Birth"
                name="dateOfBirth"
                type="date"
                value={formData.dateOfBirth}
                onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <GovInput
                label="Password"
                name="password"
                type="password"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                placeholder="••••••••••••"
                required
              />
              <GovInput
                label="Confirm Password"
                name="confirmPassword"
                type="password"
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                placeholder="••••••••••••"
                required
              />
            </div>

            <GovCheckbox
              id="agreement"
              checked={formData.agreementChecked}
              onChange={(e) => setFormData({ ...formData, agreementChecked: e.target.checked })}
              label="I acknowledge that PillSync is an organizational reminder service and not a substitute for professional clinical advice."
              required
            />

            <GovButton
              type="submit"
              variant="primary"
              loading={loading}
              className="w-full py-3 text-base font-bold shadow-md rounded-lg mt-2"
            >
              Create Account
            </GovButton>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 text-sm text-center text-slate-600">
            Already registered?{" "}
            <Link href="/login" className="text-[#0b386b] font-bold hover:underline">
              Sign In to Your Account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
