"use client";

import { Users } from "lucide-react";
import { Avatar, useTravelerPhotos } from "../ui/Avatar";
import { MenuChoice } from "../ui/MenuChoice";
import { ViewMenu } from "../ui/ViewMenu";
import type { Planner } from "./usePlanner";

/** Whose itinerary is shown, once a trip has several travelers. */
export function ProfileSwitch({ planner }: { planner: Planner }) {
  const { agenda, identity, labels, overview, profiles, review, switchProfile, tab, travelerId } = planner;
  const photos = useTravelerPhotos();
  if (profiles.length < 2) return null;
  const people = profiles.map((t) => ({ id: t.id, name: labels.get(t.id) ?? t.name }));
  const name = overview ? "Everyone" : people.find((p) => p.id === travelerId)?.name;
  const whose = overview ? "everyone’s plans" : travelerId === identity ? "your own plan" : name + "’s plan";
  return (
    <div className="plan-switch">
      <ViewMenu
        label={"Viewing itinerary: " + name}
        hint={`You’re seeing ${whose}. Click to switch.`}
        icon={<span className="traveler-name">{name}</span>}
        className="traveler-pill"
        menuClass="traveler-menu"
      >
        <div className="pill-choices">
          {people.map((p) => (
            <MenuChoice
              key={p.id}
              mark={<Avatar name={p.name} photo={photos.get(p.id)} />}
              chosen={!overview && p.id === travelerId}
              choose={() => {
                if (overview) agenda.setReview(false);
                switchProfile(p.id);
              }}
            >
              {p.name}
              {p.id === identity && p.name !== "You" && " (you)"}
            </MenuChoice>
          ))}
          {tab === "agenda" && (
            <>
              <hr />
              <MenuChoice
                mark={
                  <Avatar>
                    <Users size={14} />
                  </Avatar>
                }
                chosen={overview}
                choose={() => review("everyone")}
              >
                Everyone
              </MenuChoice>
            </>
          )}
        </div>
      </ViewMenu>
    </div>
  );
}
