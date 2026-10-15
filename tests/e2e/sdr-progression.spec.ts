import { randomUUID } from "node:crypto";
import { test,expect } from "@playwright/test";
import { createIsolatedFixture,cleanupIsolatedFixture,type TestFixture } from "./support/fixtures";
import { signInAsLocalAdmin } from "./support/authenticated";
import { completeTriageWarmup } from "./support/warmup";
let fixture:TestFixture;
test.beforeAll(async()=>{fixture=await createIsolatedFixture();});
test.afterAll(async()=>{if(fixture) await cleanupIsolatedFixture(fixture);});
test("SDR follows briefing and graded warmup, retries errors and starts the persisted arena",async({page})=>{
 const user=fixture.users[1];
 const setup=await fixture.admin.from("user_journey").upsert({tenant_id:user.tenantId,user_id:user.id,current_level:1,phase:"briefing",completed_levels:[0]},{onConflict:"tenant_id,user_id"});expect(setup.error).toBeNull();
 await signInAsLocalAdmin(page,user);await page.goto("/sdr");
 await expect(page.getByRole("textbox",{name:"Mensagem ao lead"})).toHaveCount(0);
 const post=()=>page.request.post("/api/simulations/message",{data:{sessionId:randomUUID(),requestId:randomUUID(),expectedStateVersion:0,message:"Manual arena request"}});
 expect((await post()).status()).toBe(409);
 await page.getByRole("button",{name:"Ir para Aquecimento"}).click();
 await expect(page.getByRole("region",{name:"Aquecimento"})).toBeVisible();
 expect((await post()).status()).toBe(409);
 await page.getByRole("button",{name:"Conferir respostas"}).click();await expect(page.getByRole("alert")).toBeVisible();
 await expect(page.getByRole("button",{name:"Ir para Simulação"})).toHaveCount(0);
 await completeTriageWarmup(page);
 await expect(page.getByRole("button",{name:"Ir para Simulação"})).toBeVisible();
 await page.reload();await expect(page.getByRole("button",{name:"Ir para Simulação"})).toBeVisible();
 for(const table of ["simulation_sessions","ai_usage","telemetry_xapi"]) {
  const records=await fixture.admin.from(table).select("id").eq("user_id",user.id);expect(records.error).toBeNull();expect(records.data).toHaveLength(0);
 }
 await page.getByRole("button",{name:"Ir para Simulação"}).click();await page.getByRole("button",{name:"Iniciar simulação"}).click();
 await expect(page.getByRole("textbox",{name:"Mensagem ao lead"})).toBeVisible();
 const sessions=await fixture.admin.from("simulation_sessions").select("patience_current,level_id,phase").eq("user_id",user.id);expect(sessions.error).toBeNull();expect(sessions.data).toEqual([{patience_current:70,level_id:1,phase:"simulation"}]);
});
