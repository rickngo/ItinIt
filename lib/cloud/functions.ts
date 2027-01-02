/** Made from the migrations. After changing those, run `npx vitest run function-types -u`. */
export type DatabaseFunctions = {
  itinit_account_name: Record<string, never>;
  itinit_account_settings: Record<string, never>;
  itinit_activity_interests: { p_id: string; p_activities?: string[] | null };
  itinit_assign_traveler: { p_id: string; p_revision: number; p_traveler: string; p_account: string };
  itinit_change_invite_link: { p_id: string; p_change: string };
  itinit_change_traveler: {
    p_id: string;
    p_revision: number;
    p_action: string;
    p_traveler: string | null;
    p_from?: string | null;
    p_change?: unknown;
    p_confirm_bookings?: boolean | null;
  };
  itinit_change_view_link: { p_id: string; p_change: string };
  itinit_count_map_requests: { p_kind: string; p_wanted: number };
  itinit_create_trip: { p_trip: unknown; p_self?: string | null };
  itinit_delete_account: { p_heirs: unknown };
  itinit_delete_trip: { p_id: string };
  itinit_invitation: { p_token: string };
  itinit_invite_link: { p_id: string };
  itinit_join_trip: { p_token: string };
  itinit_keep_map_positions: { p_id: string; p_found: unknown };
  itinit_leave_trip: { p_id: string };
  itinit_load_trip: { p_id: string };
  itinit_load_trips: { p_known?: unknown; p_open?: string[] | null; p_only?: string[] | null };
  itinit_map_positions: { p_id: string; p_keys: string[] };
  itinit_photos: { p_known?: unknown };
  itinit_read_link: { p_token: string };
  itinit_remove_editor: { p_id: string; p_account: string };
  itinit_save_change: { p_id: string; p_revision: number; p_change: unknown; p_exact?: boolean | null };
  itinit_save_name: { p_first: string; p_last: string; p_preferred: string; p_revision: number };
  itinit_save_photo: { p_photo: string | null };
  itinit_save_settings: { p_settings: unknown };
  itinit_send_feedback: {
    p_report: string;
    p_message: string;
    p_trip: string;
    p_section: string;
    p_version: string;
    p_browser: string;
    p_screenshot?: string | null;
  };
  itinit_set_activity_interest: {
    p_id: string;
    p_activity_id: string;
    p_interested: boolean;
    p_alone?: boolean | null;
  };
  itinit_view_link: { p_id: string };
};
