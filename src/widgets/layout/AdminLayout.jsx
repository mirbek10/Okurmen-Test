import { Suspense } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Header } from "../header/Header";
import { hasSession } from "@/shared/lib/api/session";
import { AdminSkeleton } from "@/shared/ui/Skeleton";

function AdminLayout() {
  const { pathname } = useLocation();
  if (!hasSession("admin")) return <Navigate to="/auth/login" replace />;
  return (
    <div>
      <Header />
      <Suspense key={pathname} fallback={<AdminSkeleton label="Загружаем раздел…" />}>
        <Outlet />
      </Suspense>
      <ToastContainer autoClose={2000} theme="light" position="top-right" hideProgressBar pauseOnHover pauseOnFocusLoss closeOnClick />
    </div>
  );
}

export default AdminLayout;
