import { createBrowserRouter, type RouteObject } from "react-router";
import { Layout } from "../components/Layout";
import {
  EditorPage,
  HomePage,
  NotFoundPage,
  PresenterGate,
  ProjectorLoadError,
  ProjectorLoading,
} from "../pages/pages";
import { ControlPage } from "../features/presenter/ControlPage";
import { JoinPage } from "../features/participant/JoinPage";
import { ParticipantPage } from "../features/participant/ParticipantPage";
import { ReportsPage } from "../features/reports/ReportsPage";
import { PresentationsPage } from "../features/presentations/PresentationsPage";
import { RootError } from "./RootError";

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    // Si una ruta lanza al pintar, esta página sustituye a Layout y quita el splash (spec 9.2).
    errorElement: <RootError />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/join", element: <JoinPage /> },
      { path: "/s/:sessionId", element: <ParticipantPage /> },
      { path: "/editor/:presentationId", element: <EditorPage /> },
      {
        element: <PresenterGate />,
        children: [
          { path: "/presentations", element: <PresentationsPage /> },
          {
            path: "/present/:sessionId",
            HydrateFallback: ProjectorLoading,
            errorElement: <ProjectorLoadError />,
            lazy: async () => ({ Component: (await import("../features/projector/ProjectorPage")).ProjectorPage }),
          },
          { path: "/control/:sessionId", element: <ControlPage /> },
          { path: "/reports/:sessionId", element: <ReportsPage /> },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
