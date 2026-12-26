/** Address of the customer's page. */
export const customerUrl = (key: string | null | undefined) => (key && typeof window !== "undefined" ? `${process.env.NEXT_PUBLIC_APP_URL || window.location.origin}/customer/${key}` : "");
/** True while the app runs only on this computer, where nobody else can open the link. */
export const onlyHere = (url: string) => /^https?:\/\/(localhost|127\.|\[::1\])/.test(url);
