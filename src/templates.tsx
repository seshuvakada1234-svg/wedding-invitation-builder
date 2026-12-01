import TamilTempleTemplate from "./components/templates/TamilTempleTemplate";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState, useEffect } from "react";
import { motion } from "motion/react";
import IndianRoyalWeddingTemplate from "./components/templates/IndianRoyalWeddingTemplate";
import KeralaRevealTemplate from "./components/templates/KeralaRevealTemplate";
import SouthIndianHousewarmingTemplate from "./components/templates/SouthIndianHousewarmingTemplate";
import SouthIndiaTemplate from "./components/templates/SouthIndiaTemplate";
import RoyalEmeraldTemplate from "./components/templates/RoyalEmeraldTemplate";
import RoyalHeritageTemplate from "./components/templates/RoyalHeritageTemplate";
import RoyalRajasthaniTemplate from "./components/templates/RoyalRajasthaniTemplate";
import { WeddingEvent } from "./types";
import { calculateFreeViews } from "./lib/pricing";

// Helper for horizontal scroll check
const useHorizontalScroll = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [canScroll, setCanScroll] = useState(false);
  
  useEffect(() => {
    const check = () => {
      if (ref.current) {
        setCanScroll(ref.current.scrollWidth > ref.current.clientWidth);
      }
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  return { ref, canScroll };
};

// Basic Template Placeholders

export interface TemplateConfig {
  id: string;
  name: string;
  publishPrice?: number;
  category?: 'classic' | 'premium' | 'modern';
  thumbnail: string;
  previewImage: string;
  component: React.ComponentType<{
    brideName: string;
    groomName: string;
    date: string;
    venue: string;
    venueAddress?: string;
    venueCity?: string;
    googleMapsLink?: string;
    googleMapsEmbedUrl?: string;
    coverImage?: string;
    events: WeddingEvent[];
    galleryImages: string[];
    phone?: string;
    whatsapp?: string;
    story?: string;
    enable3D?: boolean;
    enableEnvelope?: boolean;
    [key: string]: any;
  }>;
}

export const templates: TemplateConfig[] = [
  { id:"tamil-temple", name:"Tamil Temple Cinematic Wedding", category:"premium", publishPrice:1499, thumbnail:"/tamil-temple.svg", previewImage:"/tamil-temple.svg", component:TamilTempleTemplate },
  {
    id: "royal-emerald",
    name: "Royal Emerald Invitation",
    category: "premium",
    publishPrice: 1499,
    thumbnail: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
    previewImage: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(12).jpg",
    component: RoyalEmeraldTemplate as any,
  },
  {
    id: "royal-wedding",
    name: "Indian Royal Wedding",
    category: "classic",
    thumbnail: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
    previewImage: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(9).jpg",
    component: IndianRoyalWeddingTemplate,
  },
  {
    id: "kerala-envelope-reveal",
    name: "Kerala Envelope Reveal",
    category: "premium",
    thumbnail: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(10).jpg",
    previewImage: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(11).jpg",
    component: KeralaRevealTemplate,
  },
  {
    id: "housewarming-south",
    name: "South Indian Housewarming",
    category: "premium",
    thumbnail: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(12).jpg",
    previewImage: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
    component: SouthIndianHousewarmingTemplate,
  },
  {
    id: "south-india",
    name: "South India Royal Lavender",
    category: "premium",
    thumbnail: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(9).jpg",
    previewImage: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(10).jpg",
    component: SouthIndiaTemplate,
  },
  {
    id: "royal-heritage",
    name: "Royal Heritage Wedding Invitation",
    category: "premium",
    publishPrice: 1499,
    thumbnail: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
    previewImage: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(9).jpg",
    component: RoyalHeritageTemplate as any,
  },
  {
    id: "royal-rajasthani",
    name: "Royal Rajasthani Grandeur",
    category: "premium",
    publishPrice: 1499,
    thumbnail: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(8).jpg",
    previewImage: "https://pub-4955b83e8ada4ae98b612bd6113cdc4c.r2.dev/download%20(9).jpg",
    component: RoyalRajasthaniTemplate as any,
  }
];

export const getTemplateById = (id: string) => templates.find(t => t.id === id);
