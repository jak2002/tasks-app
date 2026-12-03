import { useState, useEffect } from "react";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../firebase/config";
import "../App.css";

function getResetErrorMessage(error) {
  switch (error?.code) {
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/user-not-found":
      return "No account was found with that email address.";
    case "auth/too-many-requests":
      return "Too many reset requests. Please wait a moment and try again.";
    default:
      return "Could not send a password reset email. Please try again.";
  }
}

export default function ForgotPasswordModal({
  isOpen,
  initialEmail = "",
  onClose,
}) {
  const [email, setEmail] = useState(initialEmail);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (isOpen) {
      setEmail(initialEmail);
      setStatusMessage("");
      setErrorMessage("");
      setIsSubmitting(false);
    }
  }, [isOpen, initialEmail]);

  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (e) => {
      if (e.key === "Escape") {
        onClose?.();
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setErrorMessage("Enter the email address linked to your account.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");
    setStatusMessage("");

    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setStatusMessage(
        `Password reset link sent to ${trimmedEmail}. Check your inbox and spam folder.`
      );
    } catch (error) {
      setErrorMessage(getResetErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="forgot-password-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose?.();
        }
      }}
    >
      <form className="modal-card" onSubmit={handleSubmit}>
        <h2 id="forgot-password-title">Reset Password</h2>
        <p className="muted-text">
          Enter your email address and we will send a link to reset your password.
        </p>

        <div className="form-group">
          <label htmlFor="reset-email-input">Email Address</label>
          <input
            id="reset-email-input"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoFocus
            required
          />
        </div>

        {errorMessage && (
          <div className="error-banner" role="alert">
            <span>{errorMessage}</span>
          </div>
        )}

        {statusMessage && (
          <p className="profile-notice" role="status">
            {statusMessage}
          </p>
        )}

        <div className="form-actions">
          <button
            type="button"
            className="secondary-action-btn"
            onClick={onClose}
          >
            Close
          </button>
          <button
            type="submit"
            className="primary-action-btn"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Sending..." : "Send Reset Link"}
          </button>
        </div>
      </form>
    </div>
  );
}