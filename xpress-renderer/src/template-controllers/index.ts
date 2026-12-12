import { CartController } from "./cart";
import { CheckoutController } from "./checkout";
import { ListController } from "./list";
import { OrderDetailsController } from "./order-details";
import { PageController } from "./page";
import { HomeController } from "./home";
import { PolicyController } from "./policy";
import { ProductDetailsController } from "./product-details";
import { ProductNotFoundController } from "./product-not-found";
import { NotFoundController } from "./404";

const registeredControllers: any = {};

export function initializeControllers() {
    registeredControllers['default'] = PageController;
    registeredControllers['home'] = HomeController;
    registeredControllers['product-not-found'] = ProductNotFoundController;
    registeredControllers['policy'] = PolicyController;
    registeredControllers['checkout'] = CheckoutController;
    registeredControllers['list'] = ListController;
    registeredControllers['cart'] = CartController;
    registeredControllers['product-details'] = ProductDetailsController;
    registeredControllers['404'] = NotFoundController;
    registeredControllers['order-details'] = OrderDetailsController;
}

export function getPredefinedPageSlugs() {
    return Object.keys(registeredControllers);
}

export function getController(pageSlug: string, page: any): PageController {
    const C = registeredControllers[pageSlug] || PageController;
    return new C(page);
}
