import { apiUrl } from "./base";
import { PersonnelApiError } from "./personnel";

export interface BrandingState {
  tiene_logo: boolean;
  nombre: string;
}

export async function getBranding(): Promise<BrandingState> {
  const response = await fetch(apiUrl("/api/v1/branding"), { cache: "no-store" });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error("No se pudo consultar la identidad institucional.");
  }
  if (
    typeof payload !== "object"
    || payload === null
    || typeof payload.tiene_logo !== "boolean"
    || typeof payload.nombre !== "string"
  ) {
    throw new Error("La identidad institucional no tiene un formato válido.");
  }
  return payload as BrandingState;
}

export async function uploadBrandingLogo(file: File): Promise<BrandingState> {
  const body = new FormData();
  body.append("archivo", file);
  const response = await fetch(apiUrl("/api/v1/branding"), {
    method: "PUT",
    body,
    credentials: "include",
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = typeof payload?.detail === "string"
      ? payload.detail
      : `No se pudo actualizar el logo (HTTP ${response.status}).`;
    throw new PersonnelApiError(message, response.status);
  }
  return payload as BrandingState;
}

export async function deleteBrandingLogo(): Promise<void> {
  const response = await fetch(apiUrl("/api/v1/branding"), {
    method: "DELETE",
    credentials: "include",
  });
  if (!response.ok) {
    throw new PersonnelApiError(`No se pudo quitar el logo (HTTP ${response.status}).`, response.status);
  }
}

export function brandingLogoUrl(cacheKey = ""): string {
  return `${apiUrl("/api/v1/branding/logo")}${cacheKey ? `?v=${encodeURIComponent(cacheKey)}` : ""}`;
}
