import { useState } from 'react'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'


export default function PasswordInput({
  label = 'Password',
  value,
  onChange,
  placeholder = 'Enter your password',
  autoComplete = 'current-password',
}) {
  const [showPassword, setShowPassword] =
    useState(false)

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-slate-700">
        {label}
      </label>

      <div className="relative">

        <LockKeyhole
          size={18}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />

        <input
          type={showPassword ? 'text' : 'password'}
          aria-label={label}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
          className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-12 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
        />

        <button
          type="button"
          aria-label={
            showPassword
              ? 'Hide password'
              : 'Show password'
          }
          onClick={() =>
            setShowPassword(!showPassword)
          }
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-teal-600"
        >
          {showPassword
            ? <EyeOff size={19} />
            : <Eye size={19} />
          }
        </button>

      </div>
    </div>
  )
}