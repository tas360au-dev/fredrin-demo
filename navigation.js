import { initAnalytics } from "./js/analytics.js";
import { initAnalyticsDashboard } from "./js/analytics-dashboard.js";
import { initNavigation } from "./js/navigation.js?v=20261202-seo-1";
import { initSidebar } from "./js/sidebar.js";
import { initAccountPanels } from "./js/account-panels.js";
import { initNotifications } from "./js/notifications.js";
import { initNavigationTooltips } from "./js/tooltips.js";
import { initThemeSettings } from "./js/theme-settings.js";
import { initCat } from "./js/cat.js";
import { initExperience } from "./js/experience.js";
import { initMobileLayout } from "./js/mobile-layout.js";

const navigation = initNavigation();
const accountPanels = initAccountPanels();
initNotifications();
const tooltips = initNavigationTooltips(navigation.links);
initCat();
initExperience();

initThemeSettings(accountPanels);
initSidebar(navigation);
initMobileLayout({ navigation, accountPanels, tooltips });
try {
  const analytics = initAnalytics(navigation);
  initAnalyticsDashboard(navigation, analytics);
} catch { /* Portfolio interactions remain independent of analytics. */ }
