import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Loader2, Users } from "lucide-react";
import { getWorkspaces, type Workspace } from "../services/workspace.service";

function Teams() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getWorkspaces()
      .then((items) => {
        if (active) setWorkspaces(items);
      })
      .catch((loadError: unknown) => {
        console.error("Could not load workspace teams", loadError);
        if (active) setError("Could not load your teams. Check your connection and try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-full bg-[#f7f8fc] p-5 sm:p-8">
      <div className="mx-auto max-w-4xl">
        <header className="mb-7">
          <p className="mb-2 text-sm font-medium text-indigo-600">WORKSPACE ACCESS</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Teams</h1>
          <p className="mt-2 text-sm text-slate-500">Manage members in your workspaces.</p>
        </header>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-slate-500">
            <Loader2 size={20} className="animate-spin" />
            Loading workspaces...
          </div>
        ) : error ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-white p-8 text-center text-sm text-red-700">
            {error}
          </div>
        ) : workspaces.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <Users size={36} className="mx-auto text-slate-400" />
            <h2 className="mt-4 font-semibold text-slate-900">No workspaces yet</h2>
            <p className="mt-2 text-sm text-slate-500">Create a workspace or accept an invitation to get started.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {workspaces.map((workspace) => (
              <Link
                key={workspace.id}
                to={`/workspaces/${workspace.id}/team`}
                className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition hover:border-indigo-200 hover:shadow-sm"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                    <Users size={20} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-slate-900">{workspace.name}</h2>
                    <p className="mt-1 truncate text-sm text-slate-500">
                      {workspace.members.length} member(s)
                    </p>
                  </div>
                </div>
                <ArrowRight size={18} className="shrink-0 text-slate-400" />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default Teams;
