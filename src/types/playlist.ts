export type Availability = "available" | "private" | "deleted" | "unavailable" | "live" | "upcoming" | "unknown-duration";

export type Lesson = {
  /** A playlist item ID identifies an occurrence, including repeated videos. */
  id: string;
  /** Original 1-based position when supplied by the source. */
  position?: number;
  title: string;
  durationSeconds: number | null;
  topic?: string;
  videoId?: string | null;
  thumbnail?: string | null;
  publishedAt?: string | null;
  viewCount?: string | null;
  availability?: Availability;
};

export type Playlist = {
  source: "demo" | "youtube";
  id: string;
  title: string;
  creator: string;
  description: string;
  channelId?: string;
  thumbnail?: string | null;
  totalVideoCount?: number;
  videos: readonly Lesson[];
};
