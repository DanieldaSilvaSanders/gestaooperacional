import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const LOGO_STORAGE_KEY = "app_custom_logo";
const LOGO_UPDATED_EVENT = "app-logo-updated";

export function readStoredLogo(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LOGO_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function notifyAppLogoUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(LOGO_UPDATED_EVENT));
  }
}

interface AppLogoProps {
  className?: string;
  alt?: string;
}

export function AppLogo({ className, alt = "Logo Gestão Operacional" }: AppLogoProps) {
  const [logoUrl, setLogoUrl] = useState<string | null>(() => readStoredLogo());
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const refresh = () => {
      setLogoUrl(readStoredLogo());
      setHasError(false);
    };

    window.addEventListener("storage", refresh);
    window.addEventListener(LOGO_UPDATED_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(LOGO_UPDATED_EVENT, refresh);
    };
  }, []);

  if (logoUrl && !hasError) {
    return (
      <img
        src={logoUrl}
        alt={alt}
        onError={() => setHasError(true)}
        className={cn("rounded-xl bg-white object-contain shadow", className)}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={alt}
      className={cn(
        "grid place-items-center rounded-xl bg-[#d9f36a] font-black tracking-tighter text-[#10213f] shadow",
        className,
      )}
    >
      GO
    </div>
  );
}

export { LOGO_STORAGE_KEY };
