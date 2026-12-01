import { initAnalytics } from "./analytics.js";
try { initAnalytics(); } catch { /* Error pages remain usable without analytics. */ }
