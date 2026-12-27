import { PlaceholderPage } from "@/components/placeholder-page";
import { getViewer } from "@/lib/auth/viewer";

export default async function ChemistryPage() {
  await getViewer();

  return <PlaceholderPage title="Chemistry — Coming soon" description="Chemistry lessons have not been added yet. Biology is available now." />;
}
