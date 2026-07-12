import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import ImportPage from './pages/ImportPage';
import HrDoctorsPage from './pages/HrDoctorsPage';
import HrProfessionsPage from './pages/HrProfessionsPage';
import HrPlanPage from './pages/HrPlanPage';
import AdminUsersPage from './pages/AdminUsersPage';
import CoefficientsPage from './pages/CoefficientsPage';
import ConstructorPage from './pages/ConstructorPage';
import AggregateReportPage from './pages/AggregateReportPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            path="/asu"
            element={
              <ProtectedRoute allowedRoles={['ASU', 'ADMIN']}>
                <ImportPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/hr"
            element={
              <ProtectedRoute allowedRoles={['HR', 'ADMIN']}>
                <HrDoctorsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/hr/professions"
            element={
              <ProtectedRoute allowedRoles={['HR', 'ADMIN']}>
                <HrProfessionsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/hr/plan"
            element={
              <ProtectedRoute allowedRoles={['HR', 'ADMIN']}>
                <HrPlanPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/asu/coefficients"
            element={
              <ProtectedRoute allowedRoles={['ASU', 'ADMIN']}>
                <CoefficientsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/asu/constructor"
            element={
              <ProtectedRoute allowedRoles={['ASU', 'ADMIN']}>
                <ConstructorPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/asu/aggregate"
            element={
              <ProtectedRoute allowedRoles={['ASU', 'ADMIN']}>
                <AggregateReportPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
