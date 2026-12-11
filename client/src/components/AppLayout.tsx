
import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  Command,
} from "lucide-react";

import useAuthStore from "../store/auth.store";
import { logoutUser } from "../services/auth.service";
import FeedbackBanner from "./FeedbackBanner";

function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();

  const user = useAuthStore((state) => state.user);
  const clearUser = useAuthStore((state) => state.clearUser);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  async function handleLogout() {
    try {
      await logoutUser();
      clearUser();
      navigate("/login");
    } catch (error) {
      console.error("Logout failed:", error);
      setLogoutError("Logout failed. Please try again.");
    }
  }

  const navigation = [
    { name: "Overview", path: "/dashboard", icon: LayoutDashboard, end: true },
    { name: "My Tasks", path: "/tasks", icon: CheckSquare, end: true },
    { name: "Projects", path: "/projects", icon: FolderKanban },
    { name: "Team", path: "/team", icon: Users, end: true },
  ];

  return (
    <div className="flex h-screen overflow-hidden bg-[#f7f8fc] text-slate-800">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col overflow-y-auto overscroll-contain border-r border-slate-800 bg-[#111827] text-white transition-transform duration-300 lg:sticky lg:top-0 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 shrink-0 items-center gap-3 border-b border-white/10 px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500">
            <Command size={23} />
          </div>
          <div>
            <h1 className="text-xl font-bold">SyncBoard</h1>
            <p className="text-xs text-slate-400">Workspace platform</p>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="ml-auto text-slate-400 lg:hidden"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-4 pt-7">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Workspace
          </p>

          <nav className="space-y-1">
            {navigation.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.name}
                  to={item.path}
                  end={item.end}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                      isActive || (item.name === "Team" && /^\/workspaces\/[^/]+\/team$/.test(location.pathname))
                        ? "bg-indigo-500/20 font-semibold text-indigo-300"
                        : "text-slate-400 hover:bg-white/5 hover:text-white"
                    }`
                  }
                >
                  <Icon size={18} />
                  {item.name}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto shrink-0 p-4">
          <NavLink
            to="/settings"
            end
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                isActive
                  ? "bg-indigo-500/20 font-semibold text-indigo-300"
                  : "text-slate-400 hover:bg-white/5 hover:text-white"
              }`
            }
          >
            <Settings size={18} />
            Settings
          </NavLink>

          <div className="my-3 border-t border-white/10" />

          <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-500 font-semibold">
              {user?.name?.charAt(0).toUpperCase() || "U"}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {user?.name || "User"}
              </p>
              <p className="truncate text-xs text-slate-400">
                {user?.email || ""}
              </p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              title="Logout"
              className="text-slate-400 hover:text-red-400"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      <main className="h-screen min-w-0 flex-1 overflow-y-auto overscroll-contain">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-5 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 hover:bg-slate-100"
          >
            <Menu size={21} />
          </button>
          <span className="font-bold text-slate-900">SyncBoard</span>
        </header>

        {logoutError && (
          <div className="fixed right-4 top-20 z-[100] w-[calc(100%-2rem)] max-w-md">
            <FeedbackBanner message={logoutError} onDismiss={() => setLogoutError("")} />
          </div>
        )}

        <Outlet />
      </main>
    </div>
  );
}

export default AppLayout;
