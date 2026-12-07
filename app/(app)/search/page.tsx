import { SearchView } from "@/components/student/search-view";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return <SearchView key={q ?? ""} initialQuery={q ?? ""} />;
}
