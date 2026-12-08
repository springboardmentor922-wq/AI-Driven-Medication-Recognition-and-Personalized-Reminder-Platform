"use client";
import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks";
import { GovInput, GovSelect, GovButton } from "@/components/forms";
import { GovNoticeBanner } from "@/components/common";
import { Lock, Shield, UserCheck, AlertCircle } from "lucide-react";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
    role: "patient",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const roleParam = searchParams.get("role");
    if (roleParam && ["patient", "caregiver", "admin"].includes(roleParam)) {
      setFormData((prev) => ({ ...prev, role: roleParam }));
    }
  }, [searchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await login(formData);
      if (res.user?.role === "admin") {
        router.push("/admin/dashboard");
      } else if (res.user?.role === "caregiver") {
        router.push("/caregiver/dashboard");
      } else {
        router.push("/dashboard");
      }
    } catch (err) {
      setError(err.message || "Authentication failed. Please verify your credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-8">
      <div className="gov-card border border-slate-200 rounded-xl shadow-md overflow-hidden bg-white">
        <div className="gov-card-header bg-slate-50 border-b border-slate-200 p-6">
          <span className="text-xs font-bold text-[#0b386b] uppercase tracking-wider block">
            National Health Digital Gateway
          </span>
          <h2 className="text-2xl font-bold text-slate-900 mt-1 flex items-center gap-2">
            <Lock className="w-5 h-5 text-[#0b386b]" />
            Sign In to PillSync
          </h2>
        </div>

        <div className="p-6 sm:p-8">
          {error && (
            <div className="mb-5 p-3.5 bg-red-50 border-l-4 border-red-600 rounded-r-lg text-sm text-red-800">
              <strong>Sign In Failed:</strong> {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <GovSelect
              label="Account Role"
              name="role"
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value })}
              options={[
                { value: "patient", label: "Patient (Citizen)" },
                { value: "caregiver", label: "Caregiver" },
                { value: "admin", label: "Administrator" },
              ]}
              required
            />

            <GovInput
              label="Email Address"
              name="email"
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
              placeholder="e.g. name@example.com"
            />

            <GovInput
              label="Password"
              name="password"
              type="password"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              required
              placeholder="••••••••••••"
            />

            <GovButton
              type="submit"
              variant="primary"
              loading={loading}
              className="w-full py-3 text-base font-bold shadow-md rounded-lg mt-2"
            >
              Sign In
            </GovButton>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 text-sm text-center text-slate-600">
            Don't have an account?{" "}
            <Link href="/register" className="text-[#0b386b] font-bold hover:underline">
              Register as Citizen
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500 text-xs">Loading official login terminal...</div>}>
      <LoginFormContent />
    </Suspense>
  );
}
