import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { BookOpenText, Search } from "lucide-react";
import type { Course } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function CoursesPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [priceFilter, setPriceFilter] = useState("all");
  const { data: courses, isLoading, isError, refetch } = useQuery<Course[]>({
    queryKey: ["/api/courses"],
  });

  const categories = useMemo(
    () => Array.from(new Set((courses ?? [])
      .filter((course) => course.isPublished && course.status === "approved")
      .map((course) => course.category)))
      .sort((a, b) => a.localeCompare(b)),
    [courses],
  );
  const filteredCourses = useMemo(() => {
    const search = searchTerm.trim().toLocaleLowerCase();
    return (courses ?? []).filter((course) => {
      if (!course.isPublished || course.status !== "approved") return false;
      const matchesSearch = !search || [course.title, course.description]
        .some((value) => value.toLocaleLowerCase().includes(search));
      const matchesPrice = priceFilter === "all"
        || (priceFilter === "free" && course.isFree)
        || (priceFilter === "paid" && !course.isFree);
      return matchesSearch
        && (categoryFilter === "all" || course.category === categoryFilter)
        && (levelFilter === "all" || course.level === levelFilter)
        && matchesPrice;
    });
  }, [courses, searchTerm, categoryFilter, levelFilter, priceFilter]);

  return (
    <main className="mx-auto max-w-wide px-gutter py-section">
      <header className="mb-8 max-w-3xl">
        <p className="mb-3 text-sm font-semibold text-primary">Learning</p>
        <h1 className="text-page-title">Cybersecurity courses</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          Browse available course listings. Course enrollment or payment depends on the external
          destination provided by each publisher.
        </p>
      </header>

      <section aria-label="Filter courses" className="mb-8 grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2">
          <Label htmlFor="course-search">Search courses</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="course-search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Title or description" className="pl-9" />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="course-category">Topic</Label>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger id="course-category"><SelectValue placeholder="All topics" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All topics</SelectItem>
              {categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="course-level">Level</Label>
          <Select value={levelFilter} onValueChange={setLevelFilter}>
            <SelectTrigger id="course-level"><SelectValue placeholder="All levels" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All levels</SelectItem>
              <SelectItem value="beginner">Beginner</SelectItem>
              <SelectItem value="intermediate">Intermediate</SelectItem>
              <SelectItem value="advanced">Advanced</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="course-price">Price</Label>
          <Select value={priceFilter} onValueChange={setPriceFilter}>
            <SelectTrigger id="course-price"><SelectValue placeholder="Any price" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any price</SelectItem>
              <SelectItem value="free">Free</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </section>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading courses">
          {[0, 1, 2].map((item) => <div key={item} className="h-52 animate-pulse rounded-lg border border-border bg-muted" />)}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-8">
            <p role="alert" className="text-muted-foreground">Courses could not be loaded.</p>
            <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
          </CardContent>
        </Card>
      ) : filteredCourses.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <BookOpenText className="mx-auto h-9 w-9 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-4 font-semibold">No available courses found</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {searchTerm || categoryFilter !== "all" || levelFilter !== "all" || priceFilter !== "all"
                ? "Try changing the search or filters."
                : "There are no published course listings right now."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredCourses.map((course) => (
            <li key={course.id}>
              <Card className="h-full transition-colors hover:border-primary/60">
                <CardHeader>
                  <div className="mb-2 flex flex-wrap gap-2">
                    <Badge variant="secondary">{course.level}</Badge>
                    <Badge variant="outline">{course.category}</Badge>
                  </div>
                  <CardTitle className="text-lg">{course.title}</CardTitle>
                  <CardDescription className="line-clamp-3 leading-relaxed">{course.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>{course.duration ? `${course.duration} hours` : "Duration not specified"}</span>
                    <span>{course.isFree ? "Free listing" : course.price ? `Price listed: ${course.price}` : "Price not specified"}</span>
                  </div>
                  <Button className="mt-4 w-full" variant="outline" asChild>
                    <Link href={`/courses/${course.id}`}>View course details</Link>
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
