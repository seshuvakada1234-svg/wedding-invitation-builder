import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { Link, useSearchParams, useParams } from "react-router-dom";
import { templates } from "../templates";
import { WeddingInvite } from "../types";

const demoData: Partial<WeddingInvite> = {
  brideName: "Elena Sofia",
  groomName: "Marcus James",
  weddingDate: "September 24, 2026",
  location: "Lake Como",
  venueAddress: "Villa del Balbianello",
  venueCity: "Lenno, Italy",
  story: "Our journey began under the starlit sky of Rome, and now we invite you to witness the beginning of our forever.",
  events: [
    { name: "Welcome Drinks", date: "Sep 23", time: "6:00 PM", location: "Grand Hotel Tremezzo" },
    { name: "Wedding Ceremony", date: "Sep 24", time: "4:00 PM", location: "Villa del Balbianello" },
    { name: "Reception", date: "Sep 24", time: "7:00 PM", location: "Lakeside Terrace" }
  ],
  galleryImages: [
    "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
    "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(9).jpg",
    "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(10).jpg"
  ]
};

export default function Preview() {
  const { templateId } = useParams();
  const template = templates.find(t => t.id === templateId);

  const [params] = useSearchParams();
  const embedded = params.get("embed") === "1";
  const [pricing, setPricing] = useState<{id:string; price?:number; enabled?:boolean} | null>(null);
  useEffect(() => {
    if (!templateId || embedded) return;
    return onSnapshot(doc(db,"templates",templateId), snap => {
      const data = snap.data();
      setPricing({id:templateId,price:typeof data?.publishPrice === "number" ? data.publishPrice : undefined,enabled:data?.enabled});
    }, () => setPricing(null));
  }, [templateId, embedded]);
  if (!template) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-editorial-bg">
        <p className="text-editorial-muted font-serif italic text-xl">Template not found</p>
      </div>
    );
  }

  const TemplateComponent = template.component;
  const futureDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const previewData = templateId === "tamil-temple" ? {...demoData, brideName:"Nila", groomName:"Vikram", weddingDate:futureDate, weddingTime:"09:00", location:"Tamil Nadu"} : templateId === "royal-rajasthani" ? {
    brideName: "Devika",
    groomName: "Ranveer",
    weddingDate: futureDate,
    weddingTime: "19:00",
    location: "City Palace, Udaipur",
    venueCity: "Udaipur, Rajasthan",
  } : { ...demoData, weddingDate: futureDate, weddingTime: "19:00" };

  return (
    <div className={`min-h-screen bg-white ${embedded ? "" : "pb-28"}`}>
      <style>{`
        body { 
          overflow-x: hidden;
          background: white;
        }
        /* Hide scrollbars for the preview */
        ::-webkit-scrollbar {
          display: none;
        }
        * {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
      {!embedded && <div className="relative z-[70] flex items-center justify-between gap-3 bg-[#fffaf2] px-4 py-3 text-[#70283c]"><Link to="/templates">← Templates</Link><span className="text-sm font-medium">{template.name}</span></div>}
      <TemplateComponent 
        {...(previewData as any)} 
        isPreview={true}
      />
      {!embedded && <div className="fixed inset-x-0 bottom-0 z-[100] flex items-center justify-between gap-3 border-t border-[#e7d9c7] bg-[#fffaf2] px-4 py-3 text-[#70283c] shadow-lg" style={{paddingBottom:"max(12px, env(safe-area-inset-bottom))"}}><div><p className="text-xs">One-time payment</p><p className="font-semibold">{pricing?.id === templateId && pricing.price !== undefined ? `₹${pricing.price.toLocaleString("en-IN")}` : "Price in builder"}</p></div>{pricing?.id === templateId && pricing.enabled === false ? <span>Unavailable</span> : <Link to={`/builder?template=${template.id}`} className="rounded-full bg-[#70283c] px-5 py-3 text-sm font-semibold text-white">Use This Template →</Link>}</div>}
    </div>
  );
}
