export class InsufficientStockError extends Error {
    availableStock: number;
    constructor(message: string, availableStock: number) {
        super(message);
        this.name = 'InsufficientStockError';
        this.availableStock = availableStock;
    }
}
