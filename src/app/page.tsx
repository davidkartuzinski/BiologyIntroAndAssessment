import { FrontPage } from "@/site/front-page";

/** Public home page for guests. Signed-in visitors are routed straight to their dashboard by src/proxy.ts. */
export default function HomePage() {
  return <FrontPage />;
}
