
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Plus, FolderKanban, ArrowRight, Loader2, Pencil, Archive, Trash2 } from "lucide-react";

import {
  getWorkspaces,
  type Workspace,
} from "../services/workspace.service";

import {
  getWorkspaceProjects,
  createProject,
  deleteProjectBoard,
  type Project,
  updateProjectBoard,
} from "../services/project.service";
import useAuthStore from "../store/auth.store";
import FeedbackBanner from "../components/FeedbackBanner";

function Projects() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const user = useAuthStore((state) => state.user);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedWorkspace, setSelectedWorkspace] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [pageError, setPageError] = useState("");

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);

  useEffect(() => {
    async function loadWorkspaces() {
      try {
        const data = await getWorkspaces();
        setWorkspaces(data);

        if (data.length > 0) {
          const requestedWorkspaceId = searchParams.get("workspaceId");
          const requestedWorkspace = data.find((workspace) => workspace.id === requestedWorkspaceId);
          setSelectedWorkspace(requestedWorkspace?.id ?? data[0].id);
        }
      } catch (error) {
        console.error("Failed to load workspaces:", error);
        setPageError("Could not load workspaces. Please refresh and try again.");
      } finally {
        setLoading(false);
      }
    }

    loadWorkspaces();
  }, [searchParams]);

  useEffect(() => {
    async function loadProjects() {
      if (!selectedWorkspace) {
        setProjects([]);
        return;
      }

      try {
        setLoading(true);
        const data = await getWorkspaceProjects(selectedWorkspace, includeArchived);
        setProjects(data);
      } catch (error) {
        console.error("Failed to load projects:", error);
        setPageError("Could not load boards for this workspace. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    loadProjects();
  }, [selectedWorkspace, includeArchived]);

  const currentRole = workspaces
    .find((workspace) => workspace.id === selectedWorkspace)
    ?.members.find((member) => member.userId === user?.id)?.role;
  const canEditBoards = Boolean(currentRole && currentRole !== "VIEWER");

  async function handleCreateProject(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!name.trim() || !selectedWorkspace) return;

    try {
      setCreating(true);
      setPageError("");

      const project = await createProject({
        name: name.trim(),
        description: description.trim(),
        workspaceId: selectedWorkspace,
      });

      setProjects((prev) => [project, ...prev]);

      setName("");
      setDescription("");
      setShowModal(false);
    } catch (error) {
      console.error("Failed to create project:", error);
      setPageError("Could not create project. Please try again.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRename(project: Project) {
    const nextName = window.prompt("Rename board", project.name);
    if (!nextName?.trim()) return;
    try {
      setPageError("");
      await updateProjectBoard(project.id, { name: nextName.trim() });
      setProjects((items) => items.map((item) => item.id === project.id ? { ...item, name: nextName.trim() } : item));
    } catch (error) {
      console.error("Could not rename board", error);
      setPageError("Could not rename the board.");
    }
  }

  async function handleArchive(project: Project) {
    const archived = !project.archivedAt;
    try {
      setPageError("");
      await updateProjectBoard(project.id, { archived });
      if (!includeArchived && archived) {
        setProjects((items) => items.filter((item) => item.id !== project.id));
      } else {
        setProjects((items) => items.map((item) => item.id === project.id ? { ...item, archivedAt: archived ? new Date().toISOString() : null } : item));
      }
    } catch (error) {
      console.error("Could not archive board", error);
      setPageError("Could not update the board.");
    }
  }

  async function handleDelete(project: Project) {
    if (!window.confirm(`Permanently delete "${project.name}" and its cards?`)) return;
    try {
      setPageError("");
      await deleteProjectBoard(project.id);
      setProjects((items) => items.filter((item) => item.id !== project.id));
    } catch (error) {
      console.error("Could not delete board", error);
      setPageError("Could not delete the board.");
    }
  }

  if (loading && workspaces.length === 0) {
    return <div className="p-10 text-center">Loading projects...</div>;
  }

  return (
    <div className="min-h-screen bg-[#f7f8fc] p-5 sm:p-8">
      <div className="mx-auto max-w-7xl">

        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Projects</h1>
            <p className="mt-2 text-sm text-slate-500">
              Manage your workspace projects.
            </p>
          </div>

          <button
            onClick={() => setShowModal(true)}
            disabled={!selectedWorkspace || !canEditBoards}
            className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Plus size={18} />
            Create Project
          </button>
        </div>

        <div className="mb-6 flex max-w-2xl flex-col gap-3 sm:flex-row sm:items-end">
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Select Workspace
            <select
              value={selectedWorkspace}
              onChange={(e) => setSelectedWorkspace(e.target.value)}
              className="mt-2 block w-full min-w-[260px] rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500"
            >
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
          </label>
          {selectedWorkspace && (
            <button
              type="button"
              onClick={() => navigate(`/workspaces/${selectedWorkspace}/team`)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:border-indigo-200 hover:text-indigo-600"
            >
              Manage members
            </button>
          )}
        </div>
        <label className="mb-5 flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={includeArchived} onChange={(event) => setIncludeArchived(event.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
          Show archived boards
        </label>

        {pageError && (
          <div className="mb-5">
            <FeedbackBanner message={pageError} onDismiss={() => setPageError("")} />
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
            <Loader2 className="animate-spin" size={20} />
            Loading projects...
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
            <FolderKanban className="mx-auto text-slate-400" size={40} />
            <h2 className="mt-4 font-semibold text-slate-800">
              No projects yet
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Create your first project in this workspace.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => (
              <div
                key={project.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                    <FolderKanban size={22} />
                  </div>
                  {canEditBoards && (
                    <div className="flex items-center gap-1">
                      <button onClick={() => void handleRename(project)} title="Rename board" aria-label={`Rename ${project.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"><Pencil size={15} /></button>
                      <button onClick={() => void handleArchive(project)} title={project.archivedAt ? "Restore board" : "Archive board"} aria-label={project.archivedAt ? `Restore ${project.name}` : `Archive ${project.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-amber-600"><Archive size={16} /></button>
                      <button onClick={() => void handleDelete(project)} title="Delete board" aria-label={`Delete ${project.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                    </div>
                  )}
                </div>

                <h2 className="mt-5 font-bold text-slate-900">
                  {project.name}
                </h2>

                <p className="mt-2 min-h-10 text-sm text-slate-500">
                  {project.description || "No description provided."}
                </p>

                <button
                  onClick={() => navigate(`/projects/${project.id}`)}
                  className="mt-5 flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  {project.archivedAt ? "Open archived board" : "Open Board"}
                  <ArrowRight size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreateProject}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-xl font-bold text-slate-900">
              Create New Project
            </h2>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Project Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter project name"
                required
                maxLength={100}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Project description"
                rows={3}
                maxLength={500}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg border px-4 py-2 text-sm"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={creating || !name.trim()}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {creating ? "Creating..." : "Create Project"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default Projects;
