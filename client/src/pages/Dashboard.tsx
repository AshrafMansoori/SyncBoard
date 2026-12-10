
import { useState, useEffect } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  FolderKanban,
  CheckSquare,
  Users,
  Plus,
  MoreHorizontal,
  CalendarDays,
  Clock3,
  CircleCheck,
  ArrowUpRight,
  ChevronDown,
  X,
} from "lucide-react";

import useAuthStore from "../store/auth.store";
import {
  getWorkspaces,
  createWorkspace,
  type Workspace,
} from "../services/workspace.service";

function Dashboard() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceDescription, setWorkspaceDescription] = useState("");
  const [creatingWorkspace, setCreatingWorkspace] = useState(false);

  useEffect(() => {
    async function loadWorkspaces() {
      try {
        const data = await getWorkspaces();
        setWorkspaces(data);
      } catch (error) {
        console.error("Failed to load workspaces:", error);
      } finally {
        setWorkspaceLoading(false);
      }
    }

    loadWorkspaces();
  }, []);

  async function handleCreateWorkspace(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!workspaceName.trim()) return;

    try {
      setCreatingWorkspace(true);

      const newWorkspace = await createWorkspace({
        name: workspaceName.trim(),
        description: workspaceDescription.trim(),
      });

      setWorkspaces((prev) => [newWorkspace, ...prev]);
      setWorkspaceName("");
      setWorkspaceDescription("");
      setShowWorkspaceModal(false);
    } catch (error) {
      console.error("Failed to create workspace:", error);
      alert("Could not create workspace. Please try again.");
    } finally {
      setCreatingWorkspace(false);
    }
  }

  const projects = [
    {
      name: "Website Redesign",
      description: "Redesign the company website",
      progress: 75,
      tasks: "12/16",
      color: "bg-violet-500",
      initials: ["A", "S", "R"],
    },
    {
      name: "Mobile Application",
      description: "Build the SyncBoard mobile app",
      progress: 45,
      tasks: "9/20",
      color: "bg-blue-500",
      initials: ["A", "J"],
    },
    {
      name: "Marketing Campaign",
      description: "Plan the upcoming product launch",
      progress: 30,
      tasks: "6/20",
      color: "bg-emerald-500",
      initials: ["S", "R", "J"],
    },
  ];

  const tasks = [
    {
      title: "Create homepage wireframes",
      project: "Website Redesign",
      date: "Today",
      status: "In Progress",
      color: "text-blue-600 bg-blue-50",
    },
    {
      title: "Review authentication flow",
      project: "Mobile Application",
      date: "Tomorrow",
      status: "In Review",
      color: "text-amber-600 bg-amber-50",
    },
    {
      title: "Prepare launch strategy",
      project: "Marketing Campaign",
      date: "Dec 12",
      status: "To Do",
      color: "text-slate-600 bg-slate-100",
    },
    {
      title: "Fix dashboard responsiveness",
      project: "Website Redesign",
      date: "Dec 13",
      status: "Completed",
      color: "text-emerald-600 bg-emerald-50",
    },
  ];

  return (
    <div className="min-h-full bg-[#f7f8fc]">
      <div className="mx-auto max-w-7xl space-y-8 p-5 sm:p-8">

        {/* Welcome section */}
        <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="mb-2 text-sm font-medium text-indigo-600">
              YOUR WORKSPACE
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              Welcome back, {user?.name?.split(" ")[0] || "there"}! 👋
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Here's what's happening with your projects today.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate("/projects")}
            className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-700"
          >
            <Plus size={18} />
            Create New Project
          </button>
        </section>

        {/* Workspace information */}
        <section className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-bold text-slate-900">Your Workspaces</h2>
            <p className="mt-1 text-sm text-slate-500">
              {workspaceLoading
                ? "Loading workspaces..."
                : `${workspaces.length} workspace(s) available`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowWorkspaceModal(true)}
            className="flex items-center justify-center gap-2 rounded-lg border border-indigo-200 px-4 py-2.5 text-sm font-semibold text-indigo-600 hover:bg-indigo-50"
          >
            <Plus size={17} />
            Create Workspace
          </button>
        </section>

        {/* Statistics */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              title: "Total Projects",
              value: "12",
              change: "+2 this month",
              icon: FolderKanban,
              color: "bg-violet-100 text-violet-600",
            },
            {
              title: "Total Tasks",
              value: "48",
              change: "+8 this week",
              icon: CheckSquare,
              color: "bg-blue-100 text-blue-600",
            },
            {
              title: "Completed",
              value: "32",
              change: "67% completion",
              icon: CircleCheck,
              color: "bg-emerald-100 text-emerald-600",
            },
            {
              title: "Team Members",
              value: "06",
              change: "Working together",
              icon: Users,
              color: "bg-orange-100 text-orange-600",
            },
          ].map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                key={stat.title}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-500">
                    {stat.title}
                  </p>
                  <div className={`rounded-xl p-2.5 ${stat.color}`}>
                    <Icon size={20} />
                  </div>
                </div>

                <h3 className="mt-4 text-3xl font-bold text-slate-900">
                  {stat.value}
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  {stat.change}
                </p>
              </div>
            );
          })}
        </section>

        {/* Recent Projects */}
        <section>
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Recent Projects
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Keep track of your team's progress.
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate("/projects")}
              className="text-sm font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View all
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {projects.map((project) => (
              <div
                key={project.name}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <div className="flex items-start justify-between">
                  <div className={`h-10 w-10 rounded-xl ${project.color}`} />
                  <button
                    type="button"
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <MoreHorizontal size={21} />
                  </button>
                </div>

                <h3 className="mt-5 font-bold text-slate-900">
                  {project.name}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {project.description}
                </p>

                <div className="mt-6 flex justify-between text-xs">
                  <span className="font-medium text-slate-500">
                    Progress
                  </span>
                  <span className="font-bold text-slate-800">
                    {project.progress}%
                  </span>
                </div>

                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${project.color}`}
                    style={{ width: `${project.progress}%` }}
                  />
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <div className="flex -space-x-2">
                    {project.initials.map((initial, index) => (
                      <div
                        key={index}
                        className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-xs font-bold text-slate-700"
                      >
                        {initial}
                      </div>
                    ))}
                  </div>

                  <span className="text-xs font-medium text-slate-500">
                    {project.tasks} tasks
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* My Tasks */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-900">My Tasks</h2>
              <p className="mt-1 text-sm text-slate-500">
                Your latest assigned tasks.
              </p>
            </div>

            <button
              type="button"
              className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              <CalendarDays size={16} />
              This week
              <ChevronDown size={15} />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-6 py-4 font-semibold">Task</th>
                  <th className="px-6 py-4 font-semibold">Project</th>
                  <th className="px-6 py-4 font-semibold">Due date</th>
                  <th className="px-6 py-4 font-semibold">Status</th>
                  <th className="px-6 py-4 font-semibold">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {tasks.map((task) => (
                  <tr key={task.title} className="transition hover:bg-slate-50">
                    <td className="px-6 py-4">
                      <p className="text-sm font-semibold text-slate-800">
                        {task.title}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-500">
                      {task.project}
                    </td>
                    <td className="px-6 py-4">
                      <span className="flex items-center gap-2 text-sm text-slate-500">
                        <Clock3 size={15} />
                        {task.date}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${task.color}`}>
                        {task.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <button
                        type="button"
                        className="text-slate-400 hover:text-indigo-600"
                      >
                        <ArrowUpRight size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-slate-100 p-4 text-center">
            <button
              type="button"
              className="text-sm font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View all tasks
            </button>
          </div>
        </section>

        <footer className="pb-3 text-center text-xs text-slate-400">
          © 2026 SyncBoard. Built for teams that work together.
        </footer>
      </div>

      {/* Create Workspace Modal */}
      {showWorkspaceModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">
                Create Workspace
              </h2>

              <button
                type="button"
                onClick={() => setShowWorkspaceModal(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={20} />
              </button>
            </div>

            <p className="mt-1 text-sm text-slate-500">
              Create a workspace to organize your projects and team.
            </p>

            <form onSubmit={handleCreateWorkspace} className="mt-6 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Workspace Name
                </label>

                <input
                  type="text"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder="e.g. My Team"
                  required
                  maxLength={100}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Description (optional)
                </label>

                <textarea
                  value={workspaceDescription}
                  onChange={(e) => setWorkspaceDescription(e.target.value)}
                  placeholder="What is this workspace for?"
                  rows={3}
                  maxLength={500}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowWorkspaceModal(false)}
                  disabled={creatingWorkspace}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={creatingWorkspace || !workspaceName.trim()}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creatingWorkspace ? "Creating..." : "Create Workspace"}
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
