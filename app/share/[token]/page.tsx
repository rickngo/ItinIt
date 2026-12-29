import { notFound } from "next/navigation";
import SharedAgenda from "@/components/trips/SharedAgenda";
import { call } from "@/lib/cloud/call";
import { cloudConfigured } from "@/lib/cloud/config";
import { requestDatabase } from "@/lib/cloud/server";
import { decodeSharedTrip, TRIP_FORMAT } from "@/lib/model";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Shared itinerary · ItinIt",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
} as const;

export default async function SharedTrip({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!cloudConfigured || !/^[a-f0-9]{64}$/.test(token)) notFound();
  const { data, error } = await call(requestDatabase(), "itinit_read_link", {
    p_token: token,
    p_format: TRIP_FORMAT,
  });
  if (error) throw new Error("The shared itinerary could not be loaded.");
  if (!data) notFound();
  return <SharedAgenda {...decodeSharedTrip(data)} />;
}
