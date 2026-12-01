import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { EditorSection, EditorField, EditorInput } from './EditorUI';
import { Calendar, Clock, MapPin, Plus, Trash2, ChevronDown, ChevronUp, Image as ImageIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const EventBuilder = ({onUpload, uploading = false}: {onUpload?: (file: File)=>Promise<string>; uploading?: boolean}) => {
  const [uploadError,setUploadError] = React.useState("");
  const { formData, updateField, updateEvent, addEvent, removeEvent } = useEditorStore();
  const [expandedIndex, setExpandedIndex] = React.useState<number | null>(0);

  return (
    <EditorSection title="Itinerary Builder" icon={Calendar}>
      <div className="space-y-4">
        <div className="rounded-xl border p-3 space-y-3">
          <h3 className="font-semibold">Main venue & Google Maps</h3>
          <EditorField label="Venue name"><EditorInput value={formData.location || ""} onChange={e=>updateField("location",e.target.value)} /></EditorField>
          <EditorField label="Full venue address"><EditorInput value={formData.venueAddress || ""} onChange={e=>updateField("venueAddress",e.target.value)} /></EditorField>
          <EditorField label="Google Maps share link"><EditorInput value={formData.googleMapsLink || ""} onChange={e=>updateField("googleMapsLink",e.target.value)} placeholder="https://maps.app.goo.gl/..." /></EditorField>
          <a className="block text-purple-700 underline text-sm" href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(formData.venueAddress || formData.location || "")} target="_blank" rel="noopener noreferrer">Find venue on Google Maps</a>
          <button type="button" className="w-full border rounded-lg p-2 text-sm" onClick={()=>{const q=(formData.venueAddress || formData.location || "").trim();if(!q)return;updateField("googleMapsLink","https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(q));updateField("googleMapsEmbedUrl","https://www.google.com/maps?q="+encodeURIComponent(q)+"&output=embed");}}>Generate map from address</button>
          <EditorField label="Google Maps embed URL (optional)"><EditorInput value={formData.googleMapsEmbedUrl || ""} onChange={e=>updateField("googleMapsEmbedUrl",e.target.value)} placeholder="https://www.google.com/maps/embed?..." /></EditorField>
        </div>
        <AnimatePresence mode="popLayout">
          {formData.events?.map((event, idx) => (
            <motion.div
              key={idx}
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="border border-gray-100 rounded-2xl overflow-hidden bg-white shadow-xs group"
            >
              <div 
                className="p-4 flex items-center justify-between cursor-pointer hover:bg-gray-50/50 transition-colors"
                onClick={() => setExpandedIndex(expandedIndex === idx ? null : idx)}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600 font-bold text-xs">
                    {idx + 1}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-gray-700">{event.name || 'Untitled Event'}</h4>
                    <p className="text-[10px] text-gray-400 font-medium">{event.date || 'Set date'} • {event.time || 'Set time'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    disabled={uploading} onClick={(e) => { e.stopPropagation(); removeEvent(idx); }}
                    className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  {expandedIndex === idx ? <ChevronUp className="w-4 h-4 text-gray-300" /> : <ChevronDown className="w-4 h-4 text-gray-300" />}
                </div>
              </div>

              <AnimatePresence>
                {expandedIndex === idx && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="px-4 pb-4 border-t border-gray-50 pt-4 space-y-4"
                  >
                    {onUpload && <div className="rounded-xl border border-purple-100 p-3 space-y-2">
                      <p className="font-semibold text-sm">{event.name || "Event"} photo</p>
                      {event.image && <img alt={event.name || "Event photo"} src={typeof event.image==="string"?event.image:event.image.url} className="w-full max-h-40 rounded-lg object-cover"/>}
                      <label className="block rounded-lg bg-purple-700 text-white text-center p-3 text-sm cursor-pointer">{uploading?"Uploading…":"Choose or replace event photo"}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;setUploadError("");try{const url=await onUpload(file);updateEvent(idx,"image",url);}catch(err){setUploadError(err instanceof Error?err.message:"Upload failed");}}}/></label>
                      {uploadError && <p role="alert" className="text-red-700 text-sm">{uploadError}</p>}
                    </div>}
                    <EditorField label="Event Name">
                      <EditorInput
                        value={event.name}
                        onChange={(e) => updateEvent(idx, 'name', e.target.value)}
                        placeholder="e.g. Sangeet Ceremony"
                      />
                    </EditorField>

                    <div className="grid grid-cols-2 gap-3">
                      <EditorField label="Date">
                        <div className="relative">
                          <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400" />
                          <input
                            type="date"
                            value={event.date}
                            onChange={(e) => updateEvent(idx, 'date', e.target.value)}
                            className="w-full h-9 bg-white border border-gray-100 rounded-lg pl-8 text-[11px] focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all font-medium"
                          />
                        </div>
                      </EditorField>
                      <EditorField label="Time">
                        <div className="relative">
                          <Clock className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400" />
                          <input
                            type="time"
                            value={event.time}
                            onChange={(e) => updateEvent(idx, 'time', e.target.value)}
                            className="w-full h-9 bg-white border border-gray-100 rounded-lg pl-8 text-[11px] focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all font-medium"
                          />
                        </div>
                      </EditorField>
                    </div>

                    <EditorField label="Event Google Maps link"><EditorInput value={event.googleMapsLink || ""} onChange={e=>updateEvent(idx,"googleMapsLink",e.target.value)} placeholder="Paste Google Maps share link" /></EditorField>
                    <EditorField label="Location">
                      <div className="relative">
                        <MapPin className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400" />
                        <EditorInput
                          value={event.location}
                          onChange={(e) => updateEvent(idx, 'location', e.target.value)}
                          className="pl-8 text-xs py-2"
                          placeholder="Grand Ballroom"
                        />
                      </div>
                    </EditorField>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))}
        </AnimatePresence>

        <button
          disabled={uploading} onClick={addEvent}
          className="w-full py-4 rounded-2xl border-2 border-dashed border-gray-200 text-gray-400 hover:border-purple-300 hover:text-purple-500 hover:bg-purple-50/30 transition-all flex items-center justify-center gap-2 font-bold text-xs uppercase tracking-widest"
        >
          <Plus className="w-4 h-4" />
          Add New Event
        </button>
      </div>
    </EditorSection>
  );
};
