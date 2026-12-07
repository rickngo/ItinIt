import Link from "next/link";
export default function MissingItinerary() {
  return (
    <main style={{ maxWidth: 540, margin: "15vh auto", padding: 24 }}>
      <h1>Itinerary unavailable</h1>
      <p>Ask the trip owner for a current view link.</p>
      <Link href="/">Open ItinIt</Link>
    </main>
  );
}
