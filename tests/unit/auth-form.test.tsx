import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BRAND_LOADER_CYCLE_MS } from "@/constants/brand";
import { cleanup } from "@testing-library/react";
import { toast } from "sonner";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthModeTabs } from "@/components/auth/auth-mode-tabs";
import type { AuthActionState } from "@/types/auth";

const actions = vi.hoisted(() => ({ signin: vi.fn(), signup: vi.fn(), recovery: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), dismiss: vi.fn() } }));
vi.mock("@/actions/auth", () => ({ signInAction: actions.signin, signUpAction: actions.signup }));
vi.mock("@/actions/password-recovery", () => ({ requestPasswordResetAction: actions.recovery }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("IntersectionObserver", vi.fn(function () {
    return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
  }));
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  window.history.replaceState(null, "", "/auth?next=%2Fsimulador");
});

function submit() { fireEvent.submit(screen.getByRole("tabpanel").querySelector("form")!); }
function fillEmail() { fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "person@example.com" } }); }

describe("authentication modes", () => {
  it("keeps the outgoing form inert until the next form replaces it", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<AuthForm nextPath="/simulador" />);
    const password = screen.getByLabelText("Senha");
    const outgoingTab = screen.getByRole("tab", { name: "Criar conta" });
    fireEvent.change(password, { target: { value: "private-password" } });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Criar conta" }), { button: 0, ctrlKey: false });
    expect(screen.queryByLabelText("Nome completo")).toBeNull();
    expect(password.closest("[inert]")).not.toBeNull();
    expect(outgoingTab.closest("[inert]")).toBeNull();
    await screen.findByLabelText("Nome completo");
    expect(password.isConnected).toBe(false);
    expect(outgoingTab.isConnected).toBe(true);
    expect(screen.getByRole("tab", { name: "Criar conta", selected: true })).toBe(outgoingTab);
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
    expect((screen.getByLabelText("Senha") as HTMLInputElement).value).toBe("");
  });
  it("clears credentials across mode changes with reduced motion", () => {
    render(<AuthForm nextPath="/simulador" />);
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "private-password" } });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Criar conta" }), { button: 0, ctrlKey: false });
    expect((screen.getByLabelText("Senha") as HTMLInputElement).value).toBe("");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Entrar" }), { button: 0, ctrlKey: false });
    expect((screen.getByLabelText("Senha") as HTMLInputElement).value).toBe("");
  });
  it("notifies a mode once, including keyboard activation, and disables all tabs", () => {
    const onModeChange = vi.fn();
    const { rerender } = render(<AuthModeTabs mode="signin" onModeChange={onModeChange} />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Criar conta" }), { button: 0, ctrlKey: false });
    expect(onModeChange).toHaveBeenCalledExactlyOnceWith("signup");
    rerender(<AuthModeTabs mode="signin" onModeChange={onModeChange} disabled />);
    expect(screen.getAllByRole("tab").every((tab) => (tab as HTMLButtonElement).disabled)).toBe(true);
  });
  it("renders one linked panel, updates mode URL and preserves next across modes", () => {
    render(<AuthForm nextPath="/simulador?training=1" />);
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
    expect(screen.getByLabelText("Senha").getAttribute("minlength")).toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Criar conta" }), { button: 0, ctrlKey: false });
    expect(screen.getByLabelText("Nome completo")).toBeTruthy();
    expect(screen.getByLabelText("Senha").getAttribute("minlength")).toBe("8");
    expect(new URLSearchParams(window.location.search).get("next")).toBe("/simulador?training=1");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Recuperar senha" }), { button: 0, ctrlKey: false });
    expect(screen.queryByLabelText("Senha")).toBeNull();
    expect(screen.queryByLabelText("Nome completo")).toBeNull();
    expect(screen.getByDisplayValue("/simulador?training=1")).toBeTruthy();
    expect(new URLSearchParams(window.location.search).get("mode")).toBe("recovery");
    const panel = screen.getByRole("tabpanel");
    expect(document.getElementById(panel.getAttribute("aria-labelledby")!)?.getAttribute("aria-controls")).toBe(panel.id);
  });
  it("reveals passwords without submission, value loss or focus loss", () => {
    render(<AuthForm nextPath="/simulador" />);
    const input = screen.getByLabelText("Senha") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "  keep me  " } }); input.focus();
    const toggle = screen.getByRole("button", { name: "Mostrar senha" });
    fireEvent.mouseDown(toggle); fireEvent.click(toggle);
    expect(input.type).toBe("text"); expect(input.value).toBe("  keep me  ");
    expect(document.activeElement).toBe(input); expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(input.autocomplete).toBe("current-password"); expect(actions.signin).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ocultar senha" }));
    expect(input.type).toBe("password");
    fireEvent.paste(input); expect(input.value).toBe("  keep me  ");
  });
});

describe("authentication submissions", () => {
  it("locks mode and submit during a single in-flight operation, then focuses associated errors", async () => {
    let resolve!: (value: AuthActionState) => void;
    actions.signin.mockImplementation(() => new Promise<AuthActionState>((done) => { resolve = done; }));
    render(<AuthForm nextPath="/simulador" />); fillEmail();
    const input = screen.getByLabelText("Senha"); fireEvent.change(input, { target: { value: "old" } });
    submit(); submit();
    expect(actions.signin).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("tab").every((tab) => (tab as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.getByRole("tabpanel").querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    await act(async () => resolve({ fieldErrors: { password: ["invalid-password"] }, error: "invalid-input" }));
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(input.getAttribute("aria-describedby")!)?.getAttribute("role")).toBe("alert");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Criar conta" }), { button: 0, ctrlKey: false });
    expect(screen.queryByText("invalid-input")).toBeNull();
  });
  it("covers the form with a loading status while signing in and brings it back on rejection", async () => {
    let resolve!: (value: AuthActionState) => void;
    actions.signin.mockImplementation(() => new Promise<AuthActionState>((done) => { resolve = done; }));
    render(<AuthForm nextPath="/simulador" />); fillEmail(); submit();
    await screen.findByRole("status", { name: "Entrando" });
    expect(screen.getByLabelText("E-mail").closest("[inert]")).not.toBeNull();
    await act(async () => resolve({ error: "rejected-login" }));
    // The loader finishes its trip before the form comes back.
    await waitFor(() => expect(screen.queryByRole("status", { name: "Entrando" })).toBeNull(), { timeout: BRAND_LOADER_CYCLE_MS + 1_000 });
    expect(screen.getByLabelText("E-mail").closest("[inert]")).toBeNull();
    expect((screen.getByLabelText("E-mail") as HTMLInputElement).value).toBe("person@example.com");
  });
  it("announces a general error once as a toast and dismisses it on the next submission", async () => {
    actions.signin.mockImplementation(async () => ({ error: "service-unavailable" }));
    render(<AuthForm nextPath="/simulador" />); submit();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("service-unavailable", expect.anything()));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Criar conta" }), { button: 0, ctrlKey: false });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Entrar" }), { button: 0, ctrlKey: false });
    await screen.findByLabelText("Senha");
    expect(toast.error).toHaveBeenCalledTimes(1);
    submit();
    expect(toast.dismiss).toHaveBeenCalledWith(vi.mocked(toast.error).mock.calls[0][1]?.id);
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2));
  });
  it("shows signup confirmation without retaining password or exposing identity in the URL", async () => {
    actions.signup.mockResolvedValue({ status: "confirmation-required", preview: true });
    const { rerender } = render(<AuthForm nextPath="/simulador" initialMode="signup" />); fillEmail();
    fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: "Example Person" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "private-password" } }); submit();
    await waitFor(() => expect(screen.queryByLabelText("Senha")).toBeNull());
    expect(screen.getByRole("status")).toBeTruthy();
    expect(window.location.href).not.toContain("person");
    expect(screen.getByRole("link", { name: /Voltar para entrar/ }).getAttribute("href")).toBe("/auth?next=%2Fsimulador");
    expect(document.querySelector('input[name="password"]')).toBeNull();
    rerender(<div />);
    rerender(<AuthForm nextPath="/simulador" initialMode="signup" />);
    expect((screen.getByLabelText("Senha") as HTMLInputElement).value).toBe("");
  });
  it("keeps only email locally for recovery resend and exposes the explicit next preview step", async () => {
    actions.recovery.mockResolvedValue({ status: "recovery-requested", preview: true });
    render(<AuthForm nextPath="/simulador" initialMode="recovery" />); fillEmail(); submit();
    await waitFor(() => expect(screen.getByRole("button", { name: "Reenviar link" })).toBeTruthy());
    expect(screen.getByRole("link", { name: /Definir nova senha/ }).getAttribute("href")).toBe("/auth/reset-password?preview=1");
    expect(window.location.href).not.toContain("person");
    fireEvent.submit(screen.getByRole("button", { name: "Reenviar link" }).closest("form")!);
    await waitFor(() => expect(actions.recovery).toHaveBeenCalledTimes(2));
    expect(actions.recovery.mock.calls[1][1].get("email")).toBe("person@example.com");
  });
  it("keeps the real recovery on the e-mail link without the preview shortcut", async () => {
    actions.recovery.mockResolvedValue({ status: "recovery-requested" });
    render(<AuthForm nextPath="/simulador" initialMode="recovery" />); fillEmail(); submit();
    await waitFor(() => expect(screen.getByRole("button", { name: "Reenviar link" })).toBeTruthy());
    expect(screen.queryByRole("link", { name: /Definir nova senha/ })).toBeNull();
  });
});

it("keeps the selected tab focused after mode changes for keyboard navigation", () => {
  render(<AuthForm nextPath="/simulador" />);
  const tab = screen.getByRole("tab", { name: "Criar conta" });
  act(() => tab.focus()); fireEvent.keyDown(tab, { key: "Enter" });
  expect(screen.getByRole("tab", { selected: true })).toBe(document.activeElement);
  fireEvent.keyDown(document.activeElement!, { key: "Enter" });
  expect(screen.getByLabelText("Nome completo")).toBeTruthy();
});

it("associates signup name and email errors and focuses the first invalid field", async () => {
  actions.signup.mockResolvedValue({ fieldErrors: { fullName: ["invalid-name"], email: ["invalid-email"] } });
  render(<AuthForm nextPath="/simulador" initialMode="signup" />); submit();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Nome completo")));
  for (const label of ["Nome completo", "E-mail"]) {
    const input = screen.getByLabelText(label);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(input.getAttribute("aria-describedby")!)?.getAttribute("role")).toBe("alert");
  }
});


it("retains valid signup identity and password when the server rejects a submission", async () => {
  actions.signup.mockResolvedValue({ fieldErrors: { password: ["invalid-password"] } });
  render(<AuthForm nextPath="/simulador" initialMode="signup" />);
  fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: "Example Person" } });
  fillEmail();
  const password = screen.getByLabelText("Senha") as HTMLInputElement;
  fireEvent.change(password, { target: { value: "private-password" } }); submit();
  await waitFor(() => expect(document.activeElement).toBe(password));
  expect((screen.getByLabelText("Nome completo") as HTMLInputElement).value).toBe("Example Person");
  expect((screen.getByLabelText("E-mail") as HTMLInputElement).value).toBe("person@example.com");
  expect(password.value).toBe("private-password");
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Entrar" }), { button: 0, ctrlKey: false });
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Criar conta" }), { button: 0, ctrlKey: false });
  for (const label of ["Nome completo", "E-mail", "Senha"]) {
    expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe("");
  }
});

it("retains rejected login inputs and clears their state on mode change and navigation", async () => {
  actions.signin.mockResolvedValue({ error: "rejected-login" });
  const { rerender } = render(<AuthForm nextPath="/simulador" />); fillEmail();
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "  old-password  " } }); submit();
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("rejected-login", expect.anything()));
  expect((screen.getByLabelText("E-mail") as HTMLInputElement).value).toBe("person@example.com");
  expect((screen.getByLabelText("Senha") as HTMLInputElement).value).toBe("  old-password  ");
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Criar conta" }), { button: 0, ctrlKey: false });
  expect((screen.getByLabelText("Senha") as HTMLInputElement).value).toBe("");
  expect((screen.getByLabelText("E-mail") as HTMLInputElement).value).toBe("");
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Entrar" }), { button: 0, ctrlKey: false });
  expect((screen.getByLabelText("Senha") as HTMLInputElement).value).toBe("");
  expect((screen.getByLabelText("E-mail") as HTMLInputElement).value).toBe("");
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "navigation-password" } });
  // Successful signin navigates away; mounting a fresh form must start empty.
  rerender(<div role="main" />);
  expect(document.querySelector('input[name="password"]')).toBeNull();
  rerender(<AuthForm nextPath="/simulador" />);
  expect((screen.getByLabelText("Senha") as HTMLInputElement).value).toBe("");
});
