import { Workspace } from "@/components/calculator/workspace";

import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/");
const structuredData = { "@context": "https://schema.org", "@type": "WebApplication", name: "PlaylistIQ", applicationCategory: "EducationalApplication", operatingSystem: "Web", description: metadata.description };

const wave = [4,7,11,8,16,21,12,27,36,20,12,29,40,25,51,35,22,43,60,40,28,56,75,40,23,44,65,31,21,38,50,29,16,36,24,12,21,15,9,12,6,4];

export default function Home() {
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData)}}/>
    <section className="hero" aria-labelledby="hero-title">
      <div><h1 id="hero-title">YouTube Playlist Length Calculator<span>.</span></h1>
        <p>See how long your selected videos take at your playback speed, then plan your study time.</p></div>
      <div className="sound-wave" aria-hidden="true">{wave.map((height,i) =>
        <i key={i} style={{height: height + "%"}} />)}</div>
    </section>
    <Workspace />
  </>;
}
