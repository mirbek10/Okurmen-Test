import { Suspense } from "react";
import { RouterProvider } from "react-router-dom";
import { RouteSkeleton } from "@/shared/ui/Skeleton";
import { router } from "./router";
import "./App.css";

export default function App() {
  return <Suspense fallback={<RouteSkeleton />}>
    <RouterProvider router={router} />
  </Suspense>;
}
