// 通用多模型计分与结果匹配引擎（支持传统 options 选项与 likert5 五档量表，支持破框未钳位高分判定）

export const LIKERT5_LEVELS = [
  { key: 'strongly_agree', label: '完全符合', size: 'lg', tone: 'agree-strong' },
  { key: 'agree', label: '比较符合', size: 'md', tone: 'agree-mild' },
  { key: 'neutral', label: '中立', size: 'sm', tone: 'neutral' },
  { key: 'disagree', label: '比较不符合', size: 'md', tone: 'disagree-mild' },
  { key: 'strongly_disagree', label: '完全不符合', size: 'lg', tone: 'disagree-strong' }
];

/**
 * 判断某道题是否启用 likert5 五档量表模式
 */
export function isLikert5Question(quiz, question) {
  const hasOptions = Array.isArray(question?.options) && question.options.length > 0;
  if (hasOptions) return false;
  const mode = String(question?.mode || quiz?.mode || '').toLowerCase();
  return mode === 'likert5';
}

/**
 * 根据 likert5 档位计算单题对各维度的原始增量（保留浮点，最终汇总后统一四舍五入）
 */
export function computeLikert5Delta(question, choiceKey) {
  const delta = {};
  if (!question || !choiceKey) return delta;

  const hasScoreObj = (obj) => obj && typeof obj === 'object' && Object.keys(obj).length > 0;
  const addScaled = (scoreObj, weight) => {
    if (!scoreObj || typeof scoreObj !== 'object') return;
    for (const [k, v] of Object.entries(scoreObj)) {
      const num = Number(v);
      if (Number.isFinite(num)) {
        delta[k] = (delta[k] || 0) + num * weight;
      }
    }
  };

  switch (choiceKey) {
    case 'strongly_agree':
      addScaled(question.agreeScores, 1.0);
      break;
    case 'agree':
      addScaled(question.agreeScores, 0.6);
      break;
    case 'neutral':
      if (hasScoreObj(question.neutralScores)) {
        addScaled(question.neutralScores, 1.0);
      }
      break;
    case 'disagree':
      if (hasScoreObj(question.disagreeScores)) {
        addScaled(question.disagreeScores, 0.6);
      } else {
        addScaled(question.agreeScores, -0.3);
      }
      break;
    case 'strongly_disagree':
      if (hasScoreObj(question.disagreeScores)) {
        addScaled(question.disagreeScores, 1.0);
      } else {
        addScaled(question.agreeScores, -0.5);
      }
      break;
    default:
      break;
  }

  return delta;
}

/**
 * 根据答题记录计算多维得分、标签权重并匹配唯一结果
 * @param {object} quiz 标准化后的题库对象
 * @param {Array<object|string>} selectedAnswers 每道题选中的选项对象或 likert5 档位记录
 */
export function evaluateQuiz(quiz, selectedAnswers) {
  const dims = quiz.dimensions;
  const rawScores = {};
  const tagWeights = {};

  for (const d of dims) {
    rawScores[d.key] = Number(d.initial) || 0;
  }

  const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
  const total = Math.max(questions.length, Array.isArray(selectedAnswers) ? selectedAnswers.length : 0);

  for (let i = 0; i < total; i++) {
    const q = questions[i];
    const ans = selectedAnswers?.[i];
    if (!ans) continue;

    if (q && isLikert5Question(quiz, q)) {
      const choiceKey = typeof ans === 'string' ? ans : ans.choice;
      const deltaMap = computeLikert5Delta(q, choiceKey);
      for (const [k, delta] of Object.entries(deltaMap)) {
        rawScores[k] = (rawScores[k] || 0) + delta;
      }
      continue;
    }

    // 兼容传统 options 选项题型
    if (typeof ans === 'object') {
      if (ans.scores && typeof ans.scores === 'object') {
        for (const [k, delta] of Object.entries(ans.scores)) {
          const num = Number(delta);
          if (Number.isFinite(num)) {
            rawScores[k] = (rawScores[k] || 0) + num;
          }
        }
      }
      if (ans.tags && typeof ans.tags === 'object') {
        for (const [tag, weight] of Object.entries(ans.tags)) {
          const num = Number(weight);
          if (Number.isFinite(num)) {
            tagWeights[tag] = (tagWeights[tag] || 0) + num;
          }
        }
      } else if (Array.isArray(ans.tags)) {
        for (const tag of ans.tags) {
          const key = String(tag || '').trim();
          if (key) tagWeights[key] = (tagWeights[key] || 0) + 1;
        }
      }
    }
  }

  // 最终各维度四舍五入取整，下限钳位为 0，上限不截断在 100（保留真实破框分以触发隐藏破框结局）
  const dimensionResults = dims.map((d) => {
    const val = Math.max(0, Math.round(rawScores[d.key] || 0));
    const pct = d.max > 0 ? Math.max(0, Math.round((val / d.max) * 100)) : 0;
    const isOverflow = val > d.max;
    return {
      key: d.key,
      label: d.label,
      value: val,
      max: d.max,
      percent: pct,
      isOverflow
    };
  });

  const totalScore = dimensionResults.reduce((acc, d) => acc + d.value, 0);
  const maxTotalScore = dimensionResults.reduce((acc, d) => acc + d.max, 0);
  const avgPercent = Math.round(
    dimensionResults.reduce((acc, d) => acc + Math.min(100, d.percent), 0) / Math.max(1, dimensionResults.length)
  );
  const overflowDims = dimensionResults.filter((d) => d.isOverflow);

  // 按百分比找最高分维度（确保各维度满分不同时也公平）
  const sortedDims = [...dimensionResults].sort((a, b) => b.percent - a.percent || b.value - a.value);
  const topDimension = sortedDims[0] || dimensionResults[0];

  const sortedTags = Object.entries(tagWeights).sort((a, b) => b[1] - a[1]);
  const topTag = sortedTags.length > 0 ? sortedTags[0][0] : '';

  const matchedResult = matchResultRule(quiz.results, {
    dimensionResults,
    totalScore,
    avgPercent,
    topDimensionKey: topDimension?.key || '',
    topTag
  });

  return {
    dimensions: dimensionResults,
    overflowDims,
    totalScore,
    maxTotalScore,
    avgPercent,
    topDimension,
    topTag,
    tagWeights,
    result: matchedResult
  };
}

function matchResultRule(results, ctx) {
  if (!Array.isArray(results) || results.length === 0) {
    return {
      id: 'builtin-fallback',
      title: '神秘未知物种',
      stamp: '待二次复检',
      grade: 'S',
      summary: '你的作答轨迹已超出本鉴定仪量程，建议直接发朋友圈接受群众评议。',
      highlights: ['脑回路清奇', '抗检测体质'],
      extraTitle: '特别备注',
      extraContent: '请在题库 JSON 中配置至少 1 条 results 结果。'
    };
  }

  const dimMap = Object.fromEntries(ctx.dimensionResults.map((d) => [d.key, d]));
  let fallbackCandidate = null;

  for (const res of results) {
    if (!res) continue;
    const rule = res.match;

    if (res.isDefault || rule?.type === 'fallback') {
      if (!fallbackCandidate) fallbackCandidate = res;
      continue;
    }

    if (!rule || typeof rule !== 'object') continue;

    switch (rule.type) {
      case 'topDimension': {
        const targetKey = String(rule.dimension || '');
        if (targetKey && ctx.topDimensionKey === targetKey) {
          const d = dimMap[targetKey];
          const minOk = rule.minScore === undefined || (d && d.value >= Number(rule.minScore));
          const maxOk = rule.maxScore === undefined || (d && d.value <= Number(rule.maxScore));
          if (minOk && maxOk) return res;
        }
        break;
      }
      case 'totalRange': {
        const min = rule.min !== undefined ? Number(rule.min) : -Infinity;
        const max = rule.max !== undefined ? Number(rule.max) : Infinity;
        if (ctx.totalScore >= min && ctx.totalScore <= max) {
          return res;
        }
        break;
      }
      case 'dimensionRange': {
        const targetKey = String(rule.dimension || '');
        const d = dimMap[targetKey];
        if (d) {
          const min = rule.min !== undefined ? Number(rule.min) : -Infinity;
          const max = rule.max !== undefined ? Number(rule.max) : Infinity;
          if (d.value >= min && d.value <= max) {
            return res;
          }
        }
        break;
      }
      case 'topTag': {
        const targetTag = String(rule.tag || '');
        if (targetTag && ctx.topTag === targetTag) {
          return res;
        }
        break;
      }
      default:
        break;
    }
  }

  // 兜底保障：永不返回空结果
  return fallbackCandidate || results[results.length - 1];
}
