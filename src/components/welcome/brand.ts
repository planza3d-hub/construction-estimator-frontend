export { APP_NAME as BRAND } from "@/lib/utils";

/** A page of the software. The public page can have an address of its own (NEXT_PUBLIC_APP_URL). */
export const inApp = (path: string) => `${process.env.NEXT_PUBLIC_APP_URL ?? ""}${path}`;
