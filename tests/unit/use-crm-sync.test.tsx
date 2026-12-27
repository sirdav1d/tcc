import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useCrmSync } from "@/hooks/use-crm-sync";
import { buildAttempt, buildLevelFiveAttempt } from "./support/attempt";
import type { AttemptView } from "@/types/simulation";
const initial=buildAttempt();
function confirmed(version:number,patch:Record<string,string>):AttemptView{return buildAttempt({crmVersion:version,crm:{...initial.crm,...patch}});}
describe("CRM synchronization queue",()=>{
 it("coalesces drafts and saves before the first message with no repeated blur event",async()=>{
  const save=vi.fn().mockResolvedValue({ok:true,attempt:confirmed(1,{authority:"Diretor"})});const {result}=renderHook(()=>useCrmSync(initial,save));
  act(()=>{result.current.updateField("authority","D");result.current.updateField("authority","Diretor");});
  await act(()=>result.current.flush());await act(()=>result.current.flush());
  expect(save).toHaveBeenCalledTimes(1);expect(save.mock.calls[0][0]).toMatchObject({sessionId:initial.id,expectedCrmVersion:0,patch:{authority:"Diretor"}});expect(result.current.pending).toBe(false);
 });
 it("preserves edits during an in-flight patch and flush waits for the last intention",async()=>{
  let resolve!:(v:unknown)=>void;const save=vi.fn().mockImplementationOnce(()=>new Promise(r=>{resolve=r;})).mockResolvedValueOnce({ok:true,attempt:confirmed(2,{authority:"Conselho"})});const {result}=renderHook(()=>useCrmSync(initial,save));
  act(()=>result.current.updateField("authority","Diretor"));let flushing!:Promise<void>;act(()=>{flushing=result.current.flush();});
  act(()=>result.current.updateField("authority","Conselho"));await act(async()=>{resolve({ok:true,attempt:confirmed(1,{authority:"Diretor"})});await flushing;});
  expect(result.current.crm.authority).toBe("Conselho");expect(save.mock.calls[1][0]).toMatchObject({expectedCrmVersion:1,patch:{authority:"Conselho"}});
 });
 it("retries a failed network mutation with its original payload and requestId",async()=>{
  const save=vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({ok:true,attempt:confirmed(1,{pain:"Retrabalho"})});const {result}=renderHook(()=>useCrmSync(initial,save));
  act(()=>result.current.updateField("pain","Retrabalho"));await act(async()=>{await expect(result.current.flush()).rejects.toThrow();});
  expect(result.current.crm.pain).toBe("Retrabalho");expect(result.current.error).toBeTruthy();await act(()=>result.current.flush());expect(save.mock.calls[1][0]).toEqual(save.mock.calls[0][0]);
 });
 it("rebases another tab's different field but pauses a same-field conflict",async()=>{
  const save=vi.fn().mockResolvedValueOnce({ok:false,code:"state-conflict",attempt:confirmed(1,{budget:"100"})}).mockResolvedValueOnce({ok:true,attempt:confirmed(2,{budget:"100",pain:"Retrabalho"})});const {result}=renderHook(()=>useCrmSync(initial,save));
  act(()=>result.current.updateField("pain","Retrabalho"));await act(()=>result.current.flush());expect(result.current.crm).toMatchObject({budget:"100",pain:"Retrabalho"});expect(save.mock.calls[1][0]).toMatchObject({expectedCrmVersion:1,patch:{pain:"Retrabalho"}});
  save.mockResolvedValueOnce({ok:false,code:"state-conflict",attempt:confirmed(3,{budget:"100",pain:"Outro"})});act(()=>result.current.updateField("pain","Meu rascunho"));await act(async()=>{await expect(result.current.flush()).rejects.toThrow();});
  expect(result.current.crm.pain).toBe("Meu rascunho");expect(result.current.conflicts).toEqual(["pain"]);expect(save).toHaveBeenCalledTimes(3);
  act(()=>result.current.resolveConflict("pain","server"));expect(result.current.crm.pain).toBe("Outro");
 });
 it("does not let an older final overwrite a newer accepted CRM or pending draft",()=>{
  const {result}=renderHook(()=>useCrmSync(confirmed(2,{authority:"Conselho"}),vi.fn()));act(()=>result.current.updateField("notes","Rascunho"));act(()=>result.current.hydrate(confirmed(1,{authority:"Diretor"})));
  expect(result.current.crm).toMatchObject({authority:"Conselho",notes:"Rascunho"});
 });
});
it("does not regress CRM when a delayed patch acknowledgement follows a newer synchronization",async()=>{
 let resolve!:(value:unknown)=>void;const save=vi.fn().mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));const {result}=renderHook(()=>useCrmSync(initial,save));
 act(()=>result.current.updateField("authority","Diretor"));let pending!:Promise<void>;act(()=>{pending=result.current.flush();});
 act(()=>result.current.hydrate(confirmed(3,{authority:"Diretor",budget:"200"})));
 await act(async()=>{resolve({ok:true,attempt:confirmed(1,{authority:"Diretor"})});await pending;});expect(result.current.crm.budget).toBe("200");
});
it("detects a same-field conflict arriving through hydration before rebasing the version",async()=>{
 const save=vi.fn();const {result}=renderHook(()=>useCrmSync(initial,save));act(()=>result.current.updateField("pain","Meu rascunho"));
 act(()=>result.current.hydrate(confirmed(1,{pain:"Outra aba"})));
 expect(result.current.conflicts).toEqual(["pain"]);expect(result.current.crm.pain).toBe("Meu rascunho");
 await act(async()=>{await expect(result.current.flush()).rejects.toThrow();});expect(save).not.toHaveBeenCalled();
});
it("preserves edits after an in-flight write when hydration echoes that same accepted write",async()=>{
 let resolve!:(value:unknown)=>void;const save=vi.fn().mockImplementationOnce(()=>new Promise(r=>{resolve=r;})).mockResolvedValueOnce({ok:true,attempt:confirmed(2,{authority:"Conselho"})});const {result}=renderHook(()=>useCrmSync(initial,save));
 act(()=>result.current.updateField("authority","Diretor"));let pending!:Promise<void>;act(()=>{pending=result.current.flush();});act(()=>result.current.updateField("authority","Conselho"));
 act(()=>result.current.hydrate(confirmed(1,{authority:"Diretor"})));expect(result.current.conflicts).toEqual([]);expect(result.current.crm.authority).toBe("Conselho");
 await act(async()=>{resolve({ok:true,attempt:confirmed(1,{authority:"Diretor"})});await pending;});expect(result.current.crm.authority).toBe("Conselho");expect(save.mock.calls[1][0]).toMatchObject({expectedCrmVersion:1,patch:{authority:"Conselho"}});
});
it("never starts another terminal PATCH after a delayed active acknowledgement",async()=>{
 let resolve!:(value:unknown)=>void;const save=vi.fn().mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));const {result}=renderHook(()=>useCrmSync(initial,save));
 act(()=>result.current.updateField("authority","Diretor"));let pending!:Promise<void>;act(()=>{pending=result.current.flush();});act(()=>result.current.updateField("authority","Conselho"));
 act(()=>result.current.hydrate({...confirmed(1,{authority:"Diretor"}),stateVersion:1,status:"completed"}));
 await act(async()=>{resolve({ok:true,attempt:confirmed(1,{authority:"Diretor"})});await expect(pending).rejects.toThrow();});
 expect(save).toHaveBeenCalledTimes(1);expect(result.current.crm.authority).toBe("Conselho");
});
it("stops an active drain when hydration conflicts with a field edited during the pending write",async()=>{
 let resolve!:(value:unknown)=>void;const save=vi.fn().mockImplementationOnce(()=>new Promise(r=>{resolve=r;})).mockResolvedValue({ok:true,attempt:confirmed(3,{authority:"Diretor",pain:"Local"})});const {result}=renderHook(()=>useCrmSync(initial,save));
 act(()=>result.current.updateField("authority","Diretor"));let pending!:Promise<void>;act(()=>{pending=result.current.flush();});act(()=>result.current.updateField("pain","Local"));
 act(()=>result.current.hydrate(confirmed(2,{authority:"Diretor",pain:"Outra aba"})));expect(result.current.conflicts).toEqual(["pain"]);
 await act(async()=>{resolve({ok:true,attempt:confirmed(1,{authority:"Diretor"})});await expect(pending).rejects.toThrow();});
 expect(save).toHaveBeenCalledTimes(1);expect(result.current.crm.pain).toBe("Local");expect(result.current.conflicts).toEqual(["pain"]);
});
it("does not replace newer hydration with a stale rejection projection",async()=>{
 let resolve!:(value:unknown)=>void;const save=vi.fn().mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));const {result}=renderHook(()=>useCrmSync(initial,save));
 act(()=>result.current.updateField("pain","Local"));let pending!:Promise<void>;act(()=>{pending=result.current.flush();});
 act(()=>result.current.hydrate(confirmed(3,{pain:"Outra aba atual",authority:"Conselho"})));
 await act(async()=>{resolve({ok:false,code:"state-conflict",attempt:confirmed(1,{pain:"Antigo"})});await expect(pending).rejects.toThrow();});
 act(()=>result.current.resolveConflict("pain","server"));expect(result.current.crm).toMatchObject({pain:"Outra aba atual",authority:"Conselho"});
});
it("retains the local conflicting value when its old successful ACK arrives after hydration",async()=>{
 let resolve!:(value:unknown)=>void;const save=vi.fn().mockImplementationOnce(()=>new Promise(r=>{resolve=r;})).mockResolvedValueOnce({ok:true,attempt:confirmed(3,{pain:"Local"})});const {result}=renderHook(()=>useCrmSync(initial,save));
 act(()=>result.current.updateField("pain","Local"));let pending!:Promise<void>;act(()=>{pending=result.current.flush();});act(()=>result.current.hydrate(confirmed(2,{pain:"Outra aba"})));
 await act(async()=>{resolve({ok:true,attempt:confirmed(1,{pain:"Local"})});await expect(pending).rejects.toThrow();});expect(result.current.crm.pain).toBe("Local");expect(result.current.conflicts).toEqual(["pain"]);
 act(()=>result.current.resolveConflict("pain","local"));await act(()=>result.current.flush());expect(save.mock.calls[1][0]).toMatchObject({expectedCrmVersion:2,patch:{pain:"Local"}});
});
it("waits for an in-flight ACK before allowing conflict resolution",async()=>{
 let resolve!:(value:unknown)=>void;const save=vi.fn().mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));const {result}=renderHook(()=>useCrmSync(initial,save));
 act(()=>result.current.updateField("pain","Local"));let pending!:Promise<void>;act(()=>{pending=result.current.flush();});act(()=>result.current.hydrate(confirmed(2,{pain:"Outra aba"})));
 act(()=>result.current.resolveConflict("pain","local"));expect(result.current.conflicts).toEqual(["pain"]);
 await act(async()=>{resolve({ok:true,attempt:confirmed(1,{pain:"Local"})});await expect(pending).rejects.toThrow();});expect(result.current.crm.pain).toBe("Local");
 act(()=>result.current.resolveConflict("pain","local"));expect(result.current.conflicts).toEqual([]);
});
it("stops trying to save an edit the server no longer takes because the report was approved",async()=>{
 const approved=buildLevelFiveAttempt("handoff","schedule",{id:initial.id});
 const save=vi.fn().mockResolvedValue({ok:false,code:"state-conflict",attempt:approved});const {result}=renderHook(()=>useCrmSync(initial,save));
 act(()=>result.current.updateField("pain","Escrito em outra aba"));
 await act(async()=>{await expect(result.current.flush()).rejects.toThrow();});
 await act(async()=>{await expect(result.current.flush()).rejects.toThrow();});
 expect(save).toHaveBeenCalledTimes(1);expect(result.current.crm.pain).toBe("Escrito em outra aba");
});
