import { PlaceholderPage } from "@/components/placeholder-page";
import { getViewer } from "@/lib/auth/viewer";

export default async function LibraryPage() {
  await getViewer();

  return (
    <PlaceholderPage
      title="Library"
      description="Textbooks and PDFs will live here. The chat route already has a retrieval step ready for those materials."
    />
  );
}
