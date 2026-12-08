import Link from "next/link";

export default function NotFound() {
  return <section className="empty-state not-found"><h1>Page unavailable</h1>
    <p>The playlist calculator is available in this release.</p>
    <Link href="/" className="text-link">Back to calculator</Link></section>;
}
