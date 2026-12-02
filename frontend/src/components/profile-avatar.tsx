"use client";

import { useEffect, useState } from "react";

import { getProfilePhoto } from "@/lib/api/personnel";

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "HP";
}

export default function ProfileAvatar({
  name,
  hasPhoto = false,
  className = "avatar",
}: {
  name: string;
  hasPhoto?: boolean;
  className?: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!hasPhoto) {
      setUrl(null);
      return;
    }
    let objectUrl: string | null = null;
    void getProfilePhoto()
      .then((blob) => {
        if (!blob) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => setUrl(null));
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [hasPhoto]);

  return (
    <span className={`${className}${url ? " has-photo" : ""}`} aria-hidden="true">
      {url
        ? <img src={url} alt="" />
        // eslint-disable-next-line @next/next/no-img-element
        : initials(name)}
    </span>
  );
}
