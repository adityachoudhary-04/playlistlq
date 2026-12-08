import Link from "next/link";

export function Brand() {
  return <Link href="/" className="brand" aria-label="PlaylistIQ home">
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
    <span>Playlist<span className="brand-iq">IQ</span></span>
  </Link>;
}
