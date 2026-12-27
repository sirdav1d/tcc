import type { UserJourney } from "./domain";

export type WarmupLevel = 1 | 2 | 3 | 4 | 5;
// `situation` is the moment of the sale and `leadQuote` what the lead has just said, when there is a line to answer.
// `sameLeadAs` is the id of the earlier situation this one goes on with, so the lead keeps its face.
export type WarmupQuestion = { id: string; sameLeadAs?: string; situation: string; leadQuote?: string; prompt: string; options: { id:string; label:string }[] };
export type WarmupGrade = { complete:boolean; incorrectIds:string[] };
export type WarmupResult = { ok:true; grade:WarmupGrade; explanations:Record<string,string>; journey:UserJourney }
  | { ok:false; error:string; journey?:UserJourney };
