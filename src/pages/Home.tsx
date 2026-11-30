import { Link } from "react-router-dom";
import { ArrowRight, Heart, Camera, Share2, MapPin, Music, Calendar, Smartphone, Check } from "lucide-react";
import SEO from "../components/SEO";

const features = [
  { icon: Camera, title: "Your favourite memories", description: "Personalise your invitation with your own photographs." },
  { icon: Calendar, title: "Every celebration", description: "Bring your wedding dates and event details together." },
  { icon: MapPin, title: "Venue directions", description: "Help your guests find the celebration with map links." },
  { icon: Music, title: "Set the mood", description: "Add music to make your invitation feel more personal." },
  { icon: Smartphone, title: "Made for mobile", description: "Share an invitation designed to be enjoyed on a phone." },
  { icon: Share2, title: "Share with loved ones", description: "Send your published invitation link through WhatsApp or messages." },
];
const collections = [
  { name: "Royal Indian", detail: "Regal details & timeless tradition", image: "https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=700&q=80" },
  { name: "Elegant celebrations", detail: "Romantic & refined", image: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=700&q=80" },
  { name: "Heritage inspired", detail: "Celebrate your roots", image: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=700&q=80" },
];
const steps = [
  ["Choose a design", "Explore the collection and select a template for your celebration."],
  ["Make it yours", "Add your names, photographs, event details and personal touches."],
  ["Publish & share", "Preview your invitation, complete the applicable payment and share your link."],
];
const primary = "inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#70283c] px-7 py-4 text-sm font-semibold text-white transition hover:bg-[#501b2a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#70283c]";
const secondary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#b89b75] px-7 py-4 text-sm font-semibold text-[#70283c] transition hover:bg-[#f0e4d5] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#70283c]";

export default function Home() {
  return (
    <div className="bg-[#fcf8f1] text-[#352820]">
      <SEO title="Digital Wedding Invitation Maker | Indian Wedding Invitations" description="Create personalised digital Indian wedding invitations with photos, event details, venue maps and music. Explore wedding templates and share your invitation online." />
      <section className="relative overflow-hidden px-5 pb-16 pt-28 sm:px-8 md:pb-24 md:pt-36">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
          <div className="relative">
            <p className="mb-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-[#70283c]"><Heart size={16} aria-hidden="true" /> Made for your special day</p>
            <h1 className="font-serif text-5xl leading-[1.08] tracking-tight sm:text-6xl lg:text-7xl">Your love story.<br/><span className="italic text-[#70283c]">Beautifully invited.</span></h1>
            <p className="mt-6 max-w-lg text-base leading-8 text-[#69594f] sm:text-lg">Create a beautiful digital wedding invitation that feels uniquely yours. Celebrate your traditions, share your memories and invite everyone you love.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row"><Link to="/templates" className={primary}>Create your invitation <ArrowRight size={18} /></Link><Link to="/pricing" className={secondary}>View pricing</Link></div>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-3 text-sm text-[#69594f]">{["Personalised designs", "Mobile friendly", "Easy link sharing"].map(item => <span key={item} className="flex items-center gap-2"><Check size={16} className="text-[#70283c]" />{item}</span>)}</div>
          </div>
          <div className="relative mx-auto w-full max-w-lg px-3 pb-5 sm:px-8">
            <div className="absolute inset-0 rounded-t-[48%] border border-[#c9ae89]" aria-hidden="true" />
            <div className="relative overflow-hidden rounded-t-[48%] rounded-b-3xl bg-[#70283c] p-2 shadow-xl">
              <img src="https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=1000&q=85" alt="Indian wedding celebration inspiration" className="aspect-[4/5] w-full rounded-t-[48%] rounded-b-2xl object-cover" fetchPriority="high" />
              <div className="absolute inset-x-2 bottom-2 rounded-b-2xl bg-gradient-to-t from-black/85 to-transparent px-6 pb-8 pt-20 text-center text-white"><p className="text-xs uppercase tracking-[0.25em]">The beginning of forever</p><p className="mt-2 font-serif text-3xl italic">Together, always.</p></div>
            </div>
            <div className="absolute -bottom-2 right-0 rounded-xl border border-[#e5d4bd] bg-[#fffaf3] px-5 py-3 shadow-lg"><p className="font-serif text-lg text-[#70283c]">Save the date</p><p className="text-xs text-[#69594f]">Make it unforgettable</p></div>
          </div>
        </div>
      </section>
      <section className="border-y border-[#e7d9c7] bg-[#f5ecdf] px-5 py-5 text-center text-xs font-semibold uppercase tracking-[0.16em] text-[#70283c]">Tradition meets modern digital invitations</section>
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 md:py-24">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-5"><div><p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#70283c]">Find your style</p><h2 className="font-serif text-4xl sm:text-5xl">Inspired by every love story</h2></div><Link to="/templates" className="inline-flex items-center gap-2 font-semibold text-[#70283c] underline underline-offset-4">Explore all templates <ArrowRight size={17}/></Link></div>
        <div className="grid gap-5 sm:grid-cols-3">{collections.map(item => <Link to="/templates" key={item.name} className="group overflow-hidden rounded-2xl border border-[#e7d9c7] bg-white focus-visible:outline-2 focus-visible:outline-[#70283c]"><div className="overflow-hidden bg-[#e7d9c7]"><img src={item.image} alt={item.name + " wedding inspiration"} loading="lazy" className="aspect-[4/5] w-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-105"/></div><div className="flex items-center justify-between gap-3 p-5"><div><h3 className="font-serif text-2xl">{item.name}</h3><p className="mt-1 text-sm text-[#69594f]">{item.detail}</p></div><ArrowRight size={20} className="shrink-0 text-[#70283c]"/></div></Link>)}</div>
      </section>
      <section className="bg-[#70283c] px-5 py-16 text-[#fff8ed] sm:px-8 md:py-24"><div className="mx-auto max-w-6xl"><p className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-[#efd1a5]">Simple from start to finish</p><h2 className="mt-4 text-center font-serif text-4xl sm:text-5xl">Three steps to your big day</h2><div className="mt-12 grid gap-8 md:grid-cols-3">{steps.map(([title, description], i) => <div key={title} className="border-t border-white/30 pt-6"><span className="font-serif text-4xl text-[#efd1a5]">0{i+1}</span><h3 className="mt-4 font-serif text-2xl">{title}</h3><p className="mt-3 leading-7 text-[#f5e3dc]">{description}</p></div>)}</div></div></section>
      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 md:py-24"><h2 className="text-center font-serif text-4xl sm:text-5xl">Little details. Lasting memories.</h2><div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{features.map(({icon: Icon,title,description}) => <div key={title} className="rounded-2xl border border-[#e7d9c7] bg-white p-6"><Icon size={26} className="mb-5 text-[#70283c]" aria-hidden="true"/><h3 className="font-serif text-2xl">{title}</h3><p className="mt-2 text-sm leading-7 text-[#69594f]">{description}</p></div>)}</div></section>
      <section className="border-t border-[#e7d9c7] bg-[#f5ecdf] px-5 py-16"><div className="mx-auto max-w-3xl"><h2 className="mb-8 text-center font-serif text-4xl">Frequently asked questions</h2>{[["How do I create a digital wedding invitation?","Choose a template, customise your details, preview the result and publish your invitation."],["Can I share my invitation on WhatsApp?","Yes. Copy your published invitation link and send it to your guests."],["How much does an invitation cost?","Pricing depends on the selected template and applicable publishing options. Visit the pricing page for details."]].map(([q,a])=><details key={q} className="border-b border-[#d9c6ad] py-5"><summary className="cursor-pointer font-semibold text-[#70283c]">{q}</summary><p className="mt-3 leading-7 text-[#69594f]">{a}</p></details>)}</div></section>
      <section className="px-5 py-20 text-center"><Heart className="mx-auto mb-5 text-[#70283c]" size={30}/><h2 className="font-serif text-4xl sm:text-6xl">Your forever starts here.</h2><p className="mx-auto mt-5 max-w-lg leading-7 text-[#69594f]">Create an invitation as special as the celebration itself.</p><div className="mt-8"><Link to="/templates" className={primary}>Find your invitation <ArrowRight size={18}/></Link></div></section>
    </div>
  );
}
