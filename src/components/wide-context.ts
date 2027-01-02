"use client";
import { createContext, useContext } from "react";

/**
 * Desktop plan D2: the phone step screens shown on a computer (new flow, ?newdesk=1 until D6). Only PhoneWizard sets
 * it, so /start and phones (no provider) always read false and never change.
 */
export const WideCtx = createContext(false);
export const useWide = () => useContext(WideCtx);
