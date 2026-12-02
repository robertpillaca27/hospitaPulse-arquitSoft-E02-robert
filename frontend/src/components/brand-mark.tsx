"use client";

import { useEffect, useState } from "react";

import { getBranding, brandingLogoUrl } from "@/lib/api/branding";

export default function BrandMark() {
  const [hasLogo, setHasLogo] = useState(false);
  const [cacheKey, setCacheKey] = useState("");

  useEffect(() => {
    void getBranding()
      .then((branding) => {
        setHasLogo(branding.tiene_logo);
        setCacheKey(String(Date.now()));
      })
      .catch(() => setHasLogo(false));
  }, []);

  return (
    <span className={`brand-mark${hasLogo ? " has-custom-logo" : ""}`}>
      {hasLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={brandingLogoUrl(cacheKey)} alt="Logo de HospitaPulse" onError={() => setHasLogo(false)} />
      ) : (
        <span>+</span>
      )}
    </span>
  );
}
