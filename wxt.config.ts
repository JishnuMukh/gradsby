import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Leeway: Degree Planner for Degree Works',
    short_name: 'Leeway',
    // First version with every API and CSS feature used here.
    minimum_chrome_version: '117',
    description:
      'Plan remaining semesters, see prerequisite bottlenecks, and compare the cost of each graduation date. Runs only on your device.',
    permissions: ['activeTab', 'scripting', 'storage'],
    optional_host_permissions: ['https://*.edu/*'],
    content_security_policy: {
      extension_pages:
        "script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'; img-src 'self' data:; font-src 'self'",
    },
  },
  hooks: {
    // WXT turns runtime content script matches into required host access. Leeway asks per site.
    'build:manifestGenerated': (_, manifest) => {
      delete manifest.host_permissions;
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});
