import type { Playlist } from "@/types/playlist";

export const EXAMPLE_ID = "PLPlaylistIQDemoPython01";
export const EXAMPLE_URL = `https://www.youtube.com/playlist?list=${EXAMPLE_ID}`;
export const DAILY_MINUTES = [15, 30, 45, 60, 90] as const;

const lessons: [string, string, number][] = [
  ["Getting started with Python", "Python basics", 1124],
  ["Variables and data types", "Python basics", 1458],
  ["Working with lists and dictionaries", "Data structures", 1686],
  ["Loops and control flow", "Python basics", 1312],
  ["Functions and reusable code", "Python basics", 1531],
  ["Your first NumPy array", "NumPy", 1712],
  ["Array operations and broadcasting", "NumPy", 1843],
  ["Exploring data with pandas", "pandas", 1958],
  ["Cleaning missing and messy data", "pandas", 1642],
  ["Grouping and aggregating data", "pandas", 1538],
  ["Visualizing patterns with Matplotlib", "Visualization", 1824],
  ["Putting it together: a data exploration project", "Final project", 2312],
];

export const DEMO_PLAYLIST: Playlist = {
  source: "demo",
  id: EXAMPLE_ID,
  title: "Python for Data Science",
  creator: "PlaylistIQ Studio",
  description: "From Python fundamentals to exploring real datasets with NumPy and pandas.",
  videos: lessons.map(([title, topic, durationSeconds], index) => ({
    id: `lesson-${index + 1}`, title, topic, durationSeconds,
  })),
};
