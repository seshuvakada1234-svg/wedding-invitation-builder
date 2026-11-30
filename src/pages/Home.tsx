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
  const categories = ["All", "Royal weddings", "South Indian", "Housewarming"];
  const categoryOf = (id: string) => id === "housewarming-south" ? "Housewarming" : ["south-india", "kerala-envelope-reveal"].includes(id) ? "South Indian" : "Royal weddings";
  const visible = catalogue.filter(t => filter === "All" || categoryOf(t.id) === filter);
  return (
    <div className="bg-[#fcf8f1] text-[#352820]">
      <SEO title="Digital Wedding Invitation Maker | Indian Wedding Invitations" description="Create personalised digital Indian wedding invitations with photos, event details, venue maps and music. Explore wedding templates and share your invitation online." />
      <section className="relative overflow-hidden bg-[#fffaf2] px-5 pb-12 pt-28 text-center sm:px-8 md:pt-36">
        <p className="mb-5 text-xs font-semibold uppercase tracking-[0.3em] text-[#70283c]">An invitation worth remembering</p>
        <h1 className="mx-auto max-w-5xl font-serif text-5xl leading-[1.04] tracking-tight sm:text-7xl lg:text-8xl">Beautiful beginnings.<br/><span className="italic text-[#70283c]">One unforgettable link.</span></h1>
        <p className="mx-auto mt-6 max-w-xl text-base leading-7 text-[#69594f] sm:text-lg">Discover digital wedding invitations inspired by Indian traditions. Personalise your favourite design and share your celebration with the people you love.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3"><a href="#collection" className={primary}>Discover the collection <ArrowRight size={18}/></a><Link to="/pricing" className={secondary}>View pricing</Link></div>
        <div className="mx-auto mt-12 flex max-w-6xl items-end justify-center gap-3 sm:gap-5">
          {catalogue.slice(0,5).map((item,i) => <Link key={item.id} to={`/preview/${item.id}`} className={`group relative min-w-0 flex-1 overflow-hidden rounded-t-[44%] rounded-b-xl border-[5px] border-[#fffdf8] bg-[#eadbc6] shadow-[0_12px_35px_#56322222] transition-transform motion-safe:hover:-translate-y-2 ${i===0||i===4?"hidden md:block":""} ${i===2?"aspect-[3/5]":"aspect-[3/4]"}`}><img src={item.thumbnail} alt={item.name} className="absolute inset-0 h-full w-full object-cover" loading={i===2?"eager":"lazy"} onError={e=>{e.currentTarget.style.visibility="hidden";}}/><div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2 pb-4 pt-10 text-center font-serif text-xs text-white sm:text-base">{item.name}</div></Link>)}
        </div>
      </section>
      <section className="border-y border-[#e7d9c7] bg-[#f5ecdf] px-5 py-5 text-center text-xs font-semibold uppercase tracking-[0.16em] text-[#70283c]">Designed with love · Personalised by you · Shared with everyone</section>
      <section id="collection" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16 sm:px-8 md:py-24">
        <div className="mb-9 text-center"><p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#70283c]">The invitation collection</p><h2 className="font-serif text-4xl sm:text-6xl">Find a design that feels like you.</h2><p className="mt-4 text-[#69594f]">Explore the collection and open a live preview before choosing.</p></div>
        <div className="mb-8 flex flex-wrap justify-center gap-2" aria-label="Filter templates">{categories.map(c=><button type="button" key={c} aria-pressed={filter===c} onClick={()=>setFilter(c)} className={`rounded-full border px-5 py-3 text-sm transition ${filter===c?"border-[#70283c] bg-[#70283c] text-white":"border-[#d8c4ab] bg-white text-[#70283c] hover:bg-[#f5ecdf]"}`}>{c}</button>)}</div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{visible.map(item=><article key={item.id} className="group overflow-hidden rounded-2xl border border-[#e7d9c7] bg-white"><Link to={`/preview/${item.id}`} className="relative block overflow-hidden bg-[#e7d9c7]"><img src={item.thumbnail} alt={item.name} loading="lazy" className="aspect-[4/3] w-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-105" onError={e=>{e.currentTarget.style.visibility="hidden";}}/><span className="absolute bottom-3 right-3 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#70283c]">Live preview ↗</span></Link><div className="p-5"><p className="text-xs uppercase tracking-widest text-[#70283c]">{categoryOf(item.id)}</p><h3 className="mt-2 font-serif text-2xl">{item.name}</h3><div className="mt-5 flex flex-wrap items-center justify-between gap-3"><Link to="/templates" className="text-sm font-semibold text-[#70283c] underline underline-offset-4">Choose a template</Link>{typeof settings[item.id]?.publishPrice==="number"&&<span className="text-sm font-semibold">₹{settings[item.id].publishPrice!.toLocaleString("en-IN")}</span>}</div></div></article>)}</div>
        {visible.length===0&&<p className="py-10 text-center">No templates in this collection yet.</p>}
      </section>
      <section className="bg-[#70283c] px-5 py-16 text-[#fff8ed] sm:px-8 md:py-24"><div className="mx-auto max-w-6xl"><p className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-[#efd1a5]">Simple from start to finish</p><h2 className="mt-4 text-center font-serif text-4xl sm:text-5xl">Three steps to your big day</h2><div className="mt-12 grid gap-8 md:grid-cols-3">{steps.map(([title, description], i) => <div key={title} className="border-t border-white/30 pt-6"><span className="font-serif text-4xl text-[#efd1a5]">0{i+1}</span><h3 className="mt-4 font-serif text-2xl">{title}</h3><p className="mt-3 leading-7 text-[#f5e3dc]">{description}</p></div>)}</div></div></section>
      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 md:py-24"><h2 className="text-center font-serif text-4xl sm:text-5xl">Little details. Lasting memories.</h2><div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{features.map(({icon: Icon,title,description}) => <div key={title} className="rounded-2xl border border-[#e7d9c7] bg-white p-6"><Icon size={26} className="mb-5 text-[#70283c]" aria-hidden="true"/><h3 className="font-serif text-2xl">{title}</h3><p className="mt-2 text-sm leading-7 text-[#69594f]">{description}</p></div>)}</div></section>
      <section className="border-t border-[#e7d9c7] bg-[#f5ecdf] px-5 py-16"><div className="mx-auto max-w-3xl"><h2 className="mb-8 text-center font-serif text-4xl">Frequently asked questions</h2>{[["How do I create a digital wedding invitation?","Choose a template, customise your details, preview the result and publish your invitation."],["Can I share my invitation on WhatsApp?","Yes. Copy your published invitation link and send it to your guests."],["How much does an invitation cost?","Pricing depends on the selected template and applicable publishing options. Visit the pricing page for details."]].map(([q,a])=><details key={q} className="border-b border-[#d9c6ad] py-5"><summary className="cursor-pointer font-semibold text-[#70283c]">{q}</summary><p className="mt-3 leading-7 text-[#69594f]">{a}</p></details>)}</div></section>
      <section className="px-5 py-20 text-center"><Heart className="mx-auto mb-5 text-[#70283c]" size={30}/><h2 className="font-serif text-4xl sm:text-6xl">Your forever starts here.</h2><p className="mx-auto mt-5 max-w-lg leading-7 text-[#69594f]">Create an invitation as special as the celebration itself.</p><div className="mt-8"><Link to="/templates" className={primary}>Find your invitation <ArrowRight size={18}/></Link></div></section>
    </div>
  );
}
