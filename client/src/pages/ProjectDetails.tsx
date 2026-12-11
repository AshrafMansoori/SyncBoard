
import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Loader2,
  Pencil,
  X,
} from "lucide-react";

import {
  getProjectTasks,
  createTask,
  updateTask,
  deleteTask,
  type Task,
  type TaskStatus,
  type TaskPriority,
} from "../services/task.service";
import FeedbackBanner from "../components/FeedbackBanner";

function ProjectDetails() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  // Create task states
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [editDueDate, setEditDueDate] = useState("");
  const [dueDate, setDueDate] = useState("");

  // Edit task states
  const [showEditForm, setShowEditForm] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPriority, setEditPriority] =
    useState<TaskPriority>("MEDIUM");
  const [updating, setUpdating] = useState(false);

  // Load tasks
  useEffect(() => {
    async function loadTasks() {
      if (!projectId) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const data = await getProjectTasks(projectId);
        setTasks(data);
      } catch (error) {
        console.error("Failed to load tasks:", error);
        setPageError("Could not load tasks. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    loadTasks();
  }, [projectId]);

  // Create task
 async function handleCreateTask(
  e: React.FormEvent<HTMLFormElement>
) {
  e.preventDefault();

  if (!projectId || !title.trim()) return;

  try {
    setCreating(true);
    setPageError("");

    const task = await createTask({
      title: title.trim(),
      description: description.trim(),
      projectId,
      priority,
      dueDate: dueDate
        ? new Date(dueDate).toISOString()
        : null,
    });

    setTasks((prev) => [task, ...prev]);

    setTitle("");
    setDescription("");
    setPriority("MEDIUM");
    setDueDate("");
    setShowForm(false);
  } catch (error) {
    console.error("Failed to create task:", error);
    setPageError("Could not create task. Please try again.");
  } finally {
    setCreating(false);
  }
}

  // Open edit modal
  function openEditForm(task: Task) {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditDescription(task.description || "");
    setEditPriority(task.priority);
    setEditDueDate(
  task.dueDate ? task.dueDate.slice(0, 10) : ""
);
    setShowEditForm(true);
  }

  // Close edit modal
  function closeEditForm() {
    if (updating) return;

    setShowEditForm(false);
    setEditingTaskId(null);
    setEditTitle("");
    setEditDescription("");
    setEditPriority("MEDIUM");
    setEditDueDate("");
  }

  // Update task
  async function handleUpdateTask(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (!editingTaskId || !editTitle.trim()) return;

    try {
      setUpdating(true);
      setPageError("");

      const updatedTask = await updateTask(editingTaskId, {
  title: editTitle.trim(),
  description: editDescription.trim(),
  priority: editPriority,
  dueDate: editDueDate
    ? new Date(editDueDate).toISOString()
    : null,
});

      setTasks((prev) =>
        prev.map((task) =>
          task.id === editingTaskId ? updatedTask : task
        )
      );

      setShowEditForm(false);
      setEditingTaskId(null);
      setEditTitle("");
      setEditDescription("");
      setEditPriority("MEDIUM");
      setEditDueDate("");
    } catch (error) {
      console.error("Failed to update task:", error);
      setPageError("Could not update task. Please try again.");
    } finally {
      setUpdating(false);
    }
  }

  // Update task status
  async function handleStatusChange(
    taskId: string,
    status: TaskStatus
  ) {
    try {
      setPageError("");
      const updatedTask = await updateTask(taskId, { status });

      setTasks((prev) =>
        prev.map((task) =>
          task.id === taskId ? updatedTask : task
        )
      );
    } catch (error) {
      console.error("Failed to update task:", error);
      setPageError("Could not update task status. Please try again.");
    }
  }

  // Delete task
  async function handleDeleteTask(taskId: string) {
    if (!window.confirm("Are you sure you want to delete this task?")) {
      return;
    }

    try {
      setPageError("");
      await deleteTask(taskId);

      setTasks((prev) =>
        prev.filter((task) => task.id !== taskId)
      );
    } catch (error) {
      console.error("Failed to delete task:", error);
      setPageError("Could not delete task. Please try again.");
    }
  }

  const priorityColors: Record<TaskPriority, string> = {
    LOW: "bg-slate-100 text-slate-600",
    MEDIUM: "bg-amber-100 text-amber-700",
    HIGH: "bg-red-100 text-red-700",
  };

  const totalTasks = tasks.length;
  const inProgressTasks = tasks.filter(
    (task) => task.status === "IN_PROGRESS"
  ).length;
  const completedTasks = tasks.filter(
    (task) => task.status === "DONE"
  ).length;

  if (loading) {
    return (
      <div className="flex min-h-full items-center justify-center gap-2 text-slate-500">
        <Loader2 className="animate-spin" size={20} />
        Loading tasks...
      </div>
    );
  }

  return (
    <div className="min-h-full bg-[#f7f8fc] p-5 sm:p-8">
      <div className="mx-auto max-w-5xl">

        {/* Back Button */}
        <button
          onClick={() => navigate("/projects")}
          className="mb-6 flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-indigo-600"
        >
          <ArrowLeft size={17} />
          Back to Projects
        </button>

        {/* Page Header */}
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">
              Project Tasks
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Manage and track your project tasks.
            </p>
          </div>

          {pageError && (
            <div className="mb-5">
              <FeedbackBanner message={pageError} onDismiss={() => setPageError("")} />
            </div>
          )}

          <button
            onClick={() => setShowForm(true)}
            className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <Plus size={18} />
            Create Task
          </button>
        </div>

        {/* Task Statistics */}
        <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            { label: "Total Tasks", value: totalTasks },
            { label: "In Progress", value: inProgressTasks },
            { label: "Completed", value: completedTasks },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <p className="text-sm text-slate-500">
                {stat.label}
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        {/* Task List */}
        {tasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Plus size={24} />
            </div>

            <h2 className="font-semibold text-slate-800">
              No tasks yet
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              Create your first task for this project.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-slate-900">
                    {task.title}
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    {task.description || "No description"}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${priorityColors[task.priority]}`}
                    >
                      {task.priority}
                    </span>

                    <span className="text-xs text-slate-400">
                      {task.dueDate
                        ? new Date(task.dueDate).toLocaleDateString()
                        : "No due date"}
                    </span>
                  </div>
                </div>

                {/* Task Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={task.status}
                    onChange={(e) =>
                      handleStatusChange(
                        task.id,
                        e.target.value as TaskStatus
                      )
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="TODO">To Do</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="DONE">Done</option>
                  </select>

                  <button
                    onClick={() => openEditForm(task)}
                    title="Edit task"
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-600"
                  >
                    <Pencil size={15} />
                    Edit
                  </button>

                  <button
                    onClick={() => handleDeleteTask(task.id)}
                    title="Delete task"
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Task Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreateTask}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">
                Create Task
              </h2>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                disabled={creating}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Task Title
              </label>

              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={150}
                placeholder="Enter task title"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Description
              </label>

              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Task description"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Priority
              </label>

              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as TaskPriority)
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Due Date
              </label>

              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                disabled={creating}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={creating || !title.trim()}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {creating ? "Creating..." : "Create Task"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Task Modal */}
      {showEditForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleUpdateTask}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">
                Edit Task
              </h2>

              <button
                type="button"
                onClick={closeEditForm}
                disabled={updating}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Task Title
              </label>

              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                required
                maxLength={150}
                placeholder="Enter task title"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Description
              </label>

              <textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                rows={3}
                placeholder="Task description"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Priority
              </label>

              <select
                value={editPriority}
                onChange={(e) =>
                  setEditPriority(e.target.value as TaskPriority)
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Due Date
              </label>

              <input
                type="date"
                value={editDueDate}
                onChange={(e) => setEditDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={closeEditForm}
                disabled={updating}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={updating || !editTitle.trim()}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {updating ? "Updating..." : "Update Task"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default ProjectDetails;
