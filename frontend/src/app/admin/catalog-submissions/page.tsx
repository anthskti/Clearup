import CatalogSubmissionsClient from "@/components/admin/CatalogSubmissionsClient";

export default function CatalogSubmissionsPage() {
  return <div className="space-y-6">
    <p className="text-sm text-zinc-600">Review product suggestions, research them in Datascraper, and mark them completed after importing into Clearup.</p>
    <CatalogSubmissionsClient />
  </div>;
}
