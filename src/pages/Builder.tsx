/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  Save,
  Eye,
  MapPin,
  Calendar,
  User,
  Heart,
  Upload,
  ChevronLeft,
  Sparkles,
  CheckCircle2,
  Monitor,
  Tablet,
  Smartphone,
  Maximize2,
  Minimize2,
  ExternalLink,
  Send,
  MessageSquare,
  Globe,
  Loader2,
  X,
  Trash2,
  Plus,
  Clock,
  Images,
  Copy,
  Check,
  Rocket,
  Edit2,
  Move,
  RefreshCcw,
  ZoomIn as ZoomIcon,
  ChevronDown,
  Palette,
  Crown,
  Gem
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { WeddingInvite, TemplateType, WeddingEvent, EditableImage, TemplateDraft } from "../types";
import { auth, authFetch, db, handleFirestoreError, loginAnonymously } from "../lib/firebase";
import { getTemplateById } from "../templates";
import { onAuthStateChanged, User as FirebaseUser } from "firebase/auth";
import { doc, getDoc, onSnapshot, collection, addDoc, serverTimestamp, increment, updateDoc } from "firebase/firestore";
import toast from "react-hot-toast";
import ImageEditorModal from "../components/ImageEditorModal";
import ImageItem from "../components/ImageItem";
import { safeJsonStringify } from "../lib/stringUtils";

import { useEditorStore } from "../store/useEditorStore";

import * as Tabs from "@radix-ui/react-tabs";
import { CoupleIdentity } from "../components/editor/CoupleIdentity";
import { HeroEditor } from "../components/editor/HeroEditor";
import { ThemeCustomizer } from "../components/editor/ThemeCustomizer";
import { EventBuilder } from "../components/editor/EventBuilder";
import { GalleryManager } from "../components/editor/GalleryManager";
import { MusicSettings } from "../components/editor/MusicSettings";
import { RSVPContact } from "../components/editor/RSVPContact";
import { CountdownSettings } from "../components/editor/CountdownSettings";
import { SEOSettings } from "../components/editor/SEOSettings";

import { calculateFreeViews, getPublishPrice } from "../lib/pricing";
import { selectEditorSnapshot } from "../lib/checkoutRecovery";

// ─── Constants ────────────────────────────────────────────────────────────────

const TEMPLATE_DEFAULTS: Record<string, string[]> = {
  "royal-wedding": ["Haldi", "Mehendi", "Sangeet", "Wedding"],
  "kerala-envelope-reveal": ["Pellikuthuru", "Haldi", "Mehendi", "Wedding"],
  "housewarming-south": ["Gruha Pravesh", "Satyanarayana Vratham"],
  "royal-emerald": ["Haldi", "Mehendi", "Sangeet", "Wedding"],
  "royal-heritage": ["Haldi", "Mehendi", "Sangeet", "Wedding"],
  "royal-rajasthani": ["Ganesh Puja", "Mehendi & Sangeet", "Haldi Ceremony", "Royal Wedding", "Reception"],
};

const GALLERY_DEFAULTS: Record<string, string[]> = {
  "housewarming-south": [
    "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
    "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
    "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
  ],
  default: [
    "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
    "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
    "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
  ],
};

function normalizeImages(source: any) {
  const getUrl = (val: any): string => {
    if (!val) return "";
    if (typeof val === "string") return val;
    if (typeof val === "object" && val.url) return val.url;
    return "";
  };

  const heroImage = getUrl(source.heroImage);
  const coverImage = getUrl(source.coverImage);
  const backgroundImage = getUrl(source.backgroundImage);
  const introImage = getUrl(source.introImage);
  const coupleImage = getUrl(source.coupleImage);
  const image = getUrl(source.image);

  // Gallery images can be array of strings or objects
  const galleryImages = (source.galleryImages || []).map((img: any) => getUrl(img)).filter(Boolean);

  // Event images can be event.image or event.img
  const eventImages: string[] = [];
  if (source.events && Array.isArray(source.events)) {
    source.events.forEach((ev: any) => {
      const imgVal = ev.image || ev.img;
      const url = getUrl(imgVal);
      if (url) {
        eventImages.push(url);
      }
    });
  }
  // Also support separate eventImages if provided
  if (source.eventImages && Array.isArray(source.eventImages)) {
    source.eventImages.forEach((img: any) => {
      const url = getUrl(img);
      if (url && !eventImages.includes(url)) {
        eventImages.push(url);
      }
    });
  }

  // timelines or legacy fields
  const timelineImages: string[] = [];
  if (source.timeline && Array.isArray(source.timeline)) {
    source.timeline.forEach((item: any) => {
      const url = getUrl(item.image || item.img);
      if (url) {
        timelineImages.push(url);
      }
    });
  }

  const allUrls = [
    heroImage,
    coverImage,
    backgroundImage,
    introImage,
    coupleImage,
    image,
    ...galleryImages,
    ...eventImages,
    ...timelineImages,
  ].filter(Boolean);

  const imageUrls = Array.from(new Set(allUrls));

  const uploadedAssets = imageUrls.filter(url => 
    !url.includes("images.unsplash.com") && 
    url.startsWith("http")
  );

  return {
    heroImage: heroImage || coverImage || image || "",
    coverImage: coverImage || heroImage || image || "",
    backgroundImage: backgroundImage || "",
    introImage: introImage || "",
    galleryImages,
    eventImages,
    imageUrls,
    uploadedAssets,
  };
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function Builder() {
  const { templateId, inviteId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTemplate = (templateId || searchParams.get("template") || "royal-wedding") as TemplateType;
  const [isEditMode, setIsEditMode] = useState(!!inviteId);

  const { formData, setFormData } = useEditorStore();

  useEffect(() => {
    // Set initial defaults if store is empty and we are NOT editing an existing invitation (no inviteId)
    if (!inviteId && !formData.brideName) {
      setFormData({
        brideName: "Elena Sofia",
        groomName: "Marcus James",
        weddingDate: "September 24, 2024",
        location: "Villa d'Este, Lake Como",
        venueAddress: "",
        venueCity: "",
        googleMapsLink: "",
        story: "",
        deity: "Lord Venkateswara",
        eventName: "Gruha Pravesh",
        muhurtham: "2:43 AM",
        family: "Chodapaneedi Family",
        enable3D: true,
        enableEnvelope: true,
        template: initialTemplate,
        templateDrafts: {},
        galleryImages: GALLERY_DEFAULTS[initialTemplate] || GALLERY_DEFAULTS["default"],
        events: (TEMPLATE_DEFAULTS[initialTemplate] || ["Wedding"]).map((name) => ({
          name,
          date: "TBD",
          time: "TBD",
          location: "TBD",
          image: "",
        })),
        viewLimit: 500,
        views: 0,
        isPaid: false,
        published: false,
        // Theme Defaults
        primaryColor: "#581c87",
        secondaryColor: "#d4af37",
        fontStyle: "font-['Cormorant_Garamond']",
        borderRadius: "32px",
        heroTitle: "A Royal Lavender Love Story",
        heroSubtitle: "You are cordially invited",
        heroButtonText: "Open Invitation",
        rsvpTitle: "RSVP",
        rsvpSubtitle: "Will you join us in our fairytale?",
        rsvpButtonText: "Send Your RSVP",
        footerText: "Created with Love",
        modalLabel: "Together with their families",
        modalTitle: "Request the pleasure of your company at celebration of their marriage",
        modalSubtitle: "at half past two in the afternoon",
        modalButtonText: "Close with Love 💜",
      });
    }
  }, [inviteId, initialTemplate, setFormData]);

  useEffect(() => {
    if (inviteId) return;

    setFormData((prev) => {
      if (prev.template === initialTemplate) return prev;
      return { ...prev, template: initialTemplate };
    });
  }, [inviteId, initialTemplate, setFormData]);

  useEffect(() => {
    // Reset editor state when opening an existing invite to prevent stale template/data leaks
    if (inviteId) {
      setFormData({
        brideName: "",
        groomName: "",
        weddingDate: "",
        location: "",
        coverImage: null,
        coverImageKey: null,
        galleryImages: [],
        galleryImageKeys: [],
        events: [],
        story: "",
        muhurtham: "",
        deity: "",
        family: "",
        eventName: "",
        enable3D: true,
        enableEnvelope: true,
        googleMapsLink: "",
        googleMapsEmbedUrl: "",
        venueAddress: "",
        venueCity: "",
        coordinates: null,
        template: undefined,
        status: undefined,
        publishedData: undefined,
        draftData: undefined,
      });
    }
  }, [inviteId, setFormData]);

  const currentTemplateId = (formData.template || initialTemplate) as TemplateType;
  const templateConfig = getTemplateById(currentTemplateId);

  // ── Auth state ──────────────────────────────────────────────────────────────
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [templatePrices, setTemplatePrices] = useState<Record<string, number>>({});
  const [disabledTemplates, setDisabledTemplates] = useState<Set<string>>(new Set());

  // ── Load dynamic prices and availability from Firestore ──────────────
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "templates"), (snap) => {
      const newPrices: Record<string, number> = {};
      const newDisabled = new Set<string>();
      
      snap.docs.forEach((doc) => {
        const data = doc.data();
        if (data.publishPrice) {
          newPrices[doc.id] = Number(data.publishPrice);
        }
        if (data.enabled === false) {
          newDisabled.add(doc.id);
        }
      });
      
      setTemplatePrices(newPrices);
      setDisabledTemplates(newDisabled);
    });
    return () => unsub();
  }, []);

  const isTemplateDisabled = disabledTemplates.has(currentTemplateId);
  const displayedPublishPrice = getPublishPrice(currentTemplateId, templatePrices[currentTemplateId]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthLoading(false);
    });

    const timeout = setTimeout(() => {
      if (authLoading) {
        console.warn("Auth timed out — forcing unblocked view.");
        setAuthLoading(false);
      }
    }, 6000);

    return () => {
      unsubscribe();
      clearTimeout(timeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── UI state ────────────────────────────────────────────────────────────────
  const [isFetchingInvite, setIsFetchingInvite] = useState(!!inviteId);
  const [isSaving, setIsSaving] = useState(false);
  const [isCheckingPayment, setIsCheckingPayment] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [showRedeployModal, setShowRedeployModal] = useState(false);
  const [showFinalSuccessModal, setShowFinalSuccessModal] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const paymentLock = useRef(false);
  const [hasUnpublishedChanges, setHasUnpublishedChanges] = useState(false);
  const [publishedInviteId, setPublishedInviteId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [wizardStep, setWizardStep] = useState(0);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [compactTab, setCompactTab] = useState<"edit" | "preview">("edit");
  const [viewDevice, setViewDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");

  const prevTemplateRef = useRef<string | undefined>(formData.template);

  // ── Track changes ──────────────────────────────────────────────────────────
  const loadedDataRef = useRef<string>("");
  useEffect(() => {
    if (!formData.published || isFetchingInvite || isProcessingPayment) return;
    if (loadedDataRef.current && !hasUnpublishedChanges &&
        loadedDataRef.current !== safeJsonStringify(getCurrentDataAsDraft())) {
      setHasUnpublishedChanges(true);
    }
  }, [formData, hasUnpublishedChanges, isFetchingInvite, isProcessingPayment]);

  const [imageEditorConfig, setImageEditorConfig] = useState<{
    isOpen: boolean;
    image: string | EditableImage | null;
    target: "cover" | "gallery";
    index?: number;
    aspect?: number;
  }>({
    isOpen: false,
    image: null,
    target: "cover",
  });

  // ─── Derived values ─────────────────────────────────────────────────────────
  const isHousewarming = formData.template === "housewarming-south";

  const newDraftId = useRef(`draft-${crypto.randomUUID()}`);
  const siteSlug =
    inviteId ||
    formData.slug ||
    newDraftId.current ||
    (`${formData.groomName?.toLowerCase() || "groom"}-${formData.brideName?.toLowerCase() || "bride"}`)
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "") || "new-invite";

  const getCurrentDataAsDraft = (source: any = formData): TemplateDraft => ({
    template: source.template || initialTemplate,
    brideName: source.brideName || "",
    groomName: source.groomName || "",
    weddingDate: source.weddingDate || "",
    location: source.location || "",
    coverImage: source.coverImage,
    storyImage: source.storyImage,
    invitationImage: source.invitationImage,
    introVideoUrl: source.introVideoUrl,
    heroVideoUrl: source.heroVideoUrl,
    coverImageKey: source.coverImageKey,
    heroImage: source.heroImage,
    backgroundImage: source.backgroundImage,
    introImage: source.introImage,
    galleryImages: source.galleryImages || [],
    galleryImageKeys: source.galleryImageKeys || [],
    eventImages: source.eventImages || [],
    events: source.events || [],
    story: source.story,
    muhurtham: source.muhurtham,
    deity: source.deity,
    family: source.family,
    eventName: source.eventName,
    enable3D: source.enable3D,
    enableEnvelope: source.enableEnvelope,
    googleMapsLink: source.googleMapsLink,
    googleMapsEmbedUrl: source.googleMapsEmbedUrl,
    venueAddress: source.venueAddress,
    venueCity: source.venueCity,
    coordinates: source.coordinates,
    weddingTime: source.weddingTime,
    primaryColor: source.primaryColor,
    secondaryColor: source.secondaryColor,
    accentColor: source.accentColor,
    fontStyle: source.fontStyle,
    headingFont: source.headingFont,
    bodyFont: source.bodyFont,
    borderRadius: source.borderRadius,
    shadowIntensity: source.shadowIntensity,
    animationStyle: source.animationStyle,
    coupleNickname: source.coupleNickname,
    familyNames: source.familyNames,
    weddingHashtag: source.weddingHashtag,
    coupleMonogram: source.coupleMonogram,
    musicUrl: source.musicUrl,
    autoplayMusic: source.autoplayMusic,
    heroTitle: source.heroTitle,
    heroSubtitle: source.heroSubtitle,
    heroButtonText: source.heroButtonText,
    modalTitle: source.modalTitle,
    modalSubtitle: source.modalSubtitle,
    modalButtonText: source.modalButtonText,
    rsvpTitle: source.rsvpTitle,
    rsvpSubtitle: source.rsvpSubtitle,
    rsvpButtonText: source.rsvpButtonText,
    whatsappNumber: source.whatsappNumber,
    rsvpDeadline: source.rsvpDeadline,
    timeline: source.timeline,
    countdownDate: source.countdownDate,
    seoTitle: source.seoTitle,
    seoDescription: source.seoDescription,
    ogImage: source.ogImage,
    footerText: source.footerText,
    modalLabel: source.modalLabel,
  });

  // ── Auto-save Draft ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!currentUser || authLoading || isFetchingInvite || !isEditMode || isProcessingPayment) return;
    if (formData.published && !hasUnpublishedChanges) return;

    const timer = setTimeout(async () => {
      try {
        const token = await currentUser.getIdToken();
        const id = inviteId || formData.slug || siteSlug;

        const currentDraft = getCurrentDataAsDraft();
        const inviteData: Partial<WeddingInvite> = {
          draftData: currentDraft,
          templateId: currentTemplateId,
          templateDrafts: {
            ...(formData.templateDrafts || {}),
            [currentTemplateId]: currentDraft,
          },
          updatedAt: new Date().toISOString() as any,
          // Mirror display fields to root for easy listing
          brideName: currentDraft.brideName,
          groomName: currentDraft.groomName,
          weddingDate: currentDraft.weddingDate,
          location: currentDraft.location,
          template: currentTemplateId,
        };

        await fetch("/api/save-draft", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: safeJsonStringify({ id, ...inviteData }),
        });

        console.log("Auto-save successful");
      } catch (err) {
        console.error("Auto-save failed:", err);
      }
    }, 3000); // 3 seconds debounce

    return () => clearTimeout(timer);
  }, [formData, currentUser, authLoading, isFetchingInvite, isEditMode, inviteId, siteSlug, currentTemplateId, hasUnpublishedChanges, isProcessingPayment]);

  // ── Load existing invite ────────────────────────────────────────────────────
  useEffect(() => {
    async function loadInvite() {
      if (!inviteId || !currentUser) {
        if (inviteId && !currentUser) {
          return;
        }
        setIsFetchingInvite(false);
        return;
      }

      setIsFetchingInvite(true);
      try {
        const res = await authFetch(`/api/get-invite?id=${inviteId}`);
        const result = await res.json();

        if (result.success && result.invite) {
          const data = result.invite;
          if (data.userId !== currentUser.uid) {
            toast.error("You don't have permission to edit this invitation.");
            navigate("/dashboard");
            return;
          }

          // Restore unpublished changes in the editor without changing the guest snapshot.
          const pendingDraft = data.hasUnpublishedChanges === true;
          const tempId = (pendingDraft ? data.draftData?.template : data.publishedData?.template)
            || data.template || data.templateId || initialTemplate;
          const templateConf = getTemplateById(tempId);
          const templateDefaultCover = templateConf?.previewImage || "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg";

          const templateDefaults = {
            coverImage: templateDefaultCover,
            heroImage: templateDefaultCover,
            backgroundImage: "",
            introImage: "",
            galleryImages: GALLERY_DEFAULTS[tempId] || GALLERY_DEFAULTS["default"] || [],
            events: (TEMPLATE_DEFAULTS[tempId] || ["Wedding"]).map((name) => ({
              name,
              date: "TBD",
              time: "TBD",
              location: "TBD",
              image: "",
            })),
          };

          const draft = selectEditorSnapshot(data.draftData, data.publishedData, templateDefaults, pendingDraft);

          const getImgUrl = (val: any): string => {
            if (!val) return "";
            if (typeof val === "string") return val;
            if (typeof val === "object" && val.url) return val.url;
            return "";
          };

          const hydrHero = getImgUrl(draft.heroImage) || templateDefaultCover;
          const hydrCover = getImgUrl(draft.coverImage) || templateDefaultCover;
          const hydrBackground = getImgUrl(draft.backgroundImage) || "";
          const hydrIntro = getImgUrl(draft.introImage) || "";

          const hydrGallery = (draft.galleryImages && draft.galleryImages.length > 0)
            ? draft.galleryImages
            : templateDefaults.galleryImages;

          const hydrEvents = (draft.events && draft.events.length > 0)
            ? draft.events
            : templateDefaults.events;

          const hydrated = {
            ...data, // Keep meta fields (views, status, etc.)
            ...draft, // Overlay actual design content
            heroImage: hydrHero,
            coverImage: hydrCover,
            backgroundImage: hydrBackground,
            introImage: hydrIntro,
            galleryImages: hydrGallery,
            events: hydrEvents,
            templateId: tempId,
            template: tempId,
          };
          setFormData(hydrated);
          prevTemplateRef.current = tempId;
          setIsEditMode(true);
          setHasUnpublishedChanges(pendingDraft);
          loadedDataRef.current = safeJsonStringify(getCurrentDataAsDraft(hydrated));
        } else {
          toast.error("Invitation not found.");
          navigate("/dashboard");
        }
      } catch (err) {
        console.error("Error loading invite:", err);
        toast.error("Failed to load invitation.");
      } finally {
        setIsFetchingInvite(false);
      }
    }

    if (!authLoading && inviteId) {
      loadInvite();
    }
  }, [inviteId, authLoading, currentUser, navigate]);

  // ── Sync template drafts when switching ──────────────────────────────────────
  useEffect(() => {
    if (isFetchingInvite) return;

    const oldTemplate = prevTemplateRef.current;
    const newTemplate = formData.template;

    if (oldTemplate && newTemplate && oldTemplate !== newTemplate) {
      setFormData((prev) => {
        if (!prev) return prev;

        // 1. Snapshot current design into templateDrafts[oldTemplate]
        const currentDraft = getCurrentDataAsDraft(prev);
        const updatedDrafts = {
          ...(prev.templateDrafts || {}),
          [oldTemplate]: currentDraft,
        };

        // 2. Check if we have a saved draft for the new template
        const existingNewDraft = updatedDrafts[newTemplate];

        if (existingNewDraft) {
          // Restore previous draft for this template
          return {
            ...prev,
            ...existingNewDraft,
            templateDrafts: updatedDrafts,
            template: newTemplate,
            templateId: newTemplate,
          };
        } else {
          // New starting point for this template
          const defaultEventNames = TEMPLATE_DEFAULTS[newTemplate] || ["Wedding"];
          return {
            ...prev,
            templateDrafts: updatedDrafts,
            template: newTemplate,
            templateId: newTemplate,
            galleryImages: GALLERY_DEFAULTS[newTemplate] || GALLERY_DEFAULTS["default"],
            events: defaultEventNames.map((name) => ({
              name,
              date: prev.weddingDate || "",
              time: "TBD",
              location: prev.location || "",
            })),
          };
        }
      });
    }
    prevTemplateRef.current = formData.template;
  }, [formData.template, isFetchingInvite]);

  // ─── Change Detection ───
  useEffect(() => {
    if (formData.status !== 'live' || !formData.publishedData) {
      setHasUnpublishedChanges(false);
      return;
    }

    const currentDraft = getCurrentDataAsDraft(formData);
    const published = formData.publishedData;

    // Simple JSON comparison for change detection
    const draftStr = safeJsonStringify(currentDraft);
    const publishedStr = safeJsonStringify(published);

    setHasUnpublishedChanges(draftStr !== publishedStr);
  }, [formData]);

  useEffect(() => {
    if (showFinalSuccessModal && publishedInviteId) {
      const timer = setTimeout(() => {
        if (showFinalSuccessModal) {
          navigate(`/invitation/${publishedInviteId}`);
        }
      }, 8000);
      return () => clearTimeout(timer);
    }
  }, [showFinalSuccessModal, publishedInviteId, navigate]);

  // ── Loading screen ──────────────────────────────────────────────────────────
  if (authLoading || isFetchingInvite) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-editorial-bg">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-editorial-accent animate-spin mx-auto mb-4" />
          <p className="text-xs uppercase tracking-[0.2em] text-editorial-muted font-bold">
            {isFetchingInvite ? "Loading Story..." : "Preparing Your Cinematic Studio..."}
          </p>
        </div>
      </div>
    );
  }

  const handleEventChange = (index: number, field: keyof WeddingEvent, value: string) => {
    const newEvents = [...(formData.events || [])];
    newEvents[index] = { ...newEvents[index], [field]: value };
    setFormData((prev) => ({ ...prev, events: newEvents }));
  };

  const addEvent = () => {
    setFormData((prev) => ({
      ...prev,
      events: [...(prev.events || []), { name: "New Event", date: "", time: "", location: "", image: "" }],
    }));
  };

  const removeEvent = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      events: prev.events?.filter((_, i) => i !== index),
    }));
  };

  const handleImageEditorSave = async (data: EditableImage) => {
    if (imageEditorConfig.target === "cover") {
      setFormData((prev) => {
        if (typeof prev.coverImage === "object" && prev.coverImage.url.startsWith("blob:")) {
          URL.revokeObjectURL(prev.coverImage.url);
        }
        return { ...prev, coverImage: data };
      });
      toast.success("Cover image added to preview!");
    } else if (imageEditorConfig.target === "gallery" && typeof imageEditorConfig.index === "number") {
      const idx = imageEditorConfig.index;
      setFormData((prev) => {
        const newGallery = [...(prev.galleryImages || [])];
        const oldImg = newGallery[idx];
        if (typeof oldImg === "object" && oldImg.url.startsWith("blob:")) {
          URL.revokeObjectURL(oldImg.url);
        }
        newGallery[idx] = data;
        return { ...prev, galleryImages: newGallery };
      });
      toast.success("Gallery image added to preview!");
    } else if (imageEditorConfig.target === "event" && typeof imageEditorConfig.index === "number") {
      const idx = imageEditorConfig.index;
      setFormData((prev) => {
        const newEvents = [...(prev.events || [])];
        if (newEvents[idx]) {
          const oldImg = newEvents[idx].image;
          if (typeof oldImg === "object" && oldImg.url.startsWith("blob:")) {
            URL.revokeObjectURL(oldImg.url);
          }
          newEvents[idx] = {
            ...newEvents[idx],
            image: data,
          };
        }
        return { ...prev, events: newEvents };
      });
      toast.success("Event image added to preview!");
    }
  };

  const uploadPendingImages = async (data: Partial<WeddingInvite>) => {
    const updatedData = { ...data };
    const uploadMap = new Map<string, { url: string; key: string }>();
    const collectTasks: (() => Promise<void>)[] = [];

    const addTask = (file: File, previewUrl: string) => {
      collectTasks.push(async () => {
        const res = await uploadImage(file);
        uploadMap.set(previewUrl, res);
      });
    };

    if (typeof updatedData.coverImage === "object" && updatedData.coverImage?.file) {
      addTask(updatedData.coverImage.file, updatedData.coverImage.url);
    }

    if (typeof (updatedData as any).coupleImage === "object" && (updatedData as any).coupleImage?.file) {
      addTask((updatedData as any).coupleImage.file, (updatedData as any).coupleImage.url);
    }

    if (typeof (updatedData as any).image === "object" && (updatedData as any).image?.file) {
      addTask((updatedData as any).image.file, (updatedData as any).image.url);
    }

    updatedData.galleryImages?.forEach((img) => {
      if (typeof img === "object" && img.file) {
        addTask(img.file, img.url);
      }
    });

    updatedData.events?.forEach((ev) => {
      if (typeof ev.image === "object" && ev.image.file) {
        addTask(ev.image.file, ev.image.url);
      } else if (typeof (ev as any).img === "object" && (ev as any).img.file) {
        addTask((ev as any).img.file, (ev as any).img.url);
      }
    });

    if (collectTasks.length === 0) return updatedData;

    const toastId = toast.loading("Uploading images to secure storage...");
    try {
      for (const task of collectTasks) {
        await task();
      }

      if (typeof updatedData.coverImage === "object" && updatedData.coverImage?.file) {
        const result = uploadMap.get(updatedData.coverImage.url);
        if (result) {
          updatedData.coverImage = { ...updatedData.coverImage, url: result.url, file: undefined };
          updatedData.coverImageKey = result.key;
        }
      }

      if (typeof (updatedData as any).coupleImage === "object" && (updatedData as any).coupleImage?.file) {
        const result = uploadMap.get((updatedData as any).coupleImage.url);
        if (result) {
          (updatedData as any).coupleImage = { ...(updatedData as any).coupleImage, url: result.url, file: undefined };
        }
      }

      if (typeof (updatedData as any).image === "object" && (updatedData as any).image?.file) {
        const result = uploadMap.get((updatedData as any).image.url);
        if (result) {
          (updatedData as any).image = { ...(updatedData as any).image, url: result.url, file: undefined };
        }
      }

      if (updatedData.galleryImages) {
        updatedData.galleryImages = updatedData.galleryImages.map((img) => {
          if (typeof img === "object" && img.file) {
            const result = uploadMap.get(img.url);
            if (result) return { ...img, url: result.url, file: undefined };
          }
          return img;
        });
      }

      if (updatedData.events) {
        updatedData.events = updatedData.events.map((ev) => {
          let newEv = { ...ev };
          if (typeof ev.image === "object" && ev.image.file) {
            const result = uploadMap.get(ev.image.url);
            if (result) newEv.image = { ...ev.image, url: result.url, file: undefined };
          }
          if (typeof (ev as any).img === "object" && (ev as any).img.file) {
            const result = uploadMap.get((ev as any).img.url);
            if (result) (newEv as any).img = { ...(ev as any).img, url: result.url, file: undefined };
          }
          return newEv;
        });
      }

      toast.success("All images uploaded!", { id: toastId });
    } catch (err) {
      toast.error("Image upload failed. Please try again.", { id: toastId });
      throw err;
    }

    return updatedData;
  };

  const openImageEditor = (target: string, image: string | EditableImage | null, index?: number, aspect?: number) => {
    let finalAspect = aspect;
    if (!finalAspect) {
      if (target === "cover") {
        finalAspect = 16 / 9;
      } else if (target === "event") {
        finalAspect = 16 / 10;
      } else {
        if (formData.template === "royal-wedding") finalAspect = 1;
        else if (formData.template === "kerala-envelope-reveal") finalAspect = 3 / 4;
        else finalAspect = 4 / 5;
      }
    }

    setImageEditorConfig({
      isOpen: true,
      image,
      target,
      index,
      aspect: finalAspect,
    });
  };

  const uploadImage = async (file: File, type: string = "General") => {
    if (!currentUser) throw new Error("Must be logged in to upload.");

    const uploadInviteId = inviteId || formData.slug || newDraftId.current;
    if (!inviteId) {
      const draft = getCurrentDataAsDraft();
      const saved = await authFetch("/api/save-draft", {method:"POST",headers:{"Content-Type":"application/json"},body:safeJsonStringify({id:uploadInviteId,template:currentTemplateId,brideName:draft.brideName,groomName:draft.groomName,weddingDate:draft.weddingDate,location:draft.location,draftData:draft})});
      if (!saved.ok) throw new Error("Could not create your upload draft. Please save your invitation and retry.");
      setFormData(prev=>({...prev,slug:uploadInviteId,id:uploadInviteId}));
    }
    const formDataBody = new FormData();
    formDataBody.append("file", file);
    if(type==="MUSIC") formDataBody.append("mediaType","audio");
    formDataBody.append("inviteId", uploadInviteId);

    const res = await authFetch("/api/upload", {
      method: "POST",
      body: formDataBody,
    });

    if (!res.ok) {
      const text = await res.text();
      console.error("Upload response error text:", text);
      let errorMessage = `Upload failed (${res.status})`;
      try {
        const errorData = JSON.parse(text);
        errorMessage = errorData.error || errorMessage;
      } catch (e) {
        if (text.length > 0 && text.length < 200) {
          errorMessage = text;
        } else if (text.includes("<title>")) {
          const titleMatch = text.match(/<title>(.*?)<\/title>/);
          if (titleMatch) errorMessage = `Server Error: ${titleMatch[1]}`;
        }
      }
      throw new Error(errorMessage);
    }

    const contentType = res.headers.get("content-type");
    if (!contentType || !contentType.includes("application/json")) {
      const text = await res.text();
      console.error("Non-JSON response received:", text.substring(0, 500));
      if (text.includes("<title>")) {
        const titleMatch = text.match(/<title>(.*?)<\/title>/);
        if (titleMatch) throw new Error(`Server Error: ${titleMatch[1]}`);
      }
      throw new Error("Server returned an invalid response. Please try again.");
    }

    try {
      const data = await res.json();

      const invId = uploadInviteId;
      const isLive = formData.status === "live" || formData.published;

      const imgDoc = {
        userId: currentUser.uid,
        email: currentUser.email || "",
        invitationId: invId || "anonymous",
        template: formData.template || "royal-wedding",
        templateName: formData.template || "royal-wedding",
        brideName: formData.brideName || "",
        groomName: formData.groomName || "",
        imageUrl: data.url,
        imageKey: data.key,
        previewUrl: data.url,
        fileName: file.name,
        imageType: type,
        type: type,
        deployType: isLive ? "REDEPLOY" : "DEPLOY",
        source: isLive ? "redeploy" : "deploy",
        uploadedAt: new Date().toISOString(),
        createdAt: new Date().toISOString()
      };

      try {
        await addDoc(collection(db, "uploadedImages"), {
          invitationId: invId || siteSlug || "anonymous",
          userId: currentUser.uid,
          email: currentUser.email || "",
          brideName: formData.brideName || "",
          groomName: formData.groomName || "",
          templateId: formData.templateId || formData.template || "royal-wedding",
          templateName: formData.template || "royal-wedding",
          imageUrl: data.url,
          imageKey: data.key,
          previewUrl: data.url,
          fileName: file.name,
          imageType: type,
          type: type,
          deployType: isLive ? "REDEPLOY" : "DEPLOY",
          source: isLive ? "redeploy" : "deploy",
          createdAt: serverTimestamp(),
          uploadedAt: new Date().toISOString()
        });

        // Also save to adminImages for backward compatibility
        await addDoc(collection(db, "adminImages"), imgDoc);
      } catch (dbErr) {
        console.error("Firestore image metadata save failed", dbErr);
      }

      if (invId) {
        try {
          await updateDoc(doc(db, "invites", invId), {
            imageCount: increment(1)
          });
        } catch (dbErr2) {
          console.error("Firestore increment imageCount failed", dbErr2);
        }
      }

      return { url: data.url, key: data.key };
    } catch (e) {
      console.error("JSON parse error on upload:", e);
      throw new Error("Failed to parse server response.");
    }
  };

  const deleteImage = async (key: string) => {
    try {
      await authFetch("/api/delete", {
        method: "DELETE",
        body: JSON.stringify({ key }),
      });
    } catch (error) {
      console.error("Delete failed", error);
    }
  };

  const removeGalleryImage = (index: number) => {
    const imgKey = formData.galleryImageKeys?.[index];
    if (imgKey) deleteImage(imgKey);
    setFormData((prev) => ({
      ...prev,
      galleryImages: prev.galleryImages?.filter((_, idx) => idx !== index),
      galleryImageKeys: prev.galleryImageKeys?.filter((_, idx) => idx !== index),
    }));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // ─── handleSaveDraft ─────────────────────────────────────────────────────────
  const handleSaveDraft = async () => {
    if (!currentUser) {
      toast.error("Please log in first to save a draft.");
      navigate("/login");
      return;
    }

    setIsSavingDraft(true);

    try {
      const token = await currentUser.getIdToken();

      let isPaid = false;
      try {
        const checkRes = await fetch("/api/check-user", {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });
        if (checkRes.ok) {
          const userData = await checkRes.json();
          const currentTemplate = (formData.template || "royal-wedding") as string;
          const normalizedTemplate = currentTemplate.toLowerCase().trim();
          isPaid =
            userData.paid === true ||
            (userData.paidTemplates &&
              (userData.paidTemplates[currentTemplate] === true ||
                userData.paidTemplates[normalizedTemplate] === true));
        }
      } catch (e) {
        console.error("Failed to check payment status for draft save, assuming unpaid", e);
      }

      let finalizedData = { ...formData };

      finalizedData.templateDrafts = {
        ...(formData.templateDrafts || {}),
        [formData.template || "royal-wedding"]: getCurrentDataAsDraft(),
      };

      const id = isEditMode
        ? inviteId || finalizedData.slug || siteSlug
        : finalizedData.slug || newDraftId.current;

      const currentDraft = getCurrentDataAsDraft();
      const inviteData: Partial<WeddingInvite> = {
        ...finalizedData,
        draftData: currentDraft,
        id,
        userId: currentUser.uid,
        userName: currentUser.displayName || "User",
        email: currentUser.email || "",
        slug: id,
        brideName: currentDraft.brideName,
        groomName: currentDraft.groomName,
        template: currentDraft.template,
        weddingDate: currentDraft.weddingDate,
        location: currentDraft.location,
        published: formData.published || false,
        hasUnpublishedChanges: hasUnpublishedChanges,
        updatedAt: new Date().toISOString(),
      };

      const saveRes = await fetch("/api/save-draft", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: safeJsonStringify({ id, ...inviteData }),
      });

      if (!saveRes.ok) {
        const errText = await saveRes.text();
        throw new Error(errText || "Failed to save draft");
      }

      toast.success("Draft saved!");
      if (!isEditMode) {
        navigate(`/builder/edit/${id}`, { replace: true });
      }
    } catch (error: any) {
      console.error("Draft save error:", error);
      toast.error(error.message || "An error occurred while saving draft.");
    } finally {
      setIsSavingDraft(false);
    }
  };

  const uploadToR2 = async (imgUrl: string, type: string = "General"): Promise<string> => {
    try {
      const res = await fetch(imgUrl);
      const blob = await res.blob();
      const extension = blob.type.split("/")[1] || "jpg";
      const filename = `uploaded_image_${Date.now()}.${extension}`;
      const file = new File([blob], filename, { type: blob.type });
      const uploaded = await uploadImage(file, type);
      return uploaded.url;
    } catch (e) {
      console.error("uploadToR2 failed for", imgUrl, e);
      return imgUrl;
    }
  };

  const resolveImage = async (image: any, type: string = "General"): Promise<any> => {
    if (!image) return null;

    let imgUrl = typeof image === "string" ? image : image.url;
    if (!imgUrl) return image;

    if (imgUrl.startsWith("https://")) {
      return image;
    }

    if (imgUrl.startsWith("blob:") || imgUrl.startsWith("data:")) {
      try {
        const r2Url = await uploadToR2(imgUrl, type);
        if (typeof image === "string") {
          return r2Url;
        } else {
          return {
            ...image,
            url: r2Url,
            file: undefined, // remove file to avoid payload/memory bloat
          };
        }
      } catch (err) {
        console.error("resolveImage failed:", err);
        return image;
      }
    }

    return image;
  };

  // ─── handleSave ──────────────────────────────────────────────────────────────
  const handleSave = async (forceSaveAfterPayment = false) => {
    if (!currentUser) {
      toast.error("Please log in first to publish your invitation.");
      navigate("/login");
      return;
    }

    if (isTemplateDisabled) {
      toast.error("This template is currently unavailable. Please choose another one.");
      return;
    }

    if (isSaving || isCheckingPayment) return;

    setIsSaving(true);
    
    try {
      const token = await currentUser.getIdToken();

      if (!forceSaveAfterPayment) {
        setIsCheckingPayment(true);
        const checkRes = await fetch("/api/check-user", {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });

        if (!checkRes.ok) {
          setIsCheckingPayment(false);
          setIsSaving(false);
          if (checkRes.status === 401) {
            toast.error("Session expired. Please log in again.");
            navigate("/login");
            return;
          }
          throw new Error("Failed to check payment status");
        }

        const userData = await checkRes.json();
        const currentTemplate = (formData.template || "royal-wedding") as string;
        const normalizedTemplate = currentTemplate.toLowerCase().trim();

        const isTemplatePaid =
          userData.paid === true ||
          (userData.paidTemplates &&
            (userData.paidTemplates[currentTemplate] === true ||
              userData.paidTemplates[normalizedTemplate] === true));

        setIsCheckingPayment(false);

        if (!isTemplatePaid) {
          setShowPricingModal(true);
          setIsSaving(false);
          return;
        }

        if (formData.status === 'live' && hasUnpublishedChanges) {
          setShowRedeployModal(true);
          setIsSaving(false);
          return;
        }
      }

      const dataToSave = {
        ...formData,
        templateDrafts: {
          ...(formData.templateDrafts || {}),
          [formData.template || "royal-wedding"]: getCurrentDataAsDraft(),
        },
      };

      const rawDraft = getCurrentDataAsDraft(dataToSave);
      const existingPublished: Partial<TemplateDraft> = formData.publishedData || {};

      // REDEPLOY FIX logic using resolveImage helper
      const newHero = await resolveImage(rawDraft.heroImage, "HERO");
      const heroImageObj = newHero ?? existingPublished.heroImage;

      const newCover = await resolveImage(rawDraft.coverImage, "HERO");
      const coverImageObj = newCover ?? existingPublished.coverImage;

      const newBackground = await resolveImage(rawDraft.backgroundImage, "BACKGROUND");
      const backgroundImageObj = newBackground ?? existingPublished.backgroundImage;

      const newIntro = await resolveImage(rawDraft.introImage, "HERO");
      const introImageObj = newIntro ?? existingPublished.introImage;

      const rawGallery = rawDraft.galleryImages || [];
      const resolvedGallery = await Promise.all(
        rawGallery.map((img) => resolveImage(img, "GALLERY"))
      );
      const galleryImagesObj = resolvedGallery.length > 0 
        ? resolvedGallery 
        : (existingPublished.galleryImages || []);

      const rawEventImages = rawDraft.eventImages || [];
      const resolvedEventImages = await Promise.all(
        rawEventImages.map((img) => resolveImage(img, "GALLERY"))
      );
      const eventImagesObj = resolvedEventImages.length > 0
        ? resolvedEventImages
        : ((existingPublished as any)?.eventImages || []);

      const rawEvents = rawDraft.events || [];
      const resolvedEvents = await Promise.all(
        rawEvents.map(async (ev) => {
          const imgVal = ev.image || (ev as any).img;
          if (imgVal) {
            const resolvedImg = await resolveImage(imgVal, "GALLERY");
            return {
              ...ev,
              image: resolvedImg
            };
          }
          return ev;
        })
      );

      // Now normalize all constructed assets to plain URLs
      const norm = normalizeImages({
        ...rawDraft,
        heroImage: heroImageObj,
        coverImage: coverImageObj,
        backgroundImage: backgroundImageObj,
        introImage: introImageObj,
        galleryImages: galleryImagesObj,
        eventImages: eventImagesObj,
        events: resolvedEvents,
      });

      const finalizedEvents = resolvedEvents.map((ev: any) => {
        const imgVal = ev.image || ev.img;
        let urlStr = "";
        if (imgVal) {
          urlStr = typeof imgVal === "string" ? imgVal : (imgVal.url || "");
        }
        const copy = { ...ev };
        if (copy.image !== undefined) copy.image = urlStr;
        if (copy.img !== undefined) copy.img = urlStr;
        if (!copy.image && urlStr) {
          copy.image = urlStr;
        }
        return copy;
      });

      // Construct publishedData ONLY AFTER R2 UPLOADS COMPLETE
      const publishedData = {
        ...rawDraft,
        heroImage: norm.heroImage,
        coverImage: norm.coverImage,
        backgroundImage: norm.backgroundImage,
        introImage: norm.introImage,
        galleryImages: norm.galleryImages,
        eventImages: norm.eventImages,
        events: finalizedEvents,
        imageUrls: norm.imageUrls,
        uploadedAssets: norm.uploadedAssets,
        updatedAt: new Date().toISOString(),
        deployedAt: new Date().toISOString(),
      };

      console.log("DEPLOY DATA", publishedData);

      const id = inviteId || formData.slug || siteSlug;

      const inviteData: Partial<WeddingInvite> = {
        ...formData,
        draftData: rawDraft,
        publishedData: publishedData,
        id,
        userId: currentUser.uid,
        userName: currentUser.displayName || "User",
        email: currentUser.email || "",
        slug: id,
        template: rawDraft.template,
        brideName: rawDraft.brideName,
        groomName: rawDraft.groomName,
        weddingDate: rawDraft.weddingDate,
        location: rawDraft.location,
        status: 'live',
        published: true,
        isPaid: true,
        hasUnpublishedChanges: false,
        publishedAt: formData.publishedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const saveRes = await fetch("/api/save-invite", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: safeJsonStringify({ id, ...inviteData }),
      });

      if (!saveRes.ok) throw new Error("Failed to publish");

      // Update deploy / redeploy counts in Firestore
      try {
        const isRedeploy = formData.status === "live" || formData.published === true;
        const invitationRef = doc(db, "invites", id);
        if (isRedeploy) {
          await updateDoc(invitationRef, {
            published: true,
            publishedData,
            status: "live",
            redeployCount: increment(1),
            imageCount: increment(norm.uploadedAssets.length)
          });
        } else {
          await updateDoc(invitationRef, {
            published: true,
            publishedData,
            status: "live",
            deployCount: increment(1),
            imageCount: increment(norm.uploadedAssets.length)
          });
        }
      } catch (dbErr) {
        console.warn("Deploy counters already updated by backend server:", dbErr);
      }

      setPublishedInviteId(id);
      setSaveSuccess(true);
      loadedDataRef.current = safeJsonStringify(getCurrentDataAsDraft(inviteData));
      setHasUnpublishedChanges(false);
      setFormData(prev => ({ ...prev, ...inviteData }));
      
      if (forceSaveAfterPayment) {
        setShowFinalSuccessModal(true);
      } else {
        toast.success("🎉 Published successfully!");
        setShowShareModal(true);
      }
      return true;
    } catch (error: any) {
      console.error("Publish error:", error);
      toast.error(error.message || "Publish failed");
    } finally {
      setIsSaving(false);
    }
  };

  const loadRazorpay = () => {
    return new Promise<boolean>((resolve) => {
      if ((window as any).Razorpay) {
        resolve(true);
        return;
      }

      const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]') as HTMLScriptElement | null;
      if (existing) {
        if ((existing as any).readyState === "complete" || existing.getAttribute("data-loaded") === "true") {
          resolve(!!(window as any).Razorpay);
          return;
        }
        existing.addEventListener("load", () => resolve(true), { once: true });
        existing.addEventListener("error", () => resolve(false), { once: true });
        setTimeout(() => resolve(!!(window as any).Razorpay), 6000);
        return;
      }

      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => {
        script.setAttribute("data-loaded", "true");
        resolve(true);
      };
      script.onerror = () => resolve(false);
      setTimeout(() => resolve(!!(window as any).Razorpay), 6000);
      document.body.appendChild(script);
    });
  };

  const handlePaymentAndPublish = async () => {
    if (!currentUser || isProcessingPayment || paymentLock.current) return;
    paymentLock.current = true;
    const release = () => {paymentLock.current=false;setIsProcessingPayment(false);};
    setIsProcessingPayment(true);

    const currentTemplate = formData.template || "royal-wedding";
    const expectedAmount = Math.round(displayedPublishPrice * 100);

    try {
      const configRes = await fetch("/api/config");
      const configData = await configRes.json();
      const razorpayKeyId = configData.razorpayKeyId;

      if (!razorpayKeyId) {
        throw new Error("Razorpay key not found in configuration");
      }

      const token = await currentUser.getIdToken();

      const storageKey = "pending-deploy:"+currentUser.uid+":"+currentTemplate;
      const previousOrder = localStorage.getItem(storageKey);
      let order: { id: string; amount: number | string } | undefined;
      const finishPublish = async () => {
        setShowPricingModal(false);
        if (await handleSave(true)) localStorage.removeItem(storageKey);
      };

      if (previousOrder) {
        const recoveryRes = await fetch("/api/verify-payment", {
          method: "POST",
          headers: {"Content-Type":"application/json", Authorization:`Bearer ${token}`},
          body: JSON.stringify({recover:true, razorpay_order_id:previousOrder, templateId:currentTemplate}),
        });
        const recovered = await recoveryRes.json();
        if (recoveryRes.ok && recovered.success) { await finishPublish(); release(); return; }
        if (recoveryRes.ok && recovered.reopen) order = recovered.order;
        else throw new Error("Previous payment could not be confirmed. Check it before paying again.");
      }

      if (!order) {
        const orderRes = await fetch("/api/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ templateId: currentTemplate, expectedAmount }),
        });
        const orderData = await orderRes.json();
        if (orderData.error === "PRICE_CHANGED" && Number.isFinite(orderData.amount)) {
          setTemplatePrices(prev => ({ ...prev, [currentTemplate]: orderData.amount / 100 }));
          throw new Error("The template price changed. Review the new price before paying.");
        }
        if (!orderRes.ok || !orderData.success || !orderData.order) throw new Error(orderData.error || "Order creation failed");
        order = orderData.order;
        localStorage.setItem(storageKey, orderData.order.id);
      }
      if (!order) throw new Error("No checkout order returned.");
      if (Number(order.amount) !== expectedAmount) {
        setTemplatePrices(prev => ({ ...prev, [currentTemplate]: Number(order?.amount) / 100 }));
        throw new Error("Review the price of your existing order before continuing.");
      }

      const razorpayLoaded = await loadRazorpay();
      if (!razorpayLoaded || !(window as any).Razorpay) {
        throw new Error("Unable to load the payment gateway. You can retry the same order.");
      }

      const options = {
        key: razorpayKeyId,
        amount: order.amount,
        currency: "INR",
        name: "Wedding Invitation",
        description: "Publish Your Invitation",
        order_id: order.id,
        modal: {
          ondismiss: () => {
            toast.error("Payment cancelled.");
            release();
          },
        },
        handler: async function (response: any) {
          try {
            const verifyRes = await fetch("/api/verify-payment", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                userId: currentUser.uid,
                email: currentUser.email,
                templateId: currentTemplate,
              }),
            });
            if (!verifyRes.ok) {
              throw new Error("Payment verification request failed");
            }
            const verifyData = await verifyRes.json();

            if (verifyData.success) {
              toast.success("Payment verified! Finalizing...");
              await finishPublish();
            } else {
              toast.error("Payment verification failed. Please contact support.");
              release();
            }
          } catch (err) {
            console.error("Verification error:", err);
            toast.error("An error occurred while verifying your payment.");
          } finally {
            release();
          }
        },
        prefill: {
          email: currentUser?.email || "",
          name: currentUser?.displayName || "",
        },
        theme: { color: "#000000" },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", (response: any) => {
        console.error("Razorpay payment failed:", response?.error || response);
        toast.error(response?.error?.description || "Payment failed. Please try again.");
        // Keep checkout locked until dismissal or verification.
      });
      try {
        rzp.open();
      } catch (openError) {
        console.error("Razorpay open error:", openError);
        toast.error("Unable to open payment gateway. Please try again.");
        release();
      }
    } catch (error: any) {
      console.error("Payment initialization error:", error);
      toast.error(error.message || "Payment initiation failed");
      release();
    }
  };

  const handleRedeploy = async () => {
    if (!currentUser || isProcessingPayment || paymentLock.current) return;
    const redeployInviteId = inviteId || formData.id || siteSlug;
    paymentLock.current = true;
    const release = () => { paymentLock.current = false; setIsProcessingPayment(false); };
    setIsProcessingPayment(true);

    try {
      const configRes = await fetch("/api/config");
      const configData = await configRes.json();
      const razorpayKeyId = configData.razorpayKeyId;

      if (!razorpayKeyId) throw new Error("Razorpay key not found");

      const token = await currentUser.getIdToken();

      const storageKey = "pending-redeploy:"+currentUser.uid+":"+redeployInviteId;
      const previousOrder = localStorage.getItem(storageKey);
      let order: { id: string; amount: number | string } | undefined;
      const finishRedeploy = () => {
        localStorage.removeItem(storageKey);
        setPublishedInviteId(redeployInviteId);
        loadedDataRef.current = safeJsonStringify(getCurrentDataAsDraft());
        setHasUnpublishedChanges(false);
        setShowRedeployModal(false);
        setShowFinalSuccessModal(true);
        toast.success("Payment verified and changes published.");
      };

      if (previousOrder) {
        const recoverRes = await fetch("/api/verify-redeploy-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ recover:true, razorpay_order_id:previousOrder, inviteId:redeployInviteId }),
        });
        const recovered = await recoverRes.json();
        if (recoverRes.ok && recovered.success) { finishRedeploy(); release(); return; }
        if (recoverRes.ok && recovered.reopen) order = recovered.order;
        else throw new Error("Previous redeploy payment could not be confirmed. Check it before paying again.");
      }

      // Save the exact draft to be promoted before opening a payment window.
      const draft = getCurrentDataAsDraft(await uploadPendingImages(formData));
      const imageUrl = (value: string | EditableImage | undefined) => typeof value === "string" ? value : value?.url || "";
      const normalizedDraft = {
        ...draft,
        ...normalizeImages(draft),
        galleryImages: draft.galleryImages.map(imageUrl),
        events: draft.events.map(event => ({ ...event, image: imageUrl(event.image) })),
      };
      const saveRes = await fetch("/api/save-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: safeJsonStringify({ id:redeployInviteId, draftData:normalizedDraft }),
      });
      if (!saveRes.ok) throw new Error("Could not save your changes. No new payment was started.");

      if (!order) {
        const orderRes = await fetch("/api/create-redeploy-order", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ inviteId: redeployInviteId }),
        });
        const orderData = await orderRes.json();
        if (!orderRes.ok || !orderData.success || !orderData.order) throw new Error(orderData.error || "Order failed");
        order = orderData.order;
        localStorage.setItem(storageKey, orderData.order.id);
      }
      if (!order) throw new Error("No checkout order returned.");
      const razorpayLoaded = await loadRazorpay();
      if (!razorpayLoaded || !(window as any).Razorpay) {
        throw new Error("Unable to load the payment gateway. You can retry the same order.");
      }

      const options = {
        key: razorpayKeyId,
        amount: order.amount,
        currency: "INR",
        name: "Wedding Invitation",
        description: "Redeploy Your Invitation",
        order_id: order.id,
        modal: {
          ondismiss: () => {
            toast.error("Payment cancelled.");
            release();
          },
        },
        handler: async function (response: any) {
          try {
            const verifyRes = await fetch("/api/verify-redeploy-payment", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                inviteId: redeployInviteId,
              }),
            });
            if (!verifyRes.ok) {
              throw new Error("Payment verification request failed");
            }
            const verifyData = await verifyRes.json();

            if (verifyData.success) {
              finishRedeploy();
            } else {
              toast.error("Verification failed.");
            }
          } catch (err) {
            console.error(err);
            toast.error("An error occurred during verification.");
          } finally {
            release();
          }
        },
        prefill: {
          email: currentUser?.email || "",
          name: currentUser?.displayName || "",
        },
        theme: { color: "#000000" },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", (response: any) => {
        console.error("Razorpay redeploy payment failed:", response?.error || response);
        toast.error(response?.error?.description || "Payment failed. Please try again.");
        // Keep checkout locked until dismissal or verification.
      });
      try {
        rzp.open();
      } catch (openError) {
        console.error("Razorpay open error:", openError);
        toast.error("Unable to open payment gateway. Please try again.");
        release();
      }
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || "Redeploy failed");
      release();
    }
  };

  // ─── Viewport helpers ────────────────────────────────────────────────────────

  const deviceWidths = {
    desktop: "100%",
    tablet: "768px",
    mobile: "375px",
  };

  const deviceContainerClasses = {
    desktop: "max-w-5xl",
    tablet: "max-w-[768px]",
    mobile: "max-w-[375px]",
  };

  const mediaSlots: Record<string,string[]> = {"royal-emerald":["Gallery photo 1","Gallery photo 2","Gallery photo 3"],"royal-wedding":["Gallery photo 1","Gallery photo 2","Gallery photo 3"],"kerala-envelope-reveal":["Featured photo","Gallery photo 2","Gallery photo 3"],"housewarming-south":["House photo","Family photo"],"south-india":["Hero strip 1 top","Hero strip 1 bottom","Hero strip 2 top","Hero strip 2 bottom","Hero strip 3 top","Hero strip 3 bottom","Story photo","Event 1 photo 2","Event 1 photo 3","Event 1 photo 4","Event 2 photo 2"],"royal-heritage":["Couple photo","Event photo 1","Event photo 2"],"royal-rajasthani":["Gallery photo 1","Gallery photo 2","Gallery photo 3"]};
  const openNewTab = () => window.open(`/site/${siteSlug}`, "_blank");

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div
      className={`flex-1 min-w-0 min-h-0 grid overflow-hidden h-[calc(100dvh-64px)] lg:h-[calc(100dvh-80px)] bg-white relative grid-rows-[auto_minmax(0,1fr)] lg:grid-rows-1 ${
        isPreviewMode ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)]"
      }`}
    >
      <div className="lg:hidden flex items-center gap-2 p-2 border-b bg-white col-span-full">
        {(["edit","preview"] as const).map(tab => <button key={tab} type="button" aria-pressed={compactTab === tab} onClick={() => {setCompactTab(tab);setIsPreviewMode(false);}} className={`flex-1 min-h-11 rounded-xl text-sm font-semibold ${compactTab === tab ? "bg-purple-700 text-white" : "bg-gray-100 text-gray-700"}`}>{tab === "edit" ? "Edit invitation" : "Live preview"}</button>)}
      </div>
      {/* ── Sidebar Editor ── */}
      <AnimatePresence>
        {!isPreviewMode && (
          <motion.aside
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
            className={`bg-white border-r border-gray-100 ${compactTab === "edit" ? "flex" : "hidden lg:flex"} flex-col w-full min-w-0 min-h-0 h-full z-30 shadow-sm relative`}
          >
            {/* Header */}
            <div className="p-4 lg:p-6 shrink-0 border-b border-gray-100 bg-linear-to-b from-gray-50 to-white">
              <button
                onClick={() => navigate("/templates")}
                className="flex items-center gap-2 text-[10px] font-bold text-gray-400 hover:text-purple-600 transition-colors mb-4 uppercase tracking-[0.2em] group"
              >
                <ChevronLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
                Galleries
              </button>
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-purple-600 rounded-2xl shadow-lg shadow-purple-200">
                    <Sparkles className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h1 className="text-xl font-serif italic text-gray-900 leading-tight">Design Studio</h1>
                    <div className="flex items-center gap-2 mt-1">
                      {formData.status === "live" && (
                        <span className="flex items-center gap-1 px-2 py-0.5 bg-green-50 text-[9px] font-bold text-green-600 uppercase tracking-tighter border border-green-100 rounded-full">
                          <span className="w-1 h-1 rounded-full bg-green-500 animate-pulse" />
                          Live
                        </span>
                      )}
                      {hasUnpublishedChanges && (
                        <span className="flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-[9px] font-bold text-amber-600 uppercase tracking-tighter border border-amber-100 rounded-full">
                          Changes Pending
                        </span>
                      )}
                      {!formData.status && (
                        <span className="text-[9px] uppercase font-bold tracking-widest text-gray-400">
                          Draft Mode
                        </span>
                      )}
                    </div>
                  </div>
                </div>
            </div>

            {/* CMS Sections */}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 lg:px-6 py-5 space-y-6 custom-scrollbar [&_input]:max-w-full [&_textarea]:max-w-full [&_select]:max-w-full [&_input]:text-base [&_textarea]:text-base [&_select]:text-base lg:[&_input]:text-sm lg:[&_textarea]:text-sm lg:[&_select]:text-sm">
              <div className="space-y-4">
                <div className="flex justify-between items-center text-sm font-semibold text-purple-700"><span>Step {wizardStep+1} of 10</span><span>{Math.round((wizardStep+1)*10)}%</span></div>
                <div className="h-2 rounded-full bg-purple-100 overflow-hidden"><div className="h-full bg-purple-700 transition-all" style={{width: `${(wizardStep+1)*10}%`}} /></div>
                <label className="block text-sm font-medium">Jump to step<select className="mt-1 w-full rounded-xl border border-gray-200 p-3 bg-white" value={wizardStep} onChange={e=>setWizardStep(Number(e.target.value))}>{["Couple & date","Cover photo & welcome","Events & venue","Photo gallery","Theme & style","Music","RSVP & contact","Countdown","Sharing","Review & publish"].map((label,i)=><option key={i} value={i}>{i+1}. {label}</option>)}</select></label>
                {wizardStep===0 && <CoupleIdentity />}
                {wizardStep===1 && <><div className="rounded-xl border border-purple-200 p-4 space-y-3"><h2 className="font-semibold">Upload cover photo</h2><p className="text-sm text-gray-600">{currentTemplateId==="south-india"?"Use the photo gallery step to replace the six hero-strip photos.":currentTemplateId==="royal-heritage"?"Use the gallery step to replace the couple and event photos. Video backgrounds are not yet editable.":"Choose a JPG, PNG or WebP photo. Video backgrounds are not yet editable."}</p><label className="block text-center rounded-xl bg-purple-700 text-white p-3 cursor-pointer">{mediaBusy?"Uploading…":"Choose cover photo"}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={mediaBusy} onChange={async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;setMediaBusy(true);try{const result=await uploadImage(file,"HERO");setFormData(prev=>({...prev,coverImage:result.url,heroImage:result.url,coverImageKey:result.key}));toast.success("Cover photo uploaded");}catch(err){toast.error(err instanceof Error?err.message:"Upload failed");}finally{setMediaBusy(false);}}}/></label>{formData.coverImage && <img className="w-full max-h-48 object-cover rounded-lg" alt="Current cover" src={typeof formData.coverImage==="string"?formData.coverImage:formData.coverImage.url}/>}</div>{(["royal-emerald","royal-wedding","royal-rajasthani"].includes(currentTemplateId)) && <div className="rounded-xl border p-4 space-y-3"><h2 className="font-semibold">{currentTemplateId==="royal-rajasthani"?"Invitation card photo":"Our Story photo"}</h2>{(currentTemplateId==="royal-rajasthani"?formData.invitationImage:formData.storyImage) && <img className="w-full max-h-48 object-cover rounded-lg" alt="Selected photo" src={currentTemplateId==="royal-rajasthani"?formData.invitationImage:formData.storyImage}/>}<label className="block rounded-xl bg-purple-700 text-white p-3 text-center cursor-pointer">{mediaBusy?"Uploading…":"Choose or replace photo"}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={mediaBusy} onChange={async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;setMediaBusy(true);try{const result=await uploadImage(file,"STORY");setFormData(prev=>({...prev,[currentTemplateId==="royal-rajasthani"?"invitationImage":"storyImage"]:result.url}));toast.success("Photo updated");}catch(err){toast.error(err instanceof Error?err.message:"Upload failed");}finally{setMediaBusy(false);}}}/></label></div>}<HeroEditor /></>}
                {wizardStep===2 && <EventBuilder uploading={mediaBusy} onUpload={async (file)=>{setMediaBusy(true);try{return (await uploadImage(file,"EVENT")).url;}finally{setMediaBusy(false);}}} />}
                {wizardStep===3 && <><div className="space-y-3"><h2 className="font-semibold">Template photo positions</h2>{(mediaSlots[currentTemplateId] || []).map((label,index)=>{const image=formData.galleryImages?.[index];return <div key={index} className="flex gap-3 items-center border rounded-xl p-3">{image && <img alt={label} className="w-16 h-16 rounded-lg object-cover" src={typeof image==="string"?image:image.url}/>}<div className="flex-1 min-w-0"><p className="text-sm font-medium">{label}</p><label className="block mt-2 text-purple-700 font-semibold text-sm cursor-pointer">{mediaBusy?"Uploading…":"Choose or replace photo"}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={mediaBusy} onChange={async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;setMediaBusy(true);try{const result=await uploadImage(file,"GALLERY");setFormData(prev=>{const images=[...(prev.galleryImages||[])];while(images.length<=index)images.push("");images[index]=result.url;return {...prev,galleryImages:images};});toast.success("Photo updated");}catch(err){toast.error(err instanceof Error?err.message:"Upload failed");}finally{setMediaBusy(false);}}}/></label></div></div>})}</div><label className="block rounded-xl bg-purple-700 text-white p-3 text-center cursor-pointer">{mediaBusy?"Uploading…":"Upload gallery photos"}<input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={mediaBusy} onChange={async e=>{const files=Array.from((e.currentTarget as HTMLInputElement).files ?? []);e.currentTarget.value="";if(!files.length)return;setMediaBusy(true);try{for(const file of files){const result=await uploadImage(file,"GALLERY");setFormData(prev=>({...prev,galleryImages:[...(prev.galleryImages||[]),result.url]}));}toast.success("Gallery updated");}catch(err){toast.error(err instanceof Error?err.message:"Upload failed");}finally{setMediaBusy(false);}}}/></label><GalleryManager /></>}
                {wizardStep===4 && <ThemeCustomizer />}
                {wizardStep===5 && <MusicSettings uploading={mediaBusy} onUpload={async file=>{setMediaBusy(true);try{return (await uploadImage(file,"MUSIC")).url;}finally{setMediaBusy(false);}}} />}
                {wizardStep===6 && <RSVPContact />}
                {wizardStep===7 && <CountdownSettings />}
                {wizardStep===8 && <SEOSettings />}
                {wizardStep===9 && <div className="rounded-xl border p-4 space-y-3"><h2 className="font-semibold">Review your invitation</h2><p className="text-sm">Check names, dates, venue and photos before publishing.</p><button type="button" className="w-full rounded-xl bg-purple-100 text-purple-800 p-3 font-semibold" onClick={()=>{setCompactTab("preview");setIsPreviewMode(true);}}>Open live preview</button></div>}
              </div>
            </div>

            {/* Sidebar Actions */}
            <div className="p-3 lg:p-5 shrink-0 border-t border-gray-100 bg-white" style={{paddingBottom:"max(12px, env(safe-area-inset-bottom))"}}>
               <div className="flex gap-2 mb-2"><button type="button" disabled={wizardStep===0||mediaBusy} onClick={()=>setWizardStep(i=>Math.max(0,i-1))} className="flex-1 border rounded-xl p-3 text-sm disabled:opacity-40">Previous</button><button type="button" disabled={wizardStep===9||mediaBusy} onClick={()=>setWizardStep(i=>Math.min(9,i+1))} className="flex-1 bg-purple-700 text-white rounded-xl p-3 text-sm disabled:opacity-40">Next step</button></div>
               <div className="flex gap-2">
                 <button
                   onClick={handleSaveDraft}
                   disabled={isSavingDraft || mediaBusy}
                   className="flex-1 py-3 px-4 rounded-xl border border-gray-200 text-[10px] font-bold uppercase tracking-widest hover:bg-gray-50 transition-all flex items-center justify-center gap-2"
                 >
                   {isSavingDraft ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                   Save
                 </button>
                 
                 {formData.status === 'live' ? (
                    hasUnpublishedChanges ? (
                      <button
                        onClick={() => setShowRedeployModal(true)}
                        disabled={isSaving || isCheckingPayment || mediaBusy}
                        className="flex-[2] py-3 px-4 rounded-xl bg-editorial-ink text-white text-[10px] font-bold uppercase tracking-widest hover:bg-black transition-all shadow-lg flex items-center justify-center gap-2"
                      >
                        {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5 text-editorial-accent" />}
                        Redeploy (₹99)
                      </button>
                    ) : (
                      <button
                        disabled
                        className="flex-[2] py-3 px-4 rounded-xl bg-green-50 text-green-600 border border-green-200 text-[10px] font-bold uppercase tracking-widest flex items-center justify-center gap-2 cursor-default"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Live
                      </button>
                    )
                  ) : (
                    <button
                      onClick={() => handleSave()}
                      disabled={isSaving || isCheckingPayment || mediaBusy}
                      className="flex-[2] py-3 px-4 rounded-xl bg-purple-600 text-white text-[10px] font-bold uppercase tracking-widest hover:bg-purple-700 transition-all shadow-lg shadow-purple-200 flex items-center justify-center gap-2"
                    >
                      {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5" />}
                      Publish Live
                    </button>
                  )}
               </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* ── Main Workspace ── */}
      <main className={`${compactTab === "preview" || isPreviewMode ? "flex" : "hidden lg:flex"} min-w-0 min-h-0 flex-col bg-gray-50/50 relative overflow-hidden`}>
        <header className="bg-white border-b border-gray-100 z-40 shrink-0">
          <div className="max-w-7xl mx-auto px-2 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="hidden 2xl:flex min-w-0 items-center gap-3 px-3 py-2 bg-gray-50 rounded-xl border border-gray-100 group cursor-default">
                <Globe className="w-4 h-4 text-gray-400 group-hover:text-purple-600 transition-colors" />
                <div className="flex flex-col">
                   <span className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter leading-none mb-0.5">Live Preview URL</span>
                   <span className="text-xs font-mono text-gray-600">/invitation/{siteSlug}</span>
                </div>
              </div>

              <div className="hidden xl:block h-6 w-px bg-gray-200" />

              <div className="flex items-center bg-gray-100/50 p-1 rounded-xl border border-gray-100">
                {(["desktop", "tablet", "mobile"] as const).map((d) => {
                  const Icon = d === "desktop" ? Monitor : d === "tablet" ? Tablet : Smartphone;
                  return (
                    <button
                      key={d}
                      onClick={() => setViewDevice(d)}
                      className={`px-2 sm:px-3 py-2 min-h-10 rounded-lg transition-all flex items-center gap-2 ${
                        viewDevice === d
                          ? "bg-white shadow-md shadow-gray-200/50 text-purple-600"
                          : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[10px] font-bold uppercase tracking-widest hidden lg:block">{d}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-2">
               <div className="flex items-center gap-1">
                  <button
                    onClick={() => setIsPreviewMode(!isPreviewMode)}
                    className="p-2.5 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-xl transition-all"
                    title={isPreviewMode ? "Exit Fullscreen" : "Fullscreen Preview"}
                  >
                    {isPreviewMode ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
                  </button>
                  <button
                    onClick={openNewTab}
                    className="p-2.5 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-xl transition-all"
                    title="Open Live Site"
                  >
                    <ExternalLink className="w-5 h-5" />
                  </button>
               </div>
               
               <div className="hidden xl:block h-6 w-px bg-gray-200" />

               {formData.status === 'live' ? (
                  hasUnpublishedChanges ? (
                    <button
                      onClick={() => setShowRedeployModal(true)}
                      disabled={isSaving || isCheckingPayment || mediaBusy}
                      className="bg-editorial-ink text-white px-3 sm:px-5 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-black transition-all shadow-lg disabled:opacity-50 flex items-center gap-2"
                    >
                      {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4 text-editorial-accent" />}
                      Redeploy
                    </button>
                  ) : (
                    <button
                      disabled
                      className="bg-green-50 text-green-600 px-3 sm:px-5 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-widest border border-green-200 flex items-center gap-2 cursor-default"
                    >
                      <Check className="w-4 h-4" />
                      Website Live
                    </button>
                  )
               ) : (
                <button
                   onClick={() => handleSave()}
                   disabled={isSaving || isCheckingPayment || mediaBusy}
                   className="bg-purple-600 text-white px-3 sm:px-5 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-purple-700 transition-all shadow-lg shadow-purple-200 disabled:opacity-50 flex items-center gap-2"
                 >
                   {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
                   Publish Now
                 </button>
               )}
            </div>
          </div>
        </header>

        {/* Live Preview Container */}
        <div className="flex-1 min-h-0 min-w-0 overflow-auto scrollbar-hide relative pt-2 lg:pt-6 pb-4 px-1 sm:px-3 flex justify-center items-start bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:24px_24px]">
          <motion.div
            layout
            key={viewDevice}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            style={{
              width: deviceWidths[viewDevice],
              maxWidth: "100%",
              height: "100%",
              minHeight: 0,
            }}
            className={`bg-white shadow-2xl overflow-hidden relative transition-all duration-500 origin-top rounded-none sm:rounded-xl border border-editorial-border/30 mx-auto ${deviceContainerClasses[viewDevice]}`}
          >
            <div className="w-full h-full min-w-0 overflow-y-auto overflow-x-hidden custom-scrollbar bg-white">
              {templateConfig?.component ? (
                <templateConfig.component
                  {...formData}
                  draftData={formData}
                  date={formData.weddingDate}
                  venue={formData.location}
                  isEditable={true}
                  onUnlock={() => handleSave()}
                  onEditImage={(target: string, index?: number) => {
                    if (target === "cover") {
                      openImageEditor("cover", formData.coverImage || null);
                    } else if (target === "gallery" && typeof index === "number") {
                      openImageEditor("gallery", (formData.galleryImages?.[index] as string) || null, index);
                    } else if (target === "event" && typeof index === "number") {
                      openImageEditor("event", formData.events?.[index]?.image || null, index);
                    }
                  } }
                />
              ) : (
                <div className="flex items-center justify-center h-full text-gray-400 font-serif italic">
                  Template Loading...
                </div>
              )}
            </div>

            {/* Draft watermark */}
            <div className="absolute inset-0 pointer-events-none select-none z-50">
              <div className="absolute inset-x-0 bottom-10 flex justify-center">
                <div className="bg-editorial-ink/10 backdrop-blur-md px-6 py-2 rounded-full border border-editorial-ink/5">
                  <span className="text-[10px] font-bold uppercase tracking-[0.4em] text-editorial-ink opacity-30">
                    Wedding Invitation Cinematic Draft
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      {/* ── Exit Preview Button ── */}
      <AnimatePresence>
        {isPreviewMode && (
          <motion.button
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            onClick={() => setIsPreviewMode(false)}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-white/80 backdrop-blur-xl border border-editorial-border px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 z-50 hover:bg-white hover:scale-105 transition-all group"
          >
            <X className="w-4 h-4 text-editorial-accent group-hover:rotate-90 transition-transform" />
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-editorial-ink">Exit Preview</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* ── Image Editor Modal ── */}
      {imageEditorConfig.isOpen && (
        <ImageEditorModal
          image={imageEditorConfig.image}
          aspect={imageEditorConfig.aspect}
          onClose={() => setImageEditorConfig({ ...imageEditorConfig, isOpen: false })}
          onSave={handleImageEditorSave}
        />
      )}

      {/* ── Pricing Modal ── */}
      <AnimatePresence>
        {showPricingModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isProcessingPayment && setShowPricingModal(false)}
              className="absolute inset-0 bg-editorial-ink/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={`w-full max-w-md rounded-3xl shadow-2xl relative max-h-[90dvh] overflow-y-auto p-4 sm:p-8 ${
                formData.template === 'south-india' 
                  ? 'bg-[#fefcf7] border-2 border-[#d4af37]/30 shadow-[#d4af37]/20' 
                  : 'bg-white'
              }`}
            >
              {formData.template === 'south-india' && (
                <>
                  <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-transparent via-[#d4af37] to-transparent" />
                  <div className="absolute top-0 left-0 w-24 h-24 bg-[#d4af37]/5 rounded-br-full -translate-x-10 -translate-y-10" />
                  <div className="absolute bottom-0 right-0 w-32 h-32 bg-[#d4af37]/5 rounded-tl-full translate-x-12 translate-y-12" />
                </>
              )}
              <button
                onClick={() => setShowPricingModal(false)}
                disabled={isProcessingPayment}
                className={`absolute top-6 right-6 p-2 rounded-full transition-colors ${
                  formData.template === 'south-india' ? 'hover:bg-[#d4af37]/10' : 'hover:bg-neutral-100'
                }`}
              >
                <X className={`w-5 h-5 ${formData.template === 'south-india' ? 'text-[#d4af37]' : 'text-editorial-muted'}`} />
              </button>

              <div className="text-center mb-10">
                <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6 ${
                  formData.template === 'south-india' ? 'bg-[#d4af37]/10' : 'bg-editorial-accent/10'
                }`}>
                  {formData.template === 'south-india' ? (
                    <Crown className="w-8 h-8 text-[#d4af37]" />
                  ) : (
                    <Rocket className="w-8 h-8 text-editorial-accent" />
                  )}
                </div>
                <h2 className={`text-3xl font-serif italic mb-2 ${
                  formData.template === 'south-india' ? 'text-purple-900' : ''
                }`}>
                  {formData.template === 'south-india' ? 'Unlock South India Royal Invitation' : 'Publish Your Story'}
                </h2>
                <p className="text-xs uppercase tracking-widest text-editorial-muted">{templateConfig?.name} Template</p>
                <div className="flex items-center justify-center gap-2 mt-4">
                  <span className={`text-4xl font-serif font-bold ${
                    formData.template === 'south-india' ? 'text-[#d4af37]' : 'text-editorial-ink'
                  }`}>
                    ₹{displayedPublishPrice}
                  </span>
                  <span className="text-xs uppercase tracking-widest font-bold text-editorial-muted">One-time</span>
                </div>
              </div>

              <div className="space-y-4 mb-10">
                {(formData.template === 'south-india' 
                  ? [
                      "Full template editing",
                      "Unlimited image uploads",
                      "RSVP management",
                      "Custom music & Event sections",
                      "Mobile optimized invitation",
                      "Shareable live link",
                      "Pay once, valid forever"
                    ]
                  : [
                    `Up to ${calculateFreeViews(displayedPublishPrice)} views included`,
                    "Beautiful live website",
                    "Shareable link",
                    "WhatsApp sharing",
                    "Pay once, valid forever",
                  ]).map((item, i) => (
                  <div key={i} className="flex items-center gap-4 text-xs font-medium text-editorial-secondary">
                    <CheckCircle2 className={`w-4 h-4 shrink-0 ${
                      formData.template === 'south-india' ? 'text-[#d4af37]' : 'text-green-500'
                    }`} />
                    <span className={formData.template === 'south-india' ? 'text-purple-900/80' : ''}>{item}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-4">
                <button
                  onClick={handlePaymentAndPublish}
                  disabled={isProcessingPayment}
                  className={`w-full py-4 rounded-2xl text-[11px] font-bold uppercase tracking-[0.2em] shadow-xl transition-all flex items-center justify-center gap-2 ${
                    formData.template === 'south-india'
                      ? 'bg-gradient-to-r from-[#d4af37] via-[#b8860b] to-[#d4af37] text-white hover:brightness-110 shadow-[#d4af37]/20 bg-[length:200%_auto] animate-shimmer'
                      : 'bg-editorial-ink text-white hover:bg-black'
                  }`}
                >
                  {isProcessingPayment ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {isProcessingPayment
                    ? "Processing..."
                    : `Pay ₹${displayedPublishPrice} & Publish`}
                </button>
                <p className="text-[9px] text-center text-editorial-muted font-medium uppercase tracking-widest bg-editorial-bg py-2 rounded-lg border border-editorial-border/40">
                  AFTER {calculateFreeViews(displayedPublishPrice)} VIEWS, TOP UP{" "}
                  <span className="text-editorial-ink font-bold">₹99</span> TO GET{" "}
                  <span className="text-editorial-ink font-bold">1000 MORE VIEWS</span>
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Redeploy Modal ── */}
      <AnimatePresence>
        {showRedeployModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isProcessingPayment && setShowRedeployModal(false)}
              className="absolute inset-0 bg-editorial-ink/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl relative max-h-[90dvh] overflow-y-auto p-4 sm:p-8"
            >
              <button
                onClick={() => setShowRedeployModal(false)}
                disabled={isProcessingPayment}
                className="absolute top-6 right-6 p-2 hover:bg-neutral-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-editorial-muted" />
              </button>

              <div className="text-center mb-10">
                <div className="w-16 h-16 bg-editorial-accent/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
                  <Rocket className="w-8 h-8 text-editorial-accent" />
                </div>
                <h2 className="text-3xl font-serif italic mb-2">Publish Your Updates</h2>
                <p className="text-xs uppercase tracking-widest text-editorial-muted">
                  Your invitation has unpublished changes.
                </p>
                <div className="flex items-center justify-center gap-2 mt-4">
                  <span className="text-4xl font-serif font-bold text-editorial-ink">₹99</span>
                  <span className="text-xs uppercase tracking-widest font-bold text-editorial-muted text-left">
                    Redeploy Fee
                    <br />
                    ONE-TIME
                  </span>
                </div>
              </div>

              <div className="space-y-4 mb-10">
                {[
                  "Update live website",
                  "Sync new images & gallery",
                  "Sync text & location changes",
                  "Fast CDN cache refresh",
                  "Keep same invitation link",
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-4 text-xs font-medium text-editorial-secondary">
                    <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-4">
                <button
                  onClick={handleRedeploy}
                  disabled={isProcessingPayment}
                  className="w-full bg-editorial-ink text-white py-5 rounded-2xl text-[11px] font-bold uppercase tracking-[0.2em] shadow-2xl hover:bg-black transition-all flex items-center justify-center gap-3 group"
                >
                  {isProcessingPayment ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Check className="w-5 h-5 group-hover:scale-110 transition-transform text-editorial-accent" />
                  )}
                  <span className="relative z-10">{isProcessingPayment ? "Processing..." : `PAY ₹99 & REDEPLOY`}</span>
                </button>
                <div className="mt-4 text-center">
                  <p className="text-[10px] text-editorial-muted font-medium uppercase tracking-[0.1em]">
                    Your changes will go live immediately after payment
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Final Success Modal ── */}
      <AnimatePresence>
        {showFinalSuccessModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-editorial-ink/70 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl relative max-h-[90dvh] overflow-y-auto p-4 sm:p-10"
            >
              <div className="text-center mb-10">
                <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-6 border border-green-100">
                  <CheckCircle2 className="w-10 h-10 text-green-500" />
                </div>
                <h2 className="text-3xl font-serif italic mb-2">Your Story is Live! 🎉</h2>
                <p className="text-xs uppercase tracking-[0.2em] font-bold text-green-600">Payment successful</p>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-editorial-muted mb-3 block">
                    Live Link
                  </label>
                  <div className="flex items-center gap-2 p-5 bg-editorial-bg border border-editorial-border rounded-2xl">
                    <span className="text-xs font-mono text-editorial-ink truncate flex-1 font-medium">
                      {window.location.origin}/invitation/{publishedInviteId || siteSlug}
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(
                          `${window.location.origin}/invitation/${publishedInviteId || siteSlug}`
                        );
                        toast.success("Link copied!");
                      }}
                      className="p-2 hover:bg-white rounded-lg transition-all shadow-sm border border-transparent hover:border-editorial-border"
                    >
                      <Copy className="w-4 h-4 text-editorial-accent" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  <button
                    onClick={() => window.open(`/invitation/${publishedInviteId || siteSlug}`, "_blank")}
                    className="flex items-center justify-center gap-3 py-4 bg-editorial-ink text-white rounded-2xl text-[10px] font-bold uppercase tracking-widest hover:bg-black transition-all shadow-lg"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Visit Live story
                  </button>
                  <button
                    onClick={() => {
                      const text = `Join us for our special day! ❤️ View our cinematic story here: ${window.location.origin}/invitation/${publishedInviteId || siteSlug}`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
                    }}
                    className="flex items-center justify-center gap-3 py-4 bg-[#25D366] text-white rounded-2xl text-[10px] font-bold uppercase tracking-widest hover:opacity-90 transition-all shadow-lg"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Share on WhatsApp
                  </button>
                </div>

                <button
                  onClick={() => setShowFinalSuccessModal(false)}
                  className="w-full text-[10px] font-bold uppercase tracking-widest text-editorial-muted hover:text-editorial-ink pt-4 transition-colors"
                >
                  Close & continue editing
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Share / Success Modal ── */}
      <AnimatePresence>
        {showShareModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowShareModal(false)}
              className="absolute inset-0 bg-editorial-ink/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-3xl shadow-2xl p-8 max-w-md w-full relative z-10 overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-editorial-accent" />

              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-green-100">
                  <CheckCircle2 className="w-8 h-8 text-green-500" />
                </div>
                <h2 className="text-3xl font-serif italic mb-2">Story Published!</h2>
                <p className="text-editorial-muted text-sm uppercase tracking-widest font-bold">
                  Your cinematic story is live
                </p>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-editorial-muted mb-2 block">
                    Your Exclusive Link
                  </label>
                  <div className="flex items-center gap-2 p-4 bg-editorial-bg border border-editorial-border rounded-2xl">
                    <span className="text-xs font-mono text-editorial-ink truncate flex-1">
                      {window.location.origin}/invitation/{publishedInviteId || siteSlug}
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(
                          `${window.location.origin}/invitation/${publishedInviteId || siteSlug}`
                        );
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className="p-2 hover:bg-white rounded-lg transition-all"
                    >
                      {copied ? (
                        <Check className="w-4 h-4 text-green-500" />
                      ) : (
                        <Copy className="w-4 h-4 text-editorial-accent" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <button
                    onClick={() => window.open(`/invitation/${publishedInviteId || siteSlug}`, "_blank")}
                    className="flex items-center justify-center gap-2 py-3 border border-editorial-border rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-editorial-bg transition-all"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Visit Live Story
                  </button>
                  <button
                    onClick={() => {
                      const text = `Join us for our ${isHousewarming ? "Housewarming" : "Wedding"}! ❤️ View our cinematic story here: ${window.location.origin}/invitation/${publishedInviteId || siteSlug}`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
                    }}
                    className="flex items-center justify-center gap-2 py-3 bg-[#25D366] text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:opacity-90 transition-all shadow-md"
                  >
                    <Send className="w-3.5 h-3.5" />
                    WhatsApp
                  </button>
                </div>

                <button
                  onClick={() => setShowShareModal(false)}
                  className="w-full text-[10px] font-bold uppercase tracking-tighter text-editorial-muted hover:text-editorial-ink pt-4"
                >
                  Close & Continue Editing
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
