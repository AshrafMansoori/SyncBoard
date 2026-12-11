
import { useEffect } from "react";
import {
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Dashboard from "./pages/Dashboard";
import MyTasks from "./pages/MyTasks";
import Projects from "./pages/Projects";
import Teams from "./pages/Teams";
import BoardPage from "./pages/BoardPage";
import WorkspaceTeam from "./pages/WorkspaceTeam";
import InviteAccept from "./pages/InviteAccept";
import Settings from "./pages/Settings";
import AppLayout from "./components/AppLayout";

import useAuthStore from "./store/auth.store";
import { getCurrentUser } from "./services/auth.service";

function App() {
  const isAuthenticated = useAuthStore(
    (state) => state.isAuthenticated
  );

  const isLoading = useAuthStore(
    (state) => state.isLoading
  );

  const setUser = useAuthStore(
    (state) => state.setUser
  );

  const clearUser = useAuthStore(
    (state) => state.clearUser
  );

  useEffect(() => {
    async function checkAuth() {
      try {
        const response = await getCurrentUser();
        setUser(response.data);
      } catch {
        clearUser();
      }
    }

    checkAuth();
  }, [setUser, clearUser]);

  if (isLoading) {
    return <div className="p-10 text-center">Loading SyncBoard...</div>;
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          <Navigate
            to={isAuthenticated ? "/dashboard" : "/login"}
            replace
          />
        }
      />

      <Route
        path="/login"
        element={
          isAuthenticated ? <Navigate to="/dashboard" /> : <Login />
        }
      />

      <Route
        path="/signup"
        element={
          isAuthenticated ? <Navigate to="/dashboard" /> : <Signup />
        }
      />

      <Route path="/invite/:token" element={<InviteAccept />} />

      <Route
        element={
          isAuthenticated ? <AppLayout /> : <Navigate to="/login" />
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/tasks" element={<MyTasks />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/team" element={<Teams />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/projects/:projectId" element={<BoardPage />} />
        <Route path="/workspaces/:workspaceId/team" element={<WorkspaceTeam />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
