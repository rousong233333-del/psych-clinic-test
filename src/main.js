// 当代人类精神状态 & 内耗诊断书 —— 单题独立版主控制器

import './styles/main.css';
import './styles/poster.css';
import { buildShareUrl, loadQuiz, resolveNickname } from './engine/loader.js';
import { evaluateQuiz, isLikert5Question, LIKERT5_LEVELS } from './engine/scoring.js';
import { renderRadarDataUrl } from './engine/radar.js';
import { buildPosterHtml } from './engine/poster.js';
import { downloadDataUrl, generateQrDataUrl, renderPosterToPng } from './engine/exporter.js';

const $ = (id) => document.getElementById(id);

const state = {
  quiz: null,
  currentIndex: 0,
  answers: [],
  nicknameInput: '',
  resolvedNickname: '',
  lastEval: null,
  lastShareUrl: '',
  lastExportedPng: ''
};

let toastTimer = null;
let copyBtnTimer = null;
let autoAdvanceTimer = null;

function clearAutoAdvance() {
  if (autoAdvanceTimer) {
    clearTimeout(autoAdvanceTimer);
    autoAdvanceTimer = null;
  }
}

function showToast(msg, duration = 2400) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
}

function setView(name) {
  $('viewCover').classList.toggle('active', name === 'cover');
  $('viewQuiz').classList.toggle('active', name === 'quiz');
  $('viewResult').classList.toggle('active', name === 'result');
  $('backCoverBtn').classList.toggle('hidden', name === 'cover');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function syncNicknameInputs(val) {
  state.nicknameInput = val;
  if ($('coverNicknameInput').value !== val) $('coverNicknameInput').value = val;
  if ($('quizNicknameInput').value !== val) $('quizNicknameInput').value = val;
}

async function bootstrap() {
  bindEvents();
  try {
    const quiz = await loadQuiz();
    state.quiz = quiz;
    document.title = quiz.title;
    $('navBrandTitle').textContent = quiz.title;
    $('coverTitle').textContent = quiz.title;
    if (quiz.subtitle) $('coverSubtitle').textContent = quiz.subtitle;
    $('coverCountPill').textContent = quiz.mode === 'likert5'
      ? `${quiz.questions.length} 句五档速刷`
      : `${quiz.questions.length} 道问诊题`;
    $('quizThemeBadge').textContent = quiz.badge;
    $('quizActiveTitle').textContent = quiz.title;
    setView('cover');
  } catch (err) {
    showToast(err?.message || '题库加载失败，请通过静态服务器访问');
  }
}

function startQuiz() {
  clearAutoAdvance();
  if (!state.quiz || !state.quiz.questions.length) {
    showToast('题库尚未就绪，请刷新重试');
    return;
  }
  state.currentIndex = 0;
  state.answers = new Array(state.quiz.questions.length).fill(null);
  state.lastEval = null;
  state.lastExportedPng = '';
  renderCurrentQuestion();
  setView('quiz');
}

function renderCurrentQuestion() {
  clearAutoAdvance();
  const quiz = state.quiz;
  const total = quiz.questions.length;
  const idx = state.currentIndex;
  const q = quiz.questions[idx];
  const likertMode = isLikert5Question(quiz, q);

  $('quizProgressText').textContent = `${idx + 1} / ${total}`;
  $('quizProgressFill').style.width = `${Math.round(((idx + 1) / total) * 100)}%`;
  $('questionIndexLabel').textContent = `Q${idx + 1} / ${total}`;
  $('questionText').textContent = q.text || q.question || '';

  const cardEl = $('questionText').closest('.question-card');
  if (cardEl) cardEl.classList.toggle('likert-mode', likertMode);

  const optsWrap = $('optionsList');
  optsWrap.innerHTML = '';
  optsWrap.className = likertMode ? 'options-list likert5-wrap' : 'options-list';

  if (likertMode) {
    const saved = state.answers[idx];
    const savedChoice = typeof saved === 'string' ? saved : saved?.choice || '';

    const row = document.createElement('div');
    row.className = 'likert5-row';
    row.setAttribute('role', 'radiogroup');
    row.setAttribute('aria-label', '五档符合程度选择');

    LIKERT5_LEVELS.forEach((level) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = savedChoice === level.key;
      btn.className = `likert5-item tone-${level.tone} size-${level.size}${isSelected ? ' selected' : ''}`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(isSelected));
      btn.innerHTML = `
        <span class="likert5-dot" aria-hidden="true"></span>
        <span class="likert5-label">${escapeHtml(level.label)}</span>
      `;
      btn.addEventListener('click', () => {
        clearAutoAdvance();
        state.answers[idx] = { type: 'likert5', choice: level.key };

        row.querySelectorAll('.likert5-item').forEach((item) => {
          item.classList.remove('selected', 'just-picked');
          item.setAttribute('aria-checked', 'false');
        });
        btn.classList.add('selected', 'just-picked');
        btn.setAttribute('aria-checked', 'true');

        autoAdvanceTimer = setTimeout(() => {
          autoAdvanceTimer = null;
          if (idx + 1 < total) {
            state.currentIndex += 1;
            renderCurrentQuestion();
          } else {
            finishQuiz();
          }
        }, 220);
      });
      row.appendChild(btn);
    });

    const tip = document.createElement('div');
    tip.className = 'likert5-hint';
    tip.textContent = '凭第一直觉单手点选，自动切入下一题';

    optsWrap.appendChild(row);
    optsWrap.appendChild(tip);
  } else {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    (q.options || []).forEach((opt, optIdx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = state.answers[idx] === opt;
      btn.className = `option-btn ${isSelected ? 'selected' : ''}`;
      btn.innerHTML = `
        <span class="opt-letter">${letters[optIdx] || optIdx + 1}</span>
        <span>${escapeHtml(opt.label || opt.text || '')}</span>
      `;
      btn.addEventListener('click', () => {
        state.answers[idx] = opt;
        if (idx + 1 < total) {
          state.currentIndex += 1;
          renderCurrentQuestion();
        } else {
          finishQuiz();
        }
      });
      optsWrap.appendChild(btn);
    });
  }

  $('prevQuestionBtn').disabled = idx === 0;
}

async function finishQuiz() {
  const quiz = state.quiz;
  const evalData = evaluateQuiz(quiz, state.answers);
  state.lastEval = evalData;
  state.resolvedNickname = resolveNickname(state.nicknameInput);
  $('resultNicknameInput').value = state.resolvedNickname;

  await renderResultPoster();
  setView('result');
}

async function renderResultPoster() {
  const quiz = state.quiz;
  const evalData = state.lastEval;
  if (!quiz || !evalData) return;

  const shareUrl = buildShareUrl();
  state.lastShareUrl = shareUrl;
  state.lastExportedPng = '';
  $('shareUrlInput').value = shareUrl;

  const radarDataUrl = renderRadarDataUrl(evalData.dimensions);
  const qrDataUrl = await generateQrDataUrl(shareUrl);

  $('posterMount').innerHTML = buildPosterHtml({
    quiz,
    evalData,
    nickname: state.resolvedNickname,
    radarDataUrl,
    qrDataUrl
  });
}

async function handleExportPoster() {
  const btn = $('exportPosterBtn');
  const posterEl = $('posterCard');
  if (!posterEl) return;

  btn.disabled = true;
  const oldText = btn.textContent;
  btn.textContent = '⏳ 正在 3x 高清出图...';

  try {
    const pngDataUrl = await renderPosterToPng(posterEl);
    state.lastExportedPng = pngDataUrl;
    $('previewPosterImg').src = pngDataUrl;
    $('previewModal').classList.remove('hidden');
  } catch (err) {
    showToast(`出图失败：${err?.message || '请重试'}`);
  } finally {
    btn.disabled = false;
    btn.textContent = oldText;
  }
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

async function handleCopyShareLink() {
  const url = state.lastShareUrl || buildShareUrl();
  const ok = await copyText(url);
  if (ok) {
    const btn = $('copyShareLinkBtn');
    btn.textContent = '✅ 已复制';
    clearTimeout(copyBtnTimer);
    copyBtnTimer = setTimeout(() => {
      btn.textContent = '复制链接';
    }, 2000);
    showToast('已复制挂号链接，直接发给好友开测！');
  } else {
    $('shareUrlInput').focus();
    $('shareUrlInput').select();
    showToast('自动复制受限，已帮你选中链接，直接长按复制即可');
  }
}

async function handleNativeShare() {
  const url = state.lastShareUrl || buildShareUrl();
  const title = state.quiz?.title || document.title;
  const resultTitle = state.lastEval?.result?.title || '';
  const text = resultTitle
    ? `我在《${title}》被确诊为「${resultTitle}」，你也来挂号测测精神状态：`
    : `来做《${title}》赛博问诊吧：`;

  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  const ok = await copyText(`${text} ${url}`);
  showToast(ok ? '已复制带结果文案的分享链接，去聊天框粘贴发给好友吧！' : '复制失败，请直接复制上方链接框');
}

function bindEvents() {
  $('coverNicknameInput').addEventListener('input', (e) => syncNicknameInputs(e.target.value));
  $('quizNicknameInput').addEventListener('input', (e) => syncNicknameInputs(e.target.value));

  $('startQuizBtn').addEventListener('click', startQuiz);
  $('backCoverBtn').addEventListener('click', () => {
    clearAutoAdvance();
    setView('cover');
  });

  $('prevQuestionBtn').addEventListener('click', () => {
    clearAutoAdvance();
    if (state.currentIndex > 0) {
      state.currentIndex -= 1;
      renderCurrentQuestion();
    }
  });

  $('applyNickBtn').addEventListener('click', async () => {
    const nextRaw = $('resultNicknameInput').value;
    syncNicknameInputs(nextRaw);
    state.resolvedNickname = resolveNickname(nextRaw);
    $('resultNicknameInput').value = state.resolvedNickname;
    await renderResultPoster();
    showToast('病历姓名已更新！');
  });

  $('retakeQuizBtn').addEventListener('click', startQuiz);
  $('exportPosterBtn').addEventListener('click', handleExportPoster);
  $('copyShareLinkBtn').addEventListener('click', handleCopyShareLink);
  $('modalCopyLinkBtn').addEventListener('click', handleCopyShareLink);
  $('nativeShareBtn').addEventListener('click', handleNativeShare);

  $('shareUrlInput').addEventListener('click', (e) => {
    e.target.select();
  });

  $('downloadPngBtn').addEventListener('click', () => {
    if (!state.lastExportedPng) return;
    downloadDataUrl(state.lastExportedPng, `赛博精神科病历-${Date.now()}.png`);
    showToast('高清 PNG 病历已开始下载！');
  });

  const closeModal = () => $('previewModal').classList.add('hidden');
  $('closeModalBtn').addEventListener('click', closeModal);
  $('closeModalBackdrop').addEventListener('click', closeModal);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

document.addEventListener('DOMContentLoaded', bootstrap);
