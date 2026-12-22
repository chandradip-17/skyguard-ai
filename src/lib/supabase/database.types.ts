/** Matches supabase/migrations. After a schema change, regenerate with `supabase gen types typescript`. */
type Table<Row, Insert, Update = never> = { Row: Row; Insert: Insert; Update: Update; Relationships: [] };

type ProfileRow = { id: string; full_name: string | null; avatar_url: string | null; role: string; created_at: string };
type FavoriteRow = { id: string; user_id: string; place_id: string; city: string; region: string | null; country: string | null; country_code: string | null; latitude: number; longitude: number; created_at: string };
type PreferencesRow = {
  user_id: string; temperature_unit: string; wind_unit: string; rain_unit: string; clock_format: string; language: string; advice_profile: string;
  notifications_enabled: boolean; notification_types: Record<string, boolean>; updated_at: string;
};
type ReportRow = {
  id: string; user_id: string; report_type: string; description: string; latitude: number; longitude: number; area: string;
  image_path: string | null; verification_status: string; confirmations: number; created_at: string;
};
type ConfirmationRow = { report_id: string; user_id: string; created_at: string };

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, never, Partial<Pick<ProfileRow, "full_name" | "avatar_url">>>;
      favorite_locations: Table<FavoriteRow, Omit<FavoriteRow, "id" | "created_at">>;
      weather_preferences: Table<PreferencesRow, Omit<PreferencesRow, "updated_at">, Partial<Omit<PreferencesRow, "updated_at">>>;
      community_reports: Table<ReportRow, Pick<ReportRow, "report_type" | "description" | "latitude" | "longitude" | "area" | "image_path">>;
      report_confirmations: Table<ConfirmationRow, Pick<ConfirmationRow, "report_id">>;
    };
    Views: Record<never, never>;
    Functions: { moderate_report: { Args: { report: string; new_status: string }; Returns: undefined } };
  };
};
