import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Copy, Loader2, MailPlus, Pencil, Shield, Trash2, UserMinus, Users } from "lucide-react";
import {
  createWorkspaceInvitation,
  deleteWorkspace,
  getWorkspaceMembers,
  getWorkspaces,
  removeWorkspaceMember,
  updateWorkspace,
  updateWorkspaceMemberRole,
  type Workspace,
  type WorkspaceMember,
  type WorkspaceRole,
} from "../services/workspace.service";
import useAuthStore from "../store/auth.store";

type AssignableRole = Exclude<WorkspaceRole, "OWNER">;

function WorkspaceTeam() {
  const { workspaceId = "" } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const currentUser = useAuthStore((state) => state.user);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceDescription, setWorkspaceDescription] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AssignableRole>("MEMBER");
  const [inviteUrl, setInviteUrl] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    try {
      const [workspaces, workspaceMembers] = await Promise.all([
        getWorkspaces(),
        getWorkspaceMembers(workspaceId),
      ]);
      setWorkspace(workspaces.find((item) => item.id === workspaceId) ?? null);
      setMembers(workspaceMembers);
      setError("");
    } catch (loadError) {
      console.error("Could not load workspace members", loadError);
      setError("Could not load this workspace's members. Please retry.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  const myRole = members.find((member) => member.userId === currentUser?.id)?.role;
  const canManage = myRole === "OWNER" || myRole === "ADMIN";
  const isOwner = myRole === "OWNER";

  async function saveWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceName.trim()) return;
    setBusy(true);
    setError("");
    try {
      const updated = await updateWorkspace(workspaceId, {
        name: workspaceName.trim(),
        description: workspaceDescription.trim(),
      });
      setWorkspace(updated);
      setWorkspaceModalOpen(false);
      setNotice("Workspace updated.");
    } catch (updateError) {
      console.error("Could not update workspace", updateError);
      setError((updateError as { response?: { data?: { message?: string } } }).response?.data?.message || "Could not update this workspace.");
    } finally {
      setBusy(false);
    }
  }

  async function removeWorkspace() {
    if (!workspace || !window.confirm(`Permanently delete "${workspace.name}" and all its boards and cards?`)) return;
    setBusy(true);
    setError("");
    try {
      await deleteWorkspace(workspaceId);
      navigate("/dashboard", { replace: true });
    } catch (deleteError) {
      console.error("Could not delete workspace", deleteError);
      setError((deleteError as { response?: { data?: { message?: string } } }).response?.data?.message || "Could not delete this workspace.");
      setBusy(false);
    }
  }

  async function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const invitation = await createWorkspaceInvitation(workspaceId, {
        email: email.trim() || undefined,
        role,
      });
      setInviteUrl(invitation.inviteUrl);
      setNotice(invitation.invitedEmail ? "Invitation email sent." : "Invite link created. Share it with your teammate.");
      setEmail("");
    } catch (inviteError) {
      console.error("Could not create workspace invitation", inviteError);
      setError((inviteError as { response?: { data?: { message?: string } } }).response?.data?.message || "Could not create invitation. Check your email settings and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setNotice("Invite link copied.");
    } catch (copyError) {
      console.error("Could not copy invitation link", copyError);
      setError("Clipboard access was denied. Copy the invitation link manually.");
    }
  }

  async function changeRole(member: WorkspaceMember, nextRole: AssignableRole) {
    setBusy(true);
    setError("");
    try {
      await updateWorkspaceMemberRole(workspaceId, member.userId, nextRole);
      await reload();
    } catch (roleError) {
      console.error("Could not update member role", roleError);
      setError((roleError as { response?: { data?: { message?: string } } }).response?.data?.message || "Could not update this member's role.");
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(member: WorkspaceMember) {
    if (!window.confirm(`Remove ${member.user.name} from this workspace?`)) return;
    setBusy(true);
    setError("");
    try {
      await removeWorkspaceMember(workspaceId, member.userId);
      await reload();
    } catch (removeError) {
      console.error("Could not remove workspace member", removeError);
      setError((removeError as { response?: { data?: { message?: string } } }).response?.data?.message || "Could not remove this member.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center gap-2 text-slate-500"><Loader2 size={18} className="animate-spin" />Loading team…</div>;
  }

  if (!workspace) {
    return (
      <div className="p-8 text-center text-slate-600">
        <p>Workspace not found or you no longer have access.</p>
        <Link to="/dashboard" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700">
          <ArrowLeft size={16} />Back to overview
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-[#f7f8fc] p-5 sm:p-8">
      <div className="mx-auto max-w-5xl">
        <Link to="/dashboard" className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-600"><ArrowLeft size={16} />Back to overview</Link>
        <div className="mb-7">
          <div className="flex items-center gap-2 text-sm font-semibold text-indigo-600"><Users size={17} />Workspace team</div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="mt-2 text-3xl font-bold text-slate-900">{workspace.name}</h1>
            {canManage && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setWorkspaceName(workspace.name);
                    setWorkspaceDescription(workspace.description || "");
                    setWorkspaceModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-indigo-200 hover:text-indigo-600"
                >
                  <Pencil size={15} />Edit workspace
                </button>
                {isOwner && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void removeWorkspace()}
                    className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <Trash2 size={15} />Delete
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <p className="text-sm text-slate-500">Members can view boards; viewers have read-only access.</p>
            <Link to={`/projects?workspaceId=${workspace.id}`} className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">View workspace boards</Link>
          </div>
          {workspaceModalOpen && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
              <form onSubmit={saveWorkspace} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
                <h2 className="text-xl font-bold text-slate-900">Edit workspace</h2>
                <label className="block text-sm font-medium text-slate-700">
                  Workspace name
                  <input value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} required maxLength={100} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Description
                  <textarea value={workspaceDescription} onChange={(event) => setWorkspaceDescription(event.target.value)} maxLength={500} rows={3} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                </label>
                <div className="flex justify-end gap-3">
                  <button type="button" onClick={() => setWorkspaceModalOpen(false)} disabled={busy} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
                  <button type="submit" disabled={busy || !workspaceName.trim()} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving..." : "Save changes"}</button>
                </div>
              </form>
            </div>
          )}
        </div>

        {(error || notice) && <div role="status" className={`mb-5 rounded-xl border px-4 py-3 text-sm ${error ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || notice}</div>}

        {canManage && (
          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-3"><div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600"><MailPlus size={19} /></div><div><h2 className="font-bold text-slate-900">Invite a teammate</h2><p className="mt-1 text-sm text-slate-500">Send an email invitation or create a shareable link. Invitations expire after 7 days.</p></div></div>
            <form onSubmit={createInvite} className="mt-5 grid gap-3 md:grid-cols-[1fr_180px_auto]">
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email address (leave empty for a link)" className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400" />
              <select value={role} onChange={(event) => setRole(event.target.value as AssignableRole)} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm">
                <option value="MEMBER">Member</option><option value="VIEWER">Viewer</option>{isOwner && <option value="ADMIN">Admin</option>}
              </select>
              <button disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{busy ? <Loader2 size={16} className="animate-spin" /> : <MailPlus size={16} />}{email ? "Send invite" : "Create link"}</button>
            </form>
            {inviteUrl && <div className="mt-4 flex flex-col gap-2 rounded-lg bg-slate-50 p-3 sm:flex-row sm:items-center"><input readOnly value={inviteUrl} aria-label="Invitation link" className="min-w-0 flex-1 bg-transparent text-xs text-slate-600 outline-none" /><button onClick={() => void copyInvite()} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Copy size={14} />Copy link</button></div>}
          </section>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold text-slate-900">Members</h2><p className="mt-1 text-xs text-slate-500">{members.length} people in this workspace</p></div><Shield size={18} className="text-slate-400" /></div>
          <ul className="divide-y divide-slate-100">
            {members.map((member) => (
              <li key={member.userId} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700">{member.user.name.slice(0, 1).toUpperCase()}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{member.user.name}</p><p className="truncate text-xs text-slate-500">{member.user.email}</p></div></div>
                <div className="flex items-center gap-2">
                  {canManage && member.role !== "OWNER" ? (
                    <select disabled={busy || (!isOwner && member.role === "ADMIN")} value={member.role} onChange={(event) => void changeRole(member, event.target.value as AssignableRole)} aria-label={`Role for ${member.user.name}`} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">
                      <option value="ADMIN" disabled={!isOwner}>Admin</option><option value="MEMBER">Member</option><option value="VIEWER">Viewer</option>
                    </select>
                  ) : <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{member.role[0] + member.role.slice(1).toLowerCase()}</span>}
                  {canManage && member.role !== "OWNER" && <button disabled={busy || (!isOwner && member.role === "ADMIN")} onClick={() => void removeMember(member)} aria-label={`Remove ${member.user.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"><UserMinus size={17} /></button>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export default WorkspaceTeam;
