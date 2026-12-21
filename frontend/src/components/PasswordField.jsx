import { useState } from "react";
import Icon from "./Icon";

export default function PasswordField({
  label = "Password",
  value,
  onChange,
  autoComplete,
  placeholder,
  minLength,
  maxLength,
  required = true,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <label className="password-label">
      {label}
      <span className="password-control">
        <span className="password-leading-icon">
          <Icon name="lock" size={17} />
        </span>
        <input
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          minLength={minLength}
          maxLength={maxLength}
          required={required}
          value={value}
          onChange={onChange}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          <Icon name={visible ? "eyeOff" : "eye"} size={18} />
        </button>
      </span>
    </label>
  );
}
