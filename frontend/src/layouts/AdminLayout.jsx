import { ShieldCheck, Users } from "lucide-react";
import AppShell from "../components/common/AppShell";

const ADMIN_NAV = [
  { to: "/admin", label: "Administration", icon: ShieldCheck, end: true },
  { to: "/admin/assignments", label: "Caregiver Assignments", icon: Users },
];

export default function AdminLayout({ title, subtitle, children }) {
  return (
    <AppShell navItems={ADMIN_NAV} title={title} subtitle={subtitle}>
      {children}
    </AppShell>
  );
}
