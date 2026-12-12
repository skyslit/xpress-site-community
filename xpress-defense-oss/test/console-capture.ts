export const consoleErrorCalls: unknown[][] = [];

const originalConsoleError = console.error.bind(console);

console.error = (...args: unknown[]) => {
    consoleErrorCalls.push(args);
    originalConsoleError(...args);
};
