/*
 * Smart Inverter Monitoring dashboard configuration.
 *
 * This dashboard shows real data only - there is no demo mode.
 * Data source precedence ("source: auto"):
 *   1. supabaseUrl set   -> Supabase (long-term history)
 *   2. esp32BaseUrl set  -> ESP32-C6 gateway on your LAN
 *   3. neither           -> a setup message (nothing is faked)
 *
 * Use the anon / publishable Supabase key only, with SELECT-only RLS.
 */
window.SMART_INVERTER_CONFIG = {
  // Long-term history (optional)
  supabaseUrl: '',          // e.g. 'https://abcd1234.supabase.co'
  supabaseAnonKey: '',      // anon key, read-only via RLS
  readingsTable: 'readings',
  summaryView: 'daily_summary',

  // Local gateway (optional) - the ESP32-C6 serves /api/telemetry and /api/history
  esp32BaseUrl: '',         // e.g. 'http://192.168.4.1' or 'http://solar-esp32.local'

  // 'auto' | 'http' | 'supabase'
  source: 'auto',

  refreshSeconds: 60,
  inverterRatedKw: 5
};
