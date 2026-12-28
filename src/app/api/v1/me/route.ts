import { requireApiKey } from '@/lib/auth/api-context';
import { getAccountName } from '@/lib/api-keys/store';
import { ok, toApiErrorResponse } from '@/lib/api/v1/respond';
import { fetchAccountTemplates } from '@/lib/settings/account-catalog';

export async function GET(request: Request) {
  try {
    const ctx = await requireApiKey(request);
    const name = await getAccountName(ctx.accountId);

    const url = new URL(request.url);
    const include = (url.searchParams.get('include') || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    let messaging:
      | {
          configured: boolean;
          templates: Array<{
            name: string;
            language: string;
            status: string;
            body_text: string;
            header_type?: string | null;
            footer_text?: string | null;
            buttons?: unknown[];
          }>;
        }
      | undefined;

    if (include.includes('messaging')) {
      const [{ data: config }, rawTemplates] = await Promise.all([
        ctx.supabase
          .from('whatsapp_config')
          .select('phone_number_id, access_token')
          .eq('account_id', ctx.accountId)
          .maybeSingle(),
        fetchAccountTemplates(ctx.supabase, ctx.accountId),
      ]);

      const configured = Boolean(config?.phone_number_id && config?.access_token);
      messaging = {
        configured,
        templates: rawTemplates.map((t: any) => ({
          name: t.name,
          language: t.language,
          status: t.status,
          body_text: t.body_text ?? t.body ?? '',
          header_type: t.header_type ?? undefined,
          footer_text: t.footer_text ?? undefined,
          buttons: Array.isArray(t.buttons) ? t.buttons : undefined,
        })),
      };
    }

    return ok({
      account: { id: ctx.accountId, name },
      key: { id: ctx.keyId, scopes: ctx.scopes },
      ...(messaging ? { messaging } : {}),
    });
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
