import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { BookOpenText, Search } from "lucide-react";
import type { Content } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type PublicContent = Omit<Content, "organizationId"> & { organizationName: string | null };

export default function ContentPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const { data: content, isLoading, isError, refetch } = useQuery<PublicContent[]>({
    queryKey: ["/api/content"],
  });

  const categories = useMemo(
    () => Array.from(
      new Set(
        (content ?? [])
          .filter((item) => item.isPublished && item.status === "approved")
          .map((item) => item.category),
      ),
    ).sort((a, b) => a.localeCompare(b)),
    [content],
  );
  const filteredContent = useMemo(() => {
    const search = searchTerm.trim().toLocaleLowerCase();
    return (content ?? []).filter((item) => {
      if (!item.isPublished || item.status !== "approved") return false;
      const matchesSearch = !search || [item.title, item.description]
        .some((value) => value.toLocaleLowerCase().includes(search));
      return matchesSearch
        && (typeFilter === "all" || item.type === typeFilter)
        && (categoryFilter === "all" || item.category === categoryFilter);
    });
  }, [content, searchTerm, typeFilter, categoryFilter]);

  return (
    <main className="mx-auto max-w-wide px-gutter py-section">
      <header className="mb-8 max-w-3xl">
        <p className="mb-3 text-sm font-semibold text-primary">Knowledge and research</p>
        <h1 className="text-page-title">Published cybersecurity knowledge</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          Explore approved, published articles, writeups, and research-paper listings. Author
          identity is not exposed here; research collaboration tools are planned.
        </p>
      </header>

      <section aria-label="Filter published content" className="mb-8 grid gap-4 rounded-lg border border-border bg-card p-4 md:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="knowledge-search">Search knowledge</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="knowledge-search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Title or description" className="pl-9" />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="knowledge-type">Content type</Label>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger id="knowledge-type"><SelectValue placeholder="All types" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="research-paper">Research papers</SelectItem>
              <SelectItem value="article">Articles</SelectItem>
              <SelectItem value="writeup">Writeups</SelectItem>
              <SelectItem value="walkthrough">Walkthroughs</SelectItem>
              <SelectItem value="video">Videos</SelectItem>
              <SelectItem value="lab">Labs</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="knowledge-category">Topic</Label>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger id="knowledge-category"><SelectValue placeholder="All topics" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All topics</SelectItem>
              {categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </section>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading published knowledge">
          {[0, 1, 2].map((item) => <div key={item} className="h-52 animate-pulse rounded-lg border border-border bg-muted" />)}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-8">
            <p role="alert" className="text-muted-foreground">Published content could not be loaded.</p>
            <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
          </CardContent>
        </Card>
      ) : filteredContent.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <BookOpenText className="mx-auto h-9 w-9 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-4 font-semibold">No published items found</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {searchTerm || typeFilter !== "all" || categoryFilter !== "all"
                ? "Try changing the search or filters."
                : "There is no published knowledge available yet."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredContent.map((item) => (
            <li key={item.id}>
              <Card className="h-full transition-colors hover:border-primary/60">
                <CardHeader>
                  <div className="mb-2 flex flex-wrap gap-2">
                    <Badge variant="secondary">{item.type}</Badge>
                    <Badge variant="outline">{item.category}</Badge>
                  </div>
                  <CardTitle className="text-lg">{item.title}</CardTitle>
                  <CardDescription className="line-clamp-3 leading-relaxed">{item.description}</CardDescription>
                  {item.organizationName && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      Organization attribution: {item.organizationName}. This is not an endorsement.
                    </p>
                  )}
                </CardHeader>
                <CardContent>
                  {item.createdAt ? (
                    <p className="text-sm text-muted-foreground">
                      Published {new Date(item.createdAt).toLocaleDateString()}
                    </p>
                  ) : null}
                  <Button className="mt-4 w-full" variant="outline" asChild>
                    <Link href={`/content/${item.id}`}>Read this contribution</Link>
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
