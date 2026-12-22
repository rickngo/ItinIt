import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import SharedAgenda from "@/components/trips/SharedAgenda";
import { cloudConfigured, supabaseUrl, supabaseKey } from "@/lib/cloud";
import { decodeSharedTrip } from "@/lib/model";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Shared itinerary · ItinIt",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
} as const;

export default async function SharedTrip({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!cloudConfigured || !/^[a-f0-9]{64}$/.test(token)) notFound();
  const client = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (url, init) => fetch(url, { ...init, cache: "no-store" }),
    },
  });
  const { data, error } = await client.rpc("itinit_read_link", {
    p_token: token,
  });
  if (error) throw new Error("The shared itinerary could not be loaded.");
  if (!data) notFound();
  const { trip, plans } = decodeSharedTrip(data);
  return <SharedAgenda trip={trip} plans={plans} />;
}
