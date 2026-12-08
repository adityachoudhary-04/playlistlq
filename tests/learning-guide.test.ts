import { afterEach, expect, it, vi } from "vitest";
import { groundedGuide } from "../src/lib/learning-guide";
import { GET, POST } from "../src/app/api/learning-guide/route";
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
const input={titles:["Python loops"],transcript:""};
const guide={topics:[{suggestion:"Loops",evidence:"Python loops"}],prerequisites:[],path:[]};
it("keeps unconfigured requests offline",async()=>{
  vi.stubEnv("PLAYLISTIQ_AI_ENABLED","false");
  const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
  expect(await (await GET()).json()).toEqual({enabled:false});
  expect((await POST(new Request("http://localhost/api/learning-guide",{method:"POST"}))).status).toBe(503);
  expect(fetcher).not.toHaveBeenCalled();
});
it("checks provider access, validates evidence and accepts supplied material",async()=>{
  vi.stubEnv("PLAYLISTIQ_AI_ENABLED","true");vi.stubEnv("OPENAI_API_KEY","test-only");vi.stubEnv("PLAYLISTIQ_AI_MODEL","test-model");
  const fetcher=vi.fn().mockResolvedValueOnce(new Response(null,{status:401})).mockResolvedValueOnce(Response.json({id:"test-model"}))
    .mockResolvedValueOnce(Response.json({choices:[{message:{content:JSON.stringify(guide)}}]}));
  vi.stubGlobal("fetch",fetcher);
  expect(await (await GET()).json()).toEqual({enabled:false});
  expect(await (await GET()).json()).toEqual({enabled:true});
  const response=await POST(new Request("http://localhost/api/learning-guide",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)}));
  expect(await response.json()).toEqual({guide});
  expect(groundedGuide({...guide,topics:[{suggestion:"Invented",evidence:"no such title"}]},input)).toBeNull();
});
