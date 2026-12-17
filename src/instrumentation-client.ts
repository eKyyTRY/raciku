// Next.js reports Link, router.push/replace and history navigations through this hook.
export function onRouterTransitionStart(url: string) {
  const target = new URL(url, window.location.href);
  if (target.origin === window.location.origin) {
    window.dispatchEvent(new CustomEvent("racik:navigate", { detail: target.pathname }));
  }
}
