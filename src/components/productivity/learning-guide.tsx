"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { guideOutput, type LearningGuide } from "@/lib/learning-guide";

export function Guide({titles}:{titles:string[]}) {
  const [enabled,setEnabled]=useState(false);
  const [transcript,setTranscript]=useState("");
  const material = JSON.stringify({titles:titles.slice(0,80).map(t=>t.slice(0,500)),transcript});
  const [result,setResult]=useState<{material:string; guide:LearningGuide} | null>(null);
  const guide = result?.material === material ? result.guide : null;
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/learning-guide",{signal:controller.signal}).then(r=>r.json()).then(data=>{if(!controller.signal.aborted)setEnabled(data.enabled===true);}).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  if (!enabled) return null;
  async function generate() {
    setBusy(true);setError("");setResult(null);
    try {
      const response=await fetch("/api/learning-guide",{method:"POST",headers:{"Content-Type":"application/json"},body:material});
      const data=await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to generate a guide.");
      setResult({material,guide:guideOutput.parse(data.guide)});
    } catch (cause) {setError(cause instanceof Error ? cause.message : "Unable to generate a guide.");}
    finally {setBusy(false);}
  }
  return <details className="panel study-tools"><summary>AI learning guide</summary>
    <p className="calc-note">{titles.length ? "Generate sends the selected sample lesson titles and any transcript you enter to OpenAI." : "Paste a transcript you have permission to share. Generate sends it to OpenAI for study suggestions."}</p>
    <label>{titles.length ? "Optional transcript" : "Your transcript"}<textarea maxLength={12000} value={transcript} onChange={e=>setTranscript(e.target.value)}/></label>
    <Button disabled={busy || (!titles.length && !transcript.trim())} onClick={generate}>{busy ? "Generating…" : "Generate guide"}</Button>
    {error && <p role="alert">{error}</p>}{guide && <div>{(["topics","prerequisites","path"] as const).map(key=><section key={key}><h3>{{topics:"Topics",prerequisites:"Suggested prerequisites",path:"Suggested learning path"}[key]}</h3>
      {guide[key].length ? <ol>{guide[key].map((v,i)=><li key={i}>{v.suggestion}<blockquote>“{v.evidence}”</blockquote></li>)}</ol> : <p>Insufficient evidence.</p>}</section>)}</div>}</details>;
}
