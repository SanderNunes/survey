// src/routes/index.js
import { createBrowserRouter } from "react-router-dom";
import AuthenticationPage from "@/pages/Authentication";
import MainLayout from "@/layouts/MainLayout";
import PrivateRoute from "./PrivateRoute";
import AdminRoute from "./AdminRoute";
import Survey from "@/pages/home";
import SurveyorDashboard from "@/pages/dashboard";
import AdminShell from "@/features/admin/AdminShell";
import CustomerSurvey from "@/pages/surveys/luanda/CustomerSurvey";
import QualityReview from "@/pages/surveys/luanda/QualityReview";
import RetailSurvey from "@/pages/surveys/luanda/RetailSurvey";
import { LUANDA_SURVEYS_ENABLED } from "@/surveys/flags";
import RouteError from "@/components/ErrorBoundary/RouteError";

const router = createBrowserRouter([
  {
    path: "/",
    element: <AuthenticationPage />,
    errorElement: <RouteError />,
  },
  {
    path: "/home/*",
    errorElement: <RouteError />,
    element: (
      <PrivateRoute>
        <MainLayout />
      </PrivateRoute>
    ),
    children: [
      {
        path: "",
        element: <SurveyorDashboard />,
      },
      {
        path: "survey",
        element: <Survey />,
      },
      ...(LUANDA_SURVEYS_ENABLED
        ? [
            { path: "survey/customer", element: <CustomerSurvey /> },
            { path: "survey/retail", element: <RetailSurvey /> },
            { path: "survey/quality", element: <QualityReview /> },
          ]
        : []),
      {
        path: "admin",
        element: (
          <AdminRoute>
            <AdminShell />
          </AdminRoute>
        ),
      },
    ],
  },
]);

export default router;
