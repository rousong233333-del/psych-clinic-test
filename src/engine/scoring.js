// 多维破框计分与结果规则匹配引擎

export function evaluateQuiz(quiz, selectedOptions) {
  const dims = quiz.dimensions;
  const rawScores = {};
  const tagWeights = {};

  for (const d of dims) {
    rawScores[d.key] = Number(d.initial) || 0;
  }

  for (const opt of selectedOptions) {
    if (!opt || typeof opt !== 'object') continue;
    if (opt.scores && typeof opt.scores === 'object') {
      for (const [k, delta] of Object.entries(opt.scores)) {
        const num = Number(delta);
        if (Number.isFinite(num)) {
          rawScores[k] = (rawScores[k] || 0) + num;
        }
      }
    }
    if (opt.tags && typeof opt.tags === 'object') {
      for (const [tag, weight] of Object.entries(opt.tags)) {
        const num = Number(weight);
        if (Number.isFinite(num)) {
          tagWeights[tag] = (tagWeights[tag] || 0) + num;
        }
      }
    } else if (Array.isArray(opt.tags)) {
      for (const tag of opt.tags) {
        const key = String(tag || '').trim();
        if (key) tagWeights[key] = (tagWeights[key] || 0) + 1;
      }
    }
  }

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
      title: '精神状态成谜观察员',
      stamp: '待二次复诊',
      grade: 'S',
      summary: '你的情绪波形已超出常规监测仪量程，建议早点休息补充能量。',
      highlights: ['情绪过山车', '脑内小剧场'],
      extraTitle: '赛博医嘱',
      extraContent: '每天给自己留 30 分钟放空时间，按时吃饭睡觉，切忌过度内耗。'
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
        if (ctx.totalScore >= min && ctx.totalScore <= max) return res;
        break;
      }
      case 'dimensionRange': {
        const targetKey = String(rule.dimension || '');
        const d = dimMap[targetKey];
        if (d) {
          const min = rule.min !== undefined ? Number(rule.min) : -Infinity;
          const max = rule.max !== undefined ? Number(rule.max) : Infinity;
          if (d.value >= min && d.value <= max) return res;
        }
        break;
      }
      case 'topTag': {
        const targetTag = String(rule.tag || '');
        if (targetTag && ctx.topTag === targetTag) return res;
        break;
      }
      default:
        break;
    }
  }

  return fallbackCandidate || results[results.length - 1];
}
