"use client";
import { Unavailable } from "@/components/trips/WelcomePage";

export default function UnreachableItinerary() {
  return (
    <Unavailable
      title="The itinerary didn’t load"
      message="Please try again in a moment."
      retry={() => window.location.reload()}
    />
  );
}
