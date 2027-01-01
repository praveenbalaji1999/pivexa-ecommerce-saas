/**
 * Prints a full HTML document immediately using a hidden iframe.
 * Never blocked by browser pop-up blockers and keeps the current admin screen intact.
 */
export function printHtmlDirectly(html: string): boolean {
  if (typeof document === 'undefined') return false;
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!win || !doc) {
    iframe.remove();
    return false;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    setTimeout(() => {
      try {
        iframe.remove();
      } catch {
        // ignore cleanup errors
      }
    }, 1000);
  };

  win.onafterprint = cleanup;
  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } finally {
      setTimeout(cleanup, 60_000);
    }
  }, 180);

  return true;
}

/**
 * Opens a blank preview window synchronously during a user click so browsers
 * will not block it while waiting for an async API response.
 */
export function preOpenPrintWindow(title = 'Preparing printable document...'): Window | null {
  if (typeof window === 'undefined') return null;
  const w = window.open('', '_blank');
  if (w) {
    w.document.open();
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>` +
        `<style>body{font-family:Segoe UI,Arial,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;color:#334155;background:#f8fafc}</style>` +
        `</head><body><div>${title}</div></body></html>`,
    );
    w.document.close();
  }
  return w;
}

export function renderIntoPrintWindow(html: string, existingWindow?: Window | null): boolean {
  if (existingWindow && !existingWindow.closed) {
    existingWindow.document.open();
    existingWindow.document.write(html);
    existingWindow.document.close();
    existingWindow.focus();
    return true;
  }
  const w = typeof window !== 'undefined' ? window.open('', '_blank') : null;
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    return true;
  }
  return printHtmlDirectly(html);
}
