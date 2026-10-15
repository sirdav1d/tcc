import { fillHandoffCrm } from "./support/handoff-crm";
import { expect, test, type Page } from "@playwright/test";
import { cleanupIsolatedFixture, createIsolatedFixture, type TestFixture } from "./support/fixtures";
import { signInAsLocalAdmin } from "./support/authenticated";
let fixture: TestFixture;
test.use({baseURL:"http://127.0.0.1:3201"});
test.beforeEach(async()=>{fixture=await createIsolatedFixture();});
test.afterEach(async()=>{if(fixture)await cleanupIsolatedFixture(fixture);});
for (const levelId of [1,2,3,4,5]) {
 test(`N${levelId} completes only its evidence journey with synthetic provider`, async({page,request})=>{
  const user=fixture.users[1];
  const setup=await fixture.admin.from("user_journey").upsert({user_id:user.id,tenant_id:user.tenantId,current_level:levelId,phase:"simulation",completed_levels:Array.from({length:levelId},(_,index)=>index)},{onConflict:"tenant_id,user_id"});expect(setup.error).toBeNull();
  await request.post("http://127.0.0.1:3301/control",{data:{simulation:true}});
  await signInAsLocalAdmin(page,user);await page.goto("/sdr");await page.getByRole("button",{name:"Iniciar simulação",exact:true}).click();
  await expect(page.getByLabel("Mensagem ao lead")).toBeEnabled();
  const session=await fixture.admin.from("simulation_sessions").select("id").eq("user_id",user.id).eq("status","active").single();expect(session.error).toBeNull();
  const id=session.data!.id;
  const opening=await send(page,"perfil impacto causa critério orçamento decisor agenda closer?");
  if(levelId===5)expect(opening.evaluation.leadReplyText).not.toMatch(/CFO|20 mil|jurídic|impedimentos|\d{4}-\d{2}-\d{2}T/);
  const identity=readIdentity(opening.evaluation.leadReplyText);
  await expectSession(id,"active");
  await runJourney(page,levelId,identity);
  await expectSession(id,"completed");
  const turns=await fixture.admin.from("simulation_turns").select("id,evaluation").eq("session_id",id).order("ordinal");expect(turns.error).toBeNull();
  expect(turns.data!.filter(t=>t.evaluation.telemetryVerbs.includes("won-simulation"))).toHaveLength(1);
  expect(turns.data!.every(t=>t.evaluation.ruleVersion==="pedagogy-v2")).toBe(true);
  const events=await fixture.admin.from("telemetry_xapi").select("xapi_statement").eq("session_id",id);expect(events.error).toBeNull();
  expect(events.data!.filter(e=>e.xapi_statement.verb.id==="evaluated-turn")).toHaveLength(turns.data!.length);
  expect(events.data!.filter(e=>e.xapi_statement.verb.id==="won-simulation")).toHaveLength(1);
  const usage=await fixture.admin.from("ai_usage").select("id").eq("related_session_id",id);expect(usage.error).toBeNull();expect(usage.data).toHaveLength(turns.data!.length);
 });
}
async function expectSession(id:string,status:string) {
 await expect.poll(async()=>{const row=await fixture.admin.from("simulation_sessions").select("status").eq("id",id).single();return row.data?.status;}).toBe(status);
}
async function send(page:Page,message:string) {
 const input=page.getByLabel("Mensagem ao lead");
 const responsePromise=page.waitForResponse(r=>r.url().endsWith("/api/simulations/message")&&r.request().method()==="POST");
 await input.fill(message);await page.getByRole("button",{name:"Enviar mensagem",exact:true}).click();
 const response=await responsePromise;expect(response.ok()).toBe(true);const body=await response.text();
 const block=body.split("\n\n").find(part=>part.startsWith("event: final\n"));expect(block).toBeTruthy();
 const result=JSON.parse(block!.split("\ndata: ")[1]);
 expect(result.evaluation.modelUsed).toBe("groq/synthetic");
 await expect(input).toHaveValue("");return result;
}
async function runJourney(page:Page,levelId:number,identity:CaseIdentity) {
 if(levelId===1){await send(page,"Vocês vendem para empresas ou pessoas físicas? Quantas pessoas atuam em vendas?");await send(page,"Como vocês atendem empresas B2B e têm 18 vendedores, vamos aprofundar a descoberta.");return;}
 if(levelId===2){await painJourney(page);return;}
 if(levelId===3){await send(page,"Entendo sua preocupação com a adoção.");await send(page,"Além dessa preocupação, o que impede o avanço?");await send(page,"Proponho um piloto com adesão dos gestores como critério de sucesso.");return;}
 if(levelId===4){await qualificationJourney(page,identity);return;}
 await closingJourney(page,identity);
}
async function painJourney(page:Page) {
 const first=await send(page,"Qual a causa do atraso no onboarding?");
 const training=first.evaluation.leadReplyText.includes("inconsistente");
 await send(page,training?"Que consequência o treinamento inconsistente provoca?":"Que consequência o material desatualizado provoca?");
 await send(page,training?"Quantas horas os gestores gastam corrigindo tarefas por semana?":"Quantos contatos os SDRs precisam refazer por semana?");
 await page.reload();
 await send(page,training?"Então cada gestor gasta seis horas por semana corrigindo tarefas, correto?":"Então cada SDR refaz doze contatos por semana, correto?");
}
async function qualificationJourney(page:Page,identity:CaseIdentity) {
 const result=await send(page,"Qual orçamento está aprovado? Quem aprova o investimento e como funciona o processo de decisão? Qual necessidade vocês precisam resolver? Qual o prazo de decisão da compra? Há algum impedimento para a contratação?");
 await fillHandoffCrm(page,identity,{Budget:result.evaluation.leadReplyText.includes("ainda não")?"Não aprovado; validar com CFO":"R$ 20 mil aprovados",Timing:"Decisão da compra em 60 dias"});
 await send(page,"Registrei os fatos e as pendências no CRM.");
}
async function closingJourney(page:Page,identity:CaseIdentity) {
 await send(page,"Podemos confirmar o valor de reduzir a rampagem de 90 para 60 dias? Qual a razão do prazo de contratação?");
 const decision=await send(page,"Quem aprova a compra e participará da reunião?");
 expect(decision.evaluation.evidenceIds.some((id:string)=>id.endsWith(":n5.decision-maker-confirmed:observed"))).toBe(true);
 const budget=await send(page,"Qual orçamento está aprovado?");
 expect(budget.evaluation.evidenceIds.some((id:string)=>id.endsWith(":n5.budget-checked:observed"))).toBe(true);
 const risk=await send(page,"Há algum impedimento para a contratação?");
 expect(risk.evaluation.evidenceIds.some((id:string)=>id.endsWith(":n5.risk-checked:observed"))).toBe(true);
 const slot=await send(page,"Qual é a janela disponível para a reunião?");
 expect(slot.evaluation.evidenceIds.some((id:string)=>id.endsWith(":n5.meeting-window-requested:observed"))).toBe(true);
 const meeting=slot.evaluation.leadReplyText.match(/\d{4}-\d{2}-\d{2}T14:00:00\.000Z/)[0];
 await send(page,`Podemos agendar uma reunião com o CFO e o closer em ${meeting}?`);
 await fillHandoffCrm(page,identity,{Budget:"R$ 20 mil aprovados",Timing:"Contratação em 45 dias","Agenda com closer":meeting.slice(0,10)+"T11:00"});
 await send(page,"Registrei o handoff no CRM.");
}
type CaseIdentity={company:string;contactName:string};
function readIdentity(reply:string):CaseIdentity {
 const match=reply.match(/^Sou ([^,]+), [^,]+, da ([^.]+)\./);
 expect(match).toBeTruthy();return {contactName:match![1],company:match![2]};
}
