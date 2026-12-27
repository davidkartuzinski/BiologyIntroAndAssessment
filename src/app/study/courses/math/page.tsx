import { PlaceholderPage } from "@/components/placeholder-page";
import { getViewer } from "@/lib/auth/viewer";

export default async function MathPage() {
  await getViewer();

  return <PlaceholderPage title="Math — Coming soon" description="Math lessons have not been added yet. Biology is available now." />;
}
