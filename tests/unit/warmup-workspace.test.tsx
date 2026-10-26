import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WarmupWorkspace } from "@/components/simulation/warmup-workspace";
import { WARMUPS } from "@/constants/warmups";
import { buildJourney } from "./support/simulation";
const submit=vi.hoisted(()=>vi.fn());
vi.mock("@/actions/game",()=>({submitWarmupAction:submit}));
afterEach(()=>{cleanup();vi.resetAllMocks();});
it("retries incorrect answers and enables progression only after server confirmation",async()=>{
  const journey=buildJourney({currentLevel:1,phase:"warmup",version:3});const changed=vi.fn();
  submit.mockResolvedValueOnce({ok:true,grade:{complete:false,incorrectIds:["n1-fit"]},explanations:{"n1-fit":"Revise o critério."},journey});
  render(<WarmupWorkspace journey={journey} onJourneyChanged={changed}/>);
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await waitFor(()=>expect(screen.getByRole("alert")).toBeTruthy());
  await waitFor(()=>expect(screen.getByRole("button",{name:"Conferir respostas"})).toHaveProperty("disabled",false));
  expect(changed).not.toHaveBeenCalled();
  const answers=["investigate","exclude","disqualify"];
  WARMUPS[1].forEach((question,index)=>fireEvent.click(screen.getByRole("radio",{name:question.options.find(option=>option.id===answers[index])!.label})));
  submit.mockResolvedValueOnce({ok:true,grade:{complete:true,incorrectIds:[]},explanations:{},journey:{...journey,version:4,warmupCompletedLevels:[1]}});
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await waitFor(()=>expect(changed).toHaveBeenCalledWith(expect.objectContaining({version:4,warmupCompletedLevels:[1]})));
  expect(submit).toHaveBeenLastCalledWith({levelId:1,version:"warmup-v1",expectedJourneyVersion:3,answers:{"n1-fit":"investigate","n1-flag":"exclude","n1-decision":"disqualify"}});
});
it("keeps chosen answers after a connection failure",async()=>{
  submit.mockRejectedValue(new Error("offline"));render(<WarmupWorkspace journey={buildJourney({currentLevel:1,phase:"warmup"})} onJourneyChanged={vi.fn()}/>);
  const option=screen.getAllByRole("radio")[0];fireEvent.click(option);
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await waitFor(()=>expect(screen.getByRole("alert")).toBeTruthy());
  expect(option.getAttribute("aria-checked")).toBe("true");
});

it("keeps progression unavailable after grading errors and exposes field feedback accessibly",async()=>{
  const journey=buildJourney({currentLevel:1,phase:"warmup"});const advance=vi.fn();
  submit.mockResolvedValue({ok:true,grade:{complete:false,incorrectIds:["n1-fit"]},explanations:{"n1-fit":"Revise o critério."},journey});
  render(<WarmupWorkspace journey={journey} onJourneyChanged={vi.fn()} onAdvance={advance}/>);
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await waitFor(()=>expect(screen.getByRole("alert")).toBeTruthy());
  expect(screen.queryByRole("button",{name:"Avançar"})).toBeNull();
  expect(screen.getAllByRole("radiogroup")[0].getAttribute("aria-invalid")).toBe("true");
  expect(advance).not.toHaveBeenCalled();
});

it("exposes a separate advance action only after the server confirms completion",async()=>{
  const journey=buildJourney({currentLevel:1,phase:"warmup"});const advance=vi.fn();
  submit.mockResolvedValue({ok:true,grade:{complete:true,incorrectIds:[]},explanations:{},journey:{...journey,version:1,warmupCompletedLevels:[1]}});
  render(<WarmupWorkspace journey={journey} onJourneyChanged={vi.fn()} onAdvance={advance}/>);
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await screen.findByRole("button",{name:"Avançar"});
  await waitFor(()=>expect(screen.getByRole("button",{name:"Avançar"})).toHaveProperty("disabled",false));
  expect(advance).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Avançar"}));
  expect(advance).toHaveBeenCalledOnce();
});
