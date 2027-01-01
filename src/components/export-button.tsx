"use client";
import { MediaVideo } from "@/components/media-video";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2, X } from "lucide-react";
import { uploadFile, waitRunSaves } from "@/lib/client";
import { uploadWhileAlive } from "@/lib/upload-put";
import { pollDelay, waitForPoll } from "@/lib/polling";
import { exportLayers } from "@/lib/export-layers";
import { downloadHref, exportFileName } from "@/lib/export-name";
import { SAVING_LABEL, exportClockLabel } from "@/lib/export-clock";
import { renderLimitError } from "@/lib/render-limits";
import { timeline, videoLength } from "@/lib/edit";
import { soundPieces } from "@/lib/sound";
import { COPY_ALMOST_SECONDS, copyEtaLabel, exportUploads } from "@/lib/copy-eta";
import type { Run } from "@/lib/types";

type Done = { src: string; seconds: number; at: string };

const clockNow = () => Date.now();

/** The button's timer while exporting (export-clock.ts); ticks only while it is shown. */
function ExportClock({ startedAt, progress }: { startedAt: number; progress: number }) {
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  return <>{exportClockLabel((now - startedAt) / 1000, progress)}</>;
}

/** "Preparing" timer: counts down from the server's estimate (copy-eta.ts) between checks. */
function PrepClock({ seconds, at }: { seconds: number; at: number }) {
  const [now, setNow] = useState(at);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <>{copyEtaLabel(Math.max(COPY_ALMOST_SECONDS, seconds - (now - at) / 1000))}</>;
}

/** The export route refused, with a message meant for the user. */
class ServerSaid extends Error {}

/**
 * Export in the run header: draws the texts (text-png.ts), starts the render (POST /api/runs/[id]/export), shows
 * the progress on the button, then opens the finished video with Download. The video is also kept in My files.
 */

export function ExportButton({ run, beforeExport, ready, onToast, onDone }: { run: Run; beforeExport: () => Promise<void>; ready: boolean; onToast: (msg: string) => void; onDone: (x: Done) => void }) {
  const { start, busy, saving, progress, startedAt, preparing, prep, uploads, done, setDone, name } = useExport({ run, beforeExport, onToast, onDone });
  return (
    <>
      <button
        type="button"
        disabled={!ready || busy || preparing}
        title={!ready ? "Add a hook or a demo clip first" : preparing && !busy ? "Your clips are being prepared for export" : undefined}
        onClick={() => void start()}
        className="btn-primary ml-1 min-w-[150px] px-4 py-2 text-[14px] tabular-nums"
      >
        {busy || (ready && preparing) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        {busy ? (saving ? SAVING_LABEL : <ExportClock startedAt={startedAt} progress={progress ?? 0} />) : ready && preparing ? (prep?.key === uploads ? <>Preparing <PrepClock key={prep.at} seconds={prep.seconds} at={prep.at} /></> : "Preparing") : "Export"}
      </button>
      {done && (
        <div role="dialog" aria-modal="true" aria-labelledby="export-title" className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && setDone(null)}>
          <div className="fade-in flex max-h-full w-full max-w-[380px] flex-col rounded-2xl bg-panel p-5 shadow-[0_24px_64px_rgba(15,23,42,0.35)]">
            <div className="flex items-center justify-between">
              <h2 id="export-title" className="text-[17px] font-bold">Your video</h2>
              <button type="button" onClick={() => setDone(null)} className="rounded-lg p-1.5 text-soft hover:bg-raised hover:text-text" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <MediaVideo src={done.src} controls autoPlay playsInline className="mt-4 aspect-[9/16] max-h-[60vh] w-full rounded-xl bg-black object-contain" />
            <a href={downloadHref(done.src, name)} download={`${name}.mp4`} className="btn-primary mt-4 w-full py-2.5 text-[14px]">
              <Download className="h-4 w-4" />
              Download
            </a>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * The export itself (the run header's Export button and the phone editor's Save use it): waits for clips being
 * prepared, draws the texts, renders in this browser when it can (else on the server), keeps a copy in My files.
 * `done` is the finished video (a local copy to download at once, or the saved one).
 */
export function useExport({ run, beforeExport, onToast, onDone }: { run: Run; beforeExport: () => Promise<void>; onToast: (msg: string) => void; onDone: (x: Done) => void }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  // The timer on the button (export-clock.ts): from the click, or from when a running export was found again.
  const [startedAt, setStartedAt] = useState(0);
  const busy = progress !== null;
  // The video is downloadable already; the button only waits for its copy in My files (export-clock.ts SAVING_LABEL).
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  // Leaving the page stops a browser export (downloads, rendering, upload) and frees its video.
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      lifetime.current?.abort();
    };
  }, []);

  // Clips still being prepared (their working copies, previews.ts): Export waits, spinning with an estimate, and can
  // be clicked only once every clip of the video is ready (founder 2026-11-11). `clear` is the clip list last found
  // ready. A failed check never lets Export through: it keeps checking, more slowly (Codex 2026-11-11).
  // Videos on top too: their light copy is what an HDR one exports from (browser-export.ts preparePips).
  // Worked out again only when the video changes: the phone editor draws every frame while it plays (Codex 2027-01-01).
  const uploads=useMemo(()=>exportUploads(timeline(run,null).filter(s=>s.src).flatMap(s=>[s,...s.layers.filter(l=>l.kind==="video").map(l=>({id:l.id,src:`/api/media/${l.mediaId}`}))])).join(","),[run]);
  const [clear,setClear]=useState<string|null>(null);
  const [prep,setPrep]=useState<{key:string;seconds:number;at:number}|null>(null);
  const [recheck,setRecheck]=useState(0);
  const preparing=Boolean(uploads)&&clear!==uploads;
  useEffect(()=>{
    if(!uploads)return;
    let stop=false;
    const abort=new AbortController();
    void(async()=>{
      let failures=0;
      for(let i=0;!stop;i++){
        if(i)await waitForPoll(pollDelay(3000,failures,document.hidden),abort.signal);
        if(stop)return;
        const response=await fetch(`/api/runs/${run.id}/export?copies=${encodeURIComponent(uploads)}`,{cache:"no-store",signal:AbortSignal.timeout(30_000)}).catch(()=>null);
        const reply=await response?.json().catch(()=>null) as {pending?:number;seconds?:number}|null;
        if(stop)return;
        if(response?.ok&&reply?.pending===0){setPrep(null);setClear(uploads);return;}
        if(response?.ok&&typeof reply?.seconds==="number"){failures=0;setPrep({key:uploads,seconds:reply.seconds,at:Date.now()});continue;}
        failures++;
      }
    })();
    return ()=>{stop=true;abort.abort();};
  },[uploads,run.id,recheck]);

  const [jobId,setJobId]=useState<string|null>(null);
  // The browser export's own copy of the video, shown at once while the upload to My files finishes.
  const local=useRef<string|null>(null);
  useEffect(()=>()=>{if(local.current)URL.revokeObjectURL(local.current);},[]);
  const blocked=useRef(false);
  const callback=useRef(onDone);
  const notify=useRef(onToast);
  useEffect(()=>{notify.current=onToast;},[onToast]);
  useEffect(()=>{callback.current=onDone;},[onDone]);
  useEffect(()=>{
    let stop=false;
    void fetch(`/api/runs/${run.id}/export`,{cache:"no-store",signal:AbortSignal.timeout(30_000)}).then(r=>r.ok?r.json():null).then(reply=>{
      if(!stop&&!blocked.current&&reply?.job){blocked.current=true;setStartedAt(clockNow());setProgress(0);setSaving(false);setJobId(reply.job);}
    }).catch(()=>undefined);
    return ()=>{stop=true;};
  },[run.id]);
  useEffect(()=>{
    if(!jobId)return;
    let stop=false;
    const abort=new AbortController();
    void(async()=>{
      let failures=0;
      for(let i=0;i<400&&!stop;i++){
        await waitForPoll(pollDelay(2500,failures,document.hidden),abort.signal);
        if(stop)return;
        const response=await fetch(`/api/runs/${run.id}/export?job=${jobId}`,{cache:"no-store",signal:AbortSignal.timeout(30_000)}).catch(()=>null);
        const reply=await response?.json().catch(()=>null);
        if(stop)return;
        if(reply?.state==="done"&&reply.export){
          setProgress(null);setJobId(null);blocked.current=false;if(!local.current)setDone(reply.export);callback.current(reply.export);return;
        }
        if(reply?.state==="failed"||response?.status===404){setProgress(null);setJobId(null);blocked.current=false;notify.current(reply?.error??"The export failed. Try again.");return;}
        failures=response?.ok?0:failures+1;
        if(typeof reply?.progress==="number")setProgress(previous=>Math.max(previous??0,0.02,Math.min(1,reply.progress)));
      }
      if(!stop){setProgress(null);setJobId(null);blocked.current=false;notify.current("This is taking too long. Reopen this run to continue.");}
    })();
    return ()=>{stop=true;abort.abort();};
  },[jobId,run.id]);

  async function start() {
    if(blocked.current)return;
    blocked.current=true;setStartedAt(clockNow());setProgress(0);setSaving(false);
    if(local.current){URL.revokeObjectURL(local.current);local.current=null;}
    try{
      await beforeExport();
      if(!(await waitRunSaves(run.id)))throw Error("Couldn't save your changes. Try again.");
      const response=await fetch(`/api/runs/${run.id}`,{cache:"no-store",signal:AbortSignal.timeout(30_000)});
      if(!response.ok)throw Error("Couldn't load the saved run.");
      const snapshot=await response.json() as Run;
      const segments=timeline(snapshot,null).filter(s=>s.src),total=videoLength(segments);
      const bounds=renderLimitError(segments,exportLayers(snapshot).length,soundPieces(snapshot,total).length,total);
      if(bounds)throw Error(bounds);
      const {textPng}=await import("@/lib/text-png");
      const layers=exportLayers(snapshot);
      // Browser export (Chrome, Edge, Firefox): seconds instead of minutes, and the best picture (browser-export.ts).
      // Once it has started, a failure ends here with a message: it is never rendered again on the server (founder
      // 2026-11-05: exports run in the user's browser). Browsers without it (Safari for now) use the server.
      const browser=await import("@/lib/browser-export");
      if(await browser.browserExportSupported(1080,1920)){
        let said:string|null=null;
        const result=await exportInBrowser(snapshot,total,layers,textPng,browser).catch(error=>{console.warn("browser export",error);if(error instanceof ServerSaid)said=error.message;return null;});
        if(result==="started")return;
        blocked.current=false;
        // The server's own words when it refused (for example, clips still being prepared), else a general message.
        // Refused because a clip is still being prepared: back to waiting for it, with the timer, not a message.
        if(said&&/still being prepared/.test(said)){if(alive.current){setProgress(null);setClear(null);setRecheck(n=>n+1);}return;}
        if(alive.current&&!lifetime.current?.signal.aborted){setProgress(null);onToast(said??"Couldn't export in this browser. Check your connection and try again.");}
        return;
      }
      // Photos and videos on top are drawn by the browser export only (founder 2026-11-29): say so before any upload.
      if(segments.some(s=>s.layers.length))throw Error("Videos with photos or videos on top export in Chrome, Edge or Firefox for now. Open this video there to export it.");
      const manifest:{id:string;mediaId:string;x:number;y:number}[]=new Array(layers.length);
      // Draw one at a time (no 200 simultaneous full-resolution canvases); upload up to 4 at once meanwhile.
      const uploading=new Set<Promise<void>>();
      for(const [i,t] of layers.entries()){
        const drawn=await textPng(t);
        if(!drawn)throw Error("A text image could not be drawn.");
        const blob=await (await fetch(drawn.png)).blob();
        const up:Promise<void>=uploadFile(new File([blob],"text.png",{type:"image/png"}),false,"export-text").then(uploaded=>{manifest[i]={id:t.id,mediaId:uploaded.mediaId,x:drawn.x,y:drawn.y};}).finally(()=>{uploading.delete(up);});
        uploading.add(up);
        if(uploading.size>=4)await Promise.race(uploading);
      }
      await Promise.all(uploading);
      const sent=await fetch(`/api/runs/${run.id}/export`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({snapshot:snapshot.updatedAt,texts:manifest}),signal:AbortSignal.timeout(60_000)});
      const reply=await sent.json().catch(()=>null);
      if(!sent.ok||!reply?.job)throw Error(reply?.error??"Couldn't start the export. Try again.");
      if(alive.current)setJobId(reply.job);
    }catch(error){
      blocked.current=false;
      if(alive.current){setProgress(null);onToast(error instanceof Error?error.message:"Couldn't start the export. Try again.");}
    }
  }

  /** Renders in this browser, then uploads the file as the export job's result. null: use the server instead. */
  async function exportInBrowser(snapshot:Run,total:number,layers:ReturnType<typeof exportLayers>,textPng:typeof import("@/lib/text-png").textPng,browser:typeof import("@/lib/browser-export")):Promise<"started">{
    lifetime.current?.abort();
    const life=new AbortController();
    lifetime.current=life;
    const post=async(mode:string,extra?:{job?:string;sent?:number;size?:number;demoSize?:number;encoder?:string})=>{
      const sent=await fetch(`/api/runs/${run.id}/export`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({snapshot:snapshot.updatedAt,mode,...extra}),signal:AbortSignal.timeout(60_000)});
      const reply=await sent.json().catch(()=>null);
      if(!sent.ok)throw new ServerSaid(reply?.error??"Couldn't start the export. Try again.");
      return reply;
    };
    const sources=await post("sources");
    if(sources?.job){setJobId(sources.job);return "started";}
    // Texts are drawn while the clips download.
    const texts=(async()=>{
      const out=[];
      for(const t of layers){
        const drawn=await textPng(t);
        if(drawn)out.push({png:drawn.png,x:drawn.x,y:drawn.y,start:Math.max(0,t.start),end:Math.min(total,t.end),owner:t.owner});
      }
      return out;
    })();
    texts.catch(()=>undefined);
    const made=await browser.browserExport(sources.spec,texts,p=>{if(alive.current)setProgress(previous=>Math.max(previous??0,Math.min(0.92,p*0.92)));},life.signal);
    const blob=made.video;
    // The finished video can be downloaded at once, whatever happens to the cloud copy below: a failed reservation
    // or a file too large to save never throws it away or renders it again on the server (Codex 2026-11-05).
    if(local.current)URL.revokeObjectURL(local.current);
    local.current=URL.createObjectURL(blob);
    if(alive.current){setDone({src:local.current,seconds:Math.round(total*10)/10,at:new Date().toISOString()});setSaving(true);}
    const unsaved=(message:string)=>{blocked.current=false;if(alive.current){setProgress(null);onToast(message);}return "started" as const;};
    if(blob.size>300*1024*1024||(made.demo?.size??0)>300*1024*1024)return unsaved("This video is too large to save in My files. Download it now.");
    const reserved=await post("local",{size:blob.size,encoder:made.encoder,...(made.demo?{demoSize:made.demo.size}:{})}).catch(()=>null);
    if(!reserved?.job||!reserved.upload)return unsaved("Couldn't save the video to My files. Download it now.");
    // Every try fits inside the upload link's 15 minutes (13, with room to spare); then the job is ended instead.
    // Each try watches its own progress (upload-put.ts): silence past 45 s connecting, 20 s mid-upload or 60 s waiting
    // for the answer drops it and the next starts at once, instead of one hung connection holding the button for
    // 13 minutes (founder 2026-11-15: "export is stuck"). Three dead tries give up in about 2 minutes.
    const until=Date.now()+13*60_000;
    // The demo part first (My files, Demos): the job finishes as soon as the video lands. One try, also dropped when it
    // stalls, so it can never hold up the video; its failure is only a missing demo.
    // The video: up to 3 tries; the button shows how much is sent (uploadExportFiles, upload-put.ts).
    // Not stopped by leaving the run page (founder 2026-11-15: the page was changed to Scheduled posts mid-export and
    // the export hung 15 minutes): it carries on and tells the server it is alive (uploadWhileAlive). After the page
    // is left, the code below still ends a failed job; only what touches the page waits for `alive`.
    const put=await uploadWhileAlive({video:blob,demo:made.demo},{upload:reserved.upload,demoUpload:reserved.demoUpload},{until,ping:sent=>post("alive",{job:reserved.job,sent}),onProgress:f=>{if(alive.current)setProgress(previous=>Math.max(previous??0,0.92+0.07*f));}});
    if(!put){
      // The video is here to download; end the job so Export is free again at once. If the server keeps the job
      // (its file arrived after all, or the cancel didn't get through), follow it like any export.
      const reply=await post("cancel",{job:reserved.job}).catch(()=>null);
      if(alive.current)onToast("Couldn't save the video to My files. Download it now.");
      if(reply?.state==="cancelled"){blocked.current=false;if(alive.current)setProgress(null);}
      else if(alive.current)setJobId(reserved.job);
      return "started";
    }
    if(alive.current){setProgress(previous=>Math.max(previous??0,0.95));setJobId(reserved.job);}
    return "started";
  }

  // The hook's first words and the export's time (export-name.ts), so two downloads never share a name.
  const name = done ? exportFileName(run.hook.text, done.at) : "";
  return { start, busy, saving, progress, startedAt, preparing, prep, uploads, done, setDone, name };
}
