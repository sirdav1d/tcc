import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { WarmupWorkspace } from "@/components/simulation/warmup-workspace";
import { WARMUPS } from "@/constants/warmups";
import { buildJourney } from "./support/simulation";
const submit=vi.hoisted(()=>vi.fn());
vi.mock("@/actions/game",()=>({submitWarmupAction:submit}));
vi.mock("sonner",()=>({toast:{success:vi.fn(),error:vi.fn()}}));
afterEach(()=>{cleanup();vi.resetAllMocks();});
it("retries incorrect answers and enables progression only after server confirmation",async()=>{
  const journey=buildJourney({currentLevel:1,phase:"warmup",version:3});const changed=vi.fn();
  submit.mockResolvedValueOnce({ok:true,grade:{complete:false,incorrectIds:["n1-fit"]},explanations:{"n1-fit":"Revise o critério."},journey});
  render(<WarmupWorkspace journey={journey} onJourneyChanged={changed}/>);
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await waitFor(()=>expect(toast.error).toHaveBeenCalled());
  await waitFor(()=>expect(screen.getByRole("button",{name:"Conferir respostas"})).toHaveProperty("disabled",false));
  expect(changed).not.toHaveBeenCalled();
  const answers=["investigate","exclude","disqualify"];
  WARMUPS[1].forEach((question,index)=>fireEvent.click(screen.getByRole("radio",{name:question.options.find(option=>option.id===answers[index])!.label})));
  submit.mockResolvedValueOnce({ok:true,grade:{complete:true,incorrectIds:[]},explanations:{},journey:{...journey,version:4,warmupCompletedLevels:[1]}});
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await waitFor(()=>expect(changed).toHaveBeenCalledWith(expect.objectContaining({version:4,warmupCompletedLevels:[1]})));
  expect(toast.success).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenLastCalledWith({levelId:1,version:"warmup-v1",expectedJourneyVersion:3,answers:{"n1-fit":"investigate","n1-flag":"exclude","n1-decision":"disqualify"}});
});
it("keeps chosen answers after a connection failure",async()=>{
  submit.mockRejectedValue(new Error("offline"));render(<WarmupWorkspace journey={buildJourney({currentLevel:1,phase:"warmup"})} onJourneyChanged={vi.fn()}/>);
  const option=screen.getAllByRole("radio")[0];fireEvent.click(option);
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await waitFor(()=>expect(toast.error).toHaveBeenCalled());
  expect(option.getAttribute("aria-checked")).toBe("true");
});

it("keeps progression unavailable after grading errors and exposes field feedback accessibly",async()=>{
  const journey=buildJourney({currentLevel:1,phase:"warmup"});const advance=vi.fn();
  submit.mockResolvedValue({ok:true,grade:{complete:false,incorrectIds:["n1-fit"]},explanations:{"n1-fit":"Revise o critério."},journey});
  render(<WarmupWorkspace journey={journey} onJourneyChanged={vi.fn()} onAdvance={advance}/>);
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await waitFor(()=>expect(toast.error).toHaveBeenCalled());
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

it("keeps a completed warmup answerable for managers while sellers keep the confirmed result",async()=>{
  const journey=buildJourney({currentLevel:1,phase:"warmup",warmupCompletedLevels:[1]});
  const {unmount}=render(<WarmupWorkspace journey={journey} onJourneyChanged={vi.fn()} onAdvance={vi.fn()}/>);
  expect(screen.getAllByRole("radio").every((radio)=>radio.hasAttribute("disabled"))).toBe(true);
  expect(screen.queryByRole("button",{name:"Conferir respostas"})).toBeNull();
  expect(screen.getByRole("button",{name:"Avançar"})).toBeTruthy();
  unmount();
  submit.mockResolvedValueOnce({ok:true,grade:{complete:false,incorrectIds:["n1-fit"]},explanations:{"n1-fit":"Revise o critério."},journey});
  render(<WarmupWorkspace journey={journey} onJourneyChanged={vi.fn()} onAdvance={vi.fn()} allowPractice/>);
  expect(screen.getAllByRole("radio").some((radio)=>radio.hasAttribute("disabled"))).toBe(false);
  fireEvent.click(screen.getAllByRole("radio")[0]);
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await waitFor(()=>expect(toast.error).toHaveBeenCalled());
  expect(submit).toHaveBeenCalledTimes(1);
});

it("offers progression only while the last check had every answer right",async()=>{
  const journey=buildJourney({currentLevel:1,phase:"warmup",warmupCompletedLevels:[1]});
  render(<WarmupWorkspace journey={journey} onJourneyChanged={vi.fn()} onAdvance={vi.fn()} allowPractice/>);
  expect(screen.queryByRole("button",{name:"Avançar"})).toBeNull();
  submit.mockResolvedValueOnce({ok:true,grade:{complete:false,incorrectIds:["n1-fit"]},explanations:{},journey});
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await waitFor(()=>expect(screen.getByRole("button",{name:"Conferir respostas"})).toHaveProperty("disabled",false));
  expect(toast.error).toHaveBeenCalled();
  expect(screen.queryByRole("button",{name:"Avançar"})).toBeNull();
  submit.mockResolvedValueOnce({ok:true,grade:{complete:true,incorrectIds:[]},explanations:{},journey});
  fireEvent.click(screen.getByRole("button",{name:"Conferir respostas"}));
  await waitFor(()=>expect(screen.getByRole("button",{name:"Conferir respostas"})).toHaveProperty("disabled",false));
  expect(screen.getByRole("button",{name:"Avançar"})).toBeTruthy();
  fireEvent.click(screen.getAllByRole("radio")[0]);
  expect(screen.queryByRole("button",{name:"Avançar"})).toBeNull();
});
