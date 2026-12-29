import { Welcome } from "@/components/trips/WelcomePage";

export default function MissingItinerary() {
  return (
    <Welcome>
      <h1>This link no longer works</h1>
      <p>Ask the trip’s owner for the current one.</p>
    </Welcome>
  );
}
