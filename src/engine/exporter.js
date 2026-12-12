// 纯本地动态二维码生成 + 3x 高清长图导出（完全离线、零 CORS 污染、兼容微信/QQ 浏览器）

import QRCode from 'qrcode';
import html2canvas from 'html2canvas';

export async function generateQrDataUrl(shareUrl) {
  return QRCode.toDataURL(shareUrl, {
    width: 260,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });
}

export async function renderPosterToPng(posterEl) {
  if (!posterEl) throw new Error('未找到海报节点');

  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {}
  }

  const imgs = Array.from(posterEl.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve;
      });
    })
  );

  const canvas = await html2canvas(posterEl, {
    scale: 3,
    useCORS: true,
    allowTaint: false,
    backgroundColor: null,
    logging: false,
    scrollX: 0,
    scrollY: -window.scrollY
  });

  return canvas.toDataURL('image/png', 1.0);
}

export function downloadDataUrl(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
