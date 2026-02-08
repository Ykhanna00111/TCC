import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { insertEventSchema } from "@shared/schema";
import { useLocation } from "wouter";
import { ArrowLeft, Calendar, ExternalLink } from "lucide-react";
import { Link } from "wouter";

export default function CreateEvent() {
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Parse URL parameters to get pre-selected values
  const urlParams = new URLSearchParams(window.location.search);
  const typeParam = urlParams.get('type') || 'hackathon';

  const form = useForm({
    resolver: zodResolver(insertEventSchema),
    defaultValues: {
      title: "",
      description: "",
      type: typeParam,
      location: "",
      startDate: "",
      endDate: "",
      prizePool: "",
      registrationUrl: "",
      imageUrl: "",
      externalLink: "",
      participantCount: 0,
      isActive: true,
    },
  });

  const eventType = form.watch("type");

  const createEventMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/events", data),
    onSuccess: () => {
      toast({
        title: "Success!",
        description: "Event created successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      setLocation("/dashboard");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create event",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: any) => {
    const eventData = {
      ...data,
      startDate: new Date(data.startDate).toISOString(),
      endDate: new Date(data.endDate).toISOString(),
    };
    createEventMutation.mutate(eventData);
  };

  const getEventTypeDescription = (type: string) => {
    switch (type) {
      case "hackathon":
        return "Collaborative coding event focused on cybersecurity solutions";
      case "ctf":
        return "Capture The Flag competition with cybersecurity challenges";
      case "bug-bounty":
        return "Bug bounty program for finding security vulnerabilities";
      case "conference":
        return "Educational conference with speakers and networking";
      default:
        return "";
    }
  };

  return (
    <div className="min-h-screen cyber-dark cyber-text">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="flex items-center mb-8">
          <Link href="/dashboard">
            <Button variant="ghost" className="cyber-green mr-4">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold flex items-center">
              <Calendar className="cyber-green mr-3" />
              Create New Event
            </h1>
            <p className="cyber-muted">Organize hackathons, CTFs, bug bounties, and conferences</p>
          </div>
        </div>

        <Card className="cyber-secondary cyber-border">
          <CardHeader>
            <CardTitle className="cyber-text">Event Details</CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Event Title</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g. CyberSec CTF 2024 - Advanced Web Exploitation"
                          className="cyber-dark cyber-border cyber-text"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Event Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger className="cyber-dark cyber-border cyber-text">
                            <SelectValue placeholder="Select event type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className="cyber-dark cyber-border">
                          <SelectItem value="hackathon">Hackathon</SelectItem>
                          <SelectItem value="ctf">CTF</SelectItem>
                          <SelectItem value="bug-bounty">Bug Bounty</SelectItem>
                          <SelectItem value="conference">Conference</SelectItem>
                          <SelectItem value="webinar">Webinar</SelectItem>
                          <SelectItem value="workshop">Workshop</SelectItem>
                          <SelectItem value="networking">Networking</SelectItem>
                        </SelectContent>
                      </Select>
                      <div className="text-sm cyber-muted mt-1">
                        {getEventTypeDescription(eventType)}
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Event Description</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Describe the event, its objectives, target audience, and what participants can expect..."
                          className="cyber-dark cyber-border cyber-text min-h-[120px]"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="startDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Start Date & Time</FormLabel>
                        <FormControl>
                          <Input
                            type="datetime-local"
                            className="cyber-dark cyber-border cyber-text"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="endDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">End Date & Time</FormLabel>
                        <FormControl>
                          <Input
                            type="datetime-local"
                            className="cyber-dark cyber-border cyber-text"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Location</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g. Virtual Event, San Francisco, CA, or Online Platform"
                          className="cyber-dark cyber-border cyber-text"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="prizePool"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Prize Pool (Optional)</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="e.g. $10,000 in prizes"
                            className="cyber-dark cyber-border cyber-text"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="registrationUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Registration URL</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="https://eventbrite.com/your-event"
                            className="cyber-dark cyber-border cyber-text"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="externalLink"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text flex items-center gap-2">
                        <ExternalLink className="w-4 h-4" />
                        External Link (Optional)
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="https://example.com/event-page"
                          className="cyber-dark cyber-border cyber-text"
                          data-testid="input-external-link"
                          {...field}
                        />
                      </FormControl>
                      <p className="text-xs text-gray-500">Add a link to the event's official page or registration</p>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="space-y-4">
                  <FormLabel className="cyber-text">Event Banner Image</FormLabel>
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <FormLabel className="cyber-text text-sm">Upload Banner Image</FormLabel>
                      <Input
                        type="file"
                        accept="image/*"
                        className="cyber-dark cyber-border cyber-text"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              form.setValue("imageUrl", event.target?.result as string);
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </div>
                    <FormField
                      control={form.control}
                      name="imageUrl"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="cyber-text text-sm">Or paste Image URL</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="https://example.com/event-banner.jpg"
                              className="cyber-dark cyber-border cyber-text"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  {form.watch("imageUrl") && (
                    <div className="mt-2">
                      <img 
                        src={form.watch("imageUrl")} 
                        alt="Event Banner Preview" 
                        className="max-w-64 max-h-32 object-cover border border-gray-600 rounded"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                </div>

                <FormField
                  control={form.control}
                  name="isActive"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border cyber-border p-4">
                      <div className="space-y-0.5">
                        <FormLabel className="cyber-text text-base">Publish Event</FormLabel>
                        <div className="cyber-muted text-sm">
                          Make this event visible and allow registrations immediately
                        </div>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <div className="flex justify-end space-x-4 pt-6">
                  <Link href="/dashboard">
                    <Button variant="outline" className="border-gray-600 text-gray-400">
                      Cancel
                    </Button>
                  </Link>
                  <Button
                    type="submit"
                    disabled={createEventMutation.isPending}
                    className="cyber-green-bg text-black px-8"
                  >
                    {createEventMutation.isPending ? "Creating..." : "Create Event"}
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}