"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type AuthMode = "signin" | "signup";

type AuthModeTabsProps = {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
};

export function AuthModeTabs({ mode, onModeChange }: AuthModeTabsProps) {
  return (
    <Tabs
      className="mb-6"
      onValueChange={(value) => onModeChange(value as AuthMode)}
      value={mode}
    >
      <TabsList aria-label="Modo de autenticação">
        <TabsTrigger onClick={() => onModeChange("signin")} value="signin">
          Entrar
        </TabsTrigger>
        <TabsTrigger onClick={() => onModeChange("signup")} value="signup">
          Criar conta
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
