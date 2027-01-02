import {
  Ellipsis,
  MessageSquareWarning,
  Palette,
  Pencil,
  Settings,
  Share2,
  SquareDashedMousePointer,
  UserRound,
  Users,
} from "lucide-react";
import { ViewSettingsWindow } from "../agenda/controls/ViewSettings";
import { type RecoveryState, RecoveryButtons } from "../planner/saving/Recovery";
import type { Planner } from "../planner/usePlanner";
import { MenuChoice } from "../ui/lists/MenuChoice";
import { SeparatePlansIcon, TrainPlus } from "../ui/marks/toolIcons";
import { ViewMenu } from "../ui/lists/ViewMenu";

export function PhoneMenu({
  view,
  page,
  agenda,
  group,
  openers,
  dialogs: { feedback },
  saving,
  recovery,
}: Pick<Planner, "view" | "page" | "agenda" | "group" | "openers" | "dialogs" | "saving"> & {
  recovery: RecoveryState;
}) {
  const { cloudTrip, colors, trip } = view;
  const { tab } = page;
  const { addTransport, show } = openers;
  const { busy } = saving;
  const planning = busy || group.active || page.readOnly;
  const icon = { size: 16, "aria-hidden": true } as const;
  return (
    <>
      <ViewMenu label="More" icon={<Ellipsis size={18} />} className="tool phone-more" menuClass="phone-menu">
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
              <MenuChoice mark={<TrainPlus {...icon} />} disabled={planning} choose={() => addTransport()}>
                Add transport
              </MenuChoice>
              <MenuChoice
                mark={<SeparatePlansIcon {...icon} />}
                disabled={planning}
                choose={() => show({ kind: "separatePlans", base: trip })}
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
            disabled={busy}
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
          {cloudTrip.role === "owner" && (
            <MenuChoice mark={<Share2 {...icon} />} choose={() => show({ kind: "share" })}>
              Share trip
            </MenuChoice>
          )}
          <MenuChoice mark={<Palette {...icon} />} choose={() => show({ kind: "legend" })}>
            Legend
          </MenuChoice>
          <MenuChoice mark={<MessageSquareWarning {...icon} />} choose={() => feedback.show(true)}>
            Send feedback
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
