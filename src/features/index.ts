import { Bot, House, NotebookText, Settings, Waypoints, type LucideIcon } from "lucide-react";
import { lazy, type ComponentType } from "react";
import type { Vault } from "../lib/notes";
import { waitingFor } from "../lib/write";
import { AgentsPage } from "./agents/AgentsPage";
import { KindsMenu } from "./notes/Kinds";
import { NotePage } from "./notes/NotePage";
import { NotesPage } from "./notes/NotesPage";
import { SettingsPage } from "./settings/SettingsPage";
import { TodayPage } from "./today/TodayPage";

export interface Feature {
  path: string;
  Page: ComponentType;
  /** Shows the page in the menu. Leave out for pages reached another way. */
  nav?: {
    label: string;
    icon: LucideIcon;
    /** Marks the menu when something needs you. Leave out for anything less than that. */
    waiting?: (vault: Vault) => number;
    /** Sits under the item in the wide-screen menu. */
    Under?: ComponentType;
  };
}

/**
 * Every page of the app. To add a feature, make a folder beside the others and
 * add one entry here: the route and the menu both come from this list.
 */
export const features: Feature[] = [
  { path: "/", Page: TodayPage, nav: { label: "Today", icon: House } },
  { path: "/notes", Page: NotesPage, nav: { label: "Notes", icon: NotebookText, Under: KindsMenu } },
  { path: "/graph", Page: lazy(() => import("./graph/GraphPage")), nav: { label: "Graph", icon: Waypoints } },
  { path: "/agents", Page: AgentsPage, nav: { label: "Agents", icon: Bot, waiting: (v) => waitingFor(v).length } },
  { path: "/settings", Page: SettingsPage, nav: { label: "Settings", icon: Settings } },
  { path: "/note/:id", Page: NotePage },
];
