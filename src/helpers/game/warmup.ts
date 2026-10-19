import "server-only";
import { WARMUPS } from "@/constants/warmups";
import { WARMUP_ANSWERS } from "@/constants/warmup-answers";
import type { WarmupGrade, WarmupLevel } from "@/types/warmup";

export function gradeWarmup(levelId:number, answers:Record<string,string>):WarmupGrade {
  const questions = WARMUPS[levelId as WarmupLevel];
  if (!questions) return {complete:false,incorrectIds:[]};
  const incorrectIds = questions.filter(q=>answers[q.id] !== WARMUP_ANSWERS[levelId as WarmupLevel][q.id].answer).map(q=>q.id);
  const validIds = Object.keys(answers).every(id=>questions.some(q=>q.id===id));
  return {complete:validIds && incorrectIds.length===0,incorrectIds};
}

export function warmupExplanations(levelId:WarmupLevel) {
  return Object.fromEntries(Object.entries(WARMUP_ANSWERS[levelId]).map(([id,value])=>[id,value.explanation]));
}
