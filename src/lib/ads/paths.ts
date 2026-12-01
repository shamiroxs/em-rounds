// Where banners may appear. This is an ALLOW-LIST: anything not listed is excluded.
// Pure function (no framework imports) so it is easy to test.
//
// Allowed:   /home, /learn, /learn/<course>, /my-learning, /qbank (the landing page only)
// Excluded:  lectures (video), resource viewer (PDF/image), every other QBank page
//            (questions, attempts, browse, history), checkout, account, admin, login/signup/reset.
const EXACT = new Set(["/home", "/learn", "/my-learning", "/qbank"]);
const RESERVED_LEARN_SEGMENTS = new Set(["lectures", "resources"]);

export function isAdPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (EXACT.has(path)) return true;
  const course = /^\/learn\/([^/]+)$/.exec(path);
  return !!course && !RESERVED_LEARN_SEGMENTS.has(course[1]);
}