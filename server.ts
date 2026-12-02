import { defineRpcContract, type BbPluginApi } from '@get-bb/plugin-sdk';
import { z } from 'zod';
import { load } from 'cheerio';

const identity = { plan: null, accountEmail: null, planLabel: null } as const;
const windowSchema = z.object({ id: z.string(), kind: z.enum(['five-hour', 'weekly']), label: z.string(), usedPercent: z.number().nonnegative(), resetsAt: z.string().nullable(), model: z.null(), cost: z.null() });
const base = { plan: z.null(), accountEmail: z.string().nullable(), planLabel: z.string().nullable() };
const usageSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ok'), ...base, windows: z.array(windowSchema) }),
  z.object({ status: z.literal('unauthenticated'), ...base }),
  z.object({ status: z.literal('expired'), ...base }),
  z.object({ status: z.literal('error'), ...base, message: z.string() }),
]);
const resourceSchema = z.object({ accountKey: z.null(), id: z.string(), providerId: z.string(), label: z.string(), scope: z.object({ kind: z.literal('host'), hostId: z.string(), hostName: z.string() }) });
export const contract = defineRpcContract({
  'provider-usage.v1.listResources': {
    input: z.object({}).strict(), output: z.object({ resources: z.array(resourceSchema) }),
    experimental_description: 'List the Ollama Cloud usage account.',
  },
  'provider-usage.v1.getResource': {
    input: z.object({ resourceId: z.string(), refresh: z.boolean() }).strict(),
    output: z.object({ accountKey: z.null(), observedAt: z.number().int().nullable(), usage: usageSchema }),
    experimental_description: 'Read Ollama Cloud session and weekly quota.',
  },
});
type Usage = z.infer<typeof usageSchema>;

export function parseUsage(html: string): Usage {
  const $ = load(html);
  const find = (name: string) => {
    const pattern = new RegExp(`^${name} usage\\s+(\\d+(?:\\.\\d+)?)%\\s*used$`, 'i');
    const matches = $('[data-usage-track][aria-label]').filter((_, element) => pattern.test($(element).attr('aria-label') ?? ''));
    if (matches.length !== 1) return null;
    const value = Number(matches.attr('aria-label')!.match(pattern)![1]);
    if (!Number.isFinite(value) || value < 0) return null;
    const meter = matches.closest('[data-usage-meter]');
    const resetNodes = meter.length === 1 ? meter.parent().children('.local-time[data-time]') : $();
    const raw = resetNodes.length === 1 ? resetNodes.attr('data-time') : undefined;
    const timestamp = raw && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(raw) ? Date.parse(raw) : NaN;
    return { value, resetsAt: Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null };
  };
  const session = find('Session');
  const weekly = find('Weekly');
  if (session === null || weekly === null) return { status: 'error', ...identity, message: 'Ollama usage was not found; the page may have changed.' };
  const planNodes = $('#usage-plan');
  const planText = planNodes.length === 1 ? planNodes.text().trim() : '';
  const planLabel = /^[a-z][a-z0-9 -]{0,39}$/i.test(planText) ? planText.replace(/^./, char => char.toUpperCase()) : null;
  const names = $('#settings-account-menu-name');
  const emailText = names.length === 1 ? names.next('div').text().trim() : '';
  const accountEmail = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(emailText) && emailText.length <= 254 ? emailText : null;
  return { status: 'ok', ...identity, accountEmail, planLabel, windows: [
    { id: 'session', kind: 'five-hour', label: 'Session', usedPercent: session.value, resetsAt: session.resetsAt, model: null, cost: null },
    { id: 'weekly', kind: 'weekly', label: 'Weekly', usedPercent: weekly.value, resetsAt: weekly.resetsAt, model: null, cost: null },
  ] };
}

async function collect(secret: string | undefined): Promise<Usage> {
  if (!secret) return { status: 'unauthenticated', ...identity };
  const token = secret.trim().replace(/^__Secure-session=/, '');
  if (!/^[\x21-\x2b\x2d-\x3a\x3c-\x7e]{1,4096}$/.test(token)) return { status: 'error', ...identity, message: 'Invalid session cookie. Enter only the __Secure-session value.' };
  try {
    const response = await fetch('https://ollama.com/settings', {
      headers: { cookie: `__Secure-session=${token}` }, redirect: 'manual', signal: AbortSignal.timeout(15000),
    });
    if ([301, 302, 303, 307, 308, 401, 403].includes(response.status)) return { status: 'expired', ...identity };
    if (!response.ok || !response.body) return { status: 'error', ...identity, message: 'Ollama usage request failed.' };
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let html = '', size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2_000_000) { await reader.cancel(); return { status: 'error', ...identity, message: 'Ollama usage page exceeded the size limit.' }; }
      html += decoder.decode(value, { stream: true });
    }
    return parseUsage(html + decoder.decode());
  } catch {
    return { status: 'error', ...identity, message: 'Could not reach Ollama usage.' };
  }
}

export default function plugin(bb: BbPluginApi) {
  const settings = bb.settings.define({ sessionCookie: { type: 'string', label: 'Ollama __Secure-session cookie', secret: true } });
  let cached: { usage: Usage; observedAt: number } | null = null;
  let generation = 0;
  settings.onChange(() => { cached = null; generation++; });
  bb.rpc.register(contract, {
    'provider-usage.v1.listResources': async () => {
      const [config, hosts] = await Promise.all([bb.sdk.system.config(), bb.sdk.hosts.list()]);
      const host = hosts.find(item => item.id === config.primaryHostId);
      return { resources: host ? [{ id: 'account', providerId: 'ollama-cloud', label: 'Ollama Cloud', accountKey: null, scope: { kind: 'host' as const, hostId: host.id, hostName: host.name } }] : [] };
    },
    'provider-usage.v1.getResource': async ({ resourceId, refresh }) => {
      if (resourceId !== 'account') throw new Error('Unknown usage resource');
      if (!refresh && cached && Date.now() - cached.observedAt < 300_000) return { accountKey: null, ...cached };
      const current = generation;
      const { sessionCookie } = await settings.get();
      const usage = await collect(sessionCookie);
      if (generation !== current) return { accountKey: null, observedAt: null, usage: { status: 'error' as const, ...identity, message: 'Settings changed; refresh usage.' } };
      if (usage.status === 'ok') { cached = { usage, observedAt: Date.now() }; return { accountKey: null, ...cached }; }
      cached = null;
      return { accountKey: null, observedAt: null, usage };
    },
  }, { experimental_discoverable: true, experimental_description: 'Ollama Cloud usage source' });
}
