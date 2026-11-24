import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Newspaper } from "lucide-react";
import type { News } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const categories = ["breaking", "tech", "policy", "research", "alert"];

export default function NewsPage() {
  const [filter, setFilter] = useState("all");
  const { data: news, isLoading, isError, refetch } = useQuery<News[]>({
    queryKey: ["/api/news"],
  });
  const publishedNews = useMemo(
    () => (news ?? []).filter((item) => item.isPublished && (filter === "all" || item.category === filter)),
    [news, filter],
  );

  return (
    <main className="mx-auto max-w-wide px-gutter py-section">
      <header className="mb-8 max-w-3xl">
        <p className="mb-3 text-sm font-semibold text-primary">Cybersecurity updates</p>
        <h1 className="text-page-title">News and announcements</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          Browse published updates. Where an original source is provided, follow that link for
          further reading.
        </p>
      </header>

      <div className="mb-8 max-w-xs space-y-2">
        <label htmlFor="news-category" className="text-sm font-medium">Category</label>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger id="news-category"><SelectValue placeholder="All categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading news">
          {[0, 1, 2].map((item) => <div key={item} className="h-52 animate-pulse rounded-lg border border-border bg-muted" />)}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-8">
            <p role="alert" className="text-muted-foreground">News could not be loaded.</p>
            <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
          </CardContent>
        </Card>
      ) : publishedNews.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <Newspaper className="mx-auto h-9 w-9 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-4 font-semibold">No published updates found</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {filter === "all" ? "There are no published updates right now." : `There are no published ${filter} updates right now.`}
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {publishedNews.map((item) => {
            const source = item.sourceUrl || item.externalLink;
            return (
              <li key={item.id}>
                <Card className="h-full">
                  <CardHeader>
                    <div className="mb-2 flex gap-2">
                      <Badge variant="secondary">{item.category}</Badge>
                      {item.isBreaking ? <Badge variant="destructive">Breaking</Badge> : null}
                    </div>
                    <CardTitle className="text-lg">{item.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="line-clamp-4 leading-relaxed text-muted-foreground">{item.description}</p>
                    {item.createdAt ? (
                      <p className="mt-4 text-sm text-muted-foreground">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </p>
                    ) : null}
                    {source ? (
                      <Button className="mt-4" variant="outline" asChild>
                        <a href={source} target="_blank" rel="noopener noreferrer">
                          View source <ExternalLink aria-hidden="true" />
                        </a>
                      </Button>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
