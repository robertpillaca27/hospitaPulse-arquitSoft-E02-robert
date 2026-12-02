export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

  if (typeof window !== "undefined") {
    if (window.location.protocol === "https:") {
      return "";
    }
    if (!configured) {
      return "";
    }

    const url = new URL(configured);
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
      url.hostname = window.location.hostname;
    }
    return url.toString().replace(/\/+$/, "").replace(/\/api\/v1$/, "");
  }

  if (!configured) {
    throw new Error("Falta configurar NEXT_PUBLIC_API_BASE_URL.");
  }

  return configured
    .replace(/\/+$/, "")
    .replace(/\/api\/v1$/, "");
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalizedPath.startsWith("/api/v1/") ? normalizedPath : `/api/v1${normalizedPath}`}`;
}
