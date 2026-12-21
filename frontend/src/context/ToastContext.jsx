
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from "react";

import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X
} from "lucide-react";

import "./ToastContext.css";

const ToastContext = createContext(null);

const toastIcons = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);
  const timers = useRef({});

  const dismissToast = useCallback((id) => {
    clearTimeout(timers.current[id]);
    delete timers.current[id];

    setToasts((current) =>
      current.filter((toast) => toast.id !== id)
    );
  }, []);

  const showToast = useCallback(
    (message, type = "success", duration = 3500) => {
      const id = ++nextId.current;

      setToasts((current) => [
        ...current,
        {
          id,
          message,
          type
        }
      ]);

      if (duration > 0) {
        timers.current[id] = setTimeout(() => {
          dismissToast(id);
        }, duration);
      }

      return id;
    },
    [dismissToast]
  );

  // Listen for successful API transactions globally.
  useEffect(() => {
    const handleGlobalSuccess = (event) => {
      const { message, type = "success" } = event.detail || {};

      if (message) {
        showToast(message, type);
      }
    };

    window.addEventListener(
      "pillsync:success",
      handleGlobalSuccess
    );

    return () => {
      window.removeEventListener(
        "pillsync:success",
        handleGlobalSuccess
      );
    };
  }, [showToast]);

  // Clear all active timers when the provider unmounts.
  useEffect(() => {
    return () => {
      Object.values(timers.current).forEach(clearTimeout);
    };
  }, []);

  return (
    <ToastContext.Provider
      value={{
        showToast,
        dismissToast
      }}
    >
      {children}

      <div
        className="toast-container"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => {
          const Icon = toastIcons[toast.type] || Info;

          return (
            <div
              key={toast.id}
              className={`app-toast app-toast-${toast.type}`}
              role={
                toast.type === "error"
                  ? "alert"
                  : "status"
              }
            >
              <Icon
                className="toast-icon"
                size={22}
              />

              <div className="toast-message">
                {toast.message}
              </div>

              <button
                type="button"
                className="toast-close"
                onClick={() => dismissToast(toast.id)}
                aria-label="Close notification"
              >
                <X size={17} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error(
      "useToast must be used inside ToastProvider."
    );
  }

  return context;
}
