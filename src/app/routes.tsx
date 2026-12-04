import { createBrowserRouter, type RouteObject } from "react-router";
import { Layout } from "../components/Layout";
import {
  EditorPage,
  NotFoundPage,
  PresenterGate,
  PresenterLoadError,
  PresenterLoading,
  ProjectorLoadError,
  ProjectorLoading,
} from "../pages/pages";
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
      {
        // El inicio no lo bajan los teléfonos (entran por `/join`): va en su propio chunk, fuera de la entrada (spec 14).
        // Si el chunk no llega, el error sube a la raíz (RootError, con «Recargar»).
        path: "/",
        HydrateFallback: PresenterLoading,
        lazy: async () => ({ Component: (await import("../pages/HomePage")).HomePage }),
      },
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
          {
            // El panel solo lo abre quien presenta: va en su propio chunk para no pesar en la entrada que bajan
            // los teléfonos (presupuesto de la spec 14). Si el chunk no llega, su propio aviso con la barra y
            // «Reintentar» (no RootError, que quita la barra y no dice qué falló).
            path: "/control/:sessionId",
            HydrateFallback: PresenterLoading,
            errorElement: <PresenterLoadError />,
            lazy: async () => ({ Component: (await import("../features/presenter/ControlPage")).ControlPage }),
          },
          { path: "/reports/:sessionId", element: <ReportsPage /> },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
