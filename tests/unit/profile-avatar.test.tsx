import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ProfileAvatarForm } from "@/components/profile/profile-avatar-form";
import { PROFILE_AVATARS } from "@/constants/profile-avatars";
import { getProfileAvatar } from "@/helpers/profile-avatar";

const mocks = vi.hoisted(() => ({ save: vi.fn(), refresh: vi.fn(), compact: true }));
vi.mock("@/actions/profile", () => ({ updateProfileAvatarAction: mocks.save }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => mocks.compact }));
beforeEach(() => { vi.clearAllMocks(); mocks.compact = true; });

it("offers ten local avatars with five women and five men and rejects unknown images", () => {
  expect(PROFILE_AVATARS).toHaveLength(10);
  expect(PROFILE_AVATARS.filter(({ gender }) => gender === "female")).toHaveLength(5);
  expect(PROFILE_AVATARS.filter(({ gender }) => gender === "male")).toHaveLength(5);
  expect(getProfileAvatar("https://external.test/avatar.webp")).toBeNull();
});

it("saves only the selected avatar and refreshes the shared account header", async () => {
  mocks.save.mockResolvedValue({ ok: true });
  render(<ProfileAvatarForm demoMode={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Escolher avatar" }));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getAllByRole("radio")).toHaveLength(10);
  fireEvent.click(within(dialog).getByRole("radio", { name: "Mulher loira" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Salvar avatar" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(mocks.save).toHaveBeenCalledWith({ avatarId: "avatar-female-blonde" });
  expect(mocks.refresh).toHaveBeenCalledOnce();
});

it("keeps the selection available for retry after a persistence failure", async () => {
  mocks.save.mockResolvedValue({ ok: false, error: "unavailable" });
  render(<ProfileAvatarForm demoMode={false} avatarId="ana-martins" />);
  fireEvent.click(screen.getByRole("button", { name: "Escolher avatar" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("radio", { name: "Homem loiro" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Salvar avatar" }));
  await within(dialog).findByRole("alert");
  expect(within(dialog).getByRole("radio", { name: "Homem loiro" }).getAttribute("aria-checked")).toBe("true");
  expect(mocks.refresh).not.toHaveBeenCalled();
});

it("selects and saves an avatar directly in the desktop card without opening a dialog", async () => {
  mocks.compact = false;
  mocks.save.mockResolvedValue({ ok: true });
  render(<ProfileAvatarForm demoMode={false} avatarId="ana-martins" />);
  expect(screen.getAllByRole("radio")).toHaveLength(10);
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "Homem loiro" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar avatar" }));
  await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
  expect(mocks.save).toHaveBeenCalledExactlyOnceWith({ avatarId: "avatar-male-blond" });
  await waitFor(() => expect((screen.getByRole("button", { name: "Salvar avatar" }) as HTMLButtonElement).disabled).toBe(true));
});
