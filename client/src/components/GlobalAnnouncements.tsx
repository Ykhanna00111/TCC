import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { X, Bell, ExternalLink, Info, AlertTriangle, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiRequest } from "@/lib/queryClient";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

type Announcement = {
  id: number;
  title: string;
  message: string;
  type: 'banner' | 'popup' | 'feed' | 'highlight';
  style: string;
  priority: 'info' | 'promo' | 'critical';
  linkUrl?: string;
  linkText?: string;
  isDismissible: boolean;
};

export default function GlobalAnnouncements() {
  const queryClient = useQueryClient();
  const { data: announcements = [] } = useQuery<Announcement[]>({
    queryKey: ['/api/announcements'],
  });

  const dismissMutation = useMutation({
    mutationFn: (id: number) => apiRequest('POST', `/api/user/announcements/${id}/dismiss`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/announcements'] });
    },
  });

  const viewMutation = useMutation({
    mutationFn: (id: number) => apiRequest('POST', `/api/user/announcements/${id}/view`),
  });

  // Track viewed announcements to avoid duplicate API calls
  const [viewedIds, setViewedIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    announcements.forEach(a => {
      if (!viewedIds.has(a.id)) {
        viewMutation.mutate(a.id);
        setViewedIds(prev => new Set(prev).add(a.id));
      }
    });
  }, [announcements]);

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case 'critical': return <AlertTriangle className="h-5 w-5 text-red-500" />;
      case 'promo': return <Bell className="h-5 w-5 text-yellow-500" />;
      default: return <Info className="h-5 w-5 text-blue-500" />;
    }
  };

  const banners = announcements.filter(a => a.type === 'banner');

  if (banners.length === 0) return null;

  return (
    <div className="w-full space-y-2 mb-6">
      <AnimatePresence>
        {banners.map((announcement) => (
          <motion.div
            key={announcement.id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <div className={`relative px-4 py-3 border-l-4 shadow-sm bg-gray-800 flex items-center justify-between ${
              announcement.priority === 'critical' ? 'border-red-500' : 
              announcement.priority === 'promo' ? 'border-yellow-500' : 'border-green-500'
            }`}>
              <div className="flex items-center gap-3">
                {getPriorityIcon(announcement.priority)}
                <div>
                  <p className="text-sm font-bold text-white">{announcement.title}</p>
                  <p className="text-xs text-gray-300">{announcement.message}</p>
                </div>
              </div>
              
              <div className="flex items-center gap-4">
                {announcement.linkUrl && (
                  <Button variant="link" size="sm" className="text-green-400 p-0 h-auto" asChild>
                    <a href={announcement.linkUrl} target="_blank" rel="noopener noreferrer">
                      {announcement.linkText || 'Learn More'}
                      <ExternalLink className="ml-1 h-3 w-3" />
                    </a>
                  </Button>
                )}
                
                {announcement.isDismissible && (
                  <button 
                    onClick={() => dismissMutation.mutate(announcement.id)}
                    className="text-gray-400 hover:text-white transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
