import type { UserJourney } from "./domain";

export type WarmupLevel = 1 | 2 | 3 | 4 | 5;
// `situation` is the moment of the sale and `leadQuote` what the lead has just said, when there is a line to answer.
export type WarmupQuestion = { id: string; situation: string; leadQuote?: string; prompt: string; options: { id:string; label:string }[] };
export type WarmupGrade = { complete:boolean; incorrectIds:string[] };
export type WarmupResult = { ok:true; grade:WarmupGrade; explanations:Record<string,string>; journey:UserJourney }
  | { ok:false; error:string; journey?:UserJourney };
