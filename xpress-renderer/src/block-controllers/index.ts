import { BaseBlockController } from "./base-block";
import { FullWidthSpotlightBlockController } from "./full-width-spotlight";
import { SimpleCategoryBubblesBlockController } from "./simple-category-bubbles";
import { SimpleStatementBlockController } from "./simple-statement";
import { SimpleTitleDescriptionBlockController } from "./simple-title-description";
import { SplitInfoSectionBlockController } from "./split-info-section";
import { FocusedTestimonialBlockController } from "./focused-testimonial";
import { LogoCarousalBlockController } from "./logo-carousal";
import { FaqSectionBlockController } from "./faq-section";
import { InfiniteScrollingTextBlockController } from "./infinite-scrolling-text";
import { ClassicEventCountdownBlockController } from "./classic-event-countdown";
import { ModernEventCountdownBlockController } from "./modern-event-countdown";
import { SideBySideSpotlightBlockController } from "./side-by-side-spotlight";
import { SplitSpotlightBlockController } from "./split-spotlight";
import { SimpleGridCollageBlockController } from "./simple-grid-collage";
import { FeaturedCategoriesBlockController } from "./featured-categories";
import { FeaturedProductsBlockController } from "./featured-products";
import { HeroBlockController } from "./hero";
import { HeroCarousalBlockController } from "./hero-carousal";
import { ProductReviewsBlockController } from "./product-reviews";
import { TemplateBlockController } from "./template-block";

const registeredControllers = {};

export function initializeBlockControllers() {
    registeredControllers['hero'] = HeroBlockController;
    registeredControllers['hero-carousal'] = HeroCarousalBlockController;
    registeredControllers['featured-categories'] = FeaturedCategoriesBlockController;
    registeredControllers['featured-products'] = FeaturedProductsBlockController;
    registeredControllers['simple-grid-collage'] = SimpleGridCollageBlockController;
    registeredControllers['full-width-spotlight'] = FullWidthSpotlightBlockController;
    registeredControllers['split-spotlight'] = SplitSpotlightBlockController;
    registeredControllers['side-by-side-spotlight'] = SideBySideSpotlightBlockController;
    registeredControllers['simple-category-bubbles'] = SimpleCategoryBubblesBlockController;
    registeredControllers['simple-statement'] = SimpleStatementBlockController;
    registeredControllers['simple-title-description'] = SimpleTitleDescriptionBlockController;
    registeredControllers['split-info-section'] = SplitInfoSectionBlockController;
    registeredControllers['focused-testimonial'] = FocusedTestimonialBlockController;
    registeredControllers['logo-carousal'] = LogoCarousalBlockController;
    registeredControllers['faq-section'] = FaqSectionBlockController;
    registeredControllers['infinite-scrolling-text'] = InfiniteScrollingTextBlockController;
    registeredControllers['classic-event-countdown'] = ClassicEventCountdownBlockController;
    registeredControllers['modern-event-countdown'] = ModernEventCountdownBlockController;
    registeredControllers['product-reviews'] = ProductReviewsBlockController;
    registeredControllers['template-block'] = TemplateBlockController;
}

export function getBlockController(blockType: string, page: any, block: any): BaseBlockController {
    const C = registeredControllers[blockType];

    if (!C) {
        throw new Error(`Block controller for type ${blockType} not found`);
    }

    return new C(page, block);
}
