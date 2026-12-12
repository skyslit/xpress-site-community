import classicCategoryGrid from '@/assets/images/block-previews/classic-category-grid.webp'
import classicEventCountdown from '@/assets/images/block-previews/classic-event-countdown.webp'
import classicHero from '@/assets/images/block-previews/classic-hero.webp'
import classicProductRid from '@/assets/images/block-previews/classic-product-rid.webp'
import faqSection from '@/assets/images/block-previews/faq-section.webp'
import focusedTestimonial from '@/assets/images/block-previews/focused-testimonial.webp'
import fullWidthSpotlight from '@/assets/images/block-previews/full-width-spotlight.webp'
import heroCarousal from '@/assets/images/block-previews/hero-carousal.webp'
import infiniteScrollingText from '@/assets/images/block-previews/infinite-scrolling-text.webp'
import modernEventCountdown from '@/assets/images/block-previews/modern-event-countdown.webp'
import sideBySideSpotlight from '@/assets/images/block-previews/side-by-side-spotlight.webp'
import simpleCategoryBubbles from '@/assets/images/block-previews/simple-category-bubbles.webp'
import simpleGridCollage from '@/assets/images/block-previews/simple-grid-collage.webp'
import simpleStatement from '@/assets/images/block-previews/simple-statement.webp'
import simpleTitleDescription from '@/assets/images/block-previews/simple-title-description.webp'
import splitInfoSection from '@/assets/images/block-previews/split-info-section.webp'
import splitSpotlight from '@/assets/images/block-previews/split-spotlight.webp'

export const BLOCK_PREVIEW_IMAGES: Record<string, string> = {
  hero: classicHero,
  'hero-carousal': heroCarousal,
  'featured-products': classicProductRid,
  'featured-categories': classicCategoryGrid,
  'simple-grid-collage': simpleGridCollage,
  'side-by-side-spotlight': sideBySideSpotlight,
  'full-width-spotlight': fullWidthSpotlight,
  'split-spotlight': splitSpotlight,
  'simple-category-bubbles': simpleCategoryBubbles,
  'simple-statement': simpleStatement,
  'simple-title-description': simpleTitleDescription,
  'split-info-section': splitInfoSection,
  'infinite-scrolling-text': infiniteScrollingText,
  'classic-event-countdown': classicEventCountdown,
  'modern-event-countdown': modernEventCountdown,
  'focused-testimonial': focusedTestimonial,
  'faq-section': faqSection,
}
