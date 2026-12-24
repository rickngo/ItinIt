import {
  Ellipsis,
  Palette,
  Pencil,
  Settings,
  Share2,
  SquareDashedMousePointer,
  UserRound,
  Users,
} from "lucide-react";
import { ViewSettingsWindow } from "../agenda/ViewSettings";
import { type RecoveryState, RecoveryButtons } from "../planner/Recovery";
import type { Planner } from "../planner/usePlanner";
import { MenuChoice } from "../ui/MenuChoice";
import { SplitDown, TrainPlus } from "../ui/toolIcons";
import { ViewMenu } from "../ui/ViewMenu";

/** What the desktop keeps in its header and toolbar, behind one button. */
export function PhoneMenu({ planner, recovery }: { planner: Planner; recovery: RecoveryState }) {
  const { agenda, cloudEntry, colors, disabled, group, openJourney, show, tab, trip } = planner;
  const planning = disabled || group.active || agenda.review;
  const icon = { size: 16, "aria-hidden": true } as const;
  return (
    <>
      <ViewMenu label="More" icon={<Ellipsis size={18} />} className="tool" menuClass="phone-menu">
        <div className="pill-choices">
          <RecoveryButtons recovery={recovery} words />
          <hr />
          {tab === "agenda" && (
            <>
              <MenuChoice
                mark={<SquareDashedMousePointer {...icon} />}
                disabled={planning}
                choose={group.begin}
              >
                Select
              </MenuChoice>
              <MenuChoice mark={<TrainPlus {...icon} />} disabled={planning} choose={() => openJourney()}>
                Add transport
              </MenuChoice>
              <MenuChoice
                mark={<SplitDown {...icon} />}
                disabled={planning}
                choose={() => show({ kind: "split", base: trip })}
              >
                Plan separately
              </MenuChoice>
              <MenuChoice
                mark={<Settings {...icon} />}
                choose={() => document.getElementById("view-settings")?.showPopover()}
              >
                View settings
              </MenuChoice>
              <hr />
            </>
          )}
          <MenuChoice
            mark={<Pencil {...icon} />}
            disabled={disabled}
            choose={() => show({ kind: "trip-settings", base: trip })}
          >
            Edit trip
          </MenuChoice>
          <MenuChoice
            mark={<Users {...icon} />}
            disabled={planning}
            choose={() => show({ kind: "travelers" })}
          >
            Manage travelers
          </MenuChoice>
          {cloudEntry.role === "owner" && (
            <MenuChoice mark={<Share2 {...icon} />} choose={() => show({ kind: "share" })}>
              Share trip
            </MenuChoice>
          )}
          <MenuChoice mark={<Palette {...icon} />} choose={() => show({ kind: "legend" })}>
            Legend
          </MenuChoice>
          <MenuChoice mark={<UserRound {...icon} />} choose={() => show({ kind: "account" })}>
            Profile
          </MenuChoice>
        </div>
      </ViewMenu>
      {tab === "agenda" && <ViewSettingsWindow settings={agenda} colors={colors} />}
    </>
  );
}
