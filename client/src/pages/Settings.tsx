import { useState } from "react";
import type { FormEvent } from "react";
import { KeyRound, Loader2, Mail, Save, ShieldCheck, UserRound } from "lucide-react";
import axios from "axios";
import FeedbackBanner from "../components/FeedbackBanner";
import { changePassword, updateProfile } from "../services/auth.service";
import useAuthStore from "../store/auth.store";

function Settings() {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);

  const [name, setName] = useState(user?.name ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ tone: "error" | "success"; message: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ tone: "error" | "success"; message: string } | null>(null);

  function getErrorMessage(error: unknown, fallback: string) {
    if (axios.isAxiosError<{ message?: string }>(error)) {
      return error.response?.data?.message || fallback;
    }
    return fallback;
  }

  async function handleProfileSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    if (!nextName || nextName === user?.name) return;

    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      const updatedUser = await updateProfile(nextName);
      setUser(updatedUser);
      setName(updatedUser.name);
      setProfileFeedback({ tone: "success", message: "Your profile has been updated." });
    } catch (error) {
      console.error("Could not update profile", error);
      setProfileFeedback({
        tone: "error",
        message: getErrorMessage(error, "Could not update your profile. Please try again."),
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordFeedback(null);
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ tone: "error", message: "The new passwords do not match." });
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordFeedback({ tone: "error", message: "Choose a password different from your current password." });
      return;
    }

    setSavingPassword(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordFeedback({
        tone: "success",
        message: "Password updated. Other active sessions have been signed out.",
      });
    } catch (error) {
      console.error("Could not change password", error);
      setPasswordFeedback({
        tone: "error",
        message: getErrorMessage(error, "Could not change your password. Please try again."),
      });
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="min-h-full bg-[#f7f8fc] p-5 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-7">
        <header>
          <p className="mb-2 text-sm font-medium text-indigo-600">YOUR ACCOUNT</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Settings</h1>
          <p className="mt-2 text-sm text-slate-500">
            Manage your profile details and keep your account secure.
          </p>
        </header>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-5">
            <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
              <UserRound size={20} />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Profile</h2>
              <p className="mt-0.5 text-sm text-slate-500">Update how your name appears to teammates.</p>
            </div>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-5 p-6">
            {profileFeedback && (
              <FeedbackBanner
                tone={profileFeedback.tone}
                message={profileFeedback.message}
                onDismiss={() => setProfileFeedback(null)}
              />
            )}
            <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-lg font-bold text-white">
                {name.trim().charAt(0).toUpperCase() || "U"}
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">{name || "Your account"}</p>
                <p className="truncate text-sm text-slate-500">{user?.email}</p>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Full name
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  minLength={2}
                  maxLength={50}
                  autoComplete="name"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
              <div className="block text-sm font-medium text-slate-700">
                Email address
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-500">
                  <Mail size={16} className="shrink-0" />
                  <span className="truncate">{user?.email || "Not available"}</span>
                  <span className="ml-auto shrink-0 text-xs">Read-only</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={savingProfile || !name.trim() || name.trim() === user?.name}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingProfile ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                {savingProfile ? "Saving..." : "Save profile"}
              </button>
            </div>
          </form>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-5">
            <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Security</h2>
              <p className="mt-0.5 text-sm text-slate-500">Change your password to protect your account.</p>
            </div>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-5 p-6">
            {passwordFeedback && (
              <FeedbackBanner
                tone={passwordFeedback.tone}
                message={passwordFeedback.message}
                onDismiss={() => setPasswordFeedback(null)}
              />
            )}
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
                Current password
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                  maxLength={128}
                  autoComplete="current-password"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:max-w-md"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                New password
                <input
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
                <span className="mt-1.5 block text-xs font-normal text-slate-500">Use at least 8 characters.</span>
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Confirm new password
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="inline-flex items-center gap-2 text-xs text-slate-500">
                <KeyRound size={15} />
                Changing your password signs out your other active sessions.
              </p>
              <button
                type="submit"
                disabled={savingPassword || !currentPassword || newPassword.length < 8 || !confirmPassword}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingPassword && <Loader2 size={16} className="animate-spin" />}
                {savingPassword ? "Updating..." : "Update password"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

export default Settings;
