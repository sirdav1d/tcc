"use client";

import { useState, useTransition } from "react";
import { submitWarmupAction } from "@/actions/game";
import { Button } from "@/components/ui/button";
import { WARMUPS, WARMUP_VERSION } from "@/constants/warmups";
import type { UserJourney } from "@/types/domain";
import type { WarmupLevel, WarmupResult } from "@/types/warmup";

export function WarmupWorkspace({journey,onJourneyChanged}:{journey:UserJourney;onJourneyChanged:(journey:UserJourney)=>void}) {
  const [answers,setAnswers]=useState<Record<string,string>>({});
  const [result,setResult]=useState<WarmupResult|null>(null);
  const [pending,startTransition]=useTransition();
  const questions=WARMUPS[journey.currentLevel as WarmupLevel];
  function submit() {
    startTransition(async()=>{
      try {
        const next=await submitWarmupAction({levelId:journey.currentLevel,expectedJourneyVersion:journey.version,version:WARMUP_VERSION,answers});
        setResult(next);
        if(next.ok && next.grade.complete) onJourneyChanged(next.journey);
        if(!next.ok && next.journey) onJourneyChanged(next.journey);
      } catch {setResult({ok:false,error:"Não foi possível conferir. Suas respostas foram preservadas."});}
    });
  }
  return <section aria-label="Aquecimento" className="grid gap-5">
    <h3 className="font-semibold">Pratique os três objetivos do nível</h3>
    {questions.map(question=><fieldset disabled={pending} key={question.id} className="grid gap-2 rounded-md border p-4">
      <legend>{question.prompt}</legend>
      {question.options.map(option=><label key={option.id} className="flex gap-2">
        <input type="radio" name={question.id} value={option.id} checked={answers[question.id]===option.id} onChange={()=>setAnswers(current=>({...current,[question.id]:option.id}))}/>{option.label}
      </label>)}
      {result?.ok && result.explanations[question.id] && <p>{result.explanations[question.id]}</p>}
    </fieldset>)}
    {result && <p role={result.ok && result.grade.complete ? "status":"alert"}>
      {result.ok ? (result.grade.complete ? "Aquecimento concluído. Você pode continuar para a simulação.":"Há respostas a revisar. Confira as explicações e tente novamente."):result.error}
    </p>}
    <Button disabled={pending} onClick={submit}>{pending?"Conferindo…":"Conferir respostas"}</Button>
  </section>;
}
