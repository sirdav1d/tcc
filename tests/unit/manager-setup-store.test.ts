import { beforeEach, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { getManagerSetupForActor } from "@/lib/supabase/manager-setup-store";
import { buildAdminActor, buildSdrActor } from "./support/actors";

const mocks = vi.hoisted(() => ({ config: vi.fn(), sellers: vi.fn() }));
vi.mock("@/lib/supabase/read-store", () => ({ getTenantConfig: mocks.config }));
vi.mock("@/lib/supabase/sellers-read-store", () => ({ hasRegisteredSellers: mocks.sellers }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.config.mockResolvedValue(demoTenantConfig);
  mocks.sellers.mockResolvedValue(false);
});

it.each([
  ["Complete o onboarding", false],
  ["", false],
  [demoTenantConfig.idealCustomerProfile, true],
])("distinguishes persisted company context from unfinished baseline %s", async (idealCustomerProfile, contextConfigured) => {
  mocks.config.mockResolvedValue({ ...demoTenantConfig, idealCustomerProfile });
  const actor = buildAdminActor();
  expect(await getManagerSetupForActor(actor)).toEqual({ contextConfigured, sellersRegistered: false });
  expect(mocks.config).toHaveBeenCalledWith(actor);
  expect(mocks.sellers).toHaveBeenCalledWith(actor);
});

it("reports both steps complete from saved context and registered sellers", async () => {
  mocks.sellers.mockResolvedValue(true);
  expect(await getManagerSetupForActor(buildAdminActor())).toEqual({ contextConfigured: true, sellersRegistered: true });
});

it("rejects an SDR before reading company setup", async () => {
  await expect(getManagerSetupForActor(buildSdrActor())).rejects.toThrow("Acesso não autorizado");
  expect(mocks.config).not.toHaveBeenCalled();
  expect(mocks.sellers).not.toHaveBeenCalled();
});

it("does not fabricate completion when persistence is unavailable", async () => {
  mocks.sellers.mockRejectedValueOnce(new Error("unavailable"));
  await expect(getManagerSetupForActor(buildAdminActor())).rejects.toThrow("unavailable");
});
