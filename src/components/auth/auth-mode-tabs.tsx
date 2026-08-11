"use client";

export type AuthMode = "signin" | "signup";

type AuthModeTabsProps = {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
};

export function AuthModeTabs({ mode, onModeChange }: AuthModeTabsProps) {
  return (
    <div className="mb-6 inline-flex rounded-md border bg-muted p-1">
      <button
        className={`rounded px-3 py-1.5 text-sm ${
          mode === "signin" ? "bg-background shadow-sm" : "text-muted-foreground"
        }`}
        onClick={() => onModeChange("signin")}
        type="button"
      >
        Entrar
      </button>
      <button
        className={`rounded px-3 py-1.5 text-sm ${
          mode === "signup" ? "bg-background shadow-sm" : "text-muted-foreground"
        }`}
        onClick={() => onModeChange("signup")}
        type="button"
      >
        Criar conta
      </button>
    </div>
  );
}
