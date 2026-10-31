import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { PasswordResetForm } from "@/components/auth/password-reset-form";
import type { AuthActionState } from "@/types/auth";
const action = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: vi.fn(), dismiss: vi.fn() } }));
vi.mock("@/actions/password-recovery", () => ({ previewPasswordResetAction: action }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
describe("password reset preview form", () => {
  it("requires two new passwords, preserves paste and associates a failed confirmation", async () => {
    action.mockResolvedValue({ fieldErrors: { confirmPassword: ["mismatch"] } });
    render(<PasswordResetForm />);
    const password = screen.getByLabelText("Nova senha") as HTMLInputElement;
    const confirmation = screen.getByLabelText("Confirmar nova senha") as HTMLInputElement;
    expect(password.minLength).toBe(8); expect(password.maxLength).toBe(128);
    expect(password.autocomplete).toBe("new-password"); expect(confirmation.autocomplete).toBe("new-password");
    fireEvent.change(password, { target: { value: "password123" } });
    fireEvent.change(confirmation, { target: { value: "password321" } });
    fireEvent.paste(confirmation);
    fireEvent.submit(password.closest("form")!);
    await waitFor(() => expect(document.activeElement).toBe(confirmation));
    expect(password.value).toBe("password123");
    expect(confirmation.value).toBe("password321");
    expect(confirmation.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(confirmation.getAttribute("aria-describedby")!)?.getAttribute("role")).toBe("alert");
    expect(action.mock.calls[0][1].get("confirmPassword")).toBe("password321");
  });
  it("blocks duplicate submissions and releases the form after general errors", async () => {
    let resolve!: (value: AuthActionState) => void;
    action.mockImplementation(() => new Promise<AuthActionState>((done) => { resolve = done; }));
    render(<PasswordResetForm />);
    const password = screen.getByLabelText("Nova senha") as HTMLInputElement;
    const confirmation = screen.getByLabelText("Confirmar nova senha") as HTMLInputElement;
    fireEvent.change(password, { target: { value: "password123" } });
    fireEvent.change(confirmation, { target: { value: "password123" } });
    const form = password.closest("form")!;
    fireEvent.submit(form); fireEvent.submit(form);
    expect(action).toHaveBeenCalledTimes(1);
    expect((screen.getByRole("button", { name: /Salvando/ }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => resolve({ error: "unavailable" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("unavailable", expect.anything()));
    expect((screen.getByRole("button", { name: /Salvar nova senha/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(password.value).toBe("password123");
    expect(confirmation.value).toBe("password123");
  });
});

it("associates password validation with both guidance and the server error", async () => {
  action.mockResolvedValue({ fieldErrors: { password: ["too-short"] } });
  render(<PasswordResetForm />);
  fireEvent.submit(screen.getByLabelText("Nova senha").closest("form")!);
  const password = screen.getByLabelText("Nova senha");
  await waitFor(() => expect(document.activeElement).toBe(password));
  const descriptions = password.getAttribute("aria-describedby")!.split(" ");
  expect(descriptions).toHaveLength(2);
  expect(descriptions.every((id) => document.getElementById(id))).toBe(true);
});


it("resubmits a retained password after correcting only confirmation, then discards fields on navigation", async () => {
  action.mockResolvedValueOnce({ fieldErrors: { confirmPassword: ["mismatch"] } }).mockResolvedValueOnce({});
  const { rerender } = render(<PasswordResetForm />);
  const password = screen.getByLabelText("Nova senha") as HTMLInputElement;
  const confirmation = screen.getByLabelText("Confirmar nova senha") as HTMLInputElement;
  fireEvent.change(password, { target: { value: "  password123  " } });
  fireEvent.change(confirmation, { target: { value: "password321" } });
  fireEvent.submit(password.closest("form")!);
  await waitFor(() => expect(document.activeElement).toBe(confirmation));
  expect(password.value).toBe("  password123  ");
  expect(confirmation.value).toBe("password321");
  fireEvent.change(confirmation, { target: { value: "  password123  " } });
  fireEvent.submit(password.closest("form")!);
  await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
  const submitted = action.mock.calls[1][1] as FormData;
  expect(submitted.get("password")).toBe("  password123  ");
  expect(submitted.get("confirmPassword")).toBe("  password123  ");
  // The reset action redirects on success; the router then unmounts this form.
  rerender(<div role="status" />);
  expect(document.querySelector('input[name="password"]')).toBeNull();
  rerender(<PasswordResetForm />);
  expect((screen.getByLabelText("Nova senha") as HTMLInputElement).value).toBe("");
  expect((screen.getByLabelText("Confirmar nova senha") as HTMLInputElement).value).toBe("");
});
