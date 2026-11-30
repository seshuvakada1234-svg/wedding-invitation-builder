import { useEffect, useState } from "react";
import { templates } from "../templates";
import { db } from "../lib/firebase";
import { collection, onSnapshot } from "firebase/firestore";
import { Link } from "react-router-dom";
import { ArrowRight, Heart, Camera, Share2, MapPin, Music, Calendar, Smartphone } from "lucide-react";
import SEO from "../components/SEO";

const features = [
  { icon: Camera, title: "Your favourite memories", description: "Personalise your invitation with your own photographs." },
  { icon: Calendar, title: "Every celebration", description: "Bring your wedding dates and event details together." },
  { icon: MapPin, title: "Venue directions", description: "Help your guests find the celebration with map links." },
  { icon: Music, title: "Set the mood", description: "Add music to make your invitation feel more personal." },
  { icon: Smartphone, title: "Made for mobile", description: "Share an invitation designed to be enjoyed on a phone." },
  { icon: Share2, title: "Share with loved ones", description: "Send your published invitation link through WhatsApp or messages." },
];

const cardPalette: Record<string, [string,string,string]> = {
  "royal-emerald":["#dce8db","#123e32","#e8ce88"],
  "royal-wedding":["#f0dfce","#8c3542","#ffe4b2"],
  "kerala-envelope-reveal":["#eee5d0","#fff8e7","#80602d"],
  "housewarming-south":["#e6ead7","#31513b","#f6dfa0"],
  "south-india":["#e9dfee","#68517c","#fff0dc"],
  "royal-heritage":["#f1dfc7","#70442d","#ffe0a3"],
  "royal-rajasthani":["#eed6d6","#65132b","#f1d084"],
};
const steps = [
  ["Choose a design", "Explore the collection and select a template for your celebration."],
  ["Make it yours", "Add your names, photographs, event details and personal touches."],
  ["Publish & share", "Preview your invitation, complete the applicable payment and share your link."],
];
const primary = "inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#70283c] px-7 py-4 text-sm font-semibold text-white transition hover:bg-[#501b2a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#70283c]";
const secondary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#b89b75] px-7 py-4 text-sm font-semibold text-[#70283c] transition hover:bg-[#f0e4d5] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#70283c]";

export default function Home() {
  const [filter, setFilter] = useState("All");
  const [settings, setSettings] = useState<Record<string, { enabled?: boolean; thumbnail?: string; name?: string; publishPrice?: number }>>({});
  useEffect(() => onSnapshot(collection(db, "templates"), snapshot => {
    setSettings(Object.fromEntries(snapshot.docs.map(doc => [doc.id, doc.data()])));
  }, () => {}), []);
  const catalogue = templates.filter(t => settings[t.id]?.enabled !== false).map(t => ({...t, ...settings[t.id], id: t.id}));
  const preferred = ["royal-emerald", "royal-rajasthani", "kerala-envelope-reveal"];
  const featured = [...catalogue].sort((a,b)=>(preferred.includes(a.id)?preferred.indexOf(a.id):99)-(preferred.includes(b.id)?preferred.indexOf(b.id):99)).slice(0,3);
  const categories = ["All", "Royal weddings", "South Indian", "Housewarming"];
  const categoryOf = (id: string) => id === "housewarming-south" ? "Housewarming" : ["south-india", "kerala-envelope-reveal"].includes(id) ? "South Indian" : "Royal weddings";
  const visible = catalogue.filter(t => filter === "All" || categoryOf(t.id) === filter);
  return (
    <div className="bg-[#fcf8f1] text-[#352820]">
      <SEO title="Digital Wedding Invitation Maker | Indian Wedding Invitations" description="Create personalised digital Indian wedding invitations with photos, event details, venue maps and music. Explore wedding templates and share your invitation online." />
      <section className="relative isolate overflow-hidden bg-[#fffaf2] px-4 pb-10 pt-12 text-center sm:px-8 md:pt-20">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_80%,#ead5b9_0%,transparent_65%)]"/>
        <p className="mb-4 text-[10px] font-semibold uppercase tracking-[0.3em] text-[#70283c]">The art of inviting</p>
        <h1 className="mx-auto max-w-5xl font-serif text-[clamp(2.4rem,6vw,5.5rem)] leading-[1.06] tracking-tight">Your wedding. Your story.<br/><span className="italic text-[#70283c]">Your invitation.</span></h1>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-[#69594f] sm:text-base">Beautiful digital invitations for your most beautiful moments.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3"><a href="#collection" className={primary}>Explore invitations <ArrowRight size={18}/></a><Link to="/pricing" className={secondary}>View pricing</Link></div>
        <div className="mx-auto mt-8 grid max-w-[760px] grid-cols-3 items-end gap-2 sm:gap-5">
          {featured.map((item,i)=><Link key={item.id} to={`/preview/${item.id}`} aria-label={`Open live preview of ${item.name}`} className={`group relative block min-w-0 transition-transform duration-500 motion-safe:hover:-translate-y-2 ${i===1?"z-10":"pb-3 sm:pb-7"}`}>
            <div className="relative overflow-hidden rounded-[16px] border-[3px] border-[#372a25] bg-[#372a25] shadow-[0_16px_35px_#56322235] sm:rounded-[28px] sm:border-[6px]">
              <div className="relative aspect-[9/16] overflow-hidden rounded-[11px] bg-[#f4e5cf] sm:rounded-[20px]" style={{containerType:"inline-size"}}>
                <div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-[#70283c]"><span className="font-serif text-lg">✦</span><span className="font-serif text-xs sm:text-xl">{item.name}</span></div>
                <iframe title={item.name+" live invitation mockup"} src={`/preview/${item.id}`} tabIndex={-1} aria-hidden="true" loading="lazy" className="pointer-events-none absolute left-0 top-0 border-0" style={{width:390,height:694,transform:"scale(calc(100cqw / 390px))",transformOrigin:"top left"}}/>
              </div>
            </div>
            <p className="mt-3 text-[10px] font-medium leading-tight text-[#70283c] sm:text-sm">{item.name}</p><span className="mt-1 block text-[9px] uppercase tracking-wider text-[#69594f] sm:text-[10px]">View invitation ↗</span>
          </Link>)}
        </div>
      </section>
      <section className="border-y border-[#e7d9c7] bg-[#f5ecdf] px-5 py-5 text-center text-xs font-semibold uppercase tracking-[0.16em] text-[#70283c]">Designed with love · Personalised by you · Shared with everyone</section>
      <section id="collection" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16 sm:px-8 md:py-24">
        <div className="mb-9 text-center"><p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#70283c]">The invitation collection</p><h2 className="font-serif text-4xl sm:text-6xl">Find a design that feels like you.</h2><p className="mt-4 text-[#69594f]">Explore the collection and open a live preview before choosing.</p></div>
        <div className="mb-8 flex flex-wrap justify-center gap-2" aria-label="Filter templates">{categories.map(c=><button type="button" key={c} aria-pressed={filter===c} onClick={()=>setFilter(c)} className={`rounded-full border px-5 py-3 text-sm transition ${filter===c?"border-[#70283c] bg-[#70283c] text-white":"border-[#d8c4ab] bg-white text-[#70283c] hover:bg-[#f5ecdf]"}`}>{c}</button>)}</div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{visible.map(item=><article key={item.id} className="group overflow-hidden rounded-2xl border border-[#e7d9c7] bg-white"><Link to={`/preview/${item.id}`} className="relative block overflow-hidden bg-[#e7d9c7]"><div className="aspect-[4/3] w-full p-5 sm:p-7 flex items-center justify-center" style={{background:cardPalette[item.id]?.[0] || "#f3e5cf"}}>
          <div className="relative flex h-full w-full max-w-[220px] flex-col items-center justify-center rounded-t-[45%] border-2 px-3 py-4 text-center shadow-lg transition-transform duration-500 motion-safe:group-hover:scale-105" style={{background:cardPalette[item.id]?.[1] || "#70283c",color:cardPalette[item.id]?.[2] || "#f5d99b",borderColor:cardPalette[item.id]?.[2] || "#f5d99b"}}>
            <span aria-hidden="true" className="text-xl">✦</span>
            <span className="mt-2 text-[9px] uppercase tracking-widest">{item.id==="housewarming-south"?"Griha Pravesh":"Together with our families"}</span>
            <span className="mt-2 font-serif text-base leading-tight sm:text-xl">{item.id==="housewarming-south"?"Our New Home":item.name}</span>
            <span aria-hidden="true" className="mt-2 text-lg">❦</span>
          </div>
        </div><path d="M180 550V250Q180 40 400 40Q620 40 620 250V550Z" fill="#70283c" stroke="#b89b75" stroke-width="8"/><text x="400" y="290" text-anchor="middle" font-size="42" fill="#fffaf2" font-family="serif">Wedding Invitation</text><text x="400" y="350" text-anchor="middle" font-size="28" fill="#fffaf2">Open live preview</text></svg>');}}/><span className="absolute bottom-3 right-3 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#70283c]">Live preview ↗</span></Link><div className="p-5"><p className="text-xs uppercase tracking-widest text-[#70283c]">{categoryOf(item.id)}</p><h3 className="mt-2 font-serif text-2xl">{item.name}</h3><div className="mt-5 flex flex-wrap items-center justify-between gap-3"><Link to="/templates" className="text-sm font-semibold text-[#70283c] underline underline-offset-4">Choose a template</Link>{typeof settings[item.id]?.publishPrice==="number"&&<span className="text-sm font-semibold">₹{settings[item.id].publishPrice!.toLocaleString("en-IN")}</span>}</div></div></article>)}</div>
        {visible.length===0&&<p className="py-10 text-center">No templates in this collection yet.</p>}
      </section>
      <section className="bg-[#70283c] px-5 py-16 text-[#fff8ed] sm:px-8 md:py-24"><div className="mx-auto max-w-6xl"><p className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-[#efd1a5]">Simple from start to finish</p><h2 className="mt-4 text-center font-serif text-4xl sm:text-5xl">Three steps to your big day</h2><div className="mt-12 grid gap-8 md:grid-cols-3">{steps.map(([title, description], i) => <div key={title} className="border-t border-white/30 pt-6"><span className="font-serif text-4xl text-[#efd1a5]">0{i+1}</span><h3 className="mt-4 font-serif text-2xl">{title}</h3><p className="mt-3 leading-7 text-[#f5e3dc]">{description}</p></div>)}</div></div></section>
      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 md:py-24"><h2 className="text-center font-serif text-4xl sm:text-5xl">Little details. Lasting memories.</h2><div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{features.map(({icon: Icon,title,description}) => <div key={title} className="rounded-2xl border border-[#e7d9c7] bg-white p-6"><Icon size={26} className="mb-5 text-[#70283c]" aria-hidden="true"/><h3 className="font-serif text-2xl">{title}</h3><p className="mt-2 text-sm leading-7 text-[#69594f]">{description}</p></div>)}</div></section>
      <section className="border-t border-[#e7d9c7] bg-[#f5ecdf] px-5 py-16"><div className="mx-auto max-w-3xl"><h2 className="mb-8 text-center font-serif text-4xl">Frequently asked questions</h2>{[["How do I create a digital wedding invitation?","Choose a template, customise your details, preview the result and publish your invitation."],["Can I share my invitation on WhatsApp?","Yes. Copy your published invitation link and send it to your guests."],["How much does an invitation cost?","Pricing depends on the selected template and applicable publishing options. Visit the pricing page for details."]].map(([q,a])=><details key={q} className="border-b border-[#d9c6ad] py-5"><summary className="cursor-pointer font-semibold text-[#70283c]">{q}</summary><p className="mt-3 leading-7 text-[#69594f]">{a}</p></details>)}</div></section>
      <section className="px-5 py-20 text-center"><Heart className="mx-auto mb-5 text-[#70283c]" size={30}/><h2 className="font-serif text-4xl sm:text-6xl">Your forever starts here.</h2><p className="mx-auto mt-5 max-w-lg leading-7 text-[#69594f]">Create an invitation as special as the celebration itself.</p><div className="mt-8"><Link to="/templates" className={primary}>Find your invitation <ArrowRight size={18}/></Link></div></section>
    </div>
  );
}
