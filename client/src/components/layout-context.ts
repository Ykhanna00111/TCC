import { createContext } from "react";

export type ApplicationShell = "public" | "workspace";

export const ApplicationShellContext = createContext<ApplicationShell | null>(null);
