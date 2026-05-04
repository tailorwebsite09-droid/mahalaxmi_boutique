import { useEffect } from "react";
import { useLocation } from "wouter";

/**
 * Scrolls the window to top on every route change so each page begins at
 * the top regardless of where the previous page was scrolled.
 */
export function RouteScrollReset() {
  const [location] = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location]);

  return null;
}
