import { createBrowserRouter, type RouteObject } from "react-router";
import { Layout } from "../components/Layout";
import {
  ControlPage,
  EditorPage,
  HomePage,
  JoinPage,
  NotFoundPage,
  ParticipantSessionPage,
  PresentPage,
  PresenterGate,
} from "../pages/pages";
import { PresentationsPage } from "../features/presentations/PresentationsPage";

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/join", element: <JoinPage /> },
      { path: "/s/:sessionId", element: <ParticipantSessionPage /> },
      { path: "/editor/:presentationId", element: <EditorPage /> },
      {
        element: <PresenterGate />,
        children: [
          { path: "/presentations", element: <PresentationsPage /> },
          { path: "/present/:sessionId", element: <PresentPage /> },
          { path: "/control/:sessionId", element: <ControlPage /> },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
