# Smart Inverter Monitoring dashboard

A zero-install web dashboard for the IPS / hybrid inverter gateway.
No framework, no build step, no CDN - open it from any static host, or serve it
from your laptop with `node serve.js`.

## Run

```bash
cd dashboard
node serve.cjs         # http://localhost:8090
```

You can also open `index.html` directly, or drop the folder on GitHub Pages /
Netlify / any static host.

## Data sources

Edit `config.js`:

```js
supabaseUrl: '',       // optional long-term history
esp32BaseUrl: '',      // e.g. 'http://192.168.4.1' (the ESP32 gateway)
source: 'auto'         // 'auto' | 'http' | 'supabase'
```

`auto` picks Supabase when configured, then the ESP32 gateway. There is no
demo mode: if nothing is configured the dashboard says so instead of showing
fake numbers.

## What it shows

- **Energy flow**: PV, battery, inverter, grid, grid load, backup load with
  animated direction-aware links
- **Operating data**: day / month / year / lifetime totals
- **Power chart**: PV, grid (negative = import), battery and total load, with
  toggleable legend and a hover readout
- **Details**: latest reading, connection info, daily summary table
- Bangla / English switch with locale-correct numerals

## Files

```
index.html          structure
assets/styles.css   design tokens + layout
assets/app.js       data sources, flow diagram, chart, i18n
config.js           your deployment settings
serve.cjs           optional zero-dependency preview server
```

## Data contract

Readings use snake_case fields shared with the firmware and Supabase:

`ts, pv_power_w, grid_power_w, battery_power_w, load_power_w, backup_load_w,
inverter_power_w, battery_soc, battery_voltage, pv_daily_kwh,
grid_import_daily_kwh, grid_export_daily_kwh, load_daily_kwh,
backup_daily_kwh, ac_coupled_daily_kwh`

Sign conventions: `grid_power_w` positive = export, negative = import;
`battery_power_w` positive = charging, negative = discharging.
