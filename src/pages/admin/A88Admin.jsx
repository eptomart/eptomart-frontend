// A88 Super Store — its own admin section (like Express / Fruit Baskets), Super Admin only.
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import A88Tab from './koyambedu/A88Tab';

export default function A88Admin() {
  const { isSuperAdmin } = useAuth();
  if (!isSuperAdmin) return <Navigate to="/admin" replace />;
  return <div className="max-w-3xl mx-auto p-3 sm:p-4"><A88Tab /></div>;
}
