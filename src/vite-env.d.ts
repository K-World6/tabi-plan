declare module "#entry" {
  export const DEMO: boolean;
  export function start(): void | Promise<void>;
  export function boot(): Promise<void>;
  export function openInBrowser(): Promise<void>;
}
