"use client";

import { useRef } from "react";
import { LoaderCircle } from "lucide-react";
import { gsap, useMotion } from "@/lib/motion";

export function Spinner({ className }) {
  const icon = useRef(null);

  useMotion(() => {
    gsap.to(icon.current, {
      rotation: 360, transformOrigin: "50% 50%", duration: 0.8, repeat: -1, ease: "none",
    });
  });

  return <LoaderCircle ref={icon} aria-hidden="true" className={className} />;
}
