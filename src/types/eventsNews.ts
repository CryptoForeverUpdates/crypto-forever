export type AppSection =
  | 'market'
  | 'events-news'
  | 'research'
  | 'transparency'
  | 'admin-activity'
  | 'admin'
  | 'premium';

export type DemoRole = 'visitor' | 'premium' | 'admin';

export type PostCategory = 'Event' | 'News' | 'Research';

export type PostStatus = 'draft' | 'published';

export interface EditorialPost {
  id: string;
  title: string;
  category: PostCategory;
  summary: string;
  content: string;
  imageUrl: string;
  externalUrl: string;
  externalLinkLabel: string;
  eventDate: string;
  status: PostStatus;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface PostFormValues {
  title: string;
  category: PostCategory;
  summary: string;
  content: string;
  imageUrl: string;
  externalUrl: string;
  externalLinkLabel: string;
  eventDate: string;
  status: PostStatus;
}
