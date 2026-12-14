"use client";

import { createContext, use } from "react";

/**
 * True on the staff side. It's a working tool, so pages there arrive without entrances and lists
 * without rising rows; the member side keeps its motion.
 */
export const CalmContext = createContext(false);

export const useCalm = () => use(CalmContext);
