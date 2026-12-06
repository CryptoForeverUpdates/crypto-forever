export type AppSection =
  | 'market'
  | 'events-news'
  | 'about'
  | 'admin';

export type PostCategory = 'Event' | 'News';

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
  source?: 'admin' | 'telegram';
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
