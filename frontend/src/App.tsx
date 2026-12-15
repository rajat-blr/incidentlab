import { Navigate, Route as RouterRoute, Routes } from "react-router-dom";

import { DiffViewer } from "./components/DiffViewer";
import { RunDetailPage } from "./pages/RunDetailPage";
import { RunsPage } from "./pages/RunsPage";

export { DiffViewer };

export function App() {
  return (
    <Routes>
      <RouterRoute path="/runs" element={<RunsPage />} />
      <RouterRoute path="/runs/:runId" element={<RunDetailPage />} />
      <RouterRoute path="*" element={<Navigate to="/runs" replace />} />
    </Routes>
  );
}
