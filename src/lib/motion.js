"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";

gsap.registerPlugin(useGSAP);

const motionQuery = "(prefers-reduced-motion: no-preference)";

function useMotion(setup, config) {
  return useGSAP(() => {
    const media = gsap.matchMedia();
    media.add(motionQuery, setup, config?.scope);
    return () => media.revert();
  }, config);
}

export { gsap, motionQuery, useGSAP, useMotion };
