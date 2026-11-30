import { useParams } from "react-router-dom";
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

  if (!template) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-editorial-bg">
        <p className="text-editorial-muted font-serif italic text-xl">Template not found</p>
      </div>
    );
  }

  const TemplateComponent = template.component;
  const futureDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const previewData = templateId === "royal-rajasthani" ? {
    brideName: "Devika",
    groomName: "Ranveer",
    weddingDate: futureDate,
    weddingTime: "19:00",
    location: "City Palace, Udaipur",
    venueCity: "Udaipur, Rajasthan",
  } : demoData;

  return (
    <div className="min-h-screen bg-white">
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
      <TemplateComponent 
        {...(previewData as any)} 
        isPreview={true}
      />
    </div>
  );
}
