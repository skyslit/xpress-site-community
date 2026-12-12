import {
  AlbumIcon,
  CircleIcon,
  FileTextIcon,
  Grid2X2Icon,
  HelpCircleIcon,
  ImageIcon,
  ImagesIcon,
  LayersIcon,
  LayoutGridIcon,
  MessageCircleIcon,
  PuzzleIcon,
  ScanIcon,
  TabletIcon,
  TextIcon,
  TimerIcon,
} from 'lucide-react'
import type { ComponentType } from 'react'
import type { BlockMeta, EditorBlock } from './types'
import { getDefaultExpiryAt } from './countdown-expiry-utils'

const BLOCK_DEFAULTS: Record<string, () => Record<string, unknown>> = {
  hero: () => ({
    headline: 'Welcome to Our Store',
    subtext: 'Discover amazing products and services',
    imageId: null,
    buttonText: 'Shop Now',
    buttonAction: null,
    marginTop: 0,
    marginBottom: 0,
  }),
  'hero-carousal': () => ({
    slides: [
      {
        headline: 'The kind of bold title that grabs everyone’s attention.',
        description:
          'This is where you tell your story in a few punchy sentences. Make it sound as good as your products look, then link them straight to your shop.',
        imageId: null,
        buttonText: 'Shop Now',
        buttonAction: null,
      },
      {
        headline: 'A headline so good they can’t help but click.',
        description:
          'Use this slide to highlight your best-seller or a limited-time offer that moves the needle.',
        imageId: null,
        buttonText: 'Shop Now',
        buttonAction: null,
      },
    ],
    marginTop: 0,
    marginBottom: 0,
  }),
  'featured-categories': () => ({
    title: 'Featured Categories',
    categoryIds: [] as string[],
    marginTop: 0,
    marginBottom: 0,
  }),
  'featured-products': () => ({
    title: 'Featured Products',
    productIds: [] as string[],
    marginTop: 0,
    marginBottom: 0,
  }),
  'simple-grid-collage': () => ({
    title: 'Shop Favorite Collections',
    subtitle:
      "Find exactly what you're looking for with our curated collections, organized for easy browsing.",
    items: [
      {
        id: 'collage-default-1',
        imageId: null,
        headline: 'The New Arrivals',
        subheading:
          'This is the perfect spot to rotate seasonal drops, new arrivals, or exclusive limited editions.',
        buttonText: 'Explore',
        buttonAction: null,
      },
      {
        id: 'collage-default-2',
        imageId: null,
        headline: 'The Signature Line',
        subheading:
          "Use this space to highlight your most popular items or a curated set that defines your brand's identity.",
        buttonText: 'Explore',
        buttonAction: null,
      },
      {
        id: 'collage-default-3',
        imageId: null,
        headline: 'The Limited Edition',
        subheading:
          'Group your core essentials here so new visitors know exactly where to start their journey.',
        buttonText: 'Explore',
        buttonAction: null,
      },
    ],
    marginTop: 0,
    marginBottom: 0,
  }),
  'full-width-spotlight': () => ({
    imageId: null,
    headline: 'Beyond the basics.',
    subheading:
      'Highlight your best work in one place so your visitors can find exactly what they need.',
    buttonText: 'Explore',
    buttonAction: null,
    marginTop: 0,
    marginBottom: 0,
  }),
  'split-spotlight': () => ({
    imageId: null,
    overline: 'BRAND NEW',
    headline: 'The Collective',
    subheading:
      'Explain the exclusivity of the drop, whether it’s a limited run or a new seasonal color.',
    buttonText: 'Shop Now',
    buttonAction: null,
    marginTop: 0,
    marginBottom: 0,
  }),
  'side-by-side-spotlight': () => ({
    items: [
      {
        id: 'side-spotlight-1',
        imageId: null,
        headline: 'Timeless classics',
        subheading: 'Our special collections',
        buttonText: 'Explore',
        buttonAction: null,
      },
      {
        id: 'side-spotlight-2',
        imageId: null,
        headline: 'Latest addition',
        subheading: 'For the trend seekers',
        buttonText: 'Explore',
        buttonAction: null,
      },
    ],
    marginTop: 0,
    marginBottom: 0,
  }),
  'simple-category-bubbles': () => ({
    title: 'Shop By Category',
    subtitle:
      'Browse our collections by categories that help you find your next favorite piece in seconds.',
    categoryIds: [] as string[],
    categoryImageOverrides: {},
    marginTop: 0,
    marginBottom: 0,
  }),
  'simple-statement': () => ({
    statement:
      'We believe in products that stand the test of time. From the materials we source to the hands that build them, everything we do is rooted in a commitment to quality you can feel.',
    attribution: 'A brand built on transparency and trust. — 100% made in India.',
    marginTop: 0,
    marginBottom: 0,
  }),
  'simple-title-description': () => ({
    title: 'Established in 1998',
    description:
      'We started with a simple goal: to create the things we couldn’t find elsewhere. Today, we focus on functional design and premium quality, so you can focus on what matters most.',
    marginTop: 0,
    marginBottom: 0,
  }),
  'split-info-section': () => ({
    imageId: null,
    overline: 'ABOUT US',
    headline: 'Established in 1998, The idea that started it all.',
    description:
      'Whether it’s sustainability, innovation, or timeless design, use these few sentences to explain the values that drive every decision you make for your shop.',
    marginTop: 0,
    marginBottom: 0,
  }),
  'focused-testimonial': () => ({
    testimonials: [
      {
        id: 'testimonial-default-1',
        quote:
          'I’ve tried several alternatives, but the quality here is on a completely different level. You can tell that every detail was considered, from the materials to the way it was packaged. It’s rare to find a brand that actually delivers on its promises, but this is definitely one of them.',
        attribution: 'Nikitha Hari',
        rating: 5,
      },
      {
        id: 'testimonial-default-2',
        quote:
          'The perfect blend of form and function. It’s exactly what I was looking for and has quickly become a staple in my daily routine. Highly recommended for anyone who values true craftsmanship.',
        attribution: 'Sidharth Ravi',
        rating: 5,
      },
    ],
    marginTop: 0,
    marginBottom: 0,
  }),
  'logo-carousal': () => ({
    logos: [] as { id: string; imageId: string | null }[],
    marginTop: 0,
    marginBottom: 0,
  }),
  'faq-section': () => ({
    title: 'Frequently Asked',
    items: [
      {
        id: 'faq-default-0',
        question: 'Is there a shipping fee?',
        answer:
          'Shipping availability and rates are shown at checkout based on your delivery address. Shipping is free for orders above ₹500.',
      },
      {
        id: 'faq-default-1',
        question: 'How long will it take to receive my order?',
        answer:
          'Delivery times vary by destination. Most orders arrive within 5–10 business days after dispatch. You will receive tracking details once your order ships.',
      },
      {
        id: 'faq-default-2',
        question: 'How do I return a product?',
        answer:
          'Start a return from your order confirmation email or account page within 30 days of delivery. Items must be unused and in original packaging.',
      },
      {
        id: 'faq-default-3',
        question: 'How long will it take to receive my refund?',
        answer:
          'Refunds are processed within 5–7 business days after we receive and inspect your return. The funds may take a few extra days to appear on your statement.',
      },
    ],
    marginTop: 0,
    marginBottom: 0,
  }),
  'infinite-scrolling-text': () => ({
    phrases: [
      { id: 'phrase-default-0', text: '🚚 Free shipping above ₹500' },
      { id: 'phrase-default-1', text: '📦 Effortless 30-day returns' },
      { id: 'phrase-default-2', text: '⚡️ Dispatch within 24 hours' },
      { id: 'phrase-default-3', text: '🌿 Sustainability focused' },
    ],
    marginTop: 0,
    marginBottom: 0,
  }),
  'classic-event-countdown': () => ({
    title: 'Sale Ends In:',
    expiryAt: getDefaultExpiryAt(),
    buttonText: 'Shop Now',
    buttonAction: null,
    backgroundColor: '#6d1f28',
    marginTop: 0,
    marginBottom: 0,
  }),
  'template-block': () => ({
    customData: {},
  }),
  'modern-event-countdown': () => ({
    subtext: 'Shop before it ends:',
    title: 'Summer Sale Is On!',
    expiryAt: getDefaultExpiryAt(),
    buttonText: 'Shop Now',
    buttonAction: null,
    backgroundColor: '#000000',
    marginTop: 0,
    marginBottom: 0,
  }),
}

export const getDefaultBlockData = (type: string): Record<string, unknown> =>
  BLOCK_DEFAULTS[type]?.() ?? {}


type BlockComponent = ComponentType<{ block: EditorBlock }>

type RegistryEntry = {
  component: BlockComponent
  meta: BlockMeta
}

const registeredBlocks: Record<string, RegistryEntry> = {}

export function registerBlock(
  id: string,
  component: BlockComponent,
  meta: BlockMeta,
) {
  registeredBlocks[id] = { component, meta }
}

export function getRegisteredBlock(id: string) {
  return registeredBlocks[id] ?? null
}

export function getRegisteredBlockMeta(id: string) {
  return registeredBlocks[id]?.meta ?? null
}

export const CATALOGUE_CATEGORIES = [
  {
    name: 'Hero section & banners',
    description:
      'These sections can be used at the top of the page to highlight your most important content.',
    items: ['hero', 'hero-carousal'],
  },
  {
    name: 'Featured Blocks',
    description:
      'These sections help you feature your products or categories in different styles.',
    items: [
      'featured-products',
      'featured-categories',
      'simple-grid-collage',
      'side-by-side-spotlight',
      'full-width-spotlight',
      'split-spotlight',
      'simple-category-bubbles',
    ],
  },
  {
    name: 'Brand Story & Info',
    description: 'Share your brand story and supporting information.',
    items: ['simple-statement', 'simple-title-description', 'split-info-section'],
  },
  {
    name: 'Campaign & Promotions',
    description: 'Promote sales, events, and time-sensitive offers.',
    items: [
      'infinite-scrolling-text',
      'classic-event-countdown',
      'modern-event-countdown',
    ],
  },
  {
    name: 'Trust & Social Proofs',
    description: 'Build trust with testimonials, logos, and FAQs.',
    items: ['focused-testimonial', 'logo-carousal', 'faq-section'],
  },
] as const

export const BLOCK_META: Record<string, BlockMeta> = {
  hero: { title: 'Standard Hero', description: 'Large banner with headline and CTA', icon: ImageIcon },
  'hero-carousal': {
    title: 'Carousal Hero',
    description: 'Rotating hero slides with headline, description and CTA',
    icon: ImagesIcon,
  },
  'featured-categories': {
    title: 'Featured Category Grid',
    description: 'Display featured product collections',
    icon: AlbumIcon,
  },
  'featured-products': {
    title: 'Featured Product Grid',
    description: 'Display featured products grid',
    icon: Grid2X2Icon,
  },
  'simple-grid-collage': {
    title: 'Grid Collage',
    description: 'Image collage grid with headline overlays',
    icon: LayoutGridIcon,
  },
  'full-width-spotlight': {
    title: 'Full Width Spotlight',
    description: 'Full-width image banner with headline and CTA',
    icon: ScanIcon,
  },
  'split-spotlight': {
    title: 'Split Spotlight',
    description: 'Split image and text spotlight with CTA',
    icon: TabletIcon,
  },
  'side-by-side-spotlight': {
    title: 'Side by Side Spotlight',
    description: 'Two image spotlights side by side with CTAs',
    icon: AlbumIcon,
  },
  'simple-category-bubbles': {
    title: 'Simple Category Bubbles',
    description: 'Circular category bubbles in a grid',
    icon: CircleIcon,
  },
  'simple-statement': {
    title: 'Simple Statement',
    description: 'Centered brand statement with attribution line',
    icon: TextIcon,
  },
  'simple-title-description': {
    title: 'Simple Title & Description',
    description: 'Large centered title with description text',
    icon: FileTextIcon,
  },
  'split-info-section': {
    title: 'Split Info Section With Image',
    description: 'Split image and about text, no CTA',
    icon: LayersIcon,
  },
  'focused-testimonial': {
    title: 'Focused Testimonial',
    description: 'Centered testimonial carousel with star rating',
    icon: MessageCircleIcon,
  },
  'logo-carousal': {
    title: 'Logo Carousal',
    description: 'Auto-scrolling partner logo marquee',
    icon: AlbumIcon,
  },
  'faq-section': {
    title: 'FAQ Section',
    description: 'Accordion FAQ with editable questions and answers',
    icon: HelpCircleIcon,
  },
  'infinite-scrolling-text': {
    title: 'Infinite Scrolling Text',
    description: 'Marquee banner with promotional messages',
    icon: TextIcon,
  },
  'classic-event-countdown': {
    title: 'Classic Event Countdown',
    description: 'Flip-clock countdown banner with CTA',
    icon: TimerIcon,
  },
  'modern-event-countdown': {
    title: 'Modern Event Countdown',
    description: 'Split layout countdown with subtext and box timer',
    icon: TimerIcon,
  },
  'template-block': {
    title: 'Template block',
    description: 'A block defined by the site template',
    icon: PuzzleIcon,
  },
}
