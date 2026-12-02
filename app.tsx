import { definePluginApp } from '@get-bb/plugin-sdk/app';

function OllamaIcon({ className }: { className?: string }) {
  return <span aria-hidden="true" className={className} style={{ display: 'inline-block', backgroundColor: 'currentColor', mask: 'url("/api/v1/plugins/ollama-cloud-usage/assets/icons/ollama.svg") center / contain no-repeat' }} />;
}

export default definePluginApp(app => {
  app.slots.experimental_providerIcon({ providerKind: 'agent', providerId: 'ollama-cloud', icon: OllamaIcon });
});
