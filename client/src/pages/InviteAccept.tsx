import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Loader2, MailCheck, ShieldAlert } from "lucide-react";
import { acceptWorkspaceInvitation } from "../services/workspace.service";
import useAuthStore from "../store/auth.store";

function InviteAccept() {
  const { token = "" } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const isLoading = useAuthStore((state) => state.isLoading);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user || !token) return;
    let active = true;
    acceptWorkspaceInvitation(token)
      .then(({ workspaceId }) => {
        if (active) navigate(`/workspaces/${workspaceId}/team`, { replace: true });
      })
      .catch((acceptError) => {
        if (!active) return;
        console.error("Could not accept workspace invitation", acceptError);
        setError((acceptError as { response?: { data?: { message?: string } } }).response?.data?.message || "This invitation could not be accepted.");
      });
    return () => {
      active = false;
    };
  }, [user, token, navigate]);

  if (isLoading || (user && !error)) {
    return <div className="flex min-h-screen items-center justify-center gap-3 text-slate-500"><Loader2 className="animate-spin" size={20} />Accepting invitation…</div>;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-5">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        {error ? <ShieldAlert className="mx-auto text-rose-500" size={36} /> : <MailCheck className="mx-auto text-indigo-600" size={36} />}
        <h1 className="mt-4 text-xl font-bold text-slate-900">{error ? "Invitation unavailable" : "You're invited to SyncBoard"}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">{error || "Sign in or create an account to accept this workspace invitation."}</p>
        {user ? (
          <Link to="/dashboard" className="mt-6 inline-flex rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white">Go to dashboard</Link>
        ) : !error && (
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/login" state={{ redirectTo: `/invite/${token}` }} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">Sign in</Link>
            <Link to="/signup" state={{ redirectTo: `/invite/${token}` }} className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white">Create account</Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default InviteAccept;
