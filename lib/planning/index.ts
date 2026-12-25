// Every change to a trip. Each function takes a trip and returns the changed one.
export { updateTripDetails } from "./clocks";
export { changedRecords } from "./records";
export { splitVisits, affectedVisits, changeAttendance } from "./attendance";
export { addTravelers, travelerPlans, deleteTraveler } from "./travelers";
export {
  type VisitAction,
  type SeparatePlan,
  planSeparately,
  changeMembers,
  removePlan,
  moveSplit,
  resizeSplit,
} from "./splits";
export { isQuickItem } from "./records";
export { applyItem, canUnplan, moveEntry, startEntry, keepQuickItem, deleteEntry } from "./entries";
export { saveStay, changeNight } from "./stays";
export { type HotelChange, changeHotel, chooseHotel, compareWith, dropHotel } from "./stayOptions";
export { addOption, bookingFor, chooseOption, dropOption, optionBookings } from "./visitOptions";
export { saveMode, type LegPlan, saveJourney } from "./journeys";
export {
  type ActivityChanges,
  editActivities,
  type GroupAction,
  selectionScope,
  changeSelection,
} from "./groups";
export { EditConflict, keepMine, foreseeEdit, sameTrip, mergeEdit } from "./merging";
export { type PersonalEdit, personalEdit, reverseEdit } from "./history";
