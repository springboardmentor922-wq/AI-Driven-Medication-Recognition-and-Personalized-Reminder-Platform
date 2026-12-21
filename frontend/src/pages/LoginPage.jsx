import AuthPanel from "../components/AuthPanel";

export default function LoginPage({ onAuthenticated }) {
  return (
    <AuthPanel
      mode="login"
      onAuthenticated={onAuthenticated}
    />
  );
}