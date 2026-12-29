import { createContext, use } from "react";
import type { Session } from "../../shared/types";

export const SessionContext = createContext<{ session: Session; signedOut: () => void } | null>(null);
export const useSession = () => use(SessionContext)!;
