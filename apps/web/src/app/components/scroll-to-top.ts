import { useEffect, useRef } from "react";
import { useLocation } from "react-router";

export default function ScrollToTop() {
  const { pathname } = useLocation();

  const previousPathRef = useRef(pathname);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (previousPathRef.current !== pathname) {
      previousPathRef.current = pathname;
      document.getElementById("main-content")?.focus({ preventScroll: true });
    }
  }, [pathname]);

  return null;
}
