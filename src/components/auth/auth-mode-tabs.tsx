"use client";

import type { ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AuthMode } from "@/types/auth";

type AuthModeTabsProps = {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  disabled?: boolean;
  children?: ReactNode;
};

export function AuthModeTabs({ mode, onModeChange, disabled, children }: AuthModeTabsProps) {
  return (
    <Tabs className="auth-mode-tabs" value={mode} onValueChange={(value) => {
      if (!disabled && (value === "signin" || value === "signup" || value === "recovery")) onModeChange(value);
    }}>
      <TabsList aria-label="Modo de autenticação" variant="segmented">
        <TabsTrigger className="transition-colors" disabled={disabled} value="signin">Entrar</TabsTrigger>
        <TabsTrigger className="transition-colors" disabled={disabled} value="signup">Criar conta</TabsTrigger>
        <TabsTrigger className="transition-colors" disabled={disabled} value="recovery">Recuperar senha</TabsTrigger>
      </TabsList>
      {children}
    </Tabs>
  );
}
