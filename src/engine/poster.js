// 赛博精神科门诊病历单海报渲染器

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

function makeSerialNo(prefix) {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${rand}`;
}

function renderOverflowBanner(evalData) {
  const list = evalData.overflowDims || [];
  if (list.length === 0) return '';
  const text = list.map((d) => `${d.label} ${d.percent}%`).join(' · ');
  return `<div class="overflow-alert oa-ps">🔥 数值破框爆表：${esc(text)}</div>`;
}

export function buildPosterHtml({ quiz, evalData, nickname, radarDataUrl, qrDataUrl }) {
  const res = evalData.result || {};
  const dims = evalData.dimensions || [];
  const highlights = Array.isArray(res.highlights) ? res.highlights : [];
  const today = getTodayStr();
  const caption = quiz.qrCaption || '扫码挂号，测测你今天精神状态几分美丽';
  const caseNo = makeSerialNo('PSY');
  const dimCount = dims.length;
  const symptomList = highlights.length ? highlights : ['间歇性发疯', '深夜 emo', '电量告急'];

  return `
    <div id="posterCard" class="poster poster-psych">
      <div class="ps-top-banner">
        <div class="ps-cross">✚</div>
        <div class="ps-hospital">
          <div class="ps-hosp-name">赛博精神科特需门诊</div>
          <div class="ps-doc-type">门 诊 病 历 / 离 谱 处 方 笺</div>
        </div>
        <div class="ps-dept-tag">急诊/特需</div>
      </div>

      <div class="ps-patient-grid">
        <div><span>患者姓名：</span><strong>${esc(nickname)}</strong></div>
        <div><span>病历号：</span><strong>${caseNo}</strong></div>
        <div><span>就诊日期：</span><strong>${today}</strong></div>
        <div><span>精神稳定度：</span><strong>${evalData.avgPercent}%</strong></div>
      </div>

      <div class="ps-block">
        <div class="ps-field-label">【主诉症状（已勾选阳性项）】</div>
        <div class="ps-symptom-checks">
          ${symptomList.map((s) => `<span class="ps-check-item">☑ ${esc(s)}</span>`).join('')}
        </div>
      </div>

      <div class="ps-diagnosis-box">
        <div class="ps-field-label">【临床确诊病名】</div>
        <div class="ps-disease-name">${esc(res.title)}</div>
        ${renderOverflowBanner(evalData)}
        <div class="ps-red-stamp">${esc(res.stamp || '已确诊')}</div>
      </div>

      <div class="ps-block">
        <div class="ps-field-label">【${dimCount} 维精神状态监测图（破虚线=症状爆表）】</div>
        <div class="poster-radar-box">
          <img src="${radarDataUrl}" alt="${dimCount}维精神状态雷达图" class="poster-radar-img" />
        </div>
      </div>

      <div class="ps-block">
        <div class="ps-field-label">【主治毒舌医师意见】</div>
        <p class="ps-summary">${esc(res.summary)}</p>
      </div>

      <div class="ps-rx-box">
        <div class="ps-rx-head">
          <span class="ps-rx-symbol">Rp.</span>
          <span class="ps-rx-title">${esc(res.extraTitle || '医嘱 / 离谱处方')}</span>
        </div>
        <div class="ps-rx-content">${esc(res.extraContent || '每天给自己留 30 分钟放空时间，按时吃饭睡觉，切忌过度自我内耗。')}</div>
      </div>

      <div class="poster-qr-footer ps-footer">
        <div class="qr-text-col">
          <div class="qr-brand">主治医师签名：赛博AI主任</div>
          <div class="qr-caption">${esc(caption)}</div>
          <div class="qr-sub">本病历纯属赛博娱乐 · 祝你每天精神美丽</div>
        </div>
        <div class="qr-img-frame">
          <img src="${qrDataUrl}" alt="扫码测试" class="poster-qr-img" />
        </div>
      </div>
    </div>
  `;
}
