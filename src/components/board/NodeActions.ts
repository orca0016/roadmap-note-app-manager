import { createContext } from "react";
export const NodeActions = createContext<{ openDetails: (id: string) => void; openChild: (id: string) => void }>({ openDetails: () => {}, openChild: () => {} });
