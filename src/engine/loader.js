// 单题独立版加载器（纯静态 JSON 驱动，自动读取当前部署地址生成分享链接与二维码）

const ANONYMOUS_PREFIX = '热心患者';

export async function loadQuiz() {
  const res = await fetch('./quiz.json', { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`无法加载题库数据（HTTP ${res.status}）`);
  }
  const quiz = await res.json();
  return normalizeQuiz(quiz);
}

function normalizeQuiz(quiz) {
  const dimensions = Array.isArray(quiz.dimensions) && quiz.dimensions.length >= 3
    ? quiz.dimensions.slice(0, 8).map((d, idx) => {
        const max = Number(d.max) > 0 ? Number(d.max) : 100;
        const overflowMax = Number(d.overflowMax) > max ? Number(d.overflowMax) : Math.round(max * 1.35);
        return {
          key: String(d.key || `dim${idx + 1}`),
          label: String(d.label || `维度${idx + 1}`),
          max,
          overflowMax,
          initial: Number.isFinite(Number(d.initial)) ? Number(d.initial) : 0
        };
      })
    : [];

  return {
    id: String(quiz.id || 'psych-clinic'),
    title: String(quiz.title || '当代人类精神状态 & 内耗诊断书'),
    subtitle: String(quiz.subtitle || ''),
    mode: String(quiz.mode || ''),
    badge: String(quiz.badge || '赛博门诊 · 21题速刷版'),
    qrCaption: String(quiz.qrCaption || '长按扫码挂号，领取你的专属精神状态病历单'),
    dimensions,
    questions: Array.isArray(quiz.questions) ? quiz.questions : [],
    results: Array.isArray(quiz.results) ? quiz.results : []
  };
}

export function buildShareUrl() {
  return `${window.location.origin}${window.location.pathname}`;
}

export function resolveNickname(rawInput) {
  const clean = String(rawInput || '').trim();
  if (clean) return clean.slice(0, 18);
  const randCode = Math.floor(1000 + Math.random() * 9000);
  return `${ANONYMOUS_PREFIX} #${randCode}`;
}
