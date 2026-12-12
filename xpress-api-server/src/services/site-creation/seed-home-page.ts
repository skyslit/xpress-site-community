import { ObjectId } from 'mongodb'
import moment from 'moment'
import { getDb } from '../../db'
import { getCountryByCode, scaleSeedMoney } from './countries'
import type { DemoCatalogResult } from './seed-demo-catalog'

function categoryButtonAction(cat: { id: string; title: string }) {
  return { type: 'category', categoryId: cat.id, categoryTitle: cat.title }
}

function productButtonAction(prod: { id: string; name: string }) {
  return { type: 'product', productId: prod.id, productName: prod.name }
}

export async function seedHomePage(
  siteId: string,
  demo: DemoCatalogResult,
  countryCode: string,
): Promise<void> {
  const {
    productIds,
    heroCarouselImageIds,
    heroSlide1,
    categoryFooterLinks,
    heroCarouselCommonSlides,
    fullWidthSpotlightImageId,
    sideBySideSpotlightImageIds,
    gridCollageImageIds,
    splitSpotlightImageId,
    categories,
    products,
  } = demo

  const country = getCountryByCode(countryCode)
  const freeShippingMin = scaleSeedMoney(500, country)
  const freeShippingLabel = `${country.currencySymbol}${freeShippingMin}`

  const baseTimestamp = Date.now()
  const [slide1ImageId, slide2ImageId, slide3ImageId] = heroCarouselImageIds
  const [sideSpotlightPanel1ImageId, sideSpotlightPanel2ImageId] = sideBySideSpotlightImageIds
  const [gridCollageImage1Id, gridCollageImage2Id, gridCollageImage3Id] = gridCollageImageIds

  const blocks = [
    {
      id: String(baseTimestamp),
      type: 'hero-carousal',
      title: 'Carousal Hero',
      description: 'Rotating hero slides with headline, description and CTA',
      icon: 'images',
      data: {
        slides: [
          {
            headline: heroSlide1.headline,
            description: heroSlide1.description,
            imageId: slide1ImageId ?? null,
            buttonText: 'Shop Now',
            buttonAction: categories[0] ? categoryButtonAction(categories[0]) : null,
          },
          {
            ...heroCarouselCommonSlides[0],
            imageId: slide2ImageId ?? null,
            buttonAction: products[0] ? productButtonAction(products[0]) : null,
          },
          {
            ...heroCarouselCommonSlides[1],
            imageId: slide3ImageId ?? null,
            buttonAction: products[1] ? productButtonAction(products[1]) : null,
          },
        ],
      },
    },
    {
      id: String(baseTimestamp + 1),
      type: 'modern-event-countdown',
      title: 'Modern Event Countdown',
      description: 'Split layout countdown with subtext and box timer',
      icon: 'timer',
      data: {
        subtext: 'Shop before it ends:',
        title: 'Summer Sale Is On!',
        expiryAt: moment().add(30, 'days').endOf('day').format('YYYY-MM-DDTHH:mm:ssZ'),
        buttonText: 'Shop Now',
        buttonAction: categories[1] ? categoryButtonAction(categories[1]) : null,
        backgroundColor: '#000000',
        showButton: true,
      },
    },
    {
      id: String(baseTimestamp + 10),
      type: 'featured-products',
      title: 'Featured Products',
      description: 'Display featured products grid',
      icon: 'grid',
      data: {
        title: 'Featured Products',
        productIds,
      },
    },
    {
      id: String(baseTimestamp + 2),
      type: 'full-width-spotlight',
      title: 'Full Width Spotlight',
      description: 'Full-width image banner with headline and CTA',
      icon: 'scan-outline',
      data: {
        imageId: fullWidthSpotlightImageId,
        headline: 'Beyond the basics.',
        subheading:
          'Highlight your best work in one place so your visitors can find exactly what they need.',
        buttonText: 'Explore',
        buttonAction: products[2] ? productButtonAction(products[2]) : null,
        showButton: true,
      },
    },
    {
      id: String(baseTimestamp + 3),
      type: 'side-by-side-spotlight',
      title: 'Side by Side Spotlight',
      description: 'Two image spotlights side by side with CTAs',
      icon: 'albums-outline',
      data: {
        items: [
          {
            id: 'side-spotlight-1',
            headline: 'Timeless classics',
            subheading: 'Our special collections',
            buttonText: 'Explore',
            buttonAction: categories[0] ? categoryButtonAction(categories[0]) : null,
            imageId: sideSpotlightPanel1ImageId ?? null,
          },
          {
            id: 'side-spotlight-2',
            headline: 'Latest addition',
            subheading: 'For the trend seekers',
            buttonText: 'Explore',
            buttonAction: categories[1] ? categoryButtonAction(categories[1]) : null,
            imageId: sideSpotlightPanel2ImageId ?? null,
          },
        ],
        showButton: true,
      },
    },
    {
      id: String(baseTimestamp + 4),
      type: 'infinite-scrolling-text',
      title: 'Infinite Scrolling Text',
      description: 'Marquee banner with promotional messages',
      icon: 'text',
      data: {
        phrases: [
          { id: 'phrase-default-0', text: `🚚 Free shipping above ${freeShippingLabel}` },
          { id: 'phrase-default-1', text: '📦 Effortless 30-day returns' },
          { id: 'phrase-default-2', text: '⚡️ Dispatch within 24 hours' },
          { id: 'phrase-default-3', text: '🌿 Sustainability focused' },
        ],
      },
    },
    {
      id: String(baseTimestamp + 5),
      type: 'simple-grid-collage',
      title: 'Grid Collage',
      description: 'Image collage grid with headline overlays',
      icon: 'grid-outline',
      data: {
        title: 'Shop Favorite Collections',
        subtitle:
          "Find exactly what you're looking for with our curated collections, organized for easy browsing.",
        items: [
          {
            id: 'collage-default-1',
            headline: 'The New Arrivals',
            subheading:
              'This is the perfect spot to rotate seasonal drops, new arrivals, or exclusive limited editions.',
            buttonText: 'Explore',
            buttonAction: categories[0] ? categoryButtonAction(categories[0]) : null,
            imageId: gridCollageImage1Id ?? null,
          },
          {
            id: 'collage-default-2',
            headline: 'The Signature Line',
            subheading:
              "Use this space to highlight your most popular items or a curated set that defines your brand's identity.",
            buttonText: 'Explore',
            buttonAction: categories[1] ? categoryButtonAction(categories[1]) : null,
            imageId: gridCollageImage2Id ?? null,
          },
          {
            id: 'collage-default-3',
            headline: 'The Limited Edition',
            subheading:
              'Group your core essentials here so new visitors know exactly where to start their journey.',
            buttonText: 'Explore',
            buttonAction: categories[2] ? categoryButtonAction(categories[2]) : null,
            imageId: gridCollageImage3Id ?? null,
          },
        ],
      },
    },
    {
      id: String(baseTimestamp + 6),
      type: 'split-spotlight',
      title: 'Split Spotlight',
      description: 'Split image and text spotlight with CTA',
      icon: 'columns-outline',
      data: {
        imageId: splitSpotlightImageId,
        overline: 'BRAND NEW',
        headline: 'The Collective',
        subheading:
          "Explain the exclusivity of the drop, whether it's a limited run or a new seasonal color.",
        buttonText: 'Shop Now',
        buttonAction: products[0] ? productButtonAction(products[0]) : null,
        showButton: true,
      },
    },
    {
      id: String(baseTimestamp + 7),
      type: 'focused-testimonial',
      title: 'Focused Testimonial',
      description: 'Centered testimonial carousel with star rating',
      icon: 'chatbubble-outline',
      data: {
        testimonials: [
          {
            id: 'testimonial-default-1',
            quote:
              "I've tried several alternatives, but the quality here is on a completely different level. You can tell that every detail was considered, from the materials to the way it was packaged. It's rare to find a brand that actually delivers on its promises, but this is definitely one of them.",
            attribution: 'Nikitha Hari',
            rating: 5,
          },
          {
            id: 'testimonial-default-2',
            quote:
              "The perfect blend of form and function. It's exactly what I was looking for and has quickly become a staple in my daily routine. Highly recommended for anyone who values true craftsmanship.",
            attribution: 'Sidharth Ravi',
            rating: 5,
          },
        ],
      },
    },
    {
      id: String(baseTimestamp + 8),
      type: 'faq-section',
      title: 'FAQ Section',
      description: 'Accordion FAQ with editable questions and answers',
      icon: 'help-circle-outline',
      data: {
        title: 'Frequently Asked',
        items: [
          {
            id: 'faq-default-0',
            question: 'Is there a shipping fee?',
            answer:
              `Shipping availability and rates are shown at checkout based on your delivery address. Shipping is free for orders above ${freeShippingLabel}.`,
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
      },
    },
  ]

  const pageNow = moment().utc().toDate()
  const { insertedId: homePageId } = await getDb().collection('pages').insertOne({
    siteId: new ObjectId(siteId),
    pageType: 'home',
    blocks,
    slug: 'home',
    name: 'Home',
    order: 0,
    createdAt: pageNow,
    updatedAt: pageNow,
  })

  await getDb().collection('sites').updateOne(
    { _id: new ObjectId(siteId) },
    {
      $push: {
        'site.navBarLinks': {
          id: new ObjectId().toString(),
          label: 'Home',
          type: 'page',
          openInNewTab: false,
          targetName: 'Home',
          pageId: String(homePageId),
        },
      },
      $set: {
        'site.footerLinks': [
          {
            id: `section-${Date.now()}-1`,
            title: 'Categories',
            links: categoryFooterLinks,
          },
          {
            id: `section-${Date.now()}-2`,
            title: 'Support',
            tags: { support: true },
            links: [
              {
                id: 'link-privacy-policy',
                label: 'Privacy Policy',
                type: 'page',
                openInNewTab: false,
                targetName: 'Privacy Policy',
                pageId: 'prebuilt:privacy-policy',
              },
              {
                id: 'link-terms-and-conditions',
                label: 'Terms & Conditions',
                type: 'page',
                openInNewTab: false,
                targetName: 'Terms & Conditions',
                pageId: 'prebuilt:terms-and-conditions',
              },
              {
                id: 'link-refund-policy',
                label: 'Refund Policy',
                type: 'page',
                openInNewTab: false,
                targetName: 'Refund Policy',
                pageId: 'prebuilt:refund-policy',
              },
              {
                id: 'link-shipping-policy',
                label: 'Shipping Policy',
                type: 'page',
                openInNewTab: false,
                targetName: 'Shipping Policy',
                pageId: 'prebuilt:shipping-policy',
              },
            ],
          },
        ],
      },
    } as any,
  )
}

export async function addCategoryToNavbar(
  siteId: string,
  categoryId: string,
  categoryTitle: string,
): Promise<void> {
  await getDb().collection('sites').updateOne(
    { _id: new ObjectId(siteId) },
    {
      $push: {
        'site.navBarLinks': {
          id: new ObjectId().toString(),
          label: categoryTitle.trim(),
          type: 'category',
          openInNewTab: false,
          targetName: categoryTitle.trim(),
          categoryId: String(categoryId),
        },
      },
    } as any,
  )
}
