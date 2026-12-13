import {
  LayoutDashboard,
  UserRound,
  HeartPulse,
  Pill,
  CalendarDays,
  History,
  Users,
  UserCog,
  ShieldCheck,
  Link2,
} from 'lucide-react'


export const navigationItems = {

  patient: [
    {
      label: 'Dashboard',
      path: '/patient/dashboard',
      icon: LayoutDashboard,
    },
    {
      label: 'My Profile',
      path: '/patient/profile',
      icon: UserRound,
    },
    {
      label: 'Health Conditions',
      path: '/patient/health-conditions',
      icon: HeartPulse,
    },
  ],

  caregiver: [
    {
      label: 'Dashboard',
      path: '/caregiver/dashboard',
      icon: LayoutDashboard,
    },
    {
      label: 'My Profile',
      path: '/caregiver/profile',
      icon: UserRound,
    },
    {
      label: 'Assigned Patients',
      path: '/caregiver/patients',
      icon: Users,
    },
  ],

  admin: [
    {
      label: 'Dashboard',
      path: '/admin/dashboard',
      icon: LayoutDashboard,
    },
    {
      label: 'User Management',
      path: '/admin/users',
      icon: UserCog,
    },
    {
      label: 'Patients',
      path: '/admin/patients',
      icon: HeartPulse,
    },
    {
      label: 'Caregivers',
      path: '/admin/caregivers',
      icon: ShieldCheck,
    },
    {
      label: 'Caregiver Assignments',
      path: '/admin/assignments',
      icon: Link2,
    },
  ],
}


export const upcomingPatientFeatures = [
  {
    label: 'My Medicines',
    icon: Pill,
  },
  {
    label: 'Medication Schedule',
    icon: CalendarDays,
  },
  {
    label: 'Medication History',
    icon: History,
  },
]