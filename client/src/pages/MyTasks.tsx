import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowUpRight, CalendarDays, CheckSquare, Loader2, Search } from "lucide-react";
import { getAssignedTasks, type AssignedTask } from "../services/task.service";

type StatusFilter = "ALL" | "OPEN" | AssignedTask["status"];

const statusLabels: Record<AssignedTask["status"], string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done",
};

function MyTasks() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<AssignedTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const [reloadKey, setReloadKey] = useState(0);
  const statusParam = searchParams.get("status");
  const statusFilter: StatusFilter =
    statusParam === "open" ? "OPEN" :
      statusParam === "done" || statusParam === "DONE" ? "DONE" :
        statusParam === "TODO" || statusParam === "IN_PROGRESS"
          ? statusParam
          : "ALL";

  function changeStatusFilter(value: StatusFilter) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value === "ALL") {
        next.delete("status");
      } else {
        next.set("status", value === "OPEN" ? "open" : value === "DONE" ? "done" : value);
      }
      return next;
    }, { replace: true });
  }

  useEffect(() => {
    let active = true;

    async function loadTasks() {
      setLoading(true);
      setError("");
      try {
        const assignedTasks = await getAssignedTasks();
        if (active) setTasks(assignedTasks);
      } catch (loadError) {
        console.error("Could not load assigned tasks", loadError);
        if (active) setError("Could not load your tasks. Check your connection and try again.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTasks();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const visibleTasks = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return tasks.filter((task) => {
      const matchesStatus = statusFilter === "ALL"
        || (statusFilter === "OPEN" ? task.status !== "DONE" : task.status === statusFilter);
      const matchesQuery = !normalizedQuery || [
        task.title,
        task.project.name,
        task.list.name,
      ].some((value) => value.toLowerCase().includes(normalizedQuery));
      return matchesStatus && matchesQuery;
    });
  }, [query, statusFilter, tasks]);

  function formatDueDate(value: string | null) {
    if (!value) return "No due date";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Invalid due date";
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  }

  return (
    <div className="min-h-full bg-[#f7f8fc] p-5 sm:p-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 text-sm font-medium text-indigo-600">PERSONAL WORK</p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">My Tasks</h1>
            <p className="mt-2 text-sm text-slate-500">
              Tasks assigned to you across your active boards.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="relative">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search tasks or boards"
                aria-label="Search tasks or boards"
                className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 sm:w-64"
              />
            </label>
            <select
              value={statusFilter}
              onChange={(event) => changeStatusFilter(event.target.value as StatusFilter)}
              aria-label="Filter by status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-400"
            >
              <option value="ALL">All statuses</option>
              <option value="OPEN">Open tasks</option>
              <option value="TODO">To do</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="DONE">Done</option>
            </select>
          </div>
        </header>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-slate-500">
            <Loader2 size={20} className="animate-spin" />
            Loading your tasks...
          </div>
        ) : error ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-white p-8 text-center">
            <p className="text-sm text-red-700">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Try again
            </button>
          </div>
        ) : tasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <CheckSquare size={36} className="mx-auto text-slate-400" />
            <h2 className="mt-4 font-semibold text-slate-900">No tasks assigned to you</h2>
            <p className="mt-2 text-sm text-slate-500">
              When a teammate assigns you a task, it will appear here.
            </p>
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center">
            <h2 className="font-semibold text-slate-900">No tasks match these filters</h2>
            <button
              type="button"
              onClick={() => { setQuery(""); changeStatusFilter("ALL"); }}
              className="mt-3 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <p className="text-sm text-slate-500">{visibleTasks.length} assigned task(s)</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Task</th>
                    <th className="px-5 py-3.5 font-semibold">Board / List</th>
                    <th className="px-5 py-3.5 font-semibold">Due date</th>
                    <th className="px-5 py-3.5 font-semibold">Status</th>
                    <th className="px-5 py-3.5 font-semibold"><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleTasks.map((task) => (
                    <tr key={task.id} className="transition hover:bg-slate-50">
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => navigate(`/projects/${task.projectId}`)}
                          className="text-left"
                        >
                          <span className="font-semibold text-slate-800 hover:text-indigo-600">{task.title}</span>
                          <span className="mt-1 block text-xs text-slate-500">{task.priority.toLowerCase()} priority</span>
                        </button>
                      </td>
                      <td className="px-5 py-4">
                        <p className="flex items-center gap-2 text-sm font-medium text-slate-700">
                          <CheckSquare size={15} className="text-indigo-500" />
                          {task.project.name}
                        </p>
                        <p className="mt-1 pl-[23px] text-xs text-slate-500">{task.list.name}</p>
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-600">
                        <span className="flex items-center gap-2">
                          <CalendarDays size={15} className="text-slate-400" />
                          {formatDueDate(task.dueDate)}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                          task.status === "DONE"
                            ? "bg-emerald-50 text-emerald-700"
                            : task.status === "IN_PROGRESS"
                              ? "bg-blue-50 text-blue-700"
                              : "bg-slate-100 text-slate-600"
                        }`}>
                          {statusLabels[task.status]}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => navigate(`/projects/${task.projectId}`)}
                          aria-label={`Open ${task.title} board`}
                          className="rounded-lg p-2 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                        >
                          <ArrowUpRight size={18} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default MyTasks;
