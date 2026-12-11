import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  CheckSquare,
  CircleCheck,
  FolderKanban,
  Loader2,
  Pencil,
  Plus,
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import useAuthStore from "../store/auth.store";
import {
  createWorkspace,
  deleteWorkspace,
  getWorkspaces,
  updateWorkspace,
  type Workspace,
} from "../services/workspace.service";
import {
  getWorkspaceProjects,
  type Project,
} from "../services/project.service";
import { getAssignedTasks, type AssignedTask } from "../services/task.service";
import FeedbackBanner from "../components/FeedbackBanner";

function Dashboard() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [assignedTasks, setAssignedTasks] = useState<AssignedTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [editingWorkspace, setEditingWorkspace] = useState<Workspace | null>(null);
  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceDescription, setWorkspaceDescription] = useState("");
  const [creatingWorkspace, setCreatingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState("");
  const [deletingWorkspaceId, setDeletingWorkspaceId] = useState("");

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setLoadError("");
      try {
        const nextWorkspaces = await getWorkspaces();
        const [projectGroups, nextAssignedTasks] = await Promise.all([
          Promise.all(nextWorkspaces.map((workspace) => getWorkspaceProjects(workspace.id))),
          getAssignedTasks(),
        ]);
        if (!active) return;
        setWorkspaces(nextWorkspaces);
        setProjects(projectGroups.flat());
        setAssignedTasks(nextAssignedTasks);
      } catch (error) {
        console.error("Could not load dashboard data", error);
        if (active) setLoadError("Could not load your workspace data. Check your connection and try again.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  async function handleSaveWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceName.trim()) return;

    try {
      setCreatingWorkspace(true);
      setWorkspaceError("");
      const data = {
        name: workspaceName.trim(),
        description: workspaceDescription.trim(),
      };
      if (editingWorkspace) {
        const updatedWorkspace = await updateWorkspace(editingWorkspace.id, data);
        setWorkspaces((current) => current.map((workspace) =>
          workspace.id === updatedWorkspace.id ? updatedWorkspace : workspace,
        ));
      } else {
        const newWorkspace = await createWorkspace(data);
        setWorkspaces((current) => [newWorkspace, ...current]);
      }
      setWorkspaceName("");
      setWorkspaceDescription("");
      setEditingWorkspace(null);
      setShowWorkspaceModal(false);
    } catch (error) {
      console.error("Could not save workspace", error);
      setWorkspaceError(`Could not ${editingWorkspace ? "update" : "create"} workspace. Please try again.`);
    } finally {
      setCreatingWorkspace(false);
    }
  }

  async function handleDeleteWorkspace(workspace: Workspace) {
    if (!window.confirm(`Permanently delete "${workspace.name}" and all its boards and cards?`)) return;
    try {
      setDeletingWorkspaceId(workspace.id);
      setWorkspaceError("");
      await deleteWorkspace(workspace.id);
      setWorkspaces((current) => current.filter((item) => item.id !== workspace.id));
      setProjects((current) => current.filter((project) => project.workspaceId !== workspace.id));
      setReloadKey((key) => key + 1);
    } catch (error) {
      console.error("Could not delete workspace", error);
      setWorkspaceError("Could not delete workspace. Please try again.");
    } finally {
      setDeletingWorkspaceId("");
    }
  }

  function openCreateWorkspace() {
    setEditingWorkspace(null);
    setWorkspaceName("");
    setWorkspaceDescription("");
    setWorkspaceError("");
    setShowWorkspaceModal(true);
  }

  function openEditWorkspace(workspace: Workspace) {
    setEditingWorkspace(workspace);
    setWorkspaceName(workspace.name);
    setWorkspaceDescription(workspace.description || "");
    setWorkspaceError("");
    setShowWorkspaceModal(true);
  }
  const openTasks = assignedTasks.filter((task) => task.status !== "DONE").length;
  const completedTasks = assignedTasks.filter((task) => task.status === "DONE").length;
  const stats = [
    { title: "Workspaces", value: workspaces.length, icon: Users, color: "bg-orange-100 text-orange-600", path: "/team" },
    { title: "Boards", value: projects.length, icon: FolderKanban, color: "bg-violet-100 text-violet-600", path: "/projects" },
    { title: "My open tasks", value: openTasks, icon: CheckSquare, color: "bg-blue-100 text-blue-600", path: "/tasks?status=open" },
    { title: "My completed tasks", value: completedTasks, icon: CircleCheck, color: "bg-emerald-100 text-emerald-600", path: "/tasks?status=done" },
  ];

  return (
    <div className="min-h-full bg-[#f7f8fc]">
      <div className="mx-auto max-w-7xl space-y-8 p-5 sm:p-8">
        <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="mb-2 text-sm font-medium text-indigo-600">YOUR WORKSPACE</p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              Welcome back, {user?.name?.split(" ")[0] || "there"}!
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              A live overview of your workspaces, boards, and assigned tasks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/settings")}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-indigo-200 hover:text-indigo-600"
          >
            <Shield size={17} />
            Account settings
          </button>
          <button
            type="button"
            onClick={() => navigate("/projects")}
            className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-700"
          >
            <Plus size={18} />
            Create New Board
          </button>
        </section>

        {loadError && (
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex-1"><FeedbackBanner message={loadError} /></div>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Try again
            </button>
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <button
                key={stat.title}
                type="button"
                onClick={() => navigate(stat.path)}
                aria-label={`View ${stat.title.toLowerCase()}`}
                className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-500">{stat.title}</p>
                  <div className="flex items-center gap-2">
                    <div className={`rounded-xl p-2.5 ${stat.color}`}><Icon size={20} /></div>
                    <ArrowUpRight size={16} className="text-slate-300 transition group-hover:text-indigo-500" />
                  </div>
                </div>
                <h3 className="mt-4 text-3xl font-bold text-slate-900">
                  {loading ? <Loader2 size={25} className="animate-spin text-slate-400" /> : stat.value}
                </h3>
                <p className="mt-2 text-xs font-medium text-slate-400 group-hover:text-indigo-600">Open {stat.title.toLowerCase()}</p>
              </button>
            );
          })}
        </section>

        <section>
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Your Workspaces</h2>
              <p className="mt-1 text-sm text-slate-500">Open a workspace to manage its members and roles.</p>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={openCreateWorkspace}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 px-3 py-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50"
              >
                <Plus size={16} />
                Create
              </button>
              <button
                type="button"
                onClick={() => navigate("/team")}
                className="text-sm font-semibold text-indigo-600 hover:text-indigo-700"
              >
                View all
              </button>
            </div>
          </div>
          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-10 text-slate-500">
              <Loader2 size={18} className="animate-spin" /> Loading workspaces...
            </div>
          ) : workspaces.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
              <Users size={32} className="mx-auto text-slate-400" />
              <h3 className="mt-3 font-semibold text-slate-900">No workspaces yet</h3>
              <p className="mt-1 text-sm text-slate-500">Create one to start collaborating with your team.</p>
              <button
                type="button"
                onClick={openCreateWorkspace}
                className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Create workspace
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {workspaces.slice(0, 3).map((workspace) => {
                const role = workspace.members.find((member) => member.userId === user?.id)?.role;
                const canManageWorkspace = role === "OWNER" || role === "ADMIN";
                return (
                  <div
                    key={workspace.id}
                    className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/workspaces/${workspace.id}/team`)}
                        aria-label={`Open ${workspace.name} workspace`}
                        className="min-w-0 flex-1 text-left focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                      >
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                          <Users size={19} />
                        </div>
                        <h3 className="mt-4 truncate font-bold text-slate-900">{workspace.name}</h3>
                        <p className="mt-1 min-h-5 truncate text-sm text-slate-500">
                          {workspace.description || `${workspace.members.length} member(s)`}
                        </p>
                      </button>
                      {canManageWorkspace && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditWorkspace(workspace)}
                            aria-label={`Edit ${workspace.name}`}
                            title="Edit workspace"
                            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                          >
                            <Pencil size={16} />
                          </button>
                          {role === "OWNER" && (
                            <button
                              type="button"
                              disabled={deletingWorkspaceId === workspace.id}
                              onClick={() => void handleDeleteWorkspace(workspace)}
                              aria-label={`Delete ${workspace.name}`}
                              title="Delete workspace"
                              className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                            >
                              {deletingWorkspaceId === workspace.id
                                ? <Loader2 size={16} className="animate-spin" />
                                : <Trash2 size={16} />}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/workspaces/${workspace.id}/team`)}
                      className="mt-4 flex w-full items-center justify-between border-t border-slate-100 pt-3 text-left focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                    >
                      <span className="text-xs text-slate-500">{workspace.members.length} member(s)</span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold capitalize text-indigo-600">
                        {role?.toLowerCase() || "Member"} <ArrowUpRight size={14} />
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section>
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Your Boards</h2>
              <p className="mt-1 text-sm text-slate-500">Boards from the workspaces you belong to.</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/projects")}
              className="text-sm font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View all
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-slate-500">
              <Loader2 size={19} className="animate-spin" /> Loading boards...
            </div>
          ) : projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <FolderKanban size={36} className="mx-auto text-slate-400" />
              <h3 className="mt-3 font-semibold text-slate-900">No boards yet</h3>
              <p className="mt-1 text-sm text-slate-500">Create a board or ask a teammate to invite you to one.</p>
              <button
                type="button"
                onClick={() => navigate("/projects")}
                className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Browse boards
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {projects.slice(0, 3).map((project) => {
                const workspace = workspaces.find((item) => item.id === project.workspaceId);
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => navigate(`/projects/${project.id}`)}
                    className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                      <FolderKanban size={20} />
                    </div>
                    <h3 className="mt-4 font-bold text-slate-900">{project.name}</h3>
                    <p className="mt-1 text-sm text-slate-500">{project.description || "No description provided."}</p>
                    <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                      <span className="truncate text-xs font-medium text-slate-500">{workspace?.name || "Workspace"}</span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
                        Open board <ArrowRight size={14} />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 p-5">
            <div>
              <h2 className="font-bold text-slate-900">My Tasks</h2>
              <p className="mt-1 text-sm text-slate-500">
                {loading ? "Loading assigned tasks..." : `${assignedTasks.length} task(s) assigned to you`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/tasks")}
              className="text-sm font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View all
            </button>
          </div>
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-8 text-sm text-slate-500">
              <Loader2 size={17} className="animate-spin" /> Loading tasks...
            </div>
          ) : assignedTasks.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No tasks are assigned to you yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {assignedTasks.slice(0, 4).map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${task.projectId}`)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50 focus:outline-none focus-visible:bg-indigo-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">{task.title}</p>
                      <p className="mt-1 truncate text-xs text-slate-500">{task.project.name} · {task.list.name}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        task.status === "DONE" ? "bg-emerald-50 text-emerald-700" : task.status === "IN_PROGRESS" ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"
                      }`}>
                        {task.status === "DONE" ? "Done" : task.status === "IN_PROGRESS" ? "In progress" : "To do"}
                      </span>
                      <ArrowRight size={15} className="text-slate-400" />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {showWorkspaceModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">{editingWorkspace ? "Edit Workspace" : "Create Workspace"}</h2>
              <button
                type="button"
                onClick={() => { setShowWorkspaceModal(false); setEditingWorkspace(null); }}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <p className="mt-1 text-sm text-slate-500">{editingWorkspace ? "Update this workspace's name and description." : "Create a workspace to organize projects and teammates."}</p>
            <form onSubmit={handleSaveWorkspace} className="mt-6 space-y-4">
              {workspaceError && <FeedbackBanner message={workspaceError} />}
              <div>
                <label htmlFor="workspace-name" className="mb-1 block text-sm font-medium text-slate-700">Workspace name</label>
                <input
                  id="workspace-name"
                  value={workspaceName}
                  onChange={(event) => setWorkspaceName(event.target.value)}
                  placeholder="e.g. My Team"
                  required
                  maxLength={100}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="workspace-description" className="mb-1 block text-sm font-medium text-slate-700">Description (optional)</label>
                <textarea
                  id="workspace-description"
                  value={workspaceDescription}
                  onChange={(event) => setWorkspaceDescription(event.target.value)}
                  placeholder="What is this workspace for?"
                  rows={3}
                  maxLength={500}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => { setShowWorkspaceModal(false); setEditingWorkspace(null); }}
                  disabled={creatingWorkspace}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingWorkspace || !workspaceName.trim()}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {creatingWorkspace ? "Saving..." : editingWorkspace ? "Save Changes" : "Create Workspace"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;
