import AuthPanel from "../components/AuthPanel";

export default function RegisterPage({ onAuthenticated }) {
  return (
    <AuthPanel
      mode="register"
      onAuthenticated={onAuthenticated}
    />
  );
}