import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { assertActorRole } from "@/lib/auth/current-user";
import type { CurrentActor } from "@/types/auth";
import type { SellerInput, SellerUpdateInput } from "@/types/sellers";

type Client = ReturnType<typeof createAdminSupabaseClient>;
type Profile = { id: string; full_name: string | null; email: string; role: string };
export class SellerMutationError extends Error {
  constructor(message: string, public readonly field?: keyof SellerInput) { super(message); this.name = "SellerMutationError"; }
}

export async function createCompanySeller(actor: CurrentActor, input: SellerInput) {
  assertActorRole(actor, "admin");
  const redirectTo = `${applicationOrigin()}/auth/convite`;
  const client = createAdminSupabaseClient();
  await ensureReady(client);
  const { data: existing, error } = await client.from("users").select("id, full_name, email, role").eq("tenant_id", actor.tenant.id).eq("email", input.email).is("removed_at", null).maybeSingle<Profile>();
  if (error) throw error;
  const id = existing ? await retryableInviteId(client, existing) : await provisionSeller(client, actor, input);
  const profile = await scopedSeller(client, actor, id);
  const invitation = await client.auth.admin.inviteUserByEmail(input.email, { redirectTo });
  if (invitation.error || invitation.data.user?.id !== id) throw new SellerMutationError("Não foi possível enviar o convite. Confira o endereço e tente novamente.");
  return { id: profile.id, name: profile.full_name ?? input.fullName, email: profile.email };
}

export async function updateCompanySeller(actor: CurrentActor, input: SellerUpdateInput) {
  assertActorRole(actor, "admin");
  const client = createAdminSupabaseClient();
  await ensureReady(client);
  const profile = await scopedSeller(client, actor, input.id);
  const { data, error } = await client.from("users").update({ full_name: input.fullName }).eq("tenant_id", actor.tenant.id).eq("id", input.id).eq("role", "sdr").is("removed_at", null).select("id").maybeSingle<{ id: string }>();
  if (error || data?.id !== input.id) throw new SellerMutationError("Não foi possível atualizar o vendedor.");
  return { seller: { id: input.id, name: input.fullName, email: profile.email } };
}

export async function removeCompanySeller(actor: CurrentActor, id: string) {
  assertActorRole(actor, "admin");
  const client = createAdminSupabaseClient();
  await scopedSeller(client, actor, id);
  const { error } = await client.rpc("remove_company_seller_access", { p_tenant_id: actor.tenant.id, p_seller_id: id });
  if (error) throw new SellerMutationError("Não foi possível remover o acesso do vendedor.");
}

async function ensureReady(client: Client) {
  const { error } = await client.from("users").select("removed_at").limit(0);
  if (error) throw new SellerMutationError("A gestão de vendedores ainda precisa ser habilitada no banco de dados.");
}

async function scopedSeller(client: Client, actor: CurrentActor, id: string) {
  const { data, error } = await client.from("users").select("id, full_name, email, role").eq("id", id).eq("tenant_id", actor.tenant.id).eq("role", "sdr").is("removed_at", null).maybeSingle<Profile>();
  if (error || !data) throw new SellerMutationError("Vendedor não encontrado nesta empresa.");
  return data;
}

async function retryableInviteId(client: Client, profile: Profile) {
  const { data, error } = await client.auth.admin.getUserById(profile.id);
  if (error || profile.role !== "sdr" || data.user.email_confirmed_at || data.user.invited_at) throw new SellerMutationError("Este e-mail já está cadastrado nesta empresa.", "email");
  return profile.id;
}

async function provisionSeller(client: Client, actor: CurrentActor, input: SellerInput) {
  const { data, error } = await client.auth.admin.createUser({ email: input.email, email_confirm: false, user_metadata: { full_name: input.fullName }, app_metadata: { cernify_tenant_id: actor.tenant.id, cernify_role: "sdr", cernify_invitation_pending: true } });
  if (error || !data.user) {
    if (error?.code === "email_exists" || error?.code === "email_address_exists") throw new SellerMutationError("Este e-mail não está disponível para cadastro.", "email");
    throw new SellerMutationError("Não foi possível cadastrar o vendedor.");
  }
  return data.user.id;
}

function applicationOrigin() {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return new URL(configured).origin;
  if (process.env.NODE_ENV !== "production") return "http://localhost:3000";
  throw new SellerMutationError("O endereço da aplicação precisa ser configurado para enviar convites.");
}
