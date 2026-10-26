import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ProfileForms } from "@/components/profile/profile-forms";

const actions = vi.hoisted(() => ({ name: vi.fn(), password: vi.fn() }));
vi.mock("@/actions/profile", () => ({ updateProfileNameAction: actions.name, updateProfilePasswordAction: actions.password }));
beforeEach(() => vi.resetAllMocks());

function renderProfile() {
  render(<ProfileForms demoMode={false} email="person@example.com" fullName="Example Person" />);
  return screen.getByRole("form", { name: "Senha" });
}

it("reveals each password independently without submitting, losing its value or moving focus", () => {
  const form = renderProfile();
  const inputs = ["Senha atual", "Nova senha", "Confirmar nova senha"].map((label) => within(form).getByLabelText(label) as HTMLInputElement);
  const toggles = within(form).getAllByRole("button", { name: "Mostrar senha" });
  inputs.forEach((input, index) => {
    fireEvent.change(input, { target: { value: `example-password-${index}` } });
    input.focus();
    fireEvent.mouseDown(toggles[index]);
    fireEvent.click(toggles[index]);
    expect(input.type).toBe("text");
    expect(input.value).toBe(`example-password-${index}`);
    expect(document.activeElement).toBe(input);
    expect(toggles[index].getAttribute("aria-controls")).toBe(input.id);
    expect(toggles[index].getAttribute("aria-pressed")).toBe("true");
    expect(inputs.filter((other) => other !== input).every((other) => other.type === "password")).toBe(true);
    fireEvent.click(toggles[index]);
    expect(input.type).toBe("password");
  });
  expect(actions.password).not.toHaveBeenCalled();
});

it("submits the same password contract and clears the fields after success", async () => {
  actions.password.mockResolvedValue({ ok: true });
  const form = renderProfile();
  fireEvent.change(within(form).getByLabelText("Senha atual"), { target: { value: "old-password" } });
  fireEvent.change(within(form).getByLabelText("Nova senha"), { target: { value: "new-password" } });
  fireEvent.change(within(form).getByLabelText("Confirmar nova senha"), { target: { value: "new-password" } });
  fireEvent.click(within(form).getAllByRole("button", { name: "Mostrar senha" })[0]);
  fireEvent.submit(form);
  await waitFor(() => expect(actions.password).toHaveBeenCalledExactlyOnceWith({ currentPassword: "old-password", password: "new-password", confirmation: "new-password" }));
  await within(form).findByRole("status");
  expect(Array.from(form.querySelectorAll("input")).every((input) => input.value === "")).toBe(true);
});
