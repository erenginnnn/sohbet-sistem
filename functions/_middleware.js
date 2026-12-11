export async function onRequest(context) {
  const country = context.request.cf?.country;

  if (country && country !== 'TR') {
    return new Response(
      '<!DOCTYPE html><html lang="tr"><body style="background:#0d0d0f;color:#e4e4e7;font-family:sans-serif;display:flex;justify-content:center;align-items:center;height:100vh;margin:0;"><p>Bu site sadece Türkiye içinden erişime açıktır.</p></body></html>',
      {
        status: 403,
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      }
    );
  }

  return context.next();
}